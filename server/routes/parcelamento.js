import express from 'express';
import { v4 as uuidv4 } from 'uuid';
import { pool } from '../utils/db.js';
import { authMiddleware } from '../utils/auth.js';
import { format, addMonths, parseISO } from 'date-fns';
import { getUserAllowedEmpresaIds } from './entities.js';
import { safeErr } from '../utils/errors.js';

const router = express.Router();

router.get('/parcelamentos-simples', authMiddleware, async (req, res) => {
  try {
    const { empresa_id, status } = req.query;
    if (!empresa_id) return res.status(400).json({ error: 'empresa_id required' });

    const allowedIds = await getUserAllowedEmpresaIds(req.user.email);
    if (!allowedIds.includes(empresa_id)) return res.status(403).json({ error: 'Acesso negado' });

    let query = `
      SELECT p.*,
        COALESCE(s.total_pago, 0) as total_pago,
        COALESCE(s.parcelas_pagas, 0) as parcelas_pagas,
        COALESCE(s.parcelas_pendentes, 0) as parcelas_pendentes,
        COALESCE(s.total_parcelas_real, 0) as total_parcelas_real,
        s.proxima_parcela
      FROM parcelamento_simples p
      LEFT JOIN LATERAL (
        SELECT
          SUM(CASE WHEN pp.status = 'pago' THEN COALESCE(pp.valor_pago, 0) ELSE 0 END) as total_pago,
          COUNT(CASE WHEN pp.status = 'pago' THEN 1 END) as parcelas_pagas,
          COUNT(CASE WHEN pp.status = 'pendente' THEN 1 END) as parcelas_pendentes,
          COUNT(*) as total_parcelas_real,
          MIN(CASE WHEN pp.status = 'pendente' THEN pp.data_vencimento END) as proxima_parcela
        FROM parcelamento_simples_parcelas pp
        WHERE pp.parcelamento_id = p.id
      ) s ON true
      WHERE p.empresa_id = $1
    `;
    const params = [empresa_id];

    if (status) {
      query += ` AND p.status = $${params.length + 1}`;
      params.push(status);
    }

    query += ` ORDER BY p.created_at DESC`;

    const { rows } = await pool.query(query, params);
    res.json(rows);
  } catch (err) {
    console.error('GET /api/parcelamentos-simples error:', err);
    res.status(500).json({ error: safeErr(err) });
  }
});

router.get('/parcelamentos-simples/:id', authMiddleware, async (req, res) => {
  try {
    const { id } = req.params;
    const allowedIds = await getUserAllowedEmpresaIds(req.user.email);

    const { rows: [parcelamento] } = await pool.query('SELECT * FROM parcelamento_simples WHERE id = $1', [id]);
    if (!parcelamento) return res.status(404).json({ error: 'Parcelamento não encontrado' });
    if (!allowedIds.includes(parcelamento.empresa_id)) return res.status(403).json({ error: 'Acesso negado' });

    const { rows: debitos } = await pool.query(
      'SELECT * FROM parcelamento_simples_debitos WHERE parcelamento_id = $1 ORDER BY data_vencimento',
      [id]
    );

    const { rows: parcelas } = await pool.query(
      'SELECT * FROM parcelamento_simples_parcelas WHERE parcelamento_id = $1 ORDER BY numero',
      [id]
    );

    res.json({ ...parcelamento, debitos, parcelas });
  } catch (err) {
    console.error('GET /api/parcelamentos-simples/:id error:', err);
    res.status(500).json({ error: safeErr(err) });
  }
});

router.post('/parcelamentos-simples', authMiddleware, async (req, res) => {
  const client = await pool.connect();
  try {
    const { empresa_id, descricao, valor_total, qtd_parcelas, valor_entrada, valor_parcela, data_primeira_parcela, data_entrada, categoria_id, centro_custo_id, conta_id, observacoes, debitos } = req.body;
    if (!empresa_id) return res.status(400).json({ error: 'empresa_id required' });

    const allowedIds = await getUserAllowedEmpresaIds(req.user.email);
    if (!allowedIds.includes(empresa_id)) return res.status(403).json({ error: 'Acesso negado' });

    await client.query('BEGIN');

    const parcelamentoId = uuidv4();
    const { rows: [parcelamento] } = await client.query(
      `INSERT INTO parcelamento_simples (id, empresa_id, descricao, valor_total, qtd_parcelas, valor_entrada, valor_parcela, data_primeira_parcela, data_entrada, categoria_id, centro_custo_id, conta_id, observacoes)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13)
       RETURNING *`,
      [parcelamentoId, empresa_id, descricao || null, valor_total || 0, qtd_parcelas || 1, valor_entrada || 0, valor_parcela || 0, data_primeira_parcela || null, data_entrada || null, categoria_id || null, centro_custo_id || null, conta_id || null, observacoes || null]
    );

    const createdDebitos = [];
    if (debitos && Array.isArray(debitos)) {
      for (const d of debitos) {
        const debitoId = uuidv4();
        const { rows: [debito] } = await client.query(
          `INSERT INTO parcelamento_simples_debitos (id, parcelamento_id, empresa_id, periodo_apuracao, data_vencimento, numero_processo, saldo_original, valor_atualizado)
           VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
           RETURNING *`,
          [debitoId, parcelamentoId, empresa_id, d.periodo_apuracao || null, d.data_vencimento || null, d.numero_processo || null, d.saldo_original || 0, d.valor_atualizado || 0]
        );
        createdDebitos.push(debito);
      }
    }

    const hasEntrada = parseFloat(valor_entrada || 0) > 0;
    const totalParcelas = (qtd_parcelas || 1) + (hasEntrada ? 1 : 0);
    const createdParcelas = [];
    let parcelaNumero = 1;

    if (hasEntrada) {
      const parcelaId = uuidv4();
      const lancamentoId = uuidv4();
      await client.query(
        `INSERT INTO lancamentos (id, empresa_id, descricao, valor, tipo, status, data_vencimento, data_competencia, categoria_id, centro_custo_id, conta_id, parcelamento_simples_id, parcela_atual, total_parcelas, created_at, updated_at)
         VALUES ($1, $2, $3, $4, 'saida', 'pendente', $5, $5, $6, $7, $8, $9, $10, $11, NOW(), NOW())`,
        [lancamentoId, empresa_id, `Parcelamento: ${descricao} - Entrada`, valor_entrada, data_entrada, categoria_id || null, centro_custo_id || null, conta_id || null, parcelamentoId, parcelaNumero, totalParcelas]
      );
      const { rows: [parcela] } = await client.query(
        `INSERT INTO parcelamento_simples_parcelas (id, parcelamento_id, empresa_id, numero, tipo, data_vencimento, valor, status, lancamento_id)
         VALUES ($1, $2, $3, $4, 'entrada', $5, $6, 'pendente', $7)
         RETURNING *`,
        [parcelaId, parcelamentoId, empresa_id, parcelaNumero, data_entrada, valor_entrada, lancamentoId]
      );
      createdParcelas.push(parcela);
      parcelaNumero++;
    }

    for (let i = 0; i < (qtd_parcelas || 1); i++) {
      const parcelaId = uuidv4();
      const lancamentoId = uuidv4();
      const parcelaDate = data_primeira_parcela ? format(addMonths(parseISO(data_primeira_parcela), i), 'yyyy-MM-dd') : null;
      await client.query(
        `INSERT INTO lancamentos (id, empresa_id, descricao, valor, tipo, status, data_vencimento, data_competencia, categoria_id, centro_custo_id, conta_id, parcelamento_simples_id, parcela_atual, total_parcelas, created_at, updated_at)
         VALUES ($1, $2, $3, $4, 'saida', 'pendente', $5, $5, $6, $7, $8, $9, $10, $11, NOW(), NOW())`,
        [lancamentoId, empresa_id, `Parcelamento: ${descricao} - Parcela ${parcelaNumero}/${totalParcelas}`, valor_parcela, parcelaDate, categoria_id || null, centro_custo_id || null, conta_id || null, parcelamentoId, parcelaNumero, totalParcelas]
      );
      const { rows: [parcela] } = await client.query(
        `INSERT INTO parcelamento_simples_parcelas (id, parcelamento_id, empresa_id, numero, tipo, data_vencimento, valor, status, lancamento_id)
         VALUES ($1, $2, $3, $4, 'parcela', $5, $6, 'pendente', $7)
         RETURNING *`,
        [parcelaId, parcelamentoId, empresa_id, parcelaNumero, parcelaDate, valor_parcela, lancamentoId]
      );
      createdParcelas.push(parcela);
      parcelaNumero++;
    }

    await client.query('COMMIT');
    res.json({ ...parcelamento, debitos: createdDebitos, parcelas: createdParcelas });
  } catch (err) {
    await client.query('ROLLBACK');
    console.error('POST /api/parcelamentos-simples error:', err);
    res.status(500).json({ error: safeErr(err) });
  } finally {
    client.release();
  }
});

router.put('/parcelamentos-simples/:id', authMiddleware, async (req, res) => {
  try {
    const { id } = req.params;
    const allowedIds = await getUserAllowedEmpresaIds(req.user.email);

    const { rows: [existing] } = await pool.query('SELECT * FROM parcelamento_simples WHERE id = $1', [id]);
    if (!existing) return res.status(404).json({ error: 'Parcelamento não encontrado' });
    if (!allowedIds.includes(existing.empresa_id)) return res.status(403).json({ error: 'Acesso negado' });

    const fields = ['descricao', 'observacoes', 'categoria_id', 'centro_custo_id', 'conta_id'];
    const updates = [];
    const values = [id];

    for (const field of fields) {
      if (req.body[field] !== undefined) {
        values.push(req.body[field]);
        updates.push(`${field} = $${values.length}`);
      }
    }

    if (updates.length === 0) return res.json(existing);

    updates.push(`updated_at = NOW()`);

    const { rows: [updated] } = await pool.query(
      `UPDATE parcelamento_simples SET ${updates.join(', ')} WHERE id = $1 RETURNING *`,
      values
    );

    res.json(updated);
  } catch (err) {
    console.error('PUT /api/parcelamentos-simples/:id error:', err);
    res.status(500).json({ error: safeErr(err) });
  }
});

router.post('/parcelamentos-simples/:id/parcelas/:parcelaId/pagar', authMiddleware, async (req, res) => {
  const client = await pool.connect();
  try {
    const { id, parcelaId } = req.params;
    const { data_pagamento, valor_pago, conta_id, categoria_id, centro_custo_id } = req.body;
    if (!data_pagamento || !valor_pago) return res.status(400).json({ error: 'data_pagamento e valor_pago são obrigatórios' });

    const allowedIds = await getUserAllowedEmpresaIds(req.user.email);
    const { rows: [parcelamento] } = await client.query('SELECT * FROM parcelamento_simples WHERE id = $1', [id]);
    if (!parcelamento) return res.status(404).json({ error: 'Parcelamento não encontrado' });
    if (!allowedIds.includes(parcelamento.empresa_id)) return res.status(403).json({ error: 'Acesso negado' });

    const { rows: [parcela] } = await client.query('SELECT * FROM parcelamento_simples_parcelas WHERE id = $1 AND parcelamento_id = $2', [parcelaId, id]);
    if (!parcela) return res.status(404).json({ error: 'Parcela não encontrada' });

    await client.query('BEGIN');

    const parcelaUpdates = ['status = \'pago\'', 'data_pagamento = $3', 'valor_pago = $4', 'updated_at = NOW()'];
    const parcelaValues = [parcelaId, id, data_pagamento, valor_pago];
    if (conta_id !== undefined) {
      parcelaValues.push(conta_id);
      parcelaUpdates.push(`conta_id = $${parcelaValues.length}`);
    }
    if (categoria_id !== undefined) {
      parcelaValues.push(categoria_id);
      parcelaUpdates.push(`categoria_id = $${parcelaValues.length}`);
    }
    if (centro_custo_id !== undefined) {
      parcelaValues.push(centro_custo_id);
      parcelaUpdates.push(`centro_custo_id = $${parcelaValues.length}`);
    }

    const { rows: [updatedParcela] } = await client.query(
      `UPDATE parcelamento_simples_parcelas SET ${parcelaUpdates.join(', ')} WHERE id = $1 AND parcelamento_id = $2 RETURNING *`,
      parcelaValues
    );

    if (parcela.lancamento_id) {
      await client.query(
        `UPDATE lancamentos SET status = 'pago', data_pagamento = $2, valor = $3, conta_id = $4, updated_at = NOW() WHERE id = $1`,
        [parcela.lancamento_id, data_pagamento, valor_pago, conta_id || null]
      );
    }

    await client.query('COMMIT');
    res.json(updatedParcela);
  } catch (err) {
    await client.query('ROLLBACK');
    console.error('POST /api/parcelamentos-simples/:id/parcelas/:parcelaId/pagar error:', err);
    res.status(500).json({ error: safeErr(err) });
  } finally {
    client.release();
  }
});

router.post('/parcelamentos-simples/:id/parcelas/:parcelaId/estornar', authMiddleware, async (req, res) => {
  const client = await pool.connect();
  try {
    const { id, parcelaId } = req.params;
    const allowedIds = await getUserAllowedEmpresaIds(req.user.email);

    const { rows: [parcelamento] } = await client.query('SELECT * FROM parcelamento_simples WHERE id = $1', [id]);
    if (!parcelamento) return res.status(404).json({ error: 'Parcelamento não encontrado' });
    if (!allowedIds.includes(parcelamento.empresa_id)) return res.status(403).json({ error: 'Acesso negado' });

    const { rows: [parcela] } = await client.query('SELECT * FROM parcelamento_simples_parcelas WHERE id = $1 AND parcelamento_id = $2', [parcelaId, id]);
    if (!parcela) return res.status(404).json({ error: 'Parcela não encontrada' });

    await client.query('BEGIN');

    const { rows: [updatedParcela] } = await client.query(
      `UPDATE parcelamento_simples_parcelas SET status = 'pendente', data_pagamento = NULL, valor_pago = NULL, updated_at = NOW() WHERE id = $1 AND parcelamento_id = $2 RETURNING *`,
      [parcelaId, id]
    );

    if (parcela.lancamento_id) {
      await client.query(
        `UPDATE lancamentos SET status = 'pendente', data_pagamento = NULL, valor = $2, conta_id = NULL, updated_at = NOW() WHERE id = $1`,
        [parcela.lancamento_id, parcela.valor]
      );
    }

    await client.query('COMMIT');
    res.json(updatedParcela);
  } catch (err) {
    await client.query('ROLLBACK');
    console.error('POST /api/parcelamentos-simples/:id/parcelas/:parcelaId/estornar error:', err);
    res.status(500).json({ error: safeErr(err) });
  } finally {
    client.release();
  }
});

router.post('/parcelamentos-simples/:id/cancelar', authMiddleware, async (req, res) => {
  const client = await pool.connect();
  try {
    const { id } = req.params;
    const allowedIds = await getUserAllowedEmpresaIds(req.user.email);

    const { rows: [parcelamento] } = await client.query('SELECT * FROM parcelamento_simples WHERE id = $1', [id]);
    if (!parcelamento) return res.status(404).json({ error: 'Parcelamento não encontrado' });
    if (!allowedIds.includes(parcelamento.empresa_id)) return res.status(403).json({ error: 'Acesso negado' });

    await client.query('BEGIN');

    await client.query(
      `UPDATE parcelamento_simples SET status = 'cancelado', updated_at = NOW() WHERE id = $1`,
      [id]
    );

    const { rows: pendingParcelas } = await client.query(
      `SELECT * FROM parcelamento_simples_parcelas WHERE parcelamento_id = $1 AND status = 'pendente'`,
      [id]
    );

    for (const parcela of pendingParcelas) {
      if (parcela.lancamento_id) {
        await client.query('DELETE FROM lancamentos WHERE id = $1', [parcela.lancamento_id]);
      }
    }

    await client.query(
      `UPDATE parcelamento_simples_parcelas SET status = 'cancelado', updated_at = NOW() WHERE parcelamento_id = $1 AND status = 'pendente'`,
      [id]
    );

    const { rows: [updated] } = await client.query('SELECT * FROM parcelamento_simples WHERE id = $1', [id]);
    res.json(updated);
  } catch (err) {
    await client.query('ROLLBACK');
    console.error('POST /api/parcelamentos-simples/:id/cancelar error:', err);
    res.status(500).json({ error: safeErr(err) });
  } finally {
    client.release();
  }
});

router.delete('/parcelamentos-simples/:id', authMiddleware, async (req, res) => {
  const client = await pool.connect();
  try {
    const { id } = req.params;
    const allowedIds = await getUserAllowedEmpresaIds(req.user.email);

    const { rows: [parcelamento] } = await client.query('SELECT * FROM parcelamento_simples WHERE id = $1', [id]);
    if (!parcelamento) return res.status(404).json({ error: 'Parcelamento não encontrado' });
    if (!allowedIds.includes(parcelamento.empresa_id)) return res.status(403).json({ error: 'Acesso negado' });

    const { rows: paidParcelas } = await client.query(
      `SELECT id FROM parcelamento_simples_parcelas WHERE parcelamento_id = $1 AND status = 'pago'`,
      [id]
    );
    if (paidParcelas.length > 0) {
      return res.status(400).json({ error: 'Não é possível excluir parcelamento com parcelas pagas' });
    }

    await client.query('BEGIN');

    const { rows: allParcelas } = await client.query(
      `SELECT lancamento_id FROM parcelamento_simples_parcelas WHERE parcelamento_id = $1 AND lancamento_id IS NOT NULL`,
      [id]
    );
    for (const p of allParcelas) {
      await client.query('DELETE FROM lancamentos WHERE id = $1', [p.lancamento_id]);
    }

    await client.query('DELETE FROM parcelamento_simples_parcelas WHERE parcelamento_id = $1', [id]);
    await client.query('DELETE FROM parcelamento_simples_debitos WHERE parcelamento_id = $1', [id]);
    await client.query('DELETE FROM parcelamento_simples WHERE id = $1', [id]);

    await client.query('COMMIT');
    res.json({ success: true });
  } catch (err) {
    await client.query('ROLLBACK');
    console.error('DELETE /api/parcelamentos-simples/:id error:', err);
    res.status(500).json({ error: safeErr(err) });
  } finally {
    client.release();
  }
});

export default router;
