import express from 'express';
import { v4 as uuidv4 } from 'uuid';
import { pool } from '../utils/db.js';
import { authMiddleware } from '../utils/auth.js';
import { format, addMonths } from 'date-fns';
import { getUserAllowedEmpresaIds } from './entities.js';
import { safeErr } from '../utils/errors.js';

const router = express.Router();

router.get('/das-simples', authMiddleware, async (req, res) => {
  try {
    const { empresa_id, ano } = req.query;
    if (!empresa_id) return res.status(400).json({ error: 'empresa_id required' });
    
    const allowedIds = await getUserAllowedEmpresaIds(req.user.email);
    if (!allowedIds.includes(empresa_id)) return res.status(403).json({ error: 'Acesso negado' });
    
    let query = `SELECT d.*, c.nome as conta_nome FROM das_simples d LEFT JOIN contas c ON d.conta_id = c.id WHERE d.empresa_id = $1`;
    const params = [empresa_id];
    
    if (ano) {
      query += ` AND d.ano = $${params.length + 1}`;
      params.push(parseInt(ano));
    }
    
    query += ` ORDER BY d.ano DESC, d.mes DESC`;
    
    const { rows } = await pool.query(query, params);

    const nfeResult = await pool.query(
      `SELECT EXTRACT(MONTH FROM dh_emi)::int as mes, EXTRACT(YEAR FROM dh_emi)::int as ano, COALESCE(SUM(total_vnf), 0) as faturamento FROM notas_fiscais WHERE empresa_id = $1 AND classificacao = 'saida' GROUP BY mes, ano`,
      [empresa_id]
    );
    const fatMap = {};
    for (const r of nfeResult.rows) {
      fatMap[`${r.ano}-${r.mes}`] = parseFloat(r.faturamento || 0);
    }

    try {
      const nfseResult = await pool.query(
        `SELECT EXTRACT(MONTH FROM dh_emi)::int as mes, EXTRACT(YEAR FROM dh_emi)::int as ano, COALESCE(SUM(v_servico), 0) as faturamento FROM notas_servico WHERE empresa_id = $1 AND classificacao = 'prestada' GROUP BY mes, ano`,
        [empresa_id]
      );
      for (const r of nfseResult.rows) {
        const key = `${r.ano}-${r.mes}`;
        fatMap[key] = (fatMap[key] || 0) + parseFloat(r.faturamento || 0);
      }
    } catch (e) {}

    const allRows = rows.map(row => ({
      ...row,
      faturamento: fatMap[`${row.ano}-${row.mes}`] || 0
    })).sort((a, b) => a.ano - b.ano || a.mes - b.mes);

    const enriched = allRows.map((row, idx) => {
      const last12 = allRows.filter(r => {
        const rDate = r.ano * 12 + r.mes;
        const curDate = row.ano * 12 + row.mes;
        return rDate <= curDate && rDate > curDate - 12;
      });
      const soma_12m_faturamento = last12.reduce((s, r) => s + parseFloat(r.faturamento || 0), 0);
      const soma_12m_das = last12.reduce((s, r) => s + parseFloat(r.valor_das || 0), 0);
      const media_12m_faturamento = last12.length > 0 ? soma_12m_faturamento / last12.length : 0;
      const perc_das = parseFloat(row.faturamento) > 0 ? (parseFloat(row.valor_das) / parseFloat(row.faturamento) * 100) : 0;
      
      return {
        ...row,
        perc_das: perc_das.toFixed(2),
        soma_12m_faturamento: soma_12m_faturamento.toFixed(2),
        soma_12m_das: soma_12m_das.toFixed(2),
        media_12m_faturamento: media_12m_faturamento.toFixed(2),
      };
    });
    
    enriched.sort((a, b) => b.ano - a.ano || b.mes - a.mes);
    
    const filterYear = ano ? parseInt(ano) : new Date().getFullYear();
    const thisYearRows = enriched.filter(r => r.ano === filterYear);
    const totalFatAno = thisYearRows.reduce((s, r) => s + parseFloat(r.faturamento || 0), 0);
    const totalDasAno = thisYearRows.reduce((s, r) => s + parseFloat(r.valor_das || 0), 0);
    const pendentes = enriched.filter(r => r.status === 'pendente').length;
    
    res.json({
      rows: enriched,
      kpis: {
        total_faturamento_ano: totalFatAno.toFixed(2),
        total_das_ano: totalDasAno.toFixed(2),
        perc_medio_ano: totalFatAno > 0 ? (totalDasAno / totalFatAno * 100).toFixed(2) : '0.00',
        pendentes,
      }
    });
  } catch (err) {
    console.error('GET /api/das-simples error:', err);
    res.status(500).json({ error: safeErr(err) });
  }
});

router.post('/das-simples', authMiddleware, async (req, res) => {
  try {
    const { empresa_id, mes, ano, faturamento, valor_das, status, observacoes, conta_id, data_pagamento } = req.body;
    if (!empresa_id || !mes || !ano) return res.status(400).json({ error: 'empresa_id, mes, ano required' });
    
    const allowedIds = await getUserAllowedEmpresaIds(req.user.email);
    if (!allowedIds.includes(empresa_id)) return res.status(403).json({ error: 'Acesso negado' });
    
    const id = uuidv4();
    const { rows: [record] } = await pool.query(
      `INSERT INTO das_simples (id, empresa_id, mes, ano, faturamento, valor_das, status, observacoes, conta_id, data_pagamento)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)
       RETURNING *`,
      [id, empresa_id, mes, ano, faturamento || 0, valor_das || 0, status || 'pendente', observacoes || null, conta_id || null, data_pagamento || null]
    );
    
    res.json(record);
  } catch (err) {
    if (err.code === '23505') {
      return res.status(409).json({ error: 'Já existe um registro para este mês/ano.' });
    }
    console.error('POST /api/das-simples error:', err);
    res.status(500).json({ error: safeErr(err) });
  }
});

router.put('/das-simples/:id', authMiddleware, async (req, res) => {
  try {
    const { id } = req.params;
    const allowedIds = await getUserAllowedEmpresaIds(req.user.email);
    
    const { rows: [existing] } = await pool.query('SELECT * FROM das_simples WHERE id = $1', [id]);
    if (!existing) return res.status(404).json({ error: 'Registro não encontrado' });
    if (!allowedIds.includes(existing.empresa_id)) return res.status(403).json({ error: 'Acesso negado' });
    
    const fields = ['mes', 'ano', 'faturamento', 'valor_das', 'status', 'observacoes', 'conta_id', 'data_pagamento', 'lancamento_id'];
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
      `UPDATE das_simples SET ${updates.join(', ')} WHERE id = $1 RETURNING *`,
      values
    );
    
    res.json(updated);
  } catch (err) {
    if (err.code === '23505') {
      return res.status(409).json({ error: 'Já existe um registro para este mês/ano.' });
    }
    console.error('PUT /api/das-simples error:', err);
    res.status(500).json({ error: safeErr(err) });
  }
});

router.delete('/das-simples/:id', authMiddleware, async (req, res) => {
  try {
    const { id } = req.params;
    const allowedIds = await getUserAllowedEmpresaIds(req.user.email);
    
    const { rows: [existing] } = await pool.query('SELECT * FROM das_simples WHERE id = $1', [id]);
    if (!existing) return res.status(404).json({ error: 'Registro não encontrado' });
    if (!allowedIds.includes(existing.empresa_id)) return res.status(403).json({ error: 'Acesso negado' });
    
    if (existing.lancamento_id) {
      await pool.query('DELETE FROM lancamentos WHERE id = $1', [existing.lancamento_id]);
    }
    
    await pool.query('DELETE FROM das_simples WHERE id = $1', [id]);
    res.json({ success: true });
  } catch (err) {
    console.error('DELETE /api/das-simples error:', err);
    res.status(500).json({ error: safeErr(err) });
  }
});

router.post('/das-simples/:id/pagar', authMiddleware, async (req, res) => {
  try {
    const { id } = req.params;
    const { conta_id, data_pagamento, categoria_id } = req.body;
    if (!conta_id || !data_pagamento) return res.status(400).json({ error: 'conta_id e data_pagamento são obrigatórios' });
    
    const allowedIds = await getUserAllowedEmpresaIds(req.user.email);
    const { rows: [das] } = await pool.query('SELECT * FROM das_simples WHERE id = $1', [id]);
    if (!das) return res.status(404).json({ error: 'Registro não encontrado' });
    if (!allowedIds.includes(das.empresa_id)) return res.status(403).json({ error: 'Acesso negado' });
    
    if (das.lancamento_id) {
      return res.status(400).json({ error: 'Este DAS já possui um lançamento vinculado.' });
    }
    
    const meses = ['', 'Janeiro', 'Fevereiro', 'Março', 'Abril', 'Maio', 'Junho', 'Julho', 'Agosto', 'Setembro', 'Outubro', 'Novembro', 'Dezembro'];
    const lancId = uuidv4();
    await pool.query(
      `INSERT INTO lancamentos (id, empresa_id, descricao, valor, tipo, status, data_competencia, data_pagamento, conta_id, categoria_id, observacoes, created_at, updated_at)
       VALUES ($1, $2, $3, $4, 'despesa', 'pago', $5, $6, $7, $8, $9, NOW(), NOW())`,
      [
        lancId,
        das.empresa_id,
        `DAS Simples Nacional - ${meses[das.mes]}/${das.ano}`,
        das.valor_das,
        `${das.ano}-${String(das.mes).padStart(2, '0')}-01`,
        data_pagamento,
        conta_id,
        categoria_id || null,
        das.observacoes || null
      ]
    );
    
    const { rows: [updated] } = await pool.query(
      `UPDATE das_simples SET status = 'pago', conta_id = $2, data_pagamento = $3, lancamento_id = $4, updated_at = NOW() WHERE id = $1 RETURNING *`,
      [id, conta_id, data_pagamento, lancId]
    );
    
    res.json(updated);
  } catch (err) {
    console.error('POST /api/das-simples/:id/pagar error:', err);
    res.status(500).json({ error: safeErr(err) });
  }
});

router.post('/das-simples/auto-gerar', authMiddleware, async (req, res) => {
  try {
    const { empresa_id, ano } = req.body;
    if (!empresa_id || !ano) return res.status(400).json({ error: 'empresa_id e ano são obrigatórios' });

    const allowedIds = await getUserAllowedEmpresaIds(req.user.email);
    if (!allowedIds.includes(empresa_id)) return res.status(403).json({ error: 'Acesso negado' });

    const anoInt = parseInt(ano);
    const now = new Date();
    const currentYear = now.getFullYear();
    const currentMonth = now.getMonth() + 1;
    const maxMes = anoInt < currentYear ? 12 : (anoInt === currentYear ? currentMonth : 0);

    if (maxMes === 0) return res.status(400).json({ error: 'Não é possível gerar meses para anos futuros.' });

    let created = 0;
    for (let mes = 1; mes <= maxMes; mes++) {
      const id = uuidv4();
      const result = await pool.query(
        `INSERT INTO das_simples (id, empresa_id, mes, ano, faturamento, valor_das, status)
         VALUES ($1, $2, $3, $4, 0, 0, 'pendente')
         ON CONFLICT (empresa_id, mes, ano) DO NOTHING`,
        [id, empresa_id, mes, anoInt]
      );
      if (result.rowCount > 0) created++;
    }

    if (created === 0) {
      const nfeResult = await pool.query(
        `SELECT EXTRACT(MONTH FROM dh_emi)::int as mes, COALESCE(SUM(total_vnf), 0) as faturamento
         FROM notas_fiscais WHERE empresa_id = $1 AND classificacao = 'saida' AND EXTRACT(YEAR FROM dh_emi)::int = $2
         GROUP BY mes`,
        [empresa_id, anoInt]
      );
      const fatMap = {};
      for (const r of nfeResult.rows) {
        fatMap[r.mes] = parseFloat(r.faturamento || 0);
      }
      try {
        const nfseResult = await pool.query(
          `SELECT EXTRACT(MONTH FROM dh_emi)::int as mes, COALESCE(SUM(v_servico), 0) as faturamento
           FROM notas_servico WHERE empresa_id = $1 AND classificacao = 'prestada' AND EXTRACT(YEAR FROM dh_emi)::int = $2
           GROUP BY mes`,
          [empresa_id, anoInt]
        );
        for (const r of nfseResult.rows) {
          fatMap[r.mes] = (fatMap[r.mes] || 0) + parseFloat(r.faturamento || 0);
        }
      } catch (e) {}

      let updated = 0;
      for (let mes = 1; mes <= maxMes; mes++) {
        const fat = fatMap[mes] || 0;
        const upd = await pool.query(
          `UPDATE das_simples SET faturamento = $1, updated_at = NOW() WHERE empresa_id = $2 AND mes = $3 AND ano = $4`,
          [fat, empresa_id, mes, anoInt]
        );
        if (upd.rowCount > 0) updated++;
      }
      return res.json({ success: true, created: 0, updated, message: 'Faturamento atualizado' });
    }

    res.json({ success: true, created });
  } catch (err) {
    console.error('POST /api/das-simples/auto-gerar error:', err);
    res.status(500).json({ error: safeErr(err) });
  }
});

export default router;
