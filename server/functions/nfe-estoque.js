import { v4 as uuidv4 } from 'uuid';
import { pool } from '../utils/db.js';
import { TIPOS_ENTRADA_ESTOQUE } from '../utils/constants.js';
import { getUserAllowedEmpresaIds } from '../routes/entities.js';
import { calcularCustoMedioNaData } from '../routes/estoque.js';
import { calcularCustosItemNFe } from './helpers.js';

async function lancarEstoqueSaidaNFe(body) {
  const { notaFiscalId, empresaId, depositoId, _user } = body;
  if (!notaFiscalId || !empresaId || !depositoId) throw new Error('notaFiscalId, empresaId e depositoId são obrigatórios');

  const allowedIds = await getUserAllowedEmpresaIds(_user.email);
  if (!allowedIds.includes(empresaId)) throw new Error('Acesso negado');

  const client = await pool.connect();
  try {
    await client.query('BEGIN');

    const { rows: existing } = await client.query(
      "SELECT id FROM estoque_movimentacoes WHERE nota_fiscal_id = $1 AND empresa_id = $2 AND tipo = 'saida_nfe' LIMIT 1",
      [notaFiscalId, empresaId]
    );
    if (existing.length > 0) throw new Error('Estoque de saída já foi lançado para esta NF-e');

    const { rows: nfRows } = await client.query('SELECT * FROM notas_fiscais WHERE id = $1 AND empresa_id = $2', [notaFiscalId, empresaId]);
    if (!nfRows.length) throw new Error('Nota fiscal não encontrada');
    const nf = nfRows[0];

    if (nf.serie === '1' && !nf.canal_venda && nf.classificacao !== 'devolucao_compra') {
      throw new Error('Esta NF-e de série 1 está pendente de atribuição de canal de venda. Acesse "Canal de Vendas" para atribuir o canal antes de lançar a saída de estoque.');
    }

    const dataEmi = nf.dh_emi instanceof Date ? nf.dh_emi : new Date(nf.dh_emi);
    const periodoDateA = new Date(dataEmi.toLocaleString('en-US', { timeZone: 'America/Sao_Paulo' }));
    const periodo = `${periodoDateA.getFullYear()}-${String(periodoDateA.getMonth() + 1).padStart(2, '0')}`;

    const { rows: fechRows } = await client.query(
      `SELECT id FROM estoque_fechamentos WHERE empresa_id = $1 AND periodo = $2 AND status = 'fechado'`,
      [empresaId, periodo]
    );
    if (fechRows.length > 0) throw new Error(`Período ${periodo} está fechado. Não é possível lançar saída.`);

    const { rows: depRows } = await client.query('SELECT id FROM estoque_depositos WHERE id = $1 AND empresa_id = $2', [depositoId, empresaId]);
    if (!depRows.length) throw new Error('Depósito não encontrado');

    const { rows: items } = await client.query(
      'SELECT * FROM notas_fiscais_itens WHERE nota_fiscal_id = $1 ORDER BY n_item',
      [notaFiscalId]
    );
    if (!items.length) throw new Error('Nenhum item encontrado na NF-e');

    const { rows: [serieRow] } = await client.query(
      'SELECT id FROM nf_series WHERE empresa_id = $1 AND serie = $2',
      [empresaId, nf.serie || '']
    );
    const serieId = serieRow?.id;
    if (!serieId) throw new Error('Série da NF-e não encontrada no cadastro de séries. Configure o DE-PARA primeiro.');

    const cProds = [...new Set(items.filter(i => i.c_prod).map(i => i.c_prod))];
    const produtosByCanal = {};
    if (cProds.length > 0) {
      const { rows } = await client.query(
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
      const { rows: compRows } = await client.query(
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

    const userId = _user.id || _user.email;
    let lancados = 0;
    let ignorados = 0;

    for (const item of items) {
      const cProdKey = (item.c_prod || '').toUpperCase().trim();
      const produto = produtosByCanal[cProdKey];
      if (!produto) { ignorados++; continue; }

      const qtd = Number(item.q_com) || 0;
      if (qtd <= 0) { ignorados++; continue; }

      const dataAlvo = dataEmi.toLocaleDateString('sv-SE', { timeZone: 'America/Sao_Paulo' });

      if (produto.tipo === 'KIT') {
        const componentes = kitComponentes[produto.id] || [];
        if (componentes.length === 0) { ignorados++; continue; }

        for (const comp of componentes) {
          const compQtd = qtd * comp.quantidade;

          const { rows: saldoRows } = await client.query(
            'SELECT * FROM estoque_saldos WHERE empresa_id = $1 AND produto_id = $2 AND deposito_id = $3',
            [empresaId, comp.produto_id, depositoId]
          );
          const saldo = saldoRows.length > 0 ? saldoRows[0] : null;
          const qtdAnterior = saldo ? Number(saldo.quantidade) : 0;


          const historico = await calcularCustoMedioNaData(client, empresaId, comp.produto_id, depositoId, dataAlvo);
          const custoUnit = Number(historico?.custoMedio) || 0;
          const custoTotal = compQtd * custoUnit;
          const novaQtd = qtdAnterior - compQtd;
          const custoMedioAtual = saldo ? Number(saldo.custo_medio) : 0;
          const novoValorTotal = novaQtd * custoMedioAtual;

          const movId = uuidv4();
          await client.query(
            `INSERT INTO estoque_movimentacoes (id, empresa_id, produto_id, deposito_id, tipo, quantidade, custo_unitario, custo_total,
             custo_medio_anterior, custo_medio_posterior, quantidade_anterior, quantidade_posterior,
             data_movimento, nota_fiscal_id, nota_fiscal_item_id, referencia, usuario_id)
             VALUES ($1, $2, $3, $4, 'saida_nfe', $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16)`,
            [movId, empresaId, comp.produto_id, depositoId, compQtd, custoUnit, custoTotal,
             custoUnit, custoMedioAtual, qtdAnterior, novaQtd,
             dataAlvo, notaFiscalId, item.id,
             `Saída NF-e ${nf.nnf} - KIT "${produto.nome}" (${comp.sku} x${comp.quantidade})`, userId]
          );

          if (saldo) {
            await client.query(
              'UPDATE estoque_saldos SET quantidade = $1, custo_medio = $2, valor_total = $3, updated_at = NOW() WHERE id = $4',
              [novaQtd, custoMedioAtual, novoValorTotal, saldo.id]
            );
          }
        }
        lancados++;
      } else {
        const { rows: saldoRows } = await client.query(
          'SELECT * FROM estoque_saldos WHERE empresa_id = $1 AND produto_id = $2 AND deposito_id = $3',
          [empresaId, produto.id, depositoId]
        );
        const saldo = saldoRows.length > 0 ? saldoRows[0] : null;
        const qtdAnterior = saldo ? Number(saldo.quantidade) : 0;


        const historico = await calcularCustoMedioNaData(client, empresaId, produto.id, depositoId, dataAlvo);
        const custoUnit = Number(historico?.custoMedio) || 0;
        const custoTotal = qtd * custoUnit;
        const novaQtd = qtdAnterior - qtd;
        const custoMedioAtual = saldo ? Number(saldo.custo_medio) : 0;
        const novoValorTotal = novaQtd * custoMedioAtual;

        const movId = uuidv4();
        await client.query(
          `INSERT INTO estoque_movimentacoes (id, empresa_id, produto_id, deposito_id, tipo, quantidade, custo_unitario, custo_total,
           custo_medio_anterior, custo_medio_posterior, quantidade_anterior, quantidade_posterior,
           data_movimento, nota_fiscal_id, nota_fiscal_item_id, referencia, usuario_id)
           VALUES ($1, $2, $3, $4, 'saida_nfe', $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16)`,
          [movId, empresaId, produto.id, depositoId, qtd, custoUnit, custoTotal,
           custoUnit, custoMedioAtual, qtdAnterior, novaQtd,
           dataAlvo, notaFiscalId, item.id,
           `Saída NF-e ${nf.nnf} - ${item.x_prod}`, userId]
        );

        if (saldo) {
          await client.query(
            'UPDATE estoque_saldos SET quantidade = $1, custo_medio = $2, valor_total = $3, updated_at = NOW() WHERE id = $4',
            [novaQtd, custoMedioAtual, novoValorTotal, saldo.id]
          );
        }
        lancados++;
      }
    }

    await client.query('COMMIT');
    return { success: true, lancados, ignorados };
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
}

async function lancarEstoqueDevolucaoNFe(body) {
  const { notaFiscalId, empresaId, _user } = body;
  if (!notaFiscalId || !empresaId) throw new Error('notaFiscalId e empresaId são obrigatórios');

  const allowedIds = await getUserAllowedEmpresaIds(_user.email);
  if (!allowedIds.includes(empresaId)) throw new Error('Acesso negado');

  const client = await pool.connect();
  try {
    await client.query('BEGIN');

    const { rows: devDepRows } = await client.query(
      'SELECT id FROM estoque_depositos WHERE empresa_id = $1 AND is_padrao_devolucao = true AND ativo = true LIMIT 1',
      [empresaId]
    );
    if (!devDepRows.length) throw new Error('Nenhum depósito marcado como "Padrão para Devoluções". Configure um depósito com essa opção.');
    const depositoDevolucaoId = devDepRows[0].id;

    const { rows: principalDepRows } = await client.query(
      'SELECT id FROM estoque_depositos WHERE empresa_id = $1 AND is_principal = true AND ativo = true LIMIT 1',
      [empresaId]
    );
    if (!principalDepRows.length) throw new Error('Nenhum depósito marcado como "Principal". Configure um depósito como principal para referência de custo.');
    const depositoPrincipalId = principalDepRows[0].id;

    const { rows: existing } = await client.query(
      "SELECT id FROM estoque_movimentacoes WHERE nota_fiscal_id = $1 AND empresa_id = $2 AND tipo = 'entrada_devolucao' LIMIT 1",
      [notaFiscalId, empresaId]
    );
    if (existing.length > 0) throw new Error('Estoque de devolução já foi lançado para esta NF-e');

    const { rows: nfRows } = await client.query('SELECT * FROM notas_fiscais WHERE id = $1 AND empresa_id = $2', [notaFiscalId, empresaId]);
    if (!nfRows.length) throw new Error('Nota fiscal não encontrada');
    const nf = nfRows[0];

    const dataEmi = nf.dh_emi instanceof Date ? nf.dh_emi : new Date(nf.dh_emi);
    const periodoDateA = new Date(dataEmi.toLocaleString('en-US', { timeZone: 'America/Sao_Paulo' }));
    const periodo = `${periodoDateA.getFullYear()}-${String(periodoDateA.getMonth() + 1).padStart(2, '0')}`;
    const { rows: fechRows } = await client.query(
      `SELECT id FROM estoque_fechamentos WHERE empresa_id = $1 AND periodo = $2 AND status = 'fechado'`,
      [empresaId, periodo]
    );
    if (fechRows.length > 0) throw new Error(`Período ${periodo} está fechado.`);

    const { rows: items } = await client.query(
      'SELECT * FROM notas_fiscais_itens WHERE nota_fiscal_id = $1 ORDER BY n_item',
      [notaFiscalId]
    );
    if (!items.length) throw new Error('Nenhum item encontrado na NF-e');

    const { rows: [serieRow] } = await client.query(
      'SELECT id FROM nf_series WHERE empresa_id = $1 AND serie = $2',
      [empresaId, nf.serie || '']
    );
    const serieId = serieRow?.id;
    if (!serieId) throw new Error('Série da NF-e não encontrada no cadastro de séries.');

    const cProds = [...new Set(items.filter(i => i.c_prod).map(i => i.c_prod))];
    const produtosByCanal = {};
    if (cProds.length > 0) {
      const { rows } = await client.query(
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
      const { rows: compRows } = await client.query(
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

    const userId = _user.id || _user.email;
    const dataMovimento = dataEmi.toLocaleDateString('sv-SE', { timeZone: 'America/Sao_Paulo' });
    let lancados = 0;
    let ignorados = 0;

    for (const item of items) {
      const cProdKey = (item.c_prod || '').toUpperCase().trim();
      const produto = produtosByCanal[cProdKey];
      if (!produto) { ignorados++; continue; }

      const qtd = Number(item.q_com) || 0;
      if (qtd <= 0) { ignorados++; continue; }

      if (produto.tipo === 'KIT') {
        const componentes = kitComponentes[produto.id] || [];
        if (componentes.length === 0) { ignorados++; continue; }

        for (const comp of componentes) {
          const compQtd = qtd * comp.quantidade;

          const { rows: principalSaldoRows } = await client.query(
            'SELECT custo_medio FROM estoque_saldos WHERE empresa_id = $1 AND produto_id = $2 AND deposito_id = $3',
            [empresaId, comp.produto_id, depositoPrincipalId]
          );
          const custoUnit = principalSaldoRows.length > 0 ? Number(principalSaldoRows[0].custo_medio) : 0;
          const custoTotal = compQtd * custoUnit;

          const { rows: saldoRows } = await client.query(
            'SELECT * FROM estoque_saldos WHERE empresa_id = $1 AND produto_id = $2 AND deposito_id = $3',
            [empresaId, comp.produto_id, depositoDevolucaoId]
          );
          const saldo = saldoRows.length > 0 ? saldoRows[0] : null;
          const qtdAnterior = saldo ? Number(saldo.quantidade) : 0;
          const custoMedioAnterior = saldo ? Number(saldo.custo_medio) : 0;

          const novaQtd = qtdAnterior + compQtd;
          const novoCustoMedio = novaQtd > 0
            ? ((qtdAnterior * custoMedioAnterior) + (compQtd * custoUnit)) / novaQtd
            : custoUnit;
          const novoValorTotal = novaQtd * novoCustoMedio;

          const movId = uuidv4();
          await client.query(
            `INSERT INTO estoque_movimentacoes (id, empresa_id, produto_id, deposito_id, tipo, quantidade, custo_unitario, custo_total,
             custo_medio_anterior, custo_medio_posterior, quantidade_anterior, quantidade_posterior,
             data_movimento, nota_fiscal_id, nota_fiscal_item_id, referencia, usuario_id)
             VALUES ($1, $2, $3, $4, 'entrada_devolucao', $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16)`,
            [movId, empresaId, comp.produto_id, depositoDevolucaoId, compQtd, custoUnit, custoTotal,
             custoMedioAnterior, novoCustoMedio, qtdAnterior, novaQtd,
             dataMovimento, notaFiscalId, item.id,
             `Devolução NF-e ${nf.nnf} - KIT "${produto.nome}" (${comp.sku} x${comp.quantidade})`, userId]
          );

          if (saldo) {
            await client.query(
              'UPDATE estoque_saldos SET quantidade = $1, custo_medio = $2, valor_total = $3, updated_at = NOW() WHERE id = $4',
              [novaQtd, novoCustoMedio, novoValorTotal, saldo.id]
            );
          } else {
            const saldoId = uuidv4();
            await client.query(
              `INSERT INTO estoque_saldos (id, empresa_id, produto_id, deposito_id, quantidade, custo_medio, valor_total)
               VALUES ($1, $2, $3, $4, $5, $6, $7)`,
              [saldoId, empresaId, comp.produto_id, depositoDevolucaoId, novaQtd, novoCustoMedio, novoValorTotal]
            );
          }
        }
        lancados++;
      } else {
        const { rows: principalSaldoRows } = await client.query(
          'SELECT custo_medio FROM estoque_saldos WHERE empresa_id = $1 AND produto_id = $2 AND deposito_id = $3',
          [empresaId, produto.id, depositoPrincipalId]
        );
        const custoUnit = principalSaldoRows.length > 0 ? Number(principalSaldoRows[0].custo_medio) : 0;
        const custoTotal = qtd * custoUnit;

        const { rows: saldoRows } = await client.query(
          'SELECT * FROM estoque_saldos WHERE empresa_id = $1 AND produto_id = $2 AND deposito_id = $3',
          [empresaId, produto.id, depositoDevolucaoId]
        );
        const saldo = saldoRows.length > 0 ? saldoRows[0] : null;
        const qtdAnterior = saldo ? Number(saldo.quantidade) : 0;
        const custoMedioAnterior = saldo ? Number(saldo.custo_medio) : 0;

        const novaQtd = qtdAnterior + qtd;
        const novoCustoMedio = novaQtd > 0
          ? ((qtdAnterior * custoMedioAnterior) + (qtd * custoUnit)) / novaQtd
          : custoUnit;
        const novoValorTotal = novaQtd * novoCustoMedio;

        const movId = uuidv4();
        await client.query(
          `INSERT INTO estoque_movimentacoes (id, empresa_id, produto_id, deposito_id, tipo, quantidade, custo_unitario, custo_total,
           custo_medio_anterior, custo_medio_posterior, quantidade_anterior, quantidade_posterior,
           data_movimento, nota_fiscal_id, nota_fiscal_item_id, referencia, usuario_id)
           VALUES ($1, $2, $3, $4, 'entrada_devolucao', $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16)`,
          [movId, empresaId, produto.id, depositoDevolucaoId, qtd, custoUnit, custoTotal,
           custoMedioAnterior, novoCustoMedio, qtdAnterior, novaQtd,
           dataMovimento, notaFiscalId, item.id,
           `Devolução NF-e ${nf.nnf} - ${item.x_prod}`, userId]
        );

        if (saldo) {
          await client.query(
            'UPDATE estoque_saldos SET quantidade = $1, custo_medio = $2, valor_total = $3, updated_at = NOW() WHERE id = $4',
            [novaQtd, novoCustoMedio, novoValorTotal, saldo.id]
          );
        } else {
          const saldoId = uuidv4();
          await client.query(
            `INSERT INTO estoque_saldos (id, empresa_id, produto_id, deposito_id, quantidade, custo_medio, valor_total)
             VALUES ($1, $2, $3, $4, $5, $6, $7)`,
            [saldoId, empresaId, produto.id, depositoDevolucaoId, novaQtd, novoCustoMedio, novoValorTotal]
          );
        }
        lancados++;
      }
    }

    const destDoc = (nf.dest_cnpj || nf.dest_cpf || '').replace(/\D/g, '');
    let contatoId = null;
    if (destDoc) {
      const { rows: contatoRows } = await client.query(
        `SELECT id FROM contatos WHERE empresa_id = $1 AND REPLACE(REPLACE(REPLACE(cpf_cnpj, '.', ''), '-', ''), '/', '') = $2 LIMIT 1`,
        [empresaId, destDoc]
      );
      if (contatoRows.length > 0) contatoId = contatoRows[0].id;
    }

    const dataCompetencia = dataMovimento;
    const valorNf = Number(nf.total_vnf || 0);
    if (valorNf > 0) {
      const lancId = uuidv4();
      await client.query(
        `INSERT INTO lancamentos (id, empresa_id, descricao, valor, tipo, status, data_vencimento, data_competencia, contato_id, is_contabil, tags)
         VALUES ($1, $2, $3, $4, 'saida', 'pendente', $5, $6, $7, true, $8)`,
        [lancId, empresaId, `Devolução de Venda - NF ${nf.nnf || ''} - ${nf.dest_x_nome || 'Cliente'}`,
         valorNf, dataCompetencia, dataCompetencia, contatoId,
         [`devolucao_venda`, `nfe_devolucao_id:${notaFiscalId}`]]
      );
    }

    await client.query('COMMIT');
    return { success: true, lancados, ignorados };
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
}

async function lancarEstoqueNFe(body) {
  const { notaFiscalId, empresaId, depositoId, _user } = body;
  if (!notaFiscalId || !empresaId || !depositoId) throw new Error('notaFiscalId, empresaId e depositoId são obrigatórios');

  const allowedIds = await getUserAllowedEmpresaIds(_user.email);
  if (!allowedIds.includes(empresaId)) throw new Error('Acesso negado');

  const client = await pool.connect();
  try {
    await client.query('BEGIN');

    const { rows: existing } = await client.query(
      'SELECT id FROM estoque_movimentacoes WHERE nota_fiscal_id = $1 AND empresa_id = $2 AND tipo = $3 LIMIT 1',
      [notaFiscalId, empresaId, 'entrada']
    );
    if (existing.length > 0) throw new Error('Estoque já foi lançado para esta NF-e');

    const { rows: nfRows } = await client.query('SELECT * FROM notas_fiscais WHERE id = $1 AND empresa_id = $2', [notaFiscalId, empresaId]);
    if (!nfRows.length) throw new Error('Nota fiscal não encontrada');
    const nf = nfRows[0];

    const dataEmi = nf.dh_emi instanceof Date ? nf.dh_emi : new Date(nf.dh_emi);
    const periodoDateA = new Date(dataEmi.toLocaleString('en-US', { timeZone: 'America/Sao_Paulo' }));
    const periodo = `${periodoDateA.getFullYear()}-${String(periodoDateA.getMonth() + 1).padStart(2, '0')}`;

    const { rows: fechRows } = await client.query(
      `SELECT id FROM estoque_fechamentos WHERE empresa_id = $1 AND periodo = $2 AND status = 'fechado'`,
      [empresaId, periodo]
    );
    if (fechRows.length > 0) throw new Error(`Período ${periodo} está fechado. Não é possível lançar estoque.`);

    const { rows: depRows } = await client.query('SELECT id FROM estoque_depositos WHERE id = $1 AND empresa_id = $2', [depositoId, empresaId]);
    if (!depRows.length) throw new Error('Depósito não encontrado');

    const { rows: items } = await client.query(
      'SELECT * FROM notas_fiscais_itens WHERE nota_fiscal_id = $1 ORDER BY n_item',
      [notaFiscalId]
    );

    if (!items.length) throw new Error('Nenhum item encontrado na NF-e');

    const emitDoc = (nf.emit_cnpj || '').replace(/\D/g, '');
    const userId = _user.id || _user.email;

    const skusVinculados = [...new Set(items.filter(i => i.sku_vinculado).map(i => i.sku_vinculado))];
    const cProds = [...new Set(items.filter(i => i.c_prod).map(i => i.c_prod))];

    const produtosBySku = {};
    if (skusVinculados.length > 0) {
      const { rows } = await client.query(
        'SELECT id, nome, sku FROM produtos WHERE empresa_id = $1 AND sku = ANY($2)',
        [empresaId, skusVinculados]
      );
      rows.forEach(p => { produtosBySku[p.sku] = p; });
    }

    const produtosByCProd = {};
    if (cProds.length > 0 && emitDoc) {
      const { rows } = await client.query(
        `SELECT ifr.supplier_item_code, ifr.product_id as id, p.nome, p.sku FROM item_fornecedor ifr
         JOIN fornecedores f ON f.id = ifr.supplier_id
         JOIN produtos p ON p.id = ifr.product_id
         WHERE f.empresa_id = $1 AND f.cnpj_digits = $2 AND ifr.supplier_item_code = ANY($3) AND ifr.product_id IS NOT NULL`,
        [empresaId, emitDoc, cProds]
      );
      rows.forEach(r => { produtosByCProd[r.supplier_item_code] = { id: r.id, nome: r.nome, sku: r.sku }; });
    }

    let lancados = 0;
    let ignorados = 0;

    for (const item of items) {
      let produto = null;
      if (item.sku_vinculado && produtosBySku[item.sku_vinculado]) {
        produto = produtosBySku[item.sku_vinculado];
      } else if (item.c_prod && produtosByCProd[item.c_prod]) {
        produto = produtosByCProd[item.c_prod];
      }

      if (!produto) {
        ignorados++;
        continue;
      }

      const custos = calcularCustosItemNFe(item, nf);

      if (custos.quantidade <= 0) {
        ignorados++;
        continue;
      }

      const custoTotalItem = custos.vProd + custos.vIpi + custos.vIcmsSt + custos.freteRateado + custos.seguroRateado + custos.itemVOutro - custos.descontoRateado;
      const custoUnitario = custoTotalItem / custos.quantidade;

      const { rows: saldoRows } = await client.query(
        'SELECT * FROM estoque_saldos WHERE empresa_id = $1 AND produto_id = $2 AND deposito_id = $3',
        [empresaId, produto.id, depositoId]
      );

      const saldoAtual = saldoRows.length > 0 ? saldoRows[0] : null;
      const qtdAnterior = saldoAtual ? Number(saldoAtual.quantidade) : 0;
      const custoMedioAnterior = saldoAtual ? Number(saldoAtual.custo_medio) : 0;

      const novaCustoMedio = qtdAnterior + custos.quantidade > 0
        ? ((qtdAnterior * custoMedioAnterior) + (custos.quantidade * custoUnitario)) / (qtdAnterior + custos.quantidade)
        : custoUnitario;
      const novaQtd = qtdAnterior + custos.quantidade;
      const novoValorTotal = novaQtd * novaCustoMedio;

      const movId = uuidv4();
      const dataMovimento = (() => {
        const d = nf.dh_emi instanceof Date ? nf.dh_emi : (nf.dh_emi ? new Date(nf.dh_emi) : new Date());
        const parts = d.toLocaleDateString('sv-SE', { timeZone: 'America/Sao_Paulo' });
        return parts;
      })();

      await client.query(
        `INSERT INTO estoque_movimentacoes (id, empresa_id, produto_id, deposito_id, tipo, quantidade, custo_unitario, custo_total,
         custo_medio_anterior, custo_medio_posterior, quantidade_anterior, quantidade_posterior,
         data_movimento, nota_fiscal_id, nota_fiscal_item_id, referencia,
         valor_produto, valor_ipi, valor_icms_st, valor_frete_rateado, valor_seguro_rateado, valor_desconto_rateado, valor_outros_rateado,
         fator_conversao, quantidade_original, unidade_original, usuario_id)
         VALUES ($1, $2, $3, $4, 'entrada', $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16, $17, $18, $19, $20, $21, $22, $23, $24, $25, $26)`,
        [movId, empresaId, produto.id, depositoId, custos.quantidade, custoUnitario, custoTotalItem,
         custoMedioAnterior, novaCustoMedio, qtdAnterior, novaQtd,
         dataMovimento, notaFiscalId, item.id, `NF ${nf.nnf || ''} - ${nf.emit_x_nome || ''}`,
         custos.vProd, custos.vIpi, custos.vIcmsSt, custos.freteRateado, custos.seguroRateado, custos.descontoRateado, custos.itemVOutro,
         custos.fatorConversao, custos.quantidadeOriginal, custos.unidadeOriginal, userId]
      );

      if (saldoAtual) {
        await client.query(
          `UPDATE estoque_saldos SET quantidade = $1, custo_medio = $2, valor_total = $3, updated_at = NOW() WHERE id = $4`,
          [novaQtd, novaCustoMedio, novoValorTotal, saldoAtual.id]
        );
      } else {
        const saldoId = uuidv4();
        await client.query(
          `INSERT INTO estoque_saldos (id, empresa_id, produto_id, deposito_id, quantidade, custo_medio, valor_total)
           VALUES ($1, $2, $3, $4, $5, $6, $7)`,
          [saldoId, empresaId, produto.id, depositoId, novaQtd, novaCustoMedio, novoValorTotal]
        );
      }

      lancados++;
    }

    await client.query('COMMIT');
    return { success: true, lancados, ignorados };
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
}

async function estornarEstoqueNFe(body) {
  const { notaFiscalId, empresaId, _user } = body;
  if (!notaFiscalId || !empresaId) throw new Error('notaFiscalId e empresaId são obrigatórios');

  const allowedIds = await getUserAllowedEmpresaIds(_user.email);
  if (!allowedIds.includes(empresaId)) throw new Error('Acesso negado');

  const client = await pool.connect();
  try {
    await client.query('BEGIN');

    const { rows: movs } = await client.query(
      `SELECT * FROM estoque_movimentacoes WHERE nota_fiscal_id = $1 AND empresa_id = $2 AND tipo = 'entrada'`,
      [notaFiscalId, empresaId]
    );

    if (!movs.length) throw new Error('Nenhuma movimentação de estoque encontrada para esta NF-e');

    for (const mov of movs) {
      const dataMovDate = new Date(mov.data_movimento);
      const periodo = `${dataMovDate.getFullYear()}-${String(dataMovDate.getMonth() + 1).padStart(2, '0')}`;
      const { rows: fechRows } = await client.query(
        `SELECT id FROM estoque_fechamentos WHERE empresa_id = $1 AND periodo = $2 AND status = 'fechado'`,
        [empresaId, periodo]
      );
      if (fechRows.length > 0) throw new Error(`Período ${periodo} está fechado. Não é possível estornar.`);

      const { rows: saldoRows } = await client.query(
        'SELECT * FROM estoque_saldos WHERE empresa_id = $1 AND produto_id = $2 AND deposito_id = $3',
        [empresaId, mov.produto_id, mov.deposito_id]
      );

      if (saldoRows.length > 0) {
        const saldo = saldoRows[0];
        const novaQtd = Math.max(0, Number(saldo.quantidade) - Number(mov.quantidade));
        let novoCustoMedio = 0;
        if (novaQtd > 0) {
          const valorTotalAtual = Number(saldo.quantidade) * Number(saldo.custo_medio);
          const valorRemovido = Number(mov.quantidade) * Number(mov.custo_unitario);
          novoCustoMedio = (valorTotalAtual - valorRemovido) / novaQtd;
          if (novoCustoMedio < 0) novoCustoMedio = 0;
        }
        await client.query(
          `UPDATE estoque_saldos SET quantidade = $1, custo_medio = $2, valor_total = $3, updated_at = NOW() WHERE id = $4`,
          [novaQtd, novoCustoMedio, novaQtd * novoCustoMedio, saldo.id]
        );
      }
    }

    await client.query(
      `DELETE FROM estoque_movimentacoes WHERE nota_fiscal_id = $1 AND empresa_id = $2 AND tipo = 'entrada'`,
      [notaFiscalId, empresaId]
    );

    await client.query('COMMIT');
    return { success: true };
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
}

async function estornarEstoqueSaidaNFe(body) {
  const { notaFiscalId, empresaId, _user } = body;
  if (!notaFiscalId || !empresaId) throw new Error('notaFiscalId e empresaId são obrigatórios');

  const allowedIds = await getUserAllowedEmpresaIds(_user.email);
  if (!allowedIds.includes(empresaId)) throw new Error('Acesso negado');

  const client = await pool.connect();
  try {
    await client.query('BEGIN');

    const { rows: movs } = await client.query(
      "SELECT * FROM estoque_movimentacoes WHERE nota_fiscal_id = $1 AND empresa_id = $2 AND tipo = 'saida_nfe'",
      [notaFiscalId, empresaId]
    );
    if (!movs.length) throw new Error('Nenhuma movimentação de saída encontrada para esta NF-e');

    for (const mov of movs) {
      const dataMovDate = new Date(mov.data_movimento);
      const periodo = `${dataMovDate.getFullYear()}-${String(dataMovDate.getMonth() + 1).padStart(2, '0')}`;
      const { rows: fechRows } = await client.query(
        `SELECT id FROM estoque_fechamentos WHERE empresa_id = $1 AND periodo = $2 AND status = 'fechado'`,
        [empresaId, periodo]
      );
      if (fechRows.length > 0) throw new Error(`Período ${periodo} está fechado. Não é possível estornar.`);

      const { rows: saldoRows } = await client.query(
        'SELECT * FROM estoque_saldos WHERE empresa_id = $1 AND produto_id = $2 AND deposito_id = $3',
        [empresaId, mov.produto_id, mov.deposito_id]
      );

      if (saldoRows.length > 0) {
        const saldo = saldoRows[0];
        const novaQtd = Number(saldo.quantidade) + Number(mov.quantidade);
        const novoCustoMedio = Number(mov.custo_medio_anterior) || Number(saldo.custo_medio);
        await client.query(
          'UPDATE estoque_saldos SET quantidade = $1, custo_medio = $2, valor_total = $3, updated_at = NOW() WHERE id = $4',
          [novaQtd, novoCustoMedio, novaQtd * novoCustoMedio, saldo.id]
        );
      } else {
        const saldoId = uuidv4();
        const qtd = Number(mov.quantidade);
        const custoMedio = Number(mov.custo_medio_anterior) || Number(mov.custo_unitario);
        await client.query(
          'INSERT INTO estoque_saldos (id, empresa_id, produto_id, deposito_id, quantidade, custo_medio, valor_total) VALUES ($1, $2, $3, $4, $5, $6, $7)',
          [saldoId, empresaId, mov.produto_id, mov.deposito_id, qtd, custoMedio, qtd * custoMedio]
        );
      }
    }

    await client.query(
      "DELETE FROM estoque_movimentacoes WHERE nota_fiscal_id = $1 AND empresa_id = $2 AND tipo = 'saida_nfe'",
      [notaFiscalId, empresaId]
    );

    await client.query('COMMIT');
    return { success: true, estornados: movs.length };
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
}

async function estornarEstoqueDevolucaoNFe(body) {
  const { notaFiscalId, empresaId, _user } = body;
  if (!notaFiscalId || !empresaId) throw new Error('notaFiscalId e empresaId são obrigatórios');

  const allowedIds = await getUserAllowedEmpresaIds(_user.email);
  if (!allowedIds.includes(empresaId)) throw new Error('Acesso negado');

  const client = await pool.connect();
  try {
    await client.query('BEGIN');

    const { rows: movs } = await client.query(
      "SELECT * FROM estoque_movimentacoes WHERE nota_fiscal_id = $1 AND empresa_id = $2 AND tipo = 'entrada_devolucao'",
      [notaFiscalId, empresaId]
    );
    if (!movs.length) throw new Error('Nenhuma movimentação de devolução encontrada para esta NF-e');

    for (const mov of movs) {
      const dataMovDate = new Date(mov.data_movimento);
      const periodo = `${dataMovDate.getFullYear()}-${String(dataMovDate.getMonth() + 1).padStart(2, '0')}`;
      const { rows: fechRows } = await client.query(
        `SELECT id FROM estoque_fechamentos WHERE empresa_id = $1 AND periodo = $2 AND status = 'fechado'`,
        [empresaId, periodo]
      );
      if (fechRows.length > 0) throw new Error(`Período ${periodo} está fechado. Não é possível estornar.`);

      const { rows: saldoRows } = await client.query(
        'SELECT * FROM estoque_saldos WHERE empresa_id = $1 AND produto_id = $2 AND deposito_id = $3',
        [empresaId, mov.produto_id, mov.deposito_id]
      );

      if (saldoRows.length > 0) {
        const saldo = saldoRows[0];
        const novaQtd = Number(saldo.quantidade) - Number(mov.quantidade);
        const novoCustoMedio = Number(mov.custo_medio_anterior) || Number(saldo.custo_medio);
        await client.query(
          'UPDATE estoque_saldos SET quantidade = $1, custo_medio = $2, valor_total = $3, updated_at = NOW() WHERE id = $4',
          [novaQtd, novoCustoMedio, novaQtd * novoCustoMedio, saldo.id]
        );
      }
    }

    await client.query(
      "DELETE FROM estoque_movimentacoes WHERE nota_fiscal_id = $1 AND empresa_id = $2 AND tipo = 'entrada_devolucao'",
      [notaFiscalId, empresaId]
    );

    await client.query(
      `DELETE FROM lancamentos WHERE empresa_id = $1 AND tags @> ARRAY[$2]::text[] AND tags @> ARRAY['devolucao_venda']::text[]`,
      [empresaId, `nfe_devolucao_id:${notaFiscalId}`]
    );

    await client.query('COMMIT');
    return { success: true, estornados: movs.length };
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
}

export { lancarEstoqueNFe, lancarEstoqueSaidaNFe, lancarEstoqueDevolucaoNFe, estornarEstoqueNFe, estornarEstoqueSaidaNFe, estornarEstoqueDevolucaoNFe };
