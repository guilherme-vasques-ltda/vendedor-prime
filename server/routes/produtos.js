import express from 'express';
import { v4 as uuidv4 } from 'uuid';
import { pool } from '../utils/db.js';
import { authMiddleware } from '../utils/auth.js';
import { getUserAllowedEmpresaIds } from './entities.js';
import { safeErr } from '../utils/errors.js';

const router = express.Router();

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

router.get('/nf-series', authMiddleware, async (req, res) => {
  try {
    const empresaIds = await getUserAllowedEmpresaIds(req.user.email);
    if (empresaIds.length === 0) return res.json([]);
    const { rows } = await pool.query(
      `SELECT * FROM nf_series WHERE empresa_id = ANY($1) ORDER BY serie`,
      [empresaIds]
    );
    res.json(rows);
  } catch (err) {
    console.error('GET /api/nf-series error:', err);
    res.status(500).json({ error: safeErr(err) });
  }
});

router.post('/nf-series', authMiddleware, async (req, res) => {
  try {
    const { empresa_id, serie, nome_canal, descricao } = req.body;
    const empresaIds = await getUserAllowedEmpresaIds(req.user.email);
    if (!empresaIds.includes(empresa_id)) return res.status(403).json({ error: 'Sem permissão' });
    const id = uuidv4();
    const { rows } = await pool.query(
      `INSERT INTO nf_series (id, empresa_id, serie, nome_canal, descricao) VALUES ($1, $2, $3, $4, $5) RETURNING *`,
      [id, empresa_id, serie, nome_canal, descricao || null]
    );
    res.json(rows[0]);
  } catch (err) {
    if (err.code === '23505') return res.status(400).json({ error: 'Série já cadastrada para esta empresa' });
    console.error('POST /api/nf-series error:', err);
    res.status(500).json({ error: safeErr(err) });
  }
});

router.get('/nf-series/by-serie', authMiddleware, async (req, res) => {
  try {
    const { empresa_id, serie } = req.query;
    if (!empresa_id || serie === undefined) return res.status(400).json({ error: 'empresa_id e serie são obrigatórios' });
    const empresaIds = await getUserAllowedEmpresaIds(req.user.email);
    if (!empresaIds.includes(empresa_id)) return res.status(403).json({ error: 'Acesso negado' });
    const { rows } = await pool.query(
      'SELECT * FROM nf_series WHERE empresa_id = $1 AND serie = $2',
      [empresa_id, serie]
    );
    res.json(rows[0] || null);
  } catch (err) {
    res.status(500).json({ error: safeErr(err) });
  }
});

router.put('/nf-series/:id', authMiddleware, async (req, res) => {
  try {
    const { nome_canal, descricao, ativo, deposito_id } = req.body;
    const empresaIds = await getUserAllowedEmpresaIds(req.user.email);
    const hasDeposito = deposito_id !== undefined;
    const { rows } = await pool.query(
      `UPDATE nf_series SET nome_canal = COALESCE($1, nome_canal), descricao = COALESCE($2, descricao), ativo = COALESCE($3, ativo), deposito_id = CASE WHEN $4::boolean THEN $5::text ELSE deposito_id END, updated_at = NOW() WHERE id = $6 AND empresa_id = ANY($7) RETURNING *`,
      [nome_canal, descricao, ativo, hasDeposito, hasDeposito ? (deposito_id || null) : null, req.params.id, empresaIds]
    );
    if (rows.length === 0) return res.status(404).json({ error: 'Série não encontrada' });
    res.json(rows[0]);
  } catch (err) {
    console.error('PUT /api/nf-series error:', err);
    res.status(500).json({ error: safeErr(err) });
  }
});

router.delete('/nf-series/:id', authMiddleware, async (req, res) => {
  try {
    const empresaIds = await getUserAllowedEmpresaIds(req.user.email);
    const { rowCount } = await pool.query(
      `DELETE FROM nf_series WHERE id = $1 AND empresa_id = ANY($2)`,
      [req.params.id, empresaIds]
    );
    if (rowCount === 0) return res.status(404).json({ error: 'Série não encontrada' });
    res.json({ success: true });
  } catch (err) {
    console.error('DELETE /api/nf-series error:', err);
    res.status(500).json({ error: safeErr(err) });
  }
});

router.get('/produto-sku-canal/:produtoId', authMiddleware, async (req, res) => {
  try {
    const empresaIds = await getUserAllowedEmpresaIds(req.user.email);
    if (empresaIds.length === 0) return res.json([]);
    const { rows } = await pool.query(
      `SELECT psc.*, ns.serie, ns.nome_canal FROM produto_sku_canal psc JOIN nf_series ns ON psc.serie_id = ns.id WHERE psc.produto_id = $1 AND psc.empresa_id = ANY($2) ORDER BY ns.serie`,
      [req.params.produtoId, empresaIds]
    );
    res.json(rows);
  } catch (err) {
    console.error('GET /api/produto-sku-canal error:', err);
    res.status(500).json({ error: safeErr(err) });
  }
});

router.post('/produto-sku-canal', authMiddleware, async (req, res) => {
  try {
    const { empresa_id, produto_id, serie_id, codigo_canal } = req.body;
    const empresaIds = await getUserAllowedEmpresaIds(req.user.email);
    if (!empresaIds.includes(empresa_id)) return res.status(403).json({ error: 'Sem permissão' });
    const id = uuidv4();
    const { rows } = await pool.query(
      `INSERT INTO produto_sku_canal (id, empresa_id, produto_id, serie_id, codigo_canal) VALUES ($1, $2, $3, $4, $5) RETURNING *`,
      [id, empresa_id, produto_id, serie_id, codigo_canal]
    );
    res.json(rows[0]);
  } catch (err) {
    if (err.code === '23505') return res.status(400).json({ error: 'Este código já está mapeado para esta série' });
    console.error('POST /api/produto-sku-canal error:', err);
    res.status(500).json({ error: safeErr(err) });
  }
});

router.delete('/produto-sku-canal/:id', authMiddleware, async (req, res) => {
  try {
    const empresaIds = await getUserAllowedEmpresaIds(req.user.email);
    const { rowCount } = await pool.query(
      `DELETE FROM produto_sku_canal WHERE id = $1 AND empresa_id = ANY($2)`,
      [req.params.id, empresaIds]
    );
    if (rowCount === 0) return res.status(404).json({ error: 'Mapeamento não encontrado' });
    res.json({ success: true });
  } catch (err) {
    console.error('DELETE /api/produto-sku-canal error:', err);
    res.status(500).json({ error: safeErr(err) });
  }
});

router.get('/produto-sku-canal/export', authMiddleware, async (req, res) => {
  try {
    const empresaId = req.query.empresa_id;
    if (!empresaId) return res.status(400).json({ error: 'empresa_id required' });
    const allowedIds = await getUserAllowedEmpresaIds(req.user.email);
    if (!allowedIds.includes(empresaId)) return res.status(403).json({ error: 'Acesso negado' });

    const { rows } = await pool.query(
      `SELECT ns.serie, ns.nome_canal, psc.codigo_canal, p.sku AS sku_interno, p.nome AS nome_produto
       FROM produto_sku_canal psc
       JOIN nf_series ns ON ns.id = psc.serie_id
       JOIN produtos p ON p.id = psc.produto_id
       WHERE psc.empresa_id = $1
       ORDER BY ns.serie, psc.codigo_canal`,
      [empresaId]
    );

    const BOM = '\uFEFF';
    const header = 'serie;nome_canal;codigo_canal;sku_interno;nome_produto';
    const lines = rows.map(r => `${r.serie};${r.nome_canal || ''};${r.codigo_canal};${r.sku_interno};${(r.nome_produto || '').replace(/;/g, ',')}`);
    const csv = BOM + header + '\n' + lines.join('\n');

    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', 'attachment; filename="depara_sku_export.csv"');
    res.send(csv);
  } catch (err) {
    console.error('GET /api/produto-sku-canal/export error:', err);
    res.status(500).json({ error: safeErr(err) });
  }
});

router.get('/produto-sku-canal/template', authMiddleware, async (req, res) => {
  try {
    const BOM = '\uFEFF';
    const header = 'serie;nome_canal;codigo_canal;sku_interno';
    const examples = [
      '1;Mercado Livre;MLB123456;PROD-001',
      '1;Mercado Livre;MLB789012;PROD-002',
      '4;Amazon FBA;AMZ-SKU-001;PROD-003',
    ];
    const instructions = [
      '',
      '# INSTRUCOES:',
      '# serie: Numero da serie da NF-e (deve estar cadastrada em Series/Canais)',
      '# nome_canal: Nome do canal (informativo - sera ignorado na importacao se a serie ja existir)',
      '# codigo_canal: Codigo do produto no canal externo (c_prod da NF-e)',
      '# sku_interno: SKU do produto interno cadastrado em Meus Produtos',
      '# Separador: ponto-e-virgula (;)',
      '# Linhas iniciando com # serao ignoradas',
    ];
    const csv = BOM + header + '\n' + examples.join('\n') + '\n' + instructions.join('\n');

    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', 'attachment; filename="depara_sku_modelo.csv"');
    res.send(csv);
  } catch (err) {
    res.status(500).json({ error: safeErr(err) });
  }
});

router.post('/produto-sku-canal/import', authMiddleware, async (req, res) => {
  try {
    const { empresa_id, data } = req.body;
    if (!empresa_id || !data || !Array.isArray(data)) return res.status(400).json({ error: 'empresa_id e data são obrigatórios' });
    const allowedIds = await getUserAllowedEmpresaIds(req.user.email);
    if (!allowedIds.includes(empresa_id)) return res.status(403).json({ error: 'Acesso negado' });

    const { rows: seriesRows } = await pool.query('SELECT id, serie, nome_canal FROM nf_series WHERE empresa_id = $1', [empresa_id]);
    const seriesMap = {};
    seriesRows.forEach(s => { seriesMap[s.serie] = s.id; });

    const { rows: produtosRows } = await pool.query('SELECT id, sku FROM produtos WHERE empresa_id = $1', [empresa_id]);
    const produtosBySku = {};
    produtosRows.forEach(p => { produtosBySku[p.sku.toUpperCase().trim()] = p.id; });

    let created = 0;
    let skipped = 0;
    let errors = [];

    for (let i = 0; i < data.length; i++) {
      const row = data[i];
      const serie = (row.serie || '').toString().trim();
      const codigoCanal = (row.codigo_canal || '').trim();
      const skuInterno = (row.sku_interno || '').trim();

      if (!serie || !codigoCanal || !skuInterno) {
        errors.push(`Linha ${i + 1}: campos obrigatórios faltando (serie, codigo_canal, sku_interno)`);
        continue;
      }

      const serieId = seriesMap[serie];
      if (!serieId) {
        const nomeCanal = (row.nome_canal || '').trim() || `Canal Série ${serie}`;
        const newSerieId = uuidv4();
        await pool.query(
          'INSERT INTO nf_series (id, empresa_id, serie, nome_canal) VALUES ($1, $2, $3, $4) ON CONFLICT (empresa_id, serie) DO NOTHING',
          [newSerieId, empresa_id, serie, nomeCanal]
        );
        const { rows: [found] } = await pool.query('SELECT id FROM nf_series WHERE empresa_id = $1 AND serie = $2', [empresa_id, serie]);
        seriesMap[serie] = found.id;
      }

      const produtoId = produtosBySku[skuInterno.toUpperCase()];
      if (!produtoId) {
        errors.push(`Linha ${i + 1}: SKU "${skuInterno}" não encontrado nos produtos cadastrados`);
        continue;
      }

      try {
        const id = uuidv4();
        await pool.query(
          'INSERT INTO produto_sku_canal (id, empresa_id, produto_id, serie_id, codigo_canal) VALUES ($1, $2, $3, $4, $5) ON CONFLICT (empresa_id, serie_id, codigo_canal) DO NOTHING',
          [id, empresa_id, produtoId, seriesMap[serie], codigoCanal]
        );
        created++;
      } catch (err) {
        skipped++;
      }
    }

    res.json({ created, skipped, errors, total: data.length });
  } catch (err) {
    console.error('POST /api/produto-sku-canal/import error:', err);
    res.status(500).json({ error: safeErr(err) });
  }
});

router.post('/produto-sku-canal/auto-match', authMiddleware, async (req, res) => {
  try {
    const { empresa_id } = req.body;
    const empresaIds = await getUserAllowedEmpresaIds(req.user.email);
    if (!empresaIds.includes(empresa_id)) return res.status(403).json({ error: 'Sem permissão' });

    const { rowCount } = await pool.query(`
      INSERT INTO produto_sku_canal (id, empresa_id, produto_id, serie_id, codigo_canal)
      SELECT gen_random_uuid()::text, $1, sub.produto_id, sub.serie_id, sub.codigo_canal
      FROM (
        SELECT DISTINCT p.id as produto_id, ns.id as serie_id, nfi.c_prod as codigo_canal
        FROM notas_fiscais nf
        JOIN notas_fiscais_itens nfi ON nfi.nota_fiscal_id = nf.id
        JOIN nf_series ns ON ns.empresa_id = nf.empresa_id AND ns.serie = nf.serie
        JOIN produtos p ON p.empresa_id = nf.empresa_id AND UPPER(TRIM(p.sku)) = UPPER(TRIM(nfi.c_prod))
        WHERE nf.empresa_id = $1
          AND nf.classificacao IN ('saida', 'devolucao', 'retorno_simbolico', 'envio_simbolico')
          AND NOT EXISTS (
            SELECT 1 FROM produto_sku_canal psc 
            WHERE psc.empresa_id = $1 AND psc.serie_id = ns.id AND psc.codigo_canal = nfi.c_prod
          )
      ) sub
      ON CONFLICT (empresa_id, serie_id, codigo_canal) DO NOTHING
    `, [empresa_id]);

    res.json({ created: rowCount, total_matches: rowCount });
  } catch (err) {
    console.error('POST /api/produto-sku-canal/auto-match error:', err);
    res.status(500).json({ error: safeErr(err) });
  }
});

router.get('/depara-analise', authMiddleware, async (req, res) => {
  try {
    const { empresa_id, serie, status, data_inicio, data_fim } = req.query;
    const empresaIds = await getUserAllowedEmpresaIds(req.user.email);
    if (!empresaIds.includes(empresa_id)) return res.status(403).json({ error: 'Sem permissão' });

    let conditions = [`nf.empresa_id = $1`, `nf.classificacao IN ('saida', 'devolucao', 'retorno_simbolico', 'envio_simbolico')`];
    let values = [empresa_id];
    let idx = 2;

    if (serie) {
      conditions.push(`nf.serie = $${idx}`);
      values.push(serie);
      idx++;
    }
    if (data_inicio) {
      conditions.push(`(nf.dh_emi AT TIME ZONE 'America/Sao_Paulo') >= $${idx}`);
      values.push(data_inicio);
      idx++;
    }
    if (data_fim) {
      conditions.push(`(nf.dh_emi AT TIME ZONE 'America/Sao_Paulo') <= $${idx}`);
      values.push(data_fim);
      idx++;
    }

    const whereClause = conditions.join(' AND ');

    const { rows: resumo } = await pool.query(`
      SELECT 
        nf.serie,
        ns.nome_canal,
        COUNT(DISTINCT nfi.id) as total_itens,
        COUNT(DISTINCT CASE WHEN psc.id IS NOT NULL THEN nfi.id END) as itens_mapeados,
        COUNT(DISTINCT CASE WHEN psc.id IS NULL THEN nfi.id END) as itens_nao_mapeados,
        COUNT(DISTINCT nf.id) as total_notas
      FROM notas_fiscais nf
      JOIN notas_fiscais_itens nfi ON nfi.nota_fiscal_id = nf.id
      LEFT JOIN nf_series ns ON ns.empresa_id = nf.empresa_id AND ns.serie = nf.serie
      LEFT JOIN produto_sku_canal psc ON psc.empresa_id = nf.empresa_id AND psc.serie_id = ns.id AND UPPER(TRIM(psc.codigo_canal)) = UPPER(TRIM(nfi.c_prod))
      WHERE ${whereClause}
      GROUP BY nf.serie, ns.nome_canal
      ORDER BY nf.serie
    `, values);

    let itens_nao_mapeados = [];
    if (!status || status === 'nao_mapeado') {
      const { rows } = await pool.query(`
        SELECT DISTINCT 
          nfi.c_prod as codigo_canal,
          nfi.x_prod as descricao,
          nf.serie,
          ns.nome_canal,
          COUNT(DISTINCT nf.id) as qtd_notas,
          SUM(nfi.q_com) as qtd_total
        FROM notas_fiscais nf
        JOIN notas_fiscais_itens nfi ON nfi.nota_fiscal_id = nf.id
        LEFT JOIN nf_series ns ON ns.empresa_id = nf.empresa_id AND ns.serie = nf.serie
        LEFT JOIN produto_sku_canal psc ON psc.empresa_id = nf.empresa_id AND psc.serie_id = ns.id AND UPPER(TRIM(psc.codigo_canal)) = UPPER(TRIM(nfi.c_prod))
        WHERE ${whereClause} AND psc.id IS NULL
        GROUP BY nfi.c_prod, nfi.x_prod, nf.serie, ns.nome_canal
        ORDER BY nf.serie, nfi.c_prod
        LIMIT 500
      `, values);
      itens_nao_mapeados = rows;
    }

    res.json({ resumo, itens_nao_mapeados });
  } catch (err) {
    console.error('GET /api/depara-analise error:', err);
    res.status(500).json({ error: safeErr(err) });
  }
});

router.post('/produto-sku-canal/vincular', authMiddleware, async (req, res) => {
  try {
    const { empresa_id, produto_id, serie, codigo_canal } = req.body;
    const empresaIds = await getUserAllowedEmpresaIds(req.user.email);
    if (!empresaIds.includes(empresa_id)) return res.status(403).json({ error: 'Sem permissão' });

    let { rows: [serieRow] } = await pool.query(
      `SELECT id FROM nf_series WHERE empresa_id = $1 AND serie = $2`,
      [empresa_id, serie]
    );
    if (!serieRow) {
      const serieId = uuidv4();
      const result = await pool.query(
        `INSERT INTO nf_series (id, empresa_id, serie, nome_canal) VALUES ($1, $2, $3, $4) RETURNING id`,
        [serieId, empresa_id, serie, `Série ${serie}`]
      );
      serieRow = result.rows[0];
    }

    const id = uuidv4();
    const { rows } = await pool.query(
      `INSERT INTO produto_sku_canal (id, empresa_id, produto_id, serie_id, codigo_canal) VALUES ($1, $2, $3, $4, $5) RETURNING *`,
      [id, empresa_id, produto_id, serieRow.id, codigo_canal]
    );
    res.json(rows[0]);
  } catch (err) {
    if (err.code === '23505') return res.status(400).json({ error: 'Este código já está mapeado para esta série' });
    console.error('POST /api/produto-sku-canal/vincular error:', err);
    res.status(500).json({ error: safeErr(err) });
  }
});

export default router;
