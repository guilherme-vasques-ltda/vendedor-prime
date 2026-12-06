import { v4 as uuidv4 } from 'uuid';
import { pool, insertRecord } from '../utils/db.js';
import { getUserAllowedEmpresaIds } from '../routes/entities.js';
import { calcularCustoMedioNaData } from '../routes/estoque.js';
import { handleCancelledNFe } from '../routes/nfe.js';

async function lancarTransferenciaSimbolica(body) {
  const { notaFiscalId, empresaId, depositoOrigemId, depositoDestinoId, _user } = body;
  if (!notaFiscalId || !empresaId || !depositoOrigemId || !depositoDestinoId)
    throw new Error('notaFiscalId, empresaId, depositoOrigemId e depositoDestinoId são obrigatórios');

  if (depositoOrigemId === depositoDestinoId)
    throw new Error('Depósito de origem e destino devem ser diferentes');

  const allowedIds = await getUserAllowedEmpresaIds(_user.email);
  if (!allowedIds.includes(empresaId)) throw new Error('Acesso negado');

  const client = await pool.connect();
  try {
    await client.query('BEGIN');

    const { rows: existing } = await client.query(
      "SELECT id FROM estoque_movimentacoes WHERE nota_fiscal_id = $1 AND empresa_id = $2 AND tipo = 'transferencia_saida' LIMIT 1",
      [notaFiscalId, empresaId]
    );
    if (existing.length > 0) throw new Error('Transferência simbólica já foi lançada para esta NF-e');

    const { rows: nfRows } = await client.query('SELECT * FROM notas_fiscais WHERE id = $1 AND empresa_id = $2', [notaFiscalId, empresaId]);
    if (!nfRows.length) throw new Error('Nota fiscal não encontrada');
    const nf = nfRows[0];

    const dataEmi = nf.dh_emi instanceof Date ? nf.dh_emi : new Date(nf.dh_emi);
    const dataMov = dataEmi.toLocaleDateString('sv-SE', { timeZone: 'America/Sao_Paulo' });
    const periodoDate = new Date(dataEmi.toLocaleString('en-US', { timeZone: 'America/Sao_Paulo' }));
    const periodo = `${periodoDate.getFullYear()}-${String(periodoDate.getMonth() + 1).padStart(2, '0')}`;

    const { rows: fechRows } = await client.query(
      `SELECT id FROM estoque_fechamentos WHERE empresa_id = $1 AND periodo = $2 AND status = 'fechado'`,
      [empresaId, periodo]
    );
    if (fechRows.length > 0) throw new Error(`Período ${periodo} está fechado. Não é possível lançar transferência.`);

    const { rows: depOrigemRows } = await client.query('SELECT id, nome, tipo, deposito_custo_id FROM estoque_depositos WHERE id = $1 AND empresa_id = $2', [depositoOrigemId, empresaId]);
    if (!depOrigemRows.length) throw new Error('Depósito de origem não encontrado');

    const { rows: depDestinoRows } = await client.query('SELECT id, nome, tipo, deposito_custo_id FROM estoque_depositos WHERE id = $1 AND empresa_id = $2', [depositoDestinoId, empresaId]);
    if (!depDestinoRows.length) throw new Error('Depósito de destino não encontrado');

    const depOrigem = depOrigemRows[0];
    const depDestino = depDestinoRows[0];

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

    const isEnvio = nf.classificacao === 'envio_simbolico';
    const refText = isEnvio ? `Envio Simbólico NF ${nf.nnf || ''}` : `Retorno Simbólico NF ${nf.nnf || ''}`;

    const isFullDestino = depDestino.tipo === 'full_amazon' || depDestino.tipo === 'full_mercadolivre';
    const isFullOrigem = depOrigem.tipo === 'full_amazon' || depOrigem.tipo === 'full_mercadolivre';
    const depositoCustoId = isEnvio
      ? (isFullDestino && depDestino.deposito_custo_id ? depDestino.deposito_custo_id : null)
      : (isFullOrigem && depOrigem.deposito_custo_id ? depOrigem.deposito_custo_id : null);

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

      const qtd = Number(item.q_com_convertida || item.q_com || 0);
      if (qtd <= 0) {
        ignorados++;
        continue;
      }

      const { rows: saldoOrigemRows } = await client.query(
        'SELECT * FROM estoque_saldos WHERE empresa_id = $1 AND produto_id = $2 AND deposito_id = $3',
        [empresaId, produto.id, depositoOrigemId]
      );
      const saldoOrigem = saldoOrigemRows.length > 0 ? saldoOrigemRows[0] : null;
      const qtdOrigem = saldoOrigem ? Number(saldoOrigem.quantidade) : 0;
      const custoMedioOrigem = saldoOrigem ? Number(saldoOrigem.custo_medio) : 0;


      const { rows: saldoDestinoRows } = await client.query(
        'SELECT * FROM estoque_saldos WHERE empresa_id = $1 AND produto_id = $2 AND deposito_id = $3',
        [empresaId, produto.id, depositoDestinoId]
      );
      const saldoDestino = saldoDestinoRows.length > 0 ? saldoDestinoRows[0] : null;
      const qtdDestino = saldoDestino ? Number(saldoDestino.quantidade) : 0;
      const custoMedioDestino = saldoDestino ? Number(saldoDestino.custo_medio) : 0;

      let custoUnit = custoMedioOrigem;
      if (depositoCustoId) {
        const { rows: saldoCustoRows } = await client.query(
          'SELECT custo_medio FROM estoque_saldos WHERE empresa_id = $1 AND produto_id = $2 AND deposito_id = $3',
          [empresaId, produto.id, depositoCustoId]
        );
        if (saldoCustoRows.length > 0 && Number(saldoCustoRows[0].custo_medio) > 0) {
          custoUnit = Number(saldoCustoRows[0].custo_medio);
        }
      }
      const custoTotal = qtd * custoUnit;

      const novaQtdOrigem = qtdOrigem - qtd;
      if (novaQtdOrigem < 0) {
        console.warn(`[ESTOQUE] Transferência simbólica resultará em estoque negativo: produto=${produto.id}, deposito=${depositoOrigemId}, qtd=${novaQtdOrigem}`);
      }
      const novoCustoMedioOrigem = custoMedioOrigem;

      const novoCustoMedioDestino = (qtdDestino + qtd) > 0
        ? ((qtdDestino * custoMedioDestino) + (qtd * custoUnit)) / (qtdDestino + qtd)
        : custoUnit;
      const novaQtdDestino = qtdDestino + qtd;

      const movSaidaId = uuidv4();
      const movEntradaId = uuidv4();

      await client.query(
        `INSERT INTO estoque_movimentacoes (id, empresa_id, produto_id, deposito_id, deposito_destino_id, tipo, quantidade, custo_unitario, custo_total,
         custo_medio_anterior, custo_medio_posterior, quantidade_anterior, quantidade_posterior,
         data_movimento, referencia, usuario_id, nota_fiscal_id)
         VALUES ($1, $2, $3, $4, $5, 'transferencia_saida', $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16)`,
        [movSaidaId, empresaId, produto.id, depositoOrigemId, depositoDestinoId, qtd, custoUnit, custoTotal,
         custoMedioOrigem, novoCustoMedioOrigem, qtdOrigem, novaQtdOrigem,
         dataMov, refText, userId, notaFiscalId]
      );

      await client.query(
        `INSERT INTO estoque_movimentacoes (id, empresa_id, produto_id, deposito_id, deposito_destino_id, tipo, quantidade, custo_unitario, custo_total,
         custo_medio_anterior, custo_medio_posterior, quantidade_anterior, quantidade_posterior,
         data_movimento, referencia, usuario_id, nota_fiscal_id)
         VALUES ($1, $2, $3, $4, $5, 'transferencia_entrada', $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16)`,
        [movEntradaId, empresaId, produto.id, depositoDestinoId, depositoOrigemId, qtd, custoUnit, custoTotal,
         custoMedioDestino, novoCustoMedioDestino, qtdDestino, novaQtdDestino,
         dataMov, refText, userId, notaFiscalId]
      );

      if (saldoOrigem) {
        await client.query(
          `UPDATE estoque_saldos SET quantidade = $1, custo_medio = $2, valor_total = $3, updated_at = NOW() WHERE id = $4`,
          [novaQtdOrigem, novoCustoMedioOrigem, novaQtdOrigem * novoCustoMedioOrigem, saldoOrigem.id]
        );
      }

      if (saldoDestino) {
        await client.query(
          `UPDATE estoque_saldos SET quantidade = $1, custo_medio = $2, valor_total = $3, updated_at = NOW() WHERE id = $4`,
          [novaQtdDestino, novoCustoMedioDestino, novaQtdDestino * novoCustoMedioDestino, saldoDestino.id]
        );
      } else {
        const saldoId = uuidv4();
        await client.query(
          `INSERT INTO estoque_saldos (id, empresa_id, produto_id, deposito_id, quantidade, custo_medio, valor_total)
           VALUES ($1, $2, $3, $4, $5, $6, $7)`,
          [saldoId, empresaId, produto.id, depositoDestinoId, novaQtdDestino, novoCustoMedioDestino, novaQtdDestino * novoCustoMedioDestino]
        );
      }

      lancados++;
    }

    if (lancados === 0) {
      throw new Error('Nenhum item encontrado para transferência. Verifique se os produtos estão vinculados.');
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

async function estornarTransferenciaSimbolica(body) {
  const { notaFiscalId, empresaId, _user } = body;
  if (!notaFiscalId || !empresaId) throw new Error('notaFiscalId e empresaId são obrigatórios');

  const allowedIds = await getUserAllowedEmpresaIds(_user.email);
  if (!allowedIds.includes(empresaId)) throw new Error('Acesso negado');

  const client = await pool.connect();
  try {
    await client.query('BEGIN');

    const { rows: allMovs } = await client.query(
      `SELECT * FROM estoque_movimentacoes WHERE nota_fiscal_id = $1 AND empresa_id = $2 AND tipo IN ('transferencia_saida', 'transferencia_entrada')`,
      [notaFiscalId, empresaId]
    );

    if (!allMovs.length) throw new Error('Nenhuma transferência simbólica encontrada para esta NF-e');

    for (const mov of allMovs) {
      const dataMovDate = new Date(mov.data_movimento);
      const periodo = `${dataMovDate.getFullYear()}-${String(dataMovDate.getMonth() + 1).padStart(2, '0')}`;
      const { rows: fechRows } = await client.query(
        `SELECT id FROM estoque_fechamentos WHERE empresa_id = $1 AND periodo = $2 AND status = 'fechado'`,
        [empresaId, periodo]
      );
      if (fechRows.length > 0) throw new Error(`Período ${periodo} está fechado. Não é possível estornar.`);
    }

    const affectedPairs = new Set();
    for (const mov of allMovs) {
      affectedPairs.add(JSON.stringify({ produtoId: mov.produto_id, depositoId: mov.deposito_id }));
      affectedPairs.add(JSON.stringify({ produtoId: mov.produto_id, depositoId: mov.deposito_destino_id }));
    }

    await client.query(
      `DELETE FROM estoque_movimentacoes WHERE nota_fiscal_id = $1 AND empresa_id = $2 AND tipo IN ('transferencia_saida', 'transferencia_entrada')`,
      [notaFiscalId, empresaId]
    );

    for (const pairStr of affectedPairs) {
      const pair = JSON.parse(pairStr);
      const { produtoId, depositoId } = pair;

      const { rows: quantidadeRows } = await client.query(`
        SELECT 
          COALESCE(SUM(CASE WHEN tipo IN ('entrada', 'entrada_manual', 'ajuste_positivo', 'transferencia_entrada', 'inventario_ajuste_positivo') THEN quantidade ELSE 0 END), 0) 
          - COALESCE(SUM(CASE WHEN tipo IN ('saida', 'saida_nfe', 'venda', 'perda', 'ajuste_negativo', 'transferencia_saida', 'inventario_ajuste_negativo') THEN quantidade ELSE 0 END), 0) as quantidade
        FROM estoque_movimentacoes 
        WHERE empresa_id = $1 AND produto_id = $2 AND deposito_id = $3
      `, [empresaId, produtoId, depositoId]);

      const novaQtd = Number(quantidadeRows[0]?.quantidade || 0);

      const { rows: custoRows } = await client.query(`
        SELECT custo_medio_posterior FROM estoque_movimentacoes 
        WHERE empresa_id = $1 AND produto_id = $2 AND deposito_id = $3
        ORDER BY data_movimento DESC, created_at DESC LIMIT 1
      `, [empresaId, produtoId, depositoId]);

      const novoCustoMedio = Number(custoRows[0]?.custo_medio_posterior || 0);

      const { rows: saldoRows } = await client.query(
        'SELECT id FROM estoque_saldos WHERE empresa_id = $1 AND produto_id = $2 AND deposito_id = $3',
        [empresaId, produtoId, depositoId]
      );

      if (saldoRows.length > 0) {
        const saldoId = saldoRows[0].id;
        if (novaQtd <= 0) {
          await client.query(
            'DELETE FROM estoque_saldos WHERE id = $1',
            [saldoId]
          );
        } else {
          await client.query(
            `UPDATE estoque_saldos SET quantidade = $1, custo_medio = $2, valor_total = $3, updated_at = NOW() WHERE id = $4`,
            [novaQtd, novoCustoMedio, novaQtd * novoCustoMedio, saldoId]
          );
        }
      } else if (novaQtd > 0) {
        const saldoId = uuidv4();
        await client.query(
          `INSERT INTO estoque_saldos (id, empresa_id, produto_id, deposito_id, quantidade, custo_medio, valor_total)
           VALUES ($1, $2, $3, $4, $5, $6, $7)`,
          [saldoId, empresaId, produtoId, depositoId, novaQtd, novoCustoMedio, novaQtd * novoCustoMedio]
        );
      }
    }

    await client.query('COMMIT');
    return { success: true };
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
}

async function excluirCanceladas({ empresa_id }) {
  if (!empresa_id) throw new Error('empresa_id é obrigatório');
  const client = await pool.connect();
  try {
    const { rows: canceladas } = await client.query(
      `SELECT id, chave_acesso FROM notas_fiscais 
       WHERE empresa_id = $1 
       AND (LOWER(tag_status) LIKE '%cancelada%' OR LOWER(tag_status) LIKE '%cancelado%' OR LOWER(classificacao) LIKE '%cancelad%')`,
      [empresa_id]
    );
    if (canceladas.length === 0) {
      return { removidos: 0, estoqueEstornado: 0, lancamentosRemovidos: 0 };
    }
    let removidos = 0;
    let estoqueEstornado = 0;
    let lancamentosRemovidos = 0;
    for (const nf of canceladas) {
      try {
        await client.query('BEGIN');
        if (nf.chave_acesso) {
          const result = await handleCancelledNFe(empresa_id, nf.chave_acesso, client);
          await client.query('COMMIT');
          if (result.found) {
            removidos++;
            estoqueEstornado += result.estoqueEstornado || 0;
            lancamentosRemovidos += result.lancamentosRemovidos || 0;
          }
        } else {
          await client.query('DELETE FROM estoque_movimentacoes WHERE nota_fiscal_id = $1 AND empresa_id = $2', [nf.id, empresa_id]);
          await client.query('DELETE FROM lancamentos WHERE nota_fiscal_id = $1 AND empresa_id = $2', [nf.id, empresa_id]);
          const dupResult = await client.query('SELECT id FROM notas_fiscais_duplicatas WHERE nota_fiscal_id = $1 AND empresa_id = $2', [nf.id, empresa_id]);
          if (dupResult.rows.length > 0) {
            const dupIds = dupResult.rows.map(r => r.id);
            await client.query('DELETE FROM lancamentos WHERE duplicata_id = ANY($1) AND empresa_id = $2', [dupIds, empresa_id]);
          }
          await client.query('UPDATE patrimonio_ativos SET nota_fiscal_id = NULL WHERE nota_fiscal_id = $1 AND empresa_id = $2', [nf.id, empresa_id]);
          await client.query('DELETE FROM notas_fiscais WHERE id = $1', [nf.id]);
          await client.query('COMMIT');
          removidos++;
        }
      } catch (err) {
        await client.query('ROLLBACK');
        console.error(`Erro ao excluir NF-e cancelada ${nf.chave_acesso || nf.id}:`, err.message);
      }
    }
    return { removidos, estoqueEstornado, lancamentosRemovidos };
  } finally {
    client.release();
  }
}

export { lancarTransferenciaSimbolica, estornarTransferenciaSimbolica, excluirCanceladas };
