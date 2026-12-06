import express from 'express';
import { pool } from '../utils/db.js';
import { authMiddleware } from '../utils/auth.js';
import { getUserAllowedEmpresaIds } from './entities.js';
import { TIPOS_ENTRADA_ESTOQUE, TIPOS_SAIDA_ESTOQUE, TIPOS_COMPRAS_ESTOQUE } from '../utils/constants.js';
import { calcularCustosItemNFe } from '../functions/helpers.js';
import { safeErr } from '../utils/errors.js';

const router = express.Router();

async function calcularCustoMedioNaData(clientOrPool, empresaId, produtoId, depositoId, dataAlvo) {
  const { rows: movs } = await clientOrPool.query(
    `SELECT tipo, quantidade, custo_unitario, data_movimento 
     FROM estoque_movimentacoes 
     WHERE empresa_id = $1 AND produto_id = $2 AND deposito_id = $3 AND data_movimento <= $4
     ORDER BY data_movimento ASC, created_at ASC`,
    [empresaId, produtoId, depositoId, dataAlvo]
  );

  let quantidade = 0;
  let custoMedio = 0;

  for (const mov of movs) {
    const qtd = Number(mov.quantidade);
    const custoUnit = Number(mov.custo_unitario);

    if (TIPOS_ENTRADA_ESTOQUE.includes(mov.tipo)) {
      if (quantidade + qtd > 0) {
        custoMedio = (quantidade * custoMedio + qtd * custoUnit) / (quantidade + qtd);
      } else {
        custoMedio = custoUnit;
      }
      quantidade += qtd;
    } else if (TIPOS_SAIDA_ESTOQUE.includes(mov.tipo)) {
      quantidade -= qtd;
      if (quantidade <= 0) {
        quantidade = 0;
      }
    }
  }

  return { quantidade, custoMedio };
}

router.get('/estoque/visao-geral', authMiddleware, async (req, res) => {
  try {
    const empresaId = req.query.empresa_id;
    if (!empresaId) return res.status(400).json({ error: 'empresa_id required' });
    const allowedIds = await getUserAllowedEmpresaIds(req.user.email);
    if (!allowedIds.includes(empresaId)) return res.status(403).json({ error: 'Acesso negado' });

    const limit = parseInt(req.query.limit) || 500;
    const offset = parseInt(req.query.offset) || 0;
    const search = req.query.search || '';
    const depositoId = req.query.deposito_id;

    let whereBase = 's.empresa_id = $1 AND s.quantidade > 0';
    const params = [empresaId];
    let idx = 2;

    if (depositoId) {
      whereBase += ` AND s.deposito_id = $${idx++}`;
      params.push(depositoId);
    }
    if (search) {
      whereBase += ` AND (LOWER(p.nome) LIKE $${idx} OR LOWER(p.sku) LIKE $${idx})`;
      params.push(`%${search.toLowerCase()}%`);
      idx++;
    }

    const [kpiResult, saldosResult] = await Promise.all([
      pool.query(`
        SELECT COUNT(DISTINCT s.produto_id) as total_produtos,
               COALESCE(SUM(s.quantidade), 0) as total_itens,
               COALESCE(SUM(s.valor_total), 0) as total_valor
        FROM estoque_saldos s
        JOIN produtos p ON p.id = s.produto_id
        WHERE ${whereBase}
      `, params),
      pool.query(`
        SELECT s.*, p.nome as produto_nome, p.sku, p.unidade_padrao, p.ean1, p.marca,
               d.nome as deposito_nome, d.tipo as deposito_tipo
        FROM estoque_saldos s
        JOIN produtos p ON p.id = s.produto_id
        JOIN estoque_depositos d ON d.id = s.deposito_id
        WHERE ${whereBase}
        ORDER BY p.nome, d.nome
        LIMIT $${idx} OFFSET $${idx + 1}
      `, [...params, limit, offset])
    ]);

    const kpi = kpiResult.rows[0];

    res.json({
      saldos: saldosResult.rows,
      kpis: {
        total_produtos: Number(kpi.total_produtos),
        total_itens: Number(kpi.total_itens),
        total_valor: Number(kpi.total_valor),
      }
    });
  } catch (err) {
    res.status(500).json({ error: safeErr(err) });
  }
});

router.get('/estoque/movimentacoes', authMiddleware, async (req, res) => {
  try {
    const empresaId = req.query.empresa_id;
    if (!empresaId) return res.status(400).json({ error: 'empresa_id required' });
    const allowedIds = await getUserAllowedEmpresaIds(req.user.email);
    if (!allowedIds.includes(empresaId)) return res.status(403).json({ error: 'Acesso negado' });

    const produtoId = req.query.produto_id;
    const depositoId = req.query.deposito_id;
    const limit = parseInt(req.query.limit) || 100;
    const offset = parseInt(req.query.offset) || 0;

    let where = 'em.empresa_id = $1';
    const params = [empresaId];
    let idx = 2;

    if (produtoId) { where += ` AND em.produto_id = $${idx++}`; params.push(produtoId); }
    if (depositoId) { where += ` AND em.deposito_id = $${idx++}`; params.push(depositoId); }

    const { rows } = await pool.query(`
      SELECT em.*, p.nome as produto_nome, p.sku, d.nome as deposito_nome,
             dd.nome as deposito_destino_nome,
             nf.nnf as nf_numero, nf.emit_x_nome as nf_fornecedor
      FROM estoque_movimentacoes em
      JOIN produtos p ON p.id = em.produto_id
      JOIN estoque_depositos d ON d.id = em.deposito_id
      LEFT JOIN estoque_depositos dd ON dd.id = em.deposito_destino_id
      LEFT JOIN notas_fiscais nf ON nf.id = em.nota_fiscal_id
      WHERE ${where}
      ORDER BY em.data_movimento DESC, em.created_at DESC
      LIMIT $${idx++} OFFSET $${idx++}
    `, [...params, limit, offset]);

    res.json(rows);
  } catch (err) {
    res.status(500).json({ error: safeErr(err) });
  }
});

router.get('/estoque/preview-nfe/:notaFiscalId', authMiddleware, async (req, res) => {
  try {
    const { notaFiscalId } = req.params;
    const empresaId = req.query.empresa_id;
    if (!empresaId) return res.status(400).json({ error: 'empresa_id required' });
    const allowedIds = await getUserAllowedEmpresaIds(req.user.email);
    if (!allowedIds.includes(empresaId)) return res.status(403).json({ error: 'Acesso negado' });

    const { rows: nfRows } = await pool.query('SELECT * FROM notas_fiscais WHERE id = $1 AND empresa_id = $2', [notaFiscalId, empresaId]);
    if (!nfRows.length) return res.status(404).json({ error: 'NF-e não encontrada' });
    const nf = nfRows[0];

    const { rows: items } = await pool.query(
      'SELECT * FROM notas_fiscais_itens WHERE nota_fiscal_id = $1 ORDER BY n_item',
      [notaFiscalId]
    );

    const emitDoc = (nf.emit_cnpj || '').replace(/\D/g, '');

    const skusVinculados = [...new Set(items.filter(i => i.sku_vinculado).map(i => i.sku_vinculado))];
    const cProds = [...new Set(items.filter(i => i.c_prod).map(i => i.c_prod))];

    const produtosBySku = {};
    if (skusVinculados.length > 0) {
      const { rows } = await pool.query(
        'SELECT id, nome, sku FROM produtos WHERE empresa_id = $1 AND sku = ANY($2)',
        [empresaId, skusVinculados]
      );
      rows.forEach(p => { produtosBySku[p.sku] = p; });
    }

    const produtosByCProd = {};
    if (cProds.length > 0 && emitDoc) {
      const { rows } = await pool.query(
        `SELECT ifr.supplier_item_code, ifr.product_id as id, p.nome, p.sku FROM item_fornecedor ifr
         JOIN fornecedores f ON f.id = ifr.supplier_id
         JOIN produtos p ON p.id = ifr.product_id
         WHERE f.empresa_id = $1 AND f.cnpj_digits = $2 AND ifr.supplier_item_code = ANY($3) AND ifr.product_id IS NOT NULL`,
        [empresaId, emitDoc, cProds]
      );
      rows.forEach(r => { produtosByCProd[r.supplier_item_code] = { id: r.id, nome: r.nome, sku: r.sku }; });
    }

    const preview = [];
    for (const item of items) {
      let produto = null;
      if (item.sku_vinculado && produtosBySku[item.sku_vinculado]) {
        produto = produtosBySku[item.sku_vinculado];
      } else if (item.c_prod && produtosByCProd[item.c_prod]) {
        produto = produtosByCProd[item.c_prod];
      }

      const custos = calcularCustosItemNFe(item, nf);

      preview.push({
        item_id: item.id,
        n_item: item.n_item,
        c_prod: item.c_prod,
        x_prod: item.x_prod,
        u_com: item.u_com,
        q_com: Number(item.q_com) || 0,
        q_com_convertida: custos.quantidade,
        fator_conversao: custos.fatorConversao,
        produto_vinculado: produto ? { id: produto.id, nome: produto.nome, sku: produto.sku } : null,
        custos: {
          valor_produto: custos.vProd,
          ipi: custos.vIpi,
          icms_st: custos.vIcmsSt,
          frete_rateado: custos.freteRateado,
          seguro_rateado: custos.seguroRateado,
          desconto_rateado: custos.descontoRateado,
          outros: custos.itemVOutro,
          custo_total: custos.custoTotal,
          custo_unitario: custos.custoUnitario,
        },
      });
    }

    res.json({
      nf: { id: nf.id, nnf: nf.nnf, emit_x_nome: nf.emit_x_nome, total_vnf: nf.total_vnf, mod_frete: nf.mod_frete, total_vfrete: Number(nf.total_vfrete) || 0, total_vseg: Number(nf.total_vseg) || 0, total_vdesc: Number(nf.total_vdesc) || 0 },
      items: preview,
      summary: {
        total_items: preview.length,
        vinculados: preview.filter(p => p.produto_vinculado).length,
        nao_vinculados: preview.filter(p => !p.produto_vinculado).length,
      }
    });
  } catch (err) {
    res.status(500).json({ error: safeErr(err) });
  }
});

router.get('/estoque/preview-nfe-saida/:notaFiscalId', authMiddleware, async (req, res) => {
  try {
    const { notaFiscalId } = req.params;
    const empresaId = req.query.empresa_id;
    const depositoId = req.query.deposito_id;
    if (!empresaId) return res.status(400).json({ error: 'empresa_id required' });
    const allowedIds = await getUserAllowedEmpresaIds(req.user.email);
    if (!allowedIds.includes(empresaId)) return res.status(403).json({ error: 'Acesso negado' });

    const { rows: nfRows } = await pool.query('SELECT * FROM notas_fiscais WHERE id = $1 AND empresa_id = $2', [notaFiscalId, empresaId]);
    if (!nfRows.length) return res.status(404).json({ error: 'NF-e não encontrada' });
    const nf = nfRows[0];

    const { rows: items } = await pool.query(
      'SELECT * FROM notas_fiscais_itens WHERE nota_fiscal_id = $1 ORDER BY n_item',
      [notaFiscalId]
    );

    const { rows: [serieRow] } = await pool.query(
      'SELECT id FROM nf_series WHERE empresa_id = $1 AND serie = $2',
      [empresaId, nf.serie || '']
    );
    const serieId = serieRow?.id;

    const cProds = [...new Set(items.filter(i => i.c_prod).map(i => i.c_prod))];
    const produtosByCanal = {};
    if (serieId && cProds.length > 0) {
      const { rows } = await pool.query(
        `SELECT psc.codigo_canal, psc.produto_id, p.nome, p.sku, p.tipo 
         FROM produto_sku_canal psc 
         JOIN produtos p ON p.id = psc.produto_id 
         WHERE psc.empresa_id = $1 AND psc.serie_id = $2 AND UPPER(TRIM(psc.codigo_canal)) = ANY($3)`,
        [empresaId, serieId, cProds.map(c => c.toUpperCase().trim())]
      );
      rows.forEach(r => { produtosByCanal[r.codigo_canal.toUpperCase().trim()] = { id: r.produto_id, nome: r.nome, sku: r.sku, tipo: r.tipo || 'SIMPLES' }; });
    }

    const kitProdutoIds = Object.values(produtosByCanal).filter(p => p.tipo === 'KIT').map(p => p.id);
    const kitComponentes = {};
    if (kitProdutoIds.length > 0) {
      const { rows: compRows } = await pool.query(
        `SELECT pe.kit_produto_id, pe.componente_produto_id, pe.quantidade, p.nome, p.sku
         FROM produto_estrutura pe
         JOIN produtos p ON p.id = pe.componente_produto_id
         WHERE pe.empresa_id = $1 AND pe.kit_produto_id = ANY($2)`,
        [empresaId, kitProdutoIds]
      );
      compRows.forEach(r => {
        if (!kitComponentes[r.kit_produto_id]) kitComponentes[r.kit_produto_id] = [];
        kitComponentes[r.kit_produto_id].push({ produto_id: r.componente_produto_id, nome: r.nome, sku: r.sku, quantidade: Number(r.quantidade) });
      });
    }

    const dataEmi = nf.dh_emi instanceof Date ? nf.dh_emi : new Date(nf.dh_emi);
    const dataAlvo = dataEmi.toLocaleDateString('sv-SE', { timeZone: 'America/Sao_Paulo' });

    let saldosByProduto = {};
    if (depositoId) {
      const directProdutoIds = [...new Set(Object.values(produtosByCanal).filter(p => p.tipo !== 'KIT').map(p => p.id))];
      const componentProdutoIds = [...new Set(Object.values(kitComponentes).flat().map(c => c.produto_id))];
      const produtoIds = [...new Set([...directProdutoIds, ...componentProdutoIds])];
      if (produtoIds.length > 0) {
        const { rows: saldoRows } = await pool.query(
          'SELECT produto_id, quantidade, custo_medio FROM estoque_saldos WHERE empresa_id = $1 AND deposito_id = $2 AND produto_id = ANY($3)',
          [empresaId, depositoId, produtoIds]
        );
        for (const sr of saldoRows) {
          const historico = await calcularCustoMedioNaData(pool, empresaId, sr.produto_id, depositoId, dataAlvo);
          saldosByProduto[sr.produto_id] = { quantidade: Number(sr.quantidade), custo_medio: historico.custoMedio, custo_medio_atual: Number(sr.custo_medio) };
        }
      }
    }

    const preview = [];
    for (const item of items) {
      const cProdKey = (item.c_prod || '').toUpperCase().trim();
      const produto = produtosByCanal[cProdKey] || null;
      const qtd = Number(item.q_com) || 0;

      if (produto && produto.tipo === 'KIT') {
        const componentes = kitComponentes[produto.id] || [];
        if (componentes.length === 0) {
          preview.push({
            item_id: item.id, n_item: item.n_item, c_prod: item.c_prod, x_prod: item.x_prod,
            u_com: item.u_com, q_com: qtd, v_un_com: Number(item.v_un_com) || 0, v_prod: Number(item.v_prod) || 0,
            produto_vinculado: { id: produto.id, nome: produto.nome, sku: produto.sku, tipo: 'KIT' },
            is_kit: true, kit_sem_componentes: true,
            saldo_atual: null, custo_medio_atual: 0, custo_saida: 0, saldo_suficiente: false,
            componentes: [],
          });
        } else {
          const componentesPrev = [];
          let kitSaldoSuficiente = true;
          let kitCustoSaida = 0;
          for (const comp of componentes) {
            const compQtd = qtd * comp.quantidade;
            const saldo = saldosByProduto[comp.produto_id] || { quantidade: 0, custo_medio: 0 };
            const custoComp = compQtd * saldo.custo_medio;
            const saldoOk = saldo.quantidade >= compQtd;
            if (!saldoOk) kitSaldoSuficiente = false;
            kitCustoSaida += custoComp;
            componentesPrev.push({
              produto_id: comp.produto_id, nome: comp.nome, sku: comp.sku,
              qtd_por_kit: comp.quantidade, qtd_total: compQtd,
              saldo_atual: saldo.quantidade, custo_medio: saldo.custo_medio,
              custo_saida: custoComp, saldo_suficiente: saldoOk,
            });
          }
          preview.push({
            item_id: item.id, n_item: item.n_item, c_prod: item.c_prod, x_prod: item.x_prod,
            u_com: item.u_com, q_com: qtd, v_un_com: Number(item.v_un_com) || 0, v_prod: Number(item.v_prod) || 0,
            produto_vinculado: { id: produto.id, nome: produto.nome, sku: produto.sku, tipo: 'KIT' },
            is_kit: true, kit_sem_componentes: false,
            saldo_atual: null, custo_medio_atual: 0, custo_saida: kitCustoSaida, saldo_suficiente: kitSaldoSuficiente,
            componentes: componentesPrev,
          });
        }
      } else {
        const saldo = produto ? (saldosByProduto[produto.id] || { quantidade: 0, custo_medio: 0 }) : null;
        const custoMedio = saldo ? saldo.custo_medio : 0;
        preview.push({
          item_id: item.id, n_item: item.n_item, c_prod: item.c_prod, x_prod: item.x_prod,
          u_com: item.u_com, q_com: qtd, v_un_com: Number(item.v_un_com) || 0, v_prod: Number(item.v_prod) || 0,
          produto_vinculado: produto ? { id: produto.id, nome: produto.nome, sku: produto.sku, tipo: produto.tipo || 'SIMPLES' } : null,
          is_kit: false,
          saldo_atual: saldo ? saldo.quantidade : null,
          custo_medio_atual: custoMedio,
          custo_saida: qtd * custoMedio,
          saldo_suficiente: saldo ? saldo.quantidade >= qtd : false,
        });
      }
    }

    res.json({
      nf: { id: nf.id, nnf: nf.nnf, serie: nf.serie, emit_x_nome: nf.emit_x_nome, dest_x_nome: nf.dest_x_nome, total_vnf: nf.total_vnf, dh_emi: nf.dh_emi, classificacao: nf.classificacao },
      items: preview,
      summary: {
        total_items: preview.length,
        mapeados: preview.filter(p => p.produto_vinculado).length,
        nao_mapeados: preview.filter(p => !p.produto_vinculado).length,
        saldo_insuficiente: preview.filter(p => p.produto_vinculado && !p.saldo_suficiente).length,
      }
    });
  } catch (err) {
    console.error('GET /api/estoque/preview-nfe-saida error:', err);
    res.status(500).json({ error: safeErr(err) });
  }
});

router.get('/estoque/produto/:produtoId', authMiddleware, async (req, res) => {
  try {
    const { produtoId } = req.params;
    const empresaId = req.query.empresa_id;
    if (!empresaId) return res.status(400).json({ error: 'empresa_id required' });
    const allowedIds = await getUserAllowedEmpresaIds(req.user.email);
    if (!allowedIds.includes(empresaId)) return res.status(403).json({ error: 'Acesso negado' });

    const { rows: prodRows } = await pool.query(
      'SELECT id, nome, sku, unidade_padrao, ean1 FROM produtos WHERE id = $1 AND empresa_id = $2',
      [produtoId, empresaId]
    );
    if (!prodRows.length) return res.status(404).json({ error: 'Produto não encontrado' });

    const { rows: saldos } = await pool.query(`
      SELECT s.*, d.nome as deposito_nome, d.tipo as deposito_tipo
      FROM estoque_saldos s
      JOIN estoque_depositos d ON d.id = s.deposito_id
      WHERE s.empresa_id = $1 AND s.produto_id = $2
      ORDER BY d.nome
    `, [empresaId, produtoId]);

    const { rows: movimentacoes } = await pool.query(`
      SELECT em.*, d.nome as deposito_nome, dd.nome as deposito_destino_nome,
             nf.nnf as nf_numero, nf.emit_x_nome as nf_fornecedor
      FROM estoque_movimentacoes em
      JOIN estoque_depositos d ON d.id = em.deposito_id
      LEFT JOIN estoque_depositos dd ON dd.id = em.deposito_destino_id
      LEFT JOIN notas_fiscais nf ON nf.id = em.nota_fiscal_id
      WHERE em.empresa_id = $1 AND em.produto_id = $2
      ORDER BY em.data_movimento DESC, em.created_at DESC
      LIMIT 50
    `, [empresaId, produtoId]);

    const totalQtd = saldos.reduce((sum, s) => sum + (Number(s.quantidade) || 0), 0);
    const totalValor = saldos.reduce((sum, s) => sum + (Number(s.valor_total) || 0), 0);

    res.json({
      produto: prodRows[0],
      saldos,
      movimentacoes,
      totais: { quantidade: totalQtd, valor: totalValor }
    });
  } catch (err) {
    res.status(500).json({ error: safeErr(err) });
  }
});

router.get('/estoque/fechamentos', authMiddleware, async (req, res) => {
  try {
    const empresaId = req.query.empresa_id;
    if (!empresaId) return res.status(400).json({ error: 'empresa_id required' });
    const allowedIds = await getUserAllowedEmpresaIds(req.user.email);
    if (!allowedIds.includes(empresaId)) return res.status(403).json({ error: 'Acesso negado' });

    const { rows } = await pool.query(
      `SELECT * FROM estoque_fechamentos WHERE empresa_id = $1 ORDER BY periodo DESC`,
      [empresaId]
    );
    res.json(rows);
  } catch (err) {
    res.status(500).json({ error: safeErr(err) });
  }
});

router.get('/estoque/fechamentos/depositos', authMiddleware, async (req, res) => {
  try {
    const { empresa_id, periodo } = req.query;
    if (!empresa_id || !periodo) return res.status(400).json({ error: 'empresa_id e periodo obrigatórios' });
    const allowedIds = await getUserAllowedEmpresaIds(req.user.email);
    if (!allowedIds.includes(empresa_id)) return res.status(403).json({ error: 'Acesso negado' });

    const [year, month] = periodo.split('-').map(Number);
    const primeiroDiaMes = `${periodo}-01`;
    const ultimoDiaMesPlusOne = new Date(year, month, 1);
    const ultimoDiaMesPlusOneStr = `${ultimoDiaMesPlusOne.getFullYear()}-${String(ultimoDiaMesPlusOne.getMonth() + 1).padStart(2, '0')}-01`;

    const entradaList = TIPOS_ENTRADA_ESTOQUE.map(t => `'${t}'`).join(', ');
    const saidaList = TIPOS_SAIDA_ESTOQUE.map(t => `'${t}'`).join(', ');
    const comprasList = TIPOS_COMPRAS_ESTOQUE.map(t => `'${t}'`).join(', ');

    const { rows } = await pool.query(
      `SELECT d.id as deposito_id, d.nome as deposito_nome, d.considera_fechamento,
              COALESCE(SUM(CASE WHEN em.data_movimento < $2 AND em.tipo IN (${entradaList}) THEN em.quantidade * em.custo_unitario ELSE 0 END), 0)
              - COALESCE(SUM(CASE WHEN em.data_movimento < $2 AND em.tipo IN (${saidaList}) THEN em.quantidade * em.custo_unitario ELSE 0 END), 0) as estoque_inicial,
              COALESCE(SUM(CASE WHEN em.data_movimento >= $2 AND em.data_movimento < $3 AND em.tipo IN (${comprasList}) THEN em.custo_total ELSE 0 END), 0) as compras_periodo,
              COALESCE(SUM(CASE WHEN em.data_movimento >= $2 AND em.data_movimento < $3 AND em.tipo = 'transferencia_entrada' THEN em.custo_total ELSE 0 END), 0) as transf_entrada_periodo,
              COALESCE(SUM(CASE WHEN em.data_movimento >= $2 AND em.data_movimento < $3 AND em.tipo = 'transferencia_saida' THEN em.custo_total ELSE 0 END), 0) as transf_saida_periodo,
              COALESCE(SUM(CASE WHEN em.data_movimento < $3 AND em.tipo IN (${entradaList}) THEN em.quantidade * em.custo_unitario ELSE 0 END), 0)
              - COALESCE(SUM(CASE WHEN em.data_movimento < $3 AND em.tipo IN (${saidaList}) THEN em.quantidade * em.custo_unitario ELSE 0 END), 0) as estoque_final
       FROM estoque_depositos d
       LEFT JOIN estoque_movimentacoes em ON em.deposito_id = d.id AND em.empresa_id = d.empresa_id
       WHERE d.empresa_id = $1 AND d.ativo = true
       GROUP BY d.id, d.nome, d.considera_fechamento
       ORDER BY d.nome`,
      [empresa_id, primeiroDiaMes, ultimoDiaMesPlusOneStr]
    );

    const depositos = rows.map(r => {
      const ei = Math.max(0, Number(r.estoque_inicial));
      const compras = Number(r.compras_periodo);
      const transfEnt = Number(r.transf_entrada_periodo);
      const transfSai = Number(r.transf_saida_periodo);
      const ef = Math.max(0, Number(r.estoque_final));
      return {
        deposito_id: r.deposito_id,
        deposito_nome: r.deposito_nome,
        considera_fechamento: r.considera_fechamento,
        estoque_inicial: ei,
        compras_periodo: compras,
        transf_entrada_periodo: transfEnt,
        transf_saida_periodo: transfSai,
        estoque_final: ef,
        cmv: ei + compras + transfEnt - transfSai - ef
      };
    });

    res.json(depositos);
  } catch (err) {
    console.error('Fechamentos depositos error:', err);
    res.status(500).json({ error: safeErr(err) });
  }
});

router.get('/estoque/cmv', authMiddleware, async (req, res) => {
  try {
    const empresaId = req.query.empresa_id;
    const periodo = req.query.periodo;
    if (!empresaId) return res.status(400).json({ error: 'empresa_id required' });
    const allowedIds = await getUserAllowedEmpresaIds(req.user.email);
    if (!allowedIds.includes(empresaId)) return res.status(403).json({ error: 'Acesso negado' });

    let query = `SELECT periodo, status, estoque_inicial, compras_periodo, estoque_final, cmv, data_fechamento
                 FROM estoque_fechamentos WHERE empresa_id = $1`;
    const params = [empresaId];

    if (periodo) {
      query += ` AND periodo = $2`;
      params.push(periodo);
    }

    query += ` ORDER BY periodo DESC`;
    const { rows } = await pool.query(query, params);
    res.json(rows);
  } catch (err) {
    res.status(500).json({ error: safeErr(err) });
  }
});

export default router;
export { calcularCustoMedioNaData };
