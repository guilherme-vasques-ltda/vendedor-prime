import express from 'express';
import { pool } from '../utils/db.js';
import { authMiddleware } from '../utils/auth.js';
import { getUserAllowedEmpresaIds } from './entities.js';
import { safeErr } from '../utils/errors.js';

const router = express.Router();

router.get('/contatos/:id/dependencies', authMiddleware, async (req, res) => {
  try {
    const { id } = req.params;
    const allowedIds = await getUserAllowedEmpresaIds(req.user.email);
    if (allowedIds.length === 0) return res.json({ lancamentos: 0, regras_ofx: 0, patrimonio_ativos: 0, total: 0 });

    const placeholders = allowedIds.map((_, i) => `$${i + 2}`).join(',');

    const [lancRes, regrasRes, patrimonioRes] = await Promise.all([
      pool.query(`SELECT COUNT(*)::int as cnt FROM lancamentos WHERE contato_id = $1 AND empresa_id IN (${placeholders})`, [id, ...allowedIds]),
      pool.query(`SELECT COUNT(*)::int as cnt FROM regras_ofx WHERE contato_id = $1 AND empresa_id IN (${placeholders})`, [id, ...allowedIds]),
      pool.query(`SELECT COUNT(*)::int as cnt FROM patrimonio_ativos WHERE fornecedor_id = $1 AND empresa_id IN (${placeholders})`, [id, ...allowedIds]),
    ]);

    const lancamentos = lancRes.rows[0].cnt;
    const regras_ofx = regrasRes.rows[0].cnt;
    const patrimonio_ativos = patrimonioRes.rows[0].cnt;

    res.json({ lancamentos, regras_ofx, patrimonio_ativos, total: lancamentos + regras_ofx + patrimonio_ativos });
  } catch (err) {
    console.error('Check contato dependencies error:', err);
    res.status(500).json({ error: safeErr(err) });
  }
});

router.delete('/contatos/:id', authMiddleware, async (req, res) => {
  const client = await pool.connect();
  try {
    const { id } = req.params;
    const { substituir_por } = req.body || {};
    const allowedIds = await getUserAllowedEmpresaIds(req.user.email);

    const contatoRes = await client.query('SELECT empresa_id FROM contatos WHERE id = $1', [id]);
    if (contatoRes.rows.length === 0) return res.status(404).json({ error: 'Contato não encontrado' });
    if (!allowedIds.includes(contatoRes.rows[0].empresa_id)) return res.status(403).json({ error: 'Acesso negado' });

    const contatoEmpresaId = contatoRes.rows[0].empresa_id;

    if (substituir_por) {
      const substRes = await client.query('SELECT empresa_id FROM contatos WHERE id = $1', [substituir_por]);
      if (substRes.rows.length === 0) return res.status(404).json({ error: 'Contato substituto não encontrado' });
      if (substRes.rows[0].empresa_id !== contatoEmpresaId) return res.status(400).json({ error: 'O contato substituto deve pertencer à mesma empresa' });
    }

    const placeholders = allowedIds.map((_, i) => `$${i + 3}`).join(',');

    await client.query('BEGIN');

    if (substituir_por) {
      await client.query(`UPDATE lancamentos SET contato_id = $1 WHERE contato_id = $2 AND empresa_id IN (${placeholders})`, [substituir_por, id, ...allowedIds]);
      await client.query(`UPDATE regras_ofx SET contato_id = $1 WHERE contato_id = $2 AND empresa_id IN (${placeholders})`, [substituir_por, id, ...allowedIds]);
      await client.query(`UPDATE patrimonio_ativos SET fornecedor_id = $1 WHERE fornecedor_id = $2 AND empresa_id IN (${placeholders})`, [substituir_por, id, ...allowedIds]);
    } else {
      await client.query(`UPDATE lancamentos SET contato_id = NULL WHERE contato_id = $1 AND empresa_id IN (${allowedIds.map((_, i) => `$${i + 2}`).join(',')})`, [id, ...allowedIds]);
      await client.query(`DELETE FROM regras_ofx WHERE contato_id = $1 AND empresa_id IN (${allowedIds.map((_, i) => `$${i + 2}`).join(',')})`, [id, ...allowedIds]);
      await client.query(`UPDATE patrimonio_ativos SET fornecedor_id = NULL WHERE fornecedor_id = $1 AND empresa_id IN (${allowedIds.map((_, i) => `$${i + 2}`).join(',')})`, [id, ...allowedIds]);
    }

    await client.query('DELETE FROM contatos WHERE id = $1', [id]);
    await client.query('COMMIT');

    res.json({ success: true });
  } catch (err) {
    await client.query('ROLLBACK');
    console.error('Delete contato error:', err);
    res.status(500).json({ error: safeErr(err) });
  } finally {
    client.release();
  }
});

router.post('/contatos/deduplicar', authMiddleware, async (req, res) => {
  const client = await pool.connect();
  try {
    const allowedIds = await getUserAllowedEmpresaIds(req.user.email);
    if (allowedIds.length === 0) return res.json({ duplicatesRemoved: 0, groupsProcessed: 0 });

    const placeholders = allowedIds.map((_, i) => `$${i + 1}`).join(',');

    await client.query('BEGIN');

    const duplicatesQuery = `
      SELECT 
        empresa_id, 
        REGEXP_REPLACE(cpf_cnpj, '[^0-9]', '', 'g') as cpf_cnpj_clean,
        array_agg(id ORDER BY created_at ASC) as ids,
        count(*) as cnt
      FROM contatos
      WHERE empresa_id IN (${placeholders})
        AND cpf_cnpj IS NOT NULL 
        AND cpf_cnpj != ''
      GROUP BY empresa_id, REGEXP_REPLACE(cpf_cnpj, '[^0-9]', '', 'g')
      HAVING count(*) > 1
    `;

    const duplicatesRes = await client.query(duplicatesQuery, allowedIds);
    
    let duplicatesRemoved = 0;
    let groupsProcessed = 0;

    for (const group of duplicatesRes.rows) {
      groupsProcessed++;
      const masterId = group.ids[0];
      const duplicateIds = group.ids.slice(1);

      const updatePlaceholders = duplicateIds.map((_, i) => `$${i + 2}`).join(',');
      const deletePlaceholders = duplicateIds.map((_, i) => `$${i + 1}`).join(',');

      await client.query(
        `UPDATE lancamentos SET contato_id = $1 WHERE contato_id IN (${updatePlaceholders})`,
        [masterId, ...duplicateIds]
      );

      await client.query(
        `UPDATE regras_ofx SET contato_id = $1 WHERE contato_id IN (${updatePlaceholders})`,
        [masterId, ...duplicateIds]
      );

      await client.query(
        `UPDATE patrimonio_ativos SET contato_id = $1 WHERE contato_id IN (${updatePlaceholders})`,
        [masterId, ...duplicateIds]
      );

      await client.query(
        `UPDATE fornecedores SET contato_id = $1 WHERE contato_id IN (${updatePlaceholders})`,
        [masterId, ...duplicateIds]
      );

      const deleteRes = await client.query(
        `DELETE FROM contatos WHERE id IN (${deletePlaceholders}) RETURNING id`,
        duplicateIds
      );

      duplicatesRemoved += deleteRes.rows.length;
    }

    await client.query('COMMIT');
    res.json({ duplicatesRemoved, groupsProcessed });
  } catch (err) {
    await client.query('ROLLBACK');
    console.error('Deduplicar contatos error:', err);
    res.status(500).json({ error: safeErr(err) });
  } finally {
    client.release();
  }
});

router.get('/produtos/vinculos-status', authMiddleware, async (req, res) => {
  try {
    const empresaIds = await getUserAllowedEmpresaIds(req.user.email);
    if (empresaIds.length === 0) return res.json([]);
    const result = await pool.query(
      `SELECT DISTINCT product_id FROM item_fornecedor WHERE empresa_id = ANY($1) AND product_id IS NOT NULL`,
      [empresaIds]
    );
    res.json(result.rows.map(r => r.product_id));
  } catch (err) {
    console.error('Erro ao buscar status vínculos:', err);
    res.status(500).json({ error: safeErr(err) });
  }
});

router.get('/produtos/:id/fornecedores', authMiddleware, async (req, res) => {
  try {
    const { id } = req.params;
    const empresaIds = await getUserAllowedEmpresaIds(req.user.email);
    const result = await pool.query(
      `SELECT ifn.id, ifn.supplier_item_code, ifn.supplier_ean, ifn.supplier_description, 
              ifn.fator_conversao, ifn.fator_tipo, ifn.unidade_fornecedor,
              f.razao_social, f.nome_fantasia, f.cnpj
       FROM item_fornecedor ifn
       JOIN fornecedores f ON f.id = ifn.supplier_id
       WHERE ifn.product_id = $1 AND ifn.empresa_id = ANY($2)
       ORDER BY f.nome_fantasia, ifn.supplier_item_code`,
      [id, empresaIds]
    );
    res.json(result.rows);
  } catch (err) {
    console.error('Erro ao buscar fornecedores do produto:', err);
    res.status(500).json({ error: safeErr(err) });
  }
});

export default router;
