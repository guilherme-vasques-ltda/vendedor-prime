import express from 'express';
import { pool } from '../utils/db.js';
import { authMiddleware } from '../utils/auth.js';
import { getUserAllowedEmpresaIds } from './entities.js';
import { safeErr } from '../utils/errors.js';

const router = express.Router();

// Omitir ids preserva a consulta completa dos clientes antigos. Um filtro
// vazio ou inválido nunca deve virar uma leitura de toda a empresa.
function filtrarNotas(req, res, next) {
  const raw = req.query.ids;
  if (raw === undefined) {
    res.locals.notaIds = null;
    return next();
  }
  const ids = typeof raw === 'string' ? raw.split(',') : [];
  if (!ids.length || ids.length > 100 || ids.some(id => !id.trim())) {
    return res.status(400).json({ error: 'Informe de 1 a 100 IDs de notas fiscais.' });
  }
  res.locals.notaIds = ids;
  next();
}

router.get('/nfe-lancamentos-status', authMiddleware, filtrarNotas, async (req, res) => {
  try {
    const allowedIds = await getUserAllowedEmpresaIds(req.user.email);
    const empresaId = req.query.empresa_id;
    if (!empresaId || !allowedIds.includes(empresaId)) {
      return res.status(403).json({ error: 'Acesso negado' });
    }
    const { rows } = await pool.query(
      `SELECT nota_fiscal_id, 
              COUNT(*) as total, 
              COUNT(*) FILTER (WHERE status = 'pago') as pagos
       FROM lancamentos 
       WHERE nota_fiscal_id IS NOT NULL AND empresa_id = $1
       AND ($2::text[] IS NULL OR nota_fiscal_id = ANY($2))
       GROUP BY nota_fiscal_id`,
      [empresaId, res.locals.notaIds]
    );
    const map = {};
    rows.forEach(r => {
      map[r.nota_fiscal_id] = { total: Number(r.total), pagos: Number(r.pagos) };
    });
    res.json(map);
  } catch (err) {
    console.error('NF-e lancamentos status error:', err);
    res.status(500).json({ error: safeErr(err) });
  }
});

router.get('/nfe-contas-pagar-defaults', authMiddleware, async (req, res) => {
  try {
    const empresaId = req.query.empresa_id;
    if (!empresaId) return res.status(400).json({ error: 'empresa_id required' });
    const allowedIds = await getUserAllowedEmpresaIds(req.user.email);
    if (!allowedIds.includes(empresaId)) return res.status(403).json({ error: 'Acesso negado' });
    const { rows } = await pool.query('SELECT nfe_contas_pagar_padrao FROM empresas WHERE id = $1', [empresaId]);
    const defaults = (rows.length && rows[0].nfe_contas_pagar_padrao) || {};
    res.json(defaults);
  } catch (err) {
    res.status(500).json({ error: safeErr(err) });
  }
});

router.put('/nfe-contas-pagar-defaults', authMiddleware, async (req, res) => {
  try {
    const { empresa_id, defaults } = req.body;
    if (!empresa_id) return res.status(400).json({ error: 'empresa_id required' });
    const allowedIds = await getUserAllowedEmpresaIds(req.user.email);
    if (!allowedIds.includes(empresa_id)) return res.status(403).json({ error: 'Acesso negado' });
    await pool.query('UPDATE empresas SET nfe_contas_pagar_padrao = $1, updated_at = NOW() WHERE id = $2', [JSON.stringify(defaults || {}), empresa_id]);
    res.json({ success: true });
  } catch (err) {
    res.status(500).json({ error: safeErr(err) });
  }
});

router.get('/nfe-cards-status', authMiddleware, async (req, res) => {
  try {
    const allowedIds = await getUserAllowedEmpresaIds(req.user.email);
    const empresaId = req.query.empresa_id;
    if (!empresaId || !allowedIds.includes(empresaId)) {
      return res.status(403).json({ error: 'Acesso negado' });
    }
    const aguardaRes = await pool.query(
      `SELECT COUNT(*)::int as cnt FROM notas_fiscais 
       WHERE empresa_id = $1 AND classificacao = 'entrada' 
       AND (tag_status IS NULL OR tag_status = 'Aguarda')`,
      [empresaId]
    );
    const conferidoRes = await pool.query(
      `SELECT nf.id FROM notas_fiscais nf
       WHERE nf.empresa_id = $1 AND nf.classificacao = 'entrada' 
       AND nf.tag_status = 'Conferido'`,
      [empresaId]
    );
    const conferidoIds = conferidoRes.rows.map(r => r.id);
    let naoLancados = 0;
    if (conferidoIds.length > 0) {
      const lancadosRes = await pool.query(
        `SELECT DISTINCT nota_fiscal_id FROM lancamentos WHERE nota_fiscal_id = ANY($1)`,
        [conferidoIds]
      );
      const lancadosSet = new Set(lancadosRes.rows.map(r => r.nota_fiscal_id));
      naoLancados = conferidoIds.filter(id => !lancadosSet.has(id)).length;
    }
    res.json({
      aguarda_conferencia: aguardaRes.rows[0].cnt,
      nao_lancados: naoLancados
    });
  } catch (err) {
    console.error('NF-e cards status error:', err);
    res.status(500).json({ error: safeErr(err) });
  }
});

router.get('/nfe-patrimonio-status', authMiddleware, filtrarNotas, async (req, res) => {
  try {
    const allowedIds = await getUserAllowedEmpresaIds(req.user.email);
    const empresaId = req.query.empresa_id;
    if (!empresaId || !allowedIds.includes(empresaId)) {
      return res.status(403).json({ error: 'Acesso negado' });
    }
    const { rows } = await pool.query(
      `SELECT nota_fiscal_id, COUNT(*)::int as total
       FROM patrimonio_ativos
       WHERE nota_fiscal_id IS NOT NULL AND empresa_id = $1
       AND ($2::text[] IS NULL OR nota_fiscal_id = ANY($2))
       GROUP BY nota_fiscal_id`,
      [empresaId, res.locals.notaIds]
    );
    const map = {};
    rows.forEach(r => {
      map[r.nota_fiscal_id] = r.total;
    });
    res.json(map);
  } catch (err) {
    console.error('NF-e patrimonio status error:', err);
    res.status(500).json({ error: safeErr(err) });
  }
});

router.get('/nfe-estoque-status', authMiddleware, filtrarNotas, async (req, res) => {
  try {
    const empresaId = req.query.empresa_id;
    if (!empresaId) return res.status(400).json({ error: 'empresa_id required' });
    const allowedIds = await getUserAllowedEmpresaIds(req.user.email);
    if (!allowedIds.includes(empresaId)) {
      return res.status(403).json({ error: 'Acesso negado a esta empresa' });
    }
    const { rows } = await pool.query(
      `SELECT DISTINCT nota_fiscal_id, tipo FROM estoque_movimentacoes
       WHERE empresa_id = $1 AND ($2::text[] IS NULL OR nota_fiscal_id = ANY($2))
       AND tipo IN ('entrada', 'saida_nfe', 'transferencia_saida', 'entrada_devolucao')`,
      [empresaId, res.locals.notaIds]
    );
    const map = {};
    rows.forEach(r => {
      if (!map[r.nota_fiscal_id]) map[r.nota_fiscal_id] = {};
      map[r.nota_fiscal_id][r.tipo] = true;
    });
    res.json(map);
  } catch (err) {
    res.status(500).json({ error: safeErr(err) });
  }
});

export default router;
