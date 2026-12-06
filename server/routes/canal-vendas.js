import express from 'express';
import { v4 as uuidv4 } from 'uuid';
import { pool } from '../utils/db.js';
import { authMiddleware } from '../utils/auth.js';
import { getUserAllowedEmpresaIds } from './entities.js';
import { xlsxUpload } from './uploads.js';
import XLSX from 'xlsx';
import { safeErr } from '../utils/errors.js';

const router = express.Router();

router.get('/nfe-canais/pendentes', authMiddleware, async (req, res) => {
  try {
    const { empresaId, page = 1, limit = 50, search = '' } = req.query;
    if (!empresaId) return res.status(400).json({ error: 'empresaId obrigatório' });
    const allowedIds = await getUserAllowedEmpresaIds(req.user.email);
    if (!allowedIds.includes(empresaId)) return res.status(403).json({ error: 'Acesso negado' });

    const offset = (Number(page) - 1) * Number(limit);
    let whereExtra = '';
    const params = [empresaId];
    if (search) {
      whereExtra = ` AND (nf.nnf ILIKE $${params.length + 1} OR nf.dest_x_nome ILIKE $${params.length + 1})`;
      params.push(`%${search}%`);
    }

    const countRes = await pool.query(
      `SELECT COUNT(*) FROM notas_fiscais nf WHERE nf.empresa_id = $1 AND nf.tp_nf = '1' AND nf.classificacao = 'saida' AND nf.serie = '1' AND nf.canal_venda IS NULL${whereExtra}`,
      params
    );
    const total = parseInt(countRes.rows[0].count);

    const dataParams = [...params, Number(limit), offset];
    const dataRes = await pool.query(
      `SELECT nf.id, nf.nnf, nf.serie, nf.dh_emi, nf.total_vnf, nf.dest_x_nome, nf.canal_venda, nf.inf_cpl, nf.dest_cnpj, nf.dest_cpf, nf.nat_op, nf.chave_acesso, nf.emit_x_nome, nf.emit_cnpj, nf.mod_frete, nf.total_vprod, nf.total_vfrete, nf.total_vdesc, nf.total_vipi, nf.total_vst, nf.total_vicms
       FROM notas_fiscais nf
       WHERE nf.empresa_id = $1 AND nf.tp_nf = '1' AND nf.classificacao = 'saida' AND nf.serie = '1' AND nf.canal_venda IS NULL${whereExtra}
       ORDER BY nf.dh_emi DESC
       LIMIT $${dataParams.length - 1} OFFSET $${dataParams.length}`,
      dataParams
    );

    res.json({ data: dataRes.rows, total, page: Number(page), limit: Number(limit) });
  } catch (err) {
    console.error('Error fetching pendentes:', err);
    res.status(500).json({ error: safeErr(err) });
  }
});

router.get('/nfe-canais/todos', authMiddleware, async (req, res) => {
  try {
    const { empresaId, page = 1, limit = 50, search = '', canal = '' } = req.query;
    if (!empresaId) return res.status(400).json({ error: 'empresaId obrigatório' });
    const allowedIds = await getUserAllowedEmpresaIds(req.user.email);
    if (!allowedIds.includes(empresaId)) return res.status(403).json({ error: 'Acesso negado' });

    const offset = (Number(page) - 1) * Number(limit);
    let whereExtra = '';
    const params = [empresaId];
    if (search) {
      whereExtra += ` AND (nf.nnf ILIKE $${params.length + 1} OR nf.dest_x_nome ILIKE $${params.length + 1})`;
      params.push(`%${search}%`);
    }
    if (canal) {
      if (canal === 'Pendente') {
        whereExtra += ` AND nf.canal_venda IS NULL`;
      } else {
        whereExtra += ` AND nf.canal_venda = $${params.length + 1}`;
        params.push(canal);
      }
    }

    const countRes = await pool.query(
      `SELECT COUNT(*) FROM notas_fiscais nf WHERE nf.empresa_id = $1 AND nf.tp_nf = '1' AND nf.classificacao = 'saida' AND nf.serie = '1'${whereExtra}`,
      params
    );
    const total = parseInt(countRes.rows[0].count);

    const dataParams = [...params, Number(limit), offset];
    const dataRes = await pool.query(
      `SELECT nf.id, nf.nnf, nf.serie, nf.dh_emi, nf.total_vnf, nf.dest_x_nome, nf.canal_venda, nf.inf_cpl, nf.dest_cnpj, nf.dest_cpf, nf.nat_op, nf.chave_acesso, nf.emit_x_nome, nf.emit_cnpj, nf.mod_frete, nf.total_vprod, nf.total_vfrete, nf.total_vdesc, nf.total_vipi, nf.total_vst, nf.total_vicms
       FROM notas_fiscais nf
       WHERE nf.empresa_id = $1 AND nf.tp_nf = '1' AND nf.classificacao = 'saida' AND nf.serie = '1'${whereExtra}
       ORDER BY nf.dh_emi DESC
       LIMIT $${dataParams.length - 1} OFFSET $${dataParams.length}`,
      dataParams
    );

    res.json({ data: dataRes.rows, total, page: Number(page), limit: Number(limit) });
  } catch (err) {
    console.error('Error fetching todos canal:', err);
    res.status(500).json({ error: safeErr(err) });
  }
});

router.get('/nfe-canais/:id/detalhe', authMiddleware, async (req, res) => {
  try {
    const { id } = req.params;
    const nfRes = await pool.query(
      `SELECT * FROM notas_fiscais WHERE id = $1`,
      [id]
    );
    if (nfRes.rows.length === 0) return res.status(404).json({ error: 'NF-e não encontrada' });

    const nf = nfRes.rows[0];
    const allowedIds = await getUserAllowedEmpresaIds(req.user.email);
    if (!allowedIds.includes(nf.empresa_id)) return res.status(403).json({ error: 'Acesso negado' });

    const itensRes = await pool.query(
      `SELECT n_item, c_prod, x_prod, ncm, cfop, u_com, q_com, v_un_com, v_prod, sku_vinculado, v_desc, v_frete, ipi_vipi, icms_vst
       FROM notas_fiscais_itens WHERE nota_fiscal_id = $1 ORDER BY n_item`,
      [id]
    );

    res.json({ ...nf, itens: itensRes.rows });
  } catch (err) {
    console.error('Error fetching NF-e detalhe:', err);
    res.status(500).json({ error: safeErr(err) });
  }
});

router.post('/nfe-canais/importar-xlsx', authMiddleware, xlsxUpload.single('file'), async (req, res) => {
  try {
    const empresaId = req.body.empresaId;
    if (!empresaId) return res.status(400).json({ error: 'empresaId obrigatório' });
    const allowedIds = await getUserAllowedEmpresaIds(req.user.email);
    if (!allowedIds.includes(empresaId)) return res.status(403).json({ error: 'Acesso negado' });
    if (!req.file) return res.status(400).json({ error: 'Arquivo não enviado' });

    const workbook = XLSX.read(req.file.buffer, { type: 'buffer', cellText: true, raw: false });
    const sheet = workbook.Sheets[workbook.SheetNames[0]];
    const rawRows = XLSX.utils.sheet_to_json(sheet, { defval: '', raw: false });

    const normalizeHeader = (h) => String(h).trim().normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
    const normalizedRows = rawRows.map(row => {
      const mapped = {};
      for (const key of Object.keys(row)) {
        mapped[normalizeHeader(key)] = row[key];
      }
      return mapped;
    });

    let vinculados = 0;
    let naoEncontrados = [];
    let ignorados = 0;

    for (const row of normalizedRows) {
      const serie = String(row['serie'] || '').trim();
      if (serie !== '1') {
        ignorados++;
        continue;
      }

      let nnf = String(row['numero (nota fiscal)'] || '').trim();
      if (!nnf) {
        ignorados++;
        continue;
      }
      nnf = nnf.replace(/^0+/, '') || nnf;

      const ecommerce = String(row['e-commerce'] || '').trim();
      const CANAL_MAP = { 'ML_BKZA': 'Mercado Livre', 'ML BKZA': 'Mercado Livre', 'Olist Vnda Commerce': 'Site Próprio', 'Olist Vnda': 'Site Próprio' };
      const canalVenda = CANAL_MAP[ecommerce] || ecommerce || 'Reposições';

      const result = await pool.query(
        `UPDATE notas_fiscais SET canal_venda = $1, updated_at = NOW()
         WHERE empresa_id = $2 AND LTRIM(nnf, '0') = $3 AND serie = '1' AND tp_nf = '1'
         RETURNING id`,
        [canalVenda, empresaId, nnf]
      );

      if (result.rowCount > 0) {
        vinculados++;
      } else {
        naoEncontrados.push(nnf);
      }
    }

    res.json({ vinculados, naoEncontrados, ignorados });
  } catch (err) {
    console.error('Error importing XLSX canais:', err);
    res.status(500).json({ error: safeErr(err) });
  }
});

router.post('/nfe-canais/detectar-auto', authMiddleware, async (req, res) => {
  try {
    const { empresaId } = req.body;
    if (!empresaId) return res.status(400).json({ error: 'empresaId obrigatório' });
    const allowedIds = await getUserAllowedEmpresaIds(req.user.email);
    if (!allowedIds.includes(empresaId)) return res.status(403).json({ error: 'Acesso negado' });

    const { rows: nfes } = await pool.query(
      `SELECT id, inf_cpl FROM notas_fiscais 
       WHERE empresa_id = $1 AND serie = '1' AND tp_nf = '1' AND classificacao = 'saida' AND canal_venda IS NULL AND inf_cpl IS NOT NULL AND inf_cpl != ''`,
      [empresaId]
    );

    const detected = { amazon: 0, mercadoLivre: 0, shopee: 0, magalu: 0 };
    const updates = [];

    for (const nf of nfes) {
      const text = nf.inf_cpl || '';
      
      const amazonMatch = text.match(/Ref\.\s*ao\s*pedido\s*n[uú]mero\s*(\d{3}-)/i);
      if (amazonMatch) {
        const prefix = parseInt(amazonMatch[1].replace('-', ''));
        if (prefix >= 700 && prefix <= 710) {
          updates.push({ id: nf.id, canal: 'Amazon' });
          detected.amazon++;
          continue;
        }
      }
      
      const magaluMatch = text.match(/Ref\.\s*ao\s*pedido\s*n[uú]mero\s*LU-/i);
      if (magaluMatch) {
        updates.push({ id: nf.id, canal: 'Magalu' });
        detected.magalu++;
        continue;
      }
      
      const mlMatch = text.match(/Ref\.\s*ao\s*pedido\s*n[uú]mero\s*(2000\d{12,})/i);
      if (mlMatch) {
        updates.push({ id: nf.id, canal: 'Mercado Livre' });
        detected.mercadoLivre++;
        continue;
      }
      
      const shopeeMatch = text.match(/Ref\.\s*ao\s*pedido\s*n[uú]mero\s*([A-Z0-9]{10,20})(?=[^A-Z0-9]|$)/i);
      if (shopeeMatch) {
        const code = shopeeMatch[1];
        if (/[A-Za-z]/.test(code) && /\d/.test(code) && !/^2000/.test(code) && !/^LU-/i.test(code)) {
          updates.push({ id: nf.id, canal: 'Shopee' });
          detected.shopee++;
          continue;
        }
      }
    }

    if (updates.length > 0) {
      const cases = updates.map((u, i) => `WHEN id = $${i * 2 + 1} THEN $${i * 2 + 2}`).join(' ');
      const ids = updates.map(u => u.id);
      const params = updates.flatMap(u => [u.id, u.canal]);
      
      await pool.query(
        `UPDATE notas_fiscais SET canal_venda = CASE ${cases} END, updated_at = NOW() WHERE id = ANY($${params.length + 1})`,
        [...params, ids]
      );
    }

    const total = detected.amazon + detected.mercadoLivre + detected.shopee + detected.magalu;
    res.json({ success: true, detected, total });
  } catch (err) {
    console.error('Error auto-detecting canais:', err);
    res.status(500).json({ error: safeErr(err) });
  }
});

router.put('/nfe-canais/:id/canal', authMiddleware, async (req, res) => {
  try {
    const { id } = req.params;
    const { canal_venda } = req.body;
    if (!canal_venda) return res.status(400).json({ error: 'canal_venda obrigatório' });

    const { rows } = await pool.query('SELECT empresa_id FROM notas_fiscais WHERE id = $1', [id]);
    if (!rows.length) return res.status(404).json({ error: 'NF-e não encontrada' });

    const allowedIds = await getUserAllowedEmpresaIds(req.user.email);
    if (!allowedIds.includes(rows[0].empresa_id)) return res.status(403).json({ error: 'Acesso negado' });

    await pool.query(
      'UPDATE notas_fiscais SET canal_venda = $1, updated_at = NOW() WHERE id = $2',
      [canal_venda, id]
    );

    res.json({ success: true });
  } catch (err) {
    console.error('Error updating canal:', err);
    res.status(500).json({ error: safeErr(err) });
  }
});

router.get('/nfe-canais/resumo', authMiddleware, async (req, res) => {
  try {
    const { empresaId } = req.query;
    if (!empresaId) return res.status(400).json({ error: 'empresaId obrigatório' });
    const allowedIds = await getUserAllowedEmpresaIds(req.user.email);
    if (!allowedIds.includes(empresaId)) return res.status(403).json({ error: 'Acesso negado' });

    const { rows } = await pool.query(
      `SELECT 
        COALESCE(canal_venda, 'Pendente de Canal') as canal,
        COUNT(*) as count,
        SUM(COALESCE(total_vnf, 0)) as total_valor
       FROM notas_fiscais
       WHERE empresa_id = $1 AND tp_nf = '1' AND classificacao = 'saida'
       GROUP BY COALESCE(canal_venda, 'Pendente de Canal')
       ORDER BY count DESC`,
      [empresaId]
    );

    const totalNotas = rows.reduce((sum, r) => sum + parseInt(r.count), 0);
    const pendentes = parseInt(rows.find(r => r.canal === 'Pendente de Canal')?.count || 0);
    const vinculados = totalNotas - pendentes;

    res.json({ resumo: rows, totalSerie1: totalNotas, pendentes, vinculados });
  } catch (err) {
    console.error('Error fetching resumo canais:', err);
    res.status(500).json({ error: safeErr(err) });
  }
});

router.get('/canal-categoria-map', authMiddleware, async (req, res) => {
  try {
    const { empresaId } = req.query;
    if (!empresaId) return res.status(400).json({ error: 'empresaId obrigatório' });
    const allowedIds = await getUserAllowedEmpresaIds(req.user.email);
    if (!allowedIds.includes(empresaId)) return res.status(403).json({ error: 'Acesso negado' });

    const { rows } = await pool.query(
      'SELECT * FROM canal_categoria_map WHERE empresa_id = $1 ORDER BY canal_venda',
      [empresaId]
    );
    res.json(rows);
  } catch (err) {
    console.error('Error fetching canal-categoria-map:', err);
    res.status(500).json({ error: safeErr(err) });
  }
});

router.put('/canal-categoria-map', authMiddleware, async (req, res) => {
  try {
    const { empresaId, canal_venda, categoria_id } = req.body;
    if (!empresaId || !canal_venda || !categoria_id) return res.status(400).json({ error: 'empresaId, canal_venda e categoria_id são obrigatórios' });
    const allowedIds = await getUserAllowedEmpresaIds(req.user.email);
    if (!allowedIds.includes(empresaId)) return res.status(403).json({ error: 'Acesso negado' });

    const { rows } = await pool.query(
      `INSERT INTO canal_categoria_map (id, empresa_id, canal_venda, categoria_id, created_at)
       VALUES (gen_random_uuid(), $1, $2, $3, NOW())
       ON CONFLICT (empresa_id, canal_venda)
       DO UPDATE SET categoria_id = $3, updated_at = NOW()
       RETURNING *`,
      [empresaId, canal_venda, categoria_id]
    );
    res.json(rows[0]);
  } catch (err) {
    console.error('Error saving canal-categoria-map:', err);
    res.status(500).json({ error: safeErr(err) });
  }
});

router.delete('/canal-categoria-map/:id', authMiddleware, async (req, res) => {
  try {
    const { id } = req.params;
    const { rows } = await pool.query('SELECT empresa_id FROM canal_categoria_map WHERE id = $1', [id]);
    if (!rows.length) return res.status(404).json({ error: 'Mapeamento não encontrado' });

    const allowedIds = await getUserAllowedEmpresaIds(req.user.email);
    if (!allowedIds.includes(rows[0].empresa_id)) return res.status(403).json({ error: 'Acesso negado' });

    await pool.query('DELETE FROM canal_categoria_map WHERE id = $1', [id]);
    res.json({ success: true });
  } catch (err) {
    console.error('Error deleting canal-categoria-map:', err);
    res.status(500).json({ error: safeErr(err) });
  }
});

router.post('/canal-categoria-map/auto-setup', authMiddleware, async (req, res) => {
  try {
    const { empresaId } = req.body;
    if (!empresaId) return res.status(400).json({ error: 'empresaId obrigatório' });
    const allowedIds = await getUserAllowedEmpresaIds(req.user.email);
    if (!allowedIds.includes(empresaId)) return res.status(403).json({ error: 'Acesso negado' });

    const { rows: canais } = await pool.query(
      `SELECT DISTINCT canal_venda FROM notas_fiscais
       WHERE empresa_id = $1 AND classificacao = 'saida' AND canal_venda IS NOT NULL AND canal_venda != ''
       ORDER BY canal_venda`,
      [empresaId]
    );

    const mappings = [];
    for (const { canal_venda } of canais) {
      const catNome = `Vendas ${canal_venda}`;
      let { rows: existingCat } = await pool.query(
        'SELECT id FROM categorias WHERE empresa_id = $1 AND nome = $2',
        [empresaId, catNome]
      );

      let categoriaId;
      if (existingCat.length > 0) {
        categoriaId = existingCat[0].id;
      } else {
        const newId = uuidv4();
        await pool.query(
          `INSERT INTO categorias (id, empresa_id, nome, tipo, created_at) VALUES ($1, $2, $3, 'entrada', NOW())`,
          [newId, empresaId, catNome]
        );
        categoriaId = newId;
      }

      const { rows: mapRows } = await pool.query(
        `INSERT INTO canal_categoria_map (id, empresa_id, canal_venda, categoria_id, created_at)
         VALUES (gen_random_uuid(), $1, $2, $3, NOW())
         ON CONFLICT (empresa_id, canal_venda)
         DO UPDATE SET categoria_id = $3, updated_at = NOW()
         RETURNING *`,
        [empresaId, canal_venda, categoriaId]
      );
      mappings.push(mapRows[0]);
    }

    res.json({ mappings, total: mappings.length });
  } catch (err) {
    console.error('Error in auto-setup canal-categoria-map:', err);
    res.status(500).json({ error: safeErr(err) });
  }
});

export default router;
