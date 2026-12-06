import { v4 as uuidv4 } from 'uuid';
import { pool, insertRecord } from '../utils/db.js';
import { TIPOS_ENTRADA_ESTOQUE, TIPOS_SAIDA_ESTOQUE, TIPOS_COMPRAS_ESTOQUE } from '../utils/constants.js';
import { getUserAllowedEmpresaIds } from '../routes/entities.js';
import { calcularCustoMedioNaData } from '../routes/estoque.js';

async function manageEstoqueMovimento(body) {
  const { action, empresaId, depositoId, produtoId, quantidade, custoUnitario, tipo, dataMovimento, referencia, _user } = body;
  if (!empresaId || !depositoId || !produtoId || !quantidade) throw new Error('empresaId, depositoId, produtoId e quantidade são obrigatórios');
  
  const allowedIds = await getUserAllowedEmpresaIds(_user.email);
  if (!allowedIds.includes(empresaId)) throw new Error('Acesso negado');

  const qtd = Number(quantidade);
  if (qtd <= 0) throw new Error('Quantidade deve ser maior que zero');

  const client = await pool.connect();
  try {
    await client.query('BEGIN');

    const { rows: depRows } = await client.query('SELECT id FROM estoque_depositos WHERE id = $1 AND empresa_id = $2', [depositoId, empresaId]);
    if (!depRows.length) throw new Error('Depósito não encontrado');

    const { rows: prodRows } = await client.query('SELECT id, nome FROM produtos WHERE id = $1 AND empresa_id = $2', [produtoId, empresaId]);
    if (!prodRows.length) throw new Error('Produto não encontrado');

    const dataMov = dataMovimento || new Date().toISOString().substring(0, 10);
    const d = new Date(dataMov);
    const periodo = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
    const { rows: fechRows } = await client.query(
      `SELECT id FROM estoque_fechamentos WHERE empresa_id = $1 AND periodo = $2 AND status = 'fechado'`,
      [empresaId, periodo]
    );
    if (fechRows.length > 0) throw new Error(`Período ${periodo} está fechado. Não é possível realizar movimentações.`);

    const { rows: saldoRows } = await client.query(
      'SELECT * FROM estoque_saldos WHERE empresa_id = $1 AND produto_id = $2 AND deposito_id = $3',
      [empresaId, produtoId, depositoId]
    );
    const saldoAtual = saldoRows.length > 0 ? saldoRows[0] : null;
    const qtdAnterior = saldoAtual ? Number(saldoAtual.quantidade) : 0;
    const custoMedioAnterior = saldoAtual ? Number(saldoAtual.custo_medio) : 0;

    const tiposEntrada = ['entrada_manual', 'ajuste_positivo', 'entrada_devolucao'];
    const tiposSaida = ['saida', 'venda', 'perda', 'ajuste_negativo', 'transferencia_saida'];
    const tipoMov = tipo || (action === 'entrada' ? 'entrada_manual' : 'saida');
    
    const isEntrada = tiposEntrada.includes(tipoMov) || action === 'entrada';
    const isSaida = tiposSaida.includes(tipoMov) || action === 'saida';

    if (!isEntrada && !isSaida) throw new Error(`Tipo de movimentação inválido: ${tipoMov}`);

    let novaQtd, novoCustoMedio, custoUnit, custoTotal;

    if (isEntrada) {
      custoUnit = Number(custoUnitario);
      if (!custoUnit || custoUnit <= 0) throw new Error('Custo unitário é obrigatório para entradas');
      custoTotal = qtd * custoUnit;
      
      const novaQtdTotal = qtdAnterior + qtd;
      novoCustoMedio = novaQtdTotal !== 0
        ? ((qtdAnterior * custoMedioAnterior) + (qtd * custoUnit)) / novaQtdTotal
        : 0;
      novaQtd = novaQtdTotal;
    } else {
      custoUnit = custoMedioAnterior;
      custoTotal = qtd * custoUnit;
      novaQtd = qtdAnterior - qtd;
      novoCustoMedio = custoMedioAnterior;
    }

    const novoValorTotal = novaQtd * novoCustoMedio;

    const userId = _user.id || _user.email;
    const movId = uuidv4();
    await client.query(
      `INSERT INTO estoque_movimentacoes (id, empresa_id, produto_id, deposito_id, tipo, quantidade, custo_unitario, custo_total,
       custo_medio_anterior, custo_medio_posterior, quantidade_anterior, quantidade_posterior,
       data_movimento, referencia, usuario_id)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15)`,
      [movId, empresaId, produtoId, depositoId, tipoMov, qtd, custoUnit, custoTotal,
       custoMedioAnterior, novoCustoMedio, qtdAnterior, novaQtd,
       dataMov, referencia || null, userId]
    );

    if (saldoAtual) {
      await client.query(
        `UPDATE estoque_saldos SET quantidade = $1, custo_medio = $2, valor_total = $3, updated_at = NOW() WHERE id = $4`,
        [novaQtd, novoCustoMedio, novoValorTotal, saldoAtual.id]
      );
    } else if (isEntrada) {
      const saldoId = uuidv4();
      await client.query(
        `INSERT INTO estoque_saldos (id, empresa_id, produto_id, deposito_id, quantidade, custo_medio, valor_total)
         VALUES ($1, $2, $3, $4, $5, $6, $7)`,
        [saldoId, empresaId, produtoId, depositoId, novaQtd, novoCustoMedio, novoValorTotal]
      );
    }

    await client.query('COMMIT');
    return { success: true, movimentacao_id: movId, nova_quantidade: novaQtd, novo_custo_medio: novoCustoMedio };
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
}

async function fecharPeriodoEstoque(body) {
  const { empresaId, periodo, _user } = body;
  if (!empresaId || !periodo) throw new Error('empresaId e periodo são obrigatórios');
  if (!/^\d{4}-\d{2}$/.test(periodo)) throw new Error('Formato de período inválido. Use YYYY-MM');
  
  const allowedIds = await getUserAllowedEmpresaIds(_user.email);
  if (!allowedIds.includes(empresaId)) throw new Error('Acesso negado');

  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    await client.query('SELECT pg_advisory_xact_lock($1::bigint)', [Buffer.from(empresaId).readUInt32BE(0)]);

    const { rows: existing } = await client.query(
      `SELECT * FROM estoque_fechamentos WHERE empresa_id = $1 AND periodo = $2`,
      [empresaId, periodo]
    );

    if (existing.length > 0 && existing[0].status === 'fechado') {
      throw new Error(`Período ${periodo} já está fechado`);
    }

    const [year, month] = periodo.split('-').map(Number);
    const primeiroDiaMes = `${periodo}-01`;
    const ultimoDiaMes = new Date(year, month, 0);
    const ultimoDiaMesStr = `${year}-${String(month).padStart(2, '0')}-${String(ultimoDiaMes.getDate()).padStart(2, '0')}`;

    const ultimoDiaMesPlusOne = new Date(year, month, 1);
    const ultimoDiaMesPlusOneStr = `${ultimoDiaMesPlusOne.getFullYear()}-${String(ultimoDiaMesPlusOne.getMonth() + 1).padStart(2, '0')}-01`;

    const entradaList = TIPOS_ENTRADA_ESTOQUE.map(t => `'${t}'`).join(', ');
    const saidaList = TIPOS_SAIDA_ESTOQUE.map(t => `'${t}'`).join(', ');
    const comprasListFech = TIPOS_COMPRAS_ESTOQUE.map(t => `'${t}'`).join(', ');

    const { rows: [totals] } = await client.query(
      `SELECT
         COALESCE(SUM(CASE WHEN ed.considera_fechamento = true AND em.data_movimento < $2 AND em.tipo IN (${entradaList}) THEN em.quantidade * em.custo_unitario ELSE 0 END), 0)
         - COALESCE(SUM(CASE WHEN ed.considera_fechamento = true AND em.data_movimento < $2 AND em.tipo IN (${saidaList}) THEN em.quantidade * em.custo_unitario ELSE 0 END), 0) as estoque_inicial,
         COALESCE(SUM(CASE WHEN ed.considera_fechamento = true AND em.data_movimento >= $2 AND em.data_movimento < $3 AND em.tipo IN (${comprasListFech}) THEN em.custo_total ELSE 0 END), 0) as compras_periodo,
         COALESCE(SUM(CASE WHEN ed.considera_fechamento = true AND em.data_movimento >= $2 AND em.data_movimento < $3 AND em.tipo = 'transferencia_entrada' THEN em.custo_total ELSE 0 END), 0) as transf_entrada,
         COALESCE(SUM(CASE WHEN ed.considera_fechamento = true AND em.data_movimento >= $2 AND em.data_movimento < $3 AND em.tipo = 'transferencia_saida' THEN em.custo_total ELSE 0 END), 0) as transf_saida,
         COALESCE(SUM(CASE WHEN ed.considera_fechamento = true AND em.data_movimento < $3 AND em.tipo IN (${entradaList}) THEN em.quantidade * em.custo_unitario ELSE 0 END), 0)
         - COALESCE(SUM(CASE WHEN ed.considera_fechamento = true AND em.data_movimento < $3 AND em.tipo IN (${saidaList}) THEN em.quantidade * em.custo_unitario ELSE 0 END), 0) as estoque_final_considera,
         COALESCE(SUM(CASE WHEN em.data_movimento < $3 AND em.tipo IN (${entradaList}) THEN em.quantidade * em.custo_unitario ELSE 0 END), 0)
         - COALESCE(SUM(CASE WHEN em.data_movimento < $3 AND em.tipo IN (${saidaList}) THEN em.quantidade * em.custo_unitario ELSE 0 END), 0) as estoque_final_total
       FROM estoque_movimentacoes em
       JOIN estoque_depositos ed ON ed.id = em.deposito_id AND ed.empresa_id = em.empresa_id
       WHERE em.empresa_id = $1`,
      [empresaId, primeiroDiaMes, ultimoDiaMesPlusOneStr]
    );

    let estoqueInicial = Number(totals.estoque_inicial);
    if (estoqueInicial < 0) estoqueInicial = 0;
    const comprasPeriodo = Number(totals.compras_periodo);
    const transfEntrada = Number(totals.transf_entrada);
    const transfSaida = Number(totals.transf_saida);
    let estoqueFinalConsidera = Number(totals.estoque_final_considera);
    if (estoqueFinalConsidera < 0) estoqueFinalConsidera = 0;
    let estoqueFinalTotal = Number(totals.estoque_final_total);
    if (estoqueFinalTotal < 0) estoqueFinalTotal = 0;

    const cmv = estoqueInicial + comprasPeriodo + transfEntrada - transfSaida - estoqueFinalConsidera;

    const userId = _user.id || _user.email;
    let fechamentoId;
    
    const { rows: [faturamentoResult] } = await client.query(
      `SELECT COALESCE(SUM(total_vnf), 0) as faturamento
       FROM notas_fiscais
       WHERE empresa_id = $1
         AND classificacao = 'saida'
         AND dh_emi >= $2
         AND dh_emi < $3`,
      [empresaId, primeiroDiaMes, ultimoDiaMesPlusOneStr]
    );
    const faturamentoMes = Number(faturamentoResult.faturamento);

    if (existing.length > 0) {
      fechamentoId = existing[0].id;
      await client.query(
        `UPDATE estoque_fechamentos SET status = 'fechado', data_fechamento = NOW(), usuario_id = $1,
         estoque_inicial = $2, compras_periodo = $3, estoque_final = $4, cmv = $5, faturamento = $6, updated_at = NOW()
         WHERE id = $7`,
        [userId, estoqueInicial, comprasPeriodo, estoqueFinalTotal, cmv, faturamentoMes, fechamentoId]
      );
    } else {
      fechamentoId = uuidv4();
      await client.query(
        `INSERT INTO estoque_fechamentos (id, empresa_id, periodo, status, data_fechamento, usuario_id, estoque_inicial, compras_periodo, estoque_final, cmv, faturamento)
         VALUES ($1, $2, $3, 'fechado', NOW(), $4, $5, $6, $7, $8, $9)`,
        [fechamentoId, empresaId, periodo, userId, estoqueInicial, comprasPeriodo, estoqueFinalTotal, cmv, faturamentoMes]
      );
    }

    await client.query('COMMIT');
    return { success: true, estoque_inicial: estoqueInicial, compras_periodo: comprasPeriodo, estoque_final: estoqueFinalTotal, cmv, faturamento: faturamentoMes };
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
}

async function reabrirPeriodoEstoque(body) {
  const { empresaId, periodo, _user } = body;
  if (!empresaId || !periodo) throw new Error('empresaId e periodo são obrigatórios');
  
  const allowedIds = await getUserAllowedEmpresaIds(_user.email);
  if (!allowedIds.includes(empresaId)) throw new Error('Acesso negado');

  const [year, month] = periodo.split('-').map(Number);
  const nextMonth = month === 12 ? `${year + 1}-01` : `${year}-${String(month + 1).padStart(2, '0')}`;
  const { rows: nextFech } = await pool.query(
    `SELECT id, periodo FROM estoque_fechamentos WHERE empresa_id = $1 AND periodo > $2 AND status = 'fechado' ORDER BY periodo LIMIT 1`,
    [empresaId, periodo]
  );
  if (nextFech.length > 0) {
    throw new Error(`Não é possível reabrir ${periodo} porque o período ${nextFech[0].periodo} está fechado. Reabra os períodos subsequentes primeiro.`);
  }

  const { rows: fechRows } = await pool.query(
    `SELECT id FROM estoque_fechamentos WHERE empresa_id = $1 AND periodo = $2`,
    [empresaId, periodo]
  );

  await pool.query(
    `UPDATE estoque_fechamentos SET status = 'aberto', data_fechamento = NULL, updated_at = NOW() WHERE empresa_id = $1 AND periodo = $2`,
    [empresaId, periodo]
  );

  return { success: true };
}

async function transferirEstoque(body) {
  const { empresaId, produtoId, depositoOrigemId, depositoDestinoId, quantidade, dataMovimento, referencia, _user } = body;
  if (!empresaId || !produtoId || !depositoOrigemId || !depositoDestinoId || !quantidade) {
    throw new Error('empresaId, produtoId, depositoOrigemId, depositoDestinoId e quantidade são obrigatórios');
  }

  if (depositoOrigemId === depositoDestinoId) {
    throw new Error('Depósito de origem e destino devem ser diferentes');
  }

  const allowedIds = await getUserAllowedEmpresaIds(_user.email);
  if (!allowedIds.includes(empresaId)) throw new Error('Acesso negado');

  const qtd = Number(quantidade);
  if (qtd <= 0) throw new Error('Quantidade deve ser maior que zero');

  const client = await pool.connect();
  try {
    await client.query('BEGIN');

    const { rows: depOrigemRows } = await client.query('SELECT id, nome FROM estoque_depositos WHERE id = $1 AND empresa_id = $2', [depositoOrigemId, empresaId]);
    if (!depOrigemRows.length) throw new Error('Depósito de origem não encontrado');

    const { rows: depDestinoRows } = await client.query('SELECT id, nome FROM estoque_depositos WHERE id = $1 AND empresa_id = $2', [depositoDestinoId, empresaId]);
    if (!depDestinoRows.length) throw new Error('Depósito de destino não encontrado');

    const { rows: prodRows } = await client.query('SELECT id, nome FROM produtos WHERE id = $1 AND empresa_id = $2', [produtoId, empresaId]);
    if (!prodRows.length) throw new Error('Produto não encontrado');

    const dataMov = dataMovimento || new Date().toISOString().substring(0, 10);
    const d = new Date(dataMov);
    const periodo = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
    const { rows: fechRows } = await client.query(
      `SELECT id FROM estoque_fechamentos WHERE empresa_id = $1 AND periodo = $2 AND status = 'fechado'`,
      [empresaId, periodo]
    );
    if (fechRows.length > 0) throw new Error(`Período ${periodo} está fechado. Não é possível realizar transferências.`);

    const { rows: saldoOrigemRows } = await client.query(
      'SELECT * FROM estoque_saldos WHERE empresa_id = $1 AND produto_id = $2 AND deposito_id = $3',
      [empresaId, produtoId, depositoOrigemId]
    );
    const saldoOrigem = saldoOrigemRows.length > 0 ? saldoOrigemRows[0] : null;
    const qtdOrigem = saldoOrigem ? Number(saldoOrigem.quantidade) : 0;
    const custoMedioOrigem = saldoOrigem ? Number(saldoOrigem.custo_medio) : 0;


    const { rows: saldoDestinoRows } = await client.query(
      'SELECT * FROM estoque_saldos WHERE empresa_id = $1 AND produto_id = $2 AND deposito_id = $3',
      [empresaId, produtoId, depositoDestinoId]
    );
    const saldoDestino = saldoDestinoRows.length > 0 ? saldoDestinoRows[0] : null;
    const qtdDestino = saldoDestino ? Number(saldoDestino.quantidade) : 0;
    const custoMedioDestino = saldoDestino ? Number(saldoDestino.custo_medio) : 0;

    const custoUnit = custoMedioOrigem;
    const custoTotal = qtd * custoUnit;

    const novaQtdOrigem = qtdOrigem - qtd;
    if (novaQtdOrigem < 0) {
      console.warn(`[ESTOQUE] Transferência resultará em estoque negativo: produto=${produtoId}, deposito=${depositoOrigemId}, qtd=${novaQtdOrigem}`);
    }
    const novoCustoMedioOrigem = custoMedioOrigem;

    const novoCustoMedioDestino = (qtdDestino + qtd) > 0
      ? ((qtdDestino * custoMedioDestino) + (qtd * custoUnit)) / (qtdDestino + qtd)
      : custoUnit;
    const novaQtdDestino = qtdDestino + qtd;

    const userId = _user.id || _user.email;
    const movSaidaId = uuidv4();
    const movEntradaId = uuidv4();
    const refText = referencia || `Transf. ${depOrigemRows[0].nome} → ${depDestinoRows[0].nome}`;

    await client.query(
      `INSERT INTO estoque_movimentacoes (id, empresa_id, produto_id, deposito_id, deposito_destino_id, tipo, quantidade, custo_unitario, custo_total,
       custo_medio_anterior, custo_medio_posterior, quantidade_anterior, quantidade_posterior,
       data_movimento, referencia, usuario_id)
       VALUES ($1, $2, $3, $4, $5, 'transferencia_saida', $6, $7, $8, $9, $10, $11, $12, $13, $14, $15)`,
      [movSaidaId, empresaId, produtoId, depositoOrigemId, depositoDestinoId, qtd, custoUnit, custoTotal,
       custoMedioOrigem, novoCustoMedioOrigem, qtdOrigem, novaQtdOrigem,
       dataMov, refText, userId]
    );

    await client.query(
      `INSERT INTO estoque_movimentacoes (id, empresa_id, produto_id, deposito_id, deposito_destino_id, tipo, quantidade, custo_unitario, custo_total,
       custo_medio_anterior, custo_medio_posterior, quantidade_anterior, quantidade_posterior,
       data_movimento, referencia, usuario_id)
       VALUES ($1, $2, $3, $4, $5, 'transferencia_entrada', $6, $7, $8, $9, $10, $11, $12, $13, $14, $15)`,
      [movEntradaId, empresaId, produtoId, depositoDestinoId, depositoOrigemId, qtd, custoUnit, custoTotal,
       custoMedioDestino, novoCustoMedioDestino, qtdDestino, novaQtdDestino,
       dataMov, refText, userId]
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
        [saldoId, empresaId, produtoId, depositoDestinoId, novaQtdDestino, novoCustoMedioDestino, novaQtdDestino * novoCustoMedioDestino]
      );
    }

    await client.query('COMMIT');
    return {
      success: true,
      movimentacao_saida_id: movSaidaId,
      movimentacao_entrada_id: movEntradaId,
      origem: { nova_quantidade: novaQtdOrigem, custo_medio: novoCustoMedioOrigem },
      destino: { nova_quantidade: novaQtdDestino, custo_medio: novoCustoMedioDestino }
    };
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
}

export { manageEstoqueMovimento, fecharPeriodoEstoque, reabrirPeriodoEstoque, transferirEstoque };
