import { pool, dbFilter } from '../utils/db.js';
import { getUserAllowedEmpresaIds } from '../routes/entities.js';
import { format, parseISO, startOfMonth, addMonths, startOfDay, endOfDay, differenceInDays, subDays, isSameDay, addDays } from 'date-fns';

export async function getDashboardData(body) {
  const { empresaId, startDate, endDate } = body;
  if (!empresaId || !startDate || !endDate) throw new Error('Missing required parameters');
  const allowedIds = await getUserAllowedEmpresaIds(body._user?.email);
  if (!allowedIds.includes(empresaId)) throw new Error('Acesso negado: empresa_id não permitido');

  const start = startOfDay(parseISO(startDate));
  const end = endOfDay(parseISO(endDate));
  const daysDiff = differenceInDays(end, start) + 1;
  const prevStart = subDays(start, daysDiff);
  const prevEnd = subDays(end, daysDiff);
  const today = startOfDay(new Date());
  const prevStartStr = format(prevStart, 'yyyy-MM-dd');
  const prevEndStr = format(prevEnd, 'yyyy-MM-dd');
  const todayStr = format(today, 'yyyy-MM-dd');

  const daysDuration = differenceInDays(end, start);
  const groupBy = daysDuration > 60 ? 'month' : 'day';
  const chartDataMap = {};

  let current = new Date(start);
  let iterations = 0;
  while (current <= end && iterations < 1000) {
    let dateKey;
    if (groupBy === 'month') {
      dateKey = format(current, 'yyyy-MM');
      if (!chartDataMap[dateKey]) chartDataMap[dateKey] = { date: dateKey, receitas: 0, despesas: 0 };
      current.setDate(1);
      current.setMonth(current.getMonth() + 1);
    } else {
      dateKey = format(current, 'yyyy-MM-dd');
      chartDataMap[dateKey] = { date: dateKey, receitas: 0, despesas: 0 };
      current.setDate(current.getDate() + 1);
    }
    iterations++;
  }

  const [currentResult, prevResult, overdueResult] = await Promise.all([
    pool.query(
      `SELECT tipo, data_pagamento, COALESCE(SUM(valor), 0) as total
       FROM lancamentos
       WHERE empresa_id = $1 AND status = 'pago'
         AND (is_contabil IS NULL OR is_contabil = false)
         AND data_pagamento >= $2 AND data_pagamento <= $3
       GROUP BY tipo, data_pagamento`,
      [empresaId, startDate, endDate]
    ),
    pool.query(
      `SELECT tipo, COALESCE(SUM(valor), 0) as total
       FROM lancamentos
       WHERE empresa_id = $1 AND status = 'pago'
         AND (is_contabil IS NULL OR is_contabil = false)
         AND data_pagamento >= $2 AND data_pagamento <= $3
       GROUP BY tipo`,
      [empresaId, prevStartStr, prevEndStr]
    ),
    pool.query(
      `SELECT COALESCE(SUM(valor), 0) as total
       FROM lancamentos
       WHERE empresa_id = $1 AND tipo = 'entrada' AND status = 'pendente'
         AND (is_contabil IS NULL OR is_contabil = false)
         AND data_vencimento < $2`,
      [empresaId, todayStr]
    )
  ]);

  let currentReceitas = 0;
  let currentDespesas = 0;
  currentResult.rows.forEach(r => {
    const val = Number(r.total);
    if (r.tipo === 'entrada') currentReceitas += val;
    else currentDespesas += val;
    const dateKey = groupBy === 'month' ? r.data_pagamento.substring(0, 7) : r.data_pagamento;
    if (chartDataMap[dateKey]) {
      if (r.tipo === 'entrada') chartDataMap[dateKey].receitas += val;
      if (r.tipo === 'saida') chartDataMap[dateKey].despesas += val;
    }
  });

  let prevReceitas = 0;
  let prevDespesas = 0;
  prevResult.rows.forEach(r => {
    if (r.tipo === 'entrada') prevReceitas = Number(r.total);
    else prevDespesas = Number(r.total);
  });

  const overdueReceivables = Number(overdueResult.rows[0].total);
  const currentResultado = currentReceitas - currentDespesas;
  const chartData = Object.values(chartDataMap).sort((a, b) => a.date.localeCompare(b.date));

  const calcChange = (curr, prev) => {
    if (prev === 0) return curr > 0 ? 100 : 0;
    return Number((((curr - prev) / prev) * 100).toFixed(2));
  };

  return {
    kpis: {
      receitas: { value: currentReceitas, change: calcChange(currentReceitas, prevReceitas) },
      despesas: { value: currentDespesas, change: calcChange(currentDespesas, prevDespesas) },
      resultado: { value: currentResultado, change: null },
      overdue: { value: overdueReceivables, change: null }
    },
    chartData
  };
}

export async function getFluxoCaixaReport(body) {
  const { empresaId, startDate, endDate, contasIds } = body;
  if (!empresaId || !startDate || !endDate) throw new Error('Missing required parameters');
  const allowedIds = await getUserAllowedEmpresaIds(body._user?.email);
  if (!allowedIds.includes(empresaId)) throw new Error('Acesso negado: empresa_id não permitido');

  let accounts = await dbFilter('contas', { empresa_id: empresaId });
  if (contasIds && contasIds.length > 0) {
    accounts = accounts.filter(a => contasIds.includes(a.id));
  }
  const relevantAccountIds = accounts.map(a => a.id);

  if (relevantAccountIds.length === 0) {
    return { data: [] };
  }

  let initialBalanceAllAccounts = accounts.reduce((sum, acc) => sum + Number(acc.saldo_inicial || 0), 0);

  const start = parseISO(startDate);
  const end = parseISO(endDate);

  const beforeResult = await pool.query(
    `SELECT
       COALESCE(SUM(CASE WHEN tipo = 'entrada' THEN valor ELSE 0 END), 0) AS inputs_before,
       COALESCE(SUM(CASE WHEN tipo = 'saida' THEN valor ELSE 0 END), 0) AS outputs_before
     FROM lancamentos
     WHERE empresa_id = $1
       AND status = 'pago'
       AND conta_id = ANY($2)
       AND data_pagamento < $3
       AND (is_contabil IS NULL OR is_contabil = false)`,
    [empresaId, relevantAccountIds, startDate]
  );
  const inputsBefore = Number(beforeResult.rows[0].inputs_before);
  const outputsBefore = Number(beforeResult.rows[0].outputs_before);
  let currentBalance = initialBalanceAllAccounts + inputsBefore - outputsBefore;

  const dailyAggResult = await pool.query(
    `SELECT data_pagamento,
       COALESCE(SUM(CASE WHEN tipo = 'entrada' THEN valor ELSE 0 END), 0) AS entradas,
       COALESCE(SUM(CASE WHEN tipo = 'saida' THEN valor ELSE 0 END), 0) AS saidas
     FROM lancamentos
     WHERE empresa_id = $1
       AND status = 'pago'
       AND conta_id = ANY($2)
       AND data_pagamento >= $3
       AND data_pagamento <= $4
       AND (is_contabil IS NULL OR is_contabil = false)
     GROUP BY data_pagamento`,
    [empresaId, relevantAccountIds, startDate, endDate]
  );
  const dailyAggMap = {};
  for (const row of dailyAggResult.rows) {
    dailyAggMap[row.data_pagamento] = {
      entradas: Number(row.entradas),
      saidas: Number(row.saidas)
    };
  }

  const txResult = await pool.query(
    `SELECT id, descricao, valor, tipo, categoria_id, conta_id, data_pagamento
     FROM lancamentos
     WHERE empresa_id = $1
       AND status = 'pago'
       AND conta_id = ANY($2)
       AND data_pagamento >= $3
       AND data_pagamento <= $4
       AND (is_contabil IS NULL OR is_contabil = false)
     ORDER BY data_pagamento`,
    [empresaId, relevantAccountIds, startDate, endDate]
  );
  const txByDate = {};
  for (const t of txResult.rows) {
    if (!txByDate[t.data_pagamento]) txByDate[t.data_pagamento] = [];
    txByDate[t.data_pagamento].push({
      id: t.id, descricao: t.descricao, valor: t.valor, tipo: t.tipo,
      categoria_id: t.categoria_id, conta_id: t.conta_id
    });
  }

  const dailyReport = [];
  let loopDate = start;

  while (loopDate <= end || isSameDay(loopDate, end)) {
    const dateStr = format(loopDate, 'yyyy-MM-dd');
    const agg = dailyAggMap[dateStr];
    const dailyInputs = agg ? agg.entradas : 0;
    const dailyOutputs = agg ? agg.saidas : 0;
    const startOfDayBalance = currentBalance;
    const endOfDayBalance = startOfDayBalance + dailyInputs - dailyOutputs;

    dailyReport.push({
      date: dateStr,
      saldoInicial: startOfDayBalance,
      entradas: dailyInputs,
      saidas: dailyOutputs,
      saldoFinal: endOfDayBalance,
      transactions: txByDate[dateStr] || []
    });

    currentBalance = endOfDayBalance;
    loopDate = addDays(loopDate, 1);
  }

  return { data: dailyReport };
}

export async function getContas(body) {
  const { empresaId } = body;
  if (!empresaId) throw new Error('Empresa ID is required');
  const allowedIds = await getUserAllowedEmpresaIds(body._user?.email);
  if (!allowedIds.includes(empresaId)) throw new Error('Acesso negado: empresa_id não permitido');

  const contas = await dbFilter('contas', { empresa_id: empresaId });

  if (contas.length === 0) {
    return { contas: [] };
  }

  const contaIds = contas.map(c => c.id);
  const contaDateMap = {};
  for (const c of contas) {
    if (c.data_saldo_inicial) contaDateMap[c.id] = c.data_saldo_inicial;
  }

  const aggResult = await pool.query(
    `SELECT conta_id,
       COALESCE(SUM(CASE WHEN tipo = 'entrada' THEN valor ELSE 0 END), 0) AS total_entradas,
       COALESCE(SUM(CASE WHEN tipo = 'saida' THEN valor ELSE 0 END), 0) AS total_saidas
     FROM lancamentos
     WHERE empresa_id = $1
       AND status = 'pago'
       AND conta_id = ANY($2)
     GROUP BY conta_id`,
    [empresaId, contaIds]
  );

  let aggWithDateResult = { rows: [] };
  const contasWithDate = contas.filter(c => c.data_saldo_inicial);
  if (contasWithDate.length > 0) {
    const dateFilterIds = contasWithDate.map(c => c.id);
    aggWithDateResult = await pool.query(
      `SELECT conta_id,
         COALESCE(SUM(CASE WHEN tipo = 'entrada' THEN valor ELSE 0 END), 0) AS total_entradas,
         COALESCE(SUM(CASE WHEN tipo = 'saida' THEN valor ELSE 0 END), 0) AS total_saidas
       FROM lancamentos
       WHERE empresa_id = $1
         AND status = 'pago'
         AND conta_id = ANY($2)
         AND data_pagamento < (SELECT data_saldo_inicial FROM contas WHERE id = conta_id)
       GROUP BY conta_id`,
      [empresaId, dateFilterIds]
    );
  }

  const excludeMap = {};
  for (const row of aggWithDateResult.rows) {
    excludeMap[row.conta_id] = {
      entradas: Number(row.total_entradas),
      saidas: Number(row.total_saidas)
    };
  }

  const totalsMap = {};
  for (const row of aggResult.rows) {
    totalsMap[row.conta_id] = {
      entradas: Number(row.total_entradas),
      saidas: Number(row.total_saidas)
    };
  }

  const contasComSaldo = contas.map(conta => {
    const totals = totalsMap[conta.id] || { entradas: 0, saidas: 0 };
    let totalEntradas = totals.entradas;
    let totalSaidas = totals.saidas;

    if (conta.data_saldo_inicial && excludeMap[conta.id]) {
      totalEntradas -= excludeMap[conta.id].entradas;
      totalSaidas -= excludeMap[conta.id].saidas;
    }

    const saldoCalculado = Number(conta.saldo_inicial || 0) + totalEntradas - totalSaidas;
    return { ...conta, saldo_atual: saldoCalculado };
  });

  return { contas: contasComSaldo };
}

// ─── DRE Helpers (FAF-10) ────────────────────────────────────────────────────

const _emptyMonthly = () => ({1:0,2:0,3:0,4:0,5:0,6:0,7:0,8:0,9:0,10:0,11:0,12:0});
const _addMonthly = (target, source) => { for (let m = 1; m <= 12; m++) target[m] += (source[m] || 0); };

function buildDreNodeMap(structure, categories, isMonthly = false) {
  const childrenByCatId = new Map();
  categories.forEach(cat => {
    if (cat.parent_id) {
      if (!childrenByCatId.has(cat.parent_id)) childrenByCatId.set(cat.parent_id, []);
      childrenByCatId.get(cat.parent_id).push(cat.id);
    }
  });

  function getAllDescendantCatIds(catId) {
    const result = [catId];
    const queue = [catId];
    while (queue.length > 0) {
      const current = queue.shift();
      const children = childrenByCatId.get(current) || [];
      children.forEach(childId => {
        if (!result.includes(childId)) { result.push(childId); queue.push(childId); }
      });
    }
    return result;
  }

  const nodeMap = new Map();
  const categoryToNodeMap = new Map();

  structure.forEach(node => {
    const enhancedNode = isMonthly
      ? { ...node, monthly: _emptyMonthly(), total: 0, children: [], percentage: 0 }
      : { ...node, value: 0, displayValue: 0, children: [], percentage: 0 };
    nodeMap.set(node.id, enhancedNode);

    if (node.tipo === 'ITEM') {
      const catIds = [];
      if (node.categoria_id) catIds.push(node.categoria_id);
      if (node.categoria_ids && Array.isArray(node.categoria_ids)) {
        node.categoria_ids.forEach(id => { if (!catIds.includes(id)) catIds.push(id); });
      }
      const allCatIds = [];
      catIds.forEach(catId => {
        getAllDescendantCatIds(catId).forEach(id => { if (!allCatIds.includes(id)) allCatIds.push(id); });
      });
      allCatIds.forEach(catId => {
        if (!categoryToNodeMap.has(catId)) categoryToNodeMap.set(catId, []);
        categoryToNodeMap.get(catId).push(enhancedNode);
      });
    }
  });

  return { nodeMap, categoryToNodeMap };
}

async function applyDreSpecialItems(nodeMap, categoryToNodeMap, categories, empresaId, params, isMonthly) {
  const { startDate, endDate, year, useYear } = params;

  // 1. NF IDs que já têm lançamentos (para não contar em duplicidade)
  let nfIdsWithLancamentos;
  if (isMonthly) {
    const q = useYear
      ? pool.query(`SELECT DISTINCT nota_fiscal_id FROM lancamentos WHERE empresa_id = $1 AND nota_fiscal_id IS NOT NULL AND EXTRACT(YEAR FROM data_competencia::date) = $2`, [empresaId, Number(year)])
      : pool.query(`SELECT DISTINCT nota_fiscal_id FROM lancamentos WHERE empresa_id = $1 AND nota_fiscal_id IS NOT NULL`, [empresaId]);
    nfIdsWithLancamentos = new Set((await q).rows.map(r => r.nota_fiscal_id));
  } else {
    const { rows } = await pool.query(
      `SELECT DISTINCT nota_fiscal_id FROM lancamentos WHERE empresa_id = $1 AND nota_fiscal_id IS NOT NULL AND data_competencia >= $2 AND data_competencia <= $3`,
      [empresaId, startDate, endDate]
    );
    nfIdsWithLancamentos = new Set(rows.map(r => r.nota_fiscal_id));
  }

  // 2. Canal venda mapeado
  const canalMappings = await dbFilter('canal_categoria_map', { empresa_id: empresaId });
  if (canalMappings.length > 0) {
    for (const mapping of canalMappings) {
      let nfResult;
      if (isMonthly) {
        nfResult = useYear
          ? await pool.query(`SELECT id, COALESCE(total_vnf,0) as total_vnf, EXTRACT(MONTH FROM dh_emi) as mes FROM notas_fiscais WHERE empresa_id=$1 AND classificacao='saida' AND canal_venda=$2 AND EXTRACT(YEAR FROM dh_emi)=$3 AND (tag_status IS NULL OR tag_status!='Cancelada')`, [empresaId, mapping.canal_venda, Number(year)])
          : await pool.query(`SELECT id, COALESCE(total_vnf,0) as total_vnf, EXTRACT(MONTH FROM dh_emi) as mes FROM notas_fiscais WHERE empresa_id=$1 AND classificacao='saida' AND canal_venda=$2 AND (tag_status IS NULL OR tag_status!='Cancelada')`, [empresaId, mapping.canal_venda]);
        const canalMonthly = _emptyMonthly();
        nfResult.rows.forEach(nf => { if (!nfIdsWithLancamentos.has(nf.id)) canalMonthly[Number(nf.mes)] += Number(nf.total_vnf); });
        const nodes = categoryToNodeMap.get(mapping.categoria_id);
        if (nodes) nodes.forEach(node => _addMonthly(node.monthly, canalMonthly));
      } else {
        nfResult = await pool.query(`SELECT id, COALESCE(total_vnf,0) as total_vnf FROM notas_fiscais WHERE empresa_id=$1 AND classificacao='saida' AND canal_venda=$2 AND dh_emi>=$3 AND dh_emi<=$4 AND (tag_status IS NULL OR tag_status!='Cancelada')`, [empresaId, mapping.canal_venda, startDate, endDate]);
        let canalTotal = 0;
        nfResult.rows.forEach(nf => { if (!nfIdsWithLancamentos.has(nf.id)) canalTotal += Number(nf.total_vnf); });
        if (canalTotal > 0) {
          const nodes = categoryToNodeMap.get(mapping.categoria_id);
          if (nodes) nodes.forEach(node => { node.value += canalTotal; });
        }
      }
    }
  }

  // 3. Vendas sem canal mapeado
  const mappedCanais = new Set(canalMappings.map(m => m.canal_venda));
  let unmappedNode = null;
  nodeMap.forEach(node => { if (node.tipo_especial === 'receita_sem_canal') unmappedNode = node; });
  if (!unmappedNode) {
    nodeMap.forEach(node => {
      const n = (node.nome || '').toLowerCase();
      if (n.includes('vendas sem canal') || n.includes('vendas diretas') || n.includes('outras vendas')) unmappedNode = node;
    });
  }
  if (!unmappedNode) nodeMap.forEach(node => { if ((node.nome || '').toLowerCase() === 'outros canais' && node.tipo === 'GRUPO') unmappedNode = node; });
  if (!unmappedNode) nodeMap.forEach(node => { if ((node.nome || '').toLowerCase() === 'venda de produtos' && node.tipo === 'GRUPO') unmappedNode = node; });

  if (unmappedNode) {
    const arr = [...mappedCanais];
    if (isMonthly) {
      const cond = arr.length > 0 ? `AND (canal_venda IS NULL OR canal_venda NOT IN (${arr.map((_, i) => `$${i + (useYear ? 3 : 2)}`).join(',')}))` : '';
      const q = useYear
        ? pool.query(`SELECT id, COALESCE(total_vnf,0) as total_vnf, EXTRACT(MONTH FROM dh_emi)::int as mes FROM notas_fiscais WHERE empresa_id=$1 AND classificacao='saida' AND EXTRACT(YEAR FROM dh_emi)::int=$2 AND (tag_status IS NULL OR tag_status!='Cancelada') ${cond}`, [empresaId, Number(year), ...arr])
        : pool.query(`SELECT id, COALESCE(total_vnf,0) as total_vnf, EXTRACT(MONTH FROM dh_emi)::int as mes FROM notas_fiscais WHERE empresa_id=$1 AND classificacao='saida' AND (tag_status IS NULL OR tag_status!='Cancelada') ${cond}`, [empresaId, ...arr]);
      (await q).rows.forEach(nf => { if (!nfIdsWithLancamentos.has(nf.id)) unmappedNode.monthly[Number(nf.mes)] += Number(nf.total_vnf); });
    } else {
      const cond = arr.length > 0 ? `AND (canal_venda IS NULL OR canal_venda NOT IN (${arr.map((_, i) => `$${i + 4}`).join(',')}))` : '';
      const { rows } = await pool.query(`SELECT id, COALESCE(total_vnf,0) as total_vnf FROM notas_fiscais WHERE empresa_id=$1 AND classificacao='saida' AND dh_emi>=$2 AND dh_emi<=$3 AND (tag_status IS NULL OR tag_status!='Cancelada') ${cond}`, [empresaId, startDate, endDate, ...arr]);
      let total = 0;
      rows.forEach(nf => { if (!nfIdsWithLancamentos.has(nf.id)) total += Number(nf.total_vnf); });
      if (total > 0) unmappedNode.value += total;
    }
  }

  // 4. Devoluções de vendas
  let devolucaoNode = null;
  nodeMap.forEach(node => {
    if (node.tipo_especial === 'devolucao_vendas') { devolucaoNode = node; return; }
    if (!devolucaoNode) {
      const n = (node.nome || '').toLowerCase();
      if (n === 'devolução' || n === 'devoluções de vendas' || n.includes('devolução de venda')) devolucaoNode = node;
    }
  });
  if (devolucaoNode) {
    if (isMonthly) {
      const q = useYear
        ? pool.query(`SELECT id, COALESCE(total_vnf,0) as total_vnf, EXTRACT(MONTH FROM dh_emi)::int as mes FROM notas_fiscais WHERE empresa_id=$1 AND classificacao='devolucao' AND EXTRACT(YEAR FROM dh_emi)::int=$2 AND (tag_status IS NULL OR tag_status!='Cancelada')`, [empresaId, Number(year)])
        : pool.query(`SELECT id, COALESCE(total_vnf,0) as total_vnf, EXTRACT(MONTH FROM dh_emi)::int as mes FROM notas_fiscais WHERE empresa_id=$1 AND classificacao='devolucao' AND (tag_status IS NULL OR tag_status!='Cancelada')`, [empresaId]);
      (await q).rows.forEach(nf => { if (!nfIdsWithLancamentos.has(nf.id)) devolucaoNode.monthly[Number(nf.mes)] += -Math.abs(Number(nf.total_vnf)); });
    } else {
      const { rows } = await pool.query(`SELECT id, COALESCE(total_vnf,0) as total_vnf FROM notas_fiscais WHERE empresa_id=$1 AND classificacao='devolucao' AND dh_emi>=$2 AND dh_emi<=$3 AND (tag_status IS NULL OR tag_status!='Cancelada')`, [empresaId, startDate, endDate]);
      let devTotal = 0;
      rows.forEach(nf => { if (!nfIdsWithLancamentos.has(nf.id)) devTotal += Number(nf.total_vnf); });
      if (devTotal > 0) devolucaoNode.value += -Math.abs(devTotal);
    }
  }

  // 5. DAS Simples Nacional
  const dasCategory = categories.find(c => c.nome === 'Simples Nacional');
  if (dasCategory) {
    const dasNodes = categoryToNodeMap.get(dasCategory.id);
    if (dasNodes && dasNodes.length > 0) {
      if (isMonthly) {
        const dasRes = useYear
          ? await pool.query(`SELECT mes, valor_das FROM das_simples WHERE empresa_id=$1 AND ano=$2`, [empresaId, Number(year)])
          : await pool.query(`SELECT mes, SUM(valor_das) as valor_das FROM das_simples WHERE empresa_id=$1 GROUP BY mes`, [empresaId]);
        const dasLancRes = useYear
          ? await pool.query(`SELECT EXTRACT(MONTH FROM data_competencia::date) as mes FROM lancamentos WHERE empresa_id=$1 AND categoria_id=$2 AND EXTRACT(YEAR FROM data_competencia::date)=$3`, [empresaId, dasCategory.id, Number(year)])
          : await pool.query(`SELECT DISTINCT EXTRACT(MONTH FROM data_competencia::date) as mes FROM lancamentos WHERE empresa_id=$1 AND categoria_id=$2`, [empresaId, dasCategory.id]);
        const dasLancMonths = new Set(dasLancRes.rows.map(r => Number(r.mes)));
        dasRes.rows.forEach(row => {
          if (!dasLancMonths.has(Number(row.mes))) {
            const val = -Number(row.valor_das);
            dasNodes.forEach(node => { node.monthly[Number(row.mes)] += val; });
          }
        });
      } else {
        const startYM = parseInt(startDate.substring(0, 4)) * 100 + parseInt(startDate.substring(5, 7));
        const endYM = parseInt(endDate.substring(0, 4)) * 100 + parseInt(endDate.substring(5, 7));
        const [dasRes, dasLancRes] = await Promise.all([
          pool.query(`SELECT mes, ano, valor_das FROM das_simples WHERE empresa_id=$1 AND (ano*100+mes)>=$2 AND (ano*100+mes)<=$3`, [empresaId, startYM, endYM]),
          pool.query(`SELECT DISTINCT EXTRACT(MONTH FROM data_competencia::date) as mes, EXTRACT(YEAR FROM data_competencia::date) as ano FROM lancamentos WHERE empresa_id=$1 AND categoria_id=$2 AND data_competencia>=$3 AND data_competencia<=$4`, [empresaId, dasCategory.id, startDate, endDate])
        ]);
        const dasLancKeys = new Set(dasLancRes.rows.map(r => Number(r.ano) * 100 + Number(r.mes)));
        let dasTotal = 0;
        dasRes.rows.forEach(row => { if (!dasLancKeys.has(Number(row.ano) * 100 + Number(row.mes))) dasTotal += -Number(row.valor_das); });
        if (dasTotal !== 0) dasNodes.forEach(node => { node.value += dasTotal; });
      }
    }
  }

  // 6. CMV (Custo das Mercadorias Vendidas)
  let cmvNode = null;
  nodeMap.forEach(node => {
    if (node.tipo_especial === 'cmv') { cmvNode = node; return; }
    if (!cmvNode && node.nome && node.nome.toLowerCase().includes('custo de aquisição dos produtos')) {
      console.warn(`[DRE${isMonthly ? ' Mensal' : ''}] CMV localizado por nome. Configure tipo_especial=cmv na estrutura DRE.`);
      cmvNode = node;
    }
  });
  if (cmvNode) {
    if (isMonthly) {
      const q = useYear
        ? pool.query(`SELECT periodo, cmv FROM estoque_fechamentos WHERE empresa_id=$1 AND status='fechado' AND periodo LIKE $2`, [empresaId, `${year}-%`])
        : pool.query(`SELECT periodo, cmv FROM estoque_fechamentos WHERE empresa_id=$1 AND status='fechado'`, [empresaId]);
      (await q).rows.forEach(row => {
        const mes = Number(row.periodo.split('-')[1]);
        const v = Number(row.cmv || 0);
        if (v !== 0) cmvNode.monthly[mes] += -Math.abs(v);
      });
    } else {
      const { rows } = await pool.query(`SELECT COALESCE(SUM(cmv),0) as total_cmv FROM estoque_fechamentos WHERE empresa_id=$1 AND status='fechado' AND periodo>=$2 AND periodo<=$3`, [empresaId, startDate.substring(0, 7), endDate.substring(0, 7)]);
      const v = Number(rows[0]?.total_cmv || 0);
      if (v !== 0) cmvNode.value += -Math.abs(v);
    }
  }

  // 7. Bonificações concedidas
  let bonifNode = null;
  nodeMap.forEach(node => {
    if (node.tipo_especial === 'bonificacao') { bonifNode = node; return; }
    if (!bonifNode && node.nome && node.nome.toLowerCase().includes('bonificações concedidas')) {
      console.warn(`[DRE${isMonthly ? ' Mensal' : ''}] Bonificação localizada por nome. Configure tipo_especial=bonificacao na estrutura DRE.`);
      bonifNode = node;
    }
  });
  if (bonifNode) {
    if (isMonthly) {
      const q = useYear
        ? pool.query(`SELECT EXTRACT(MONTH FROM dh_emi)::int as mes, COALESCE(SUM(total_vnf),0) as total_bonif FROM notas_fiscais WHERE empresa_id=$1 AND classificacao='bonificacao' AND EXTRACT(YEAR FROM dh_emi)::int=$2 AND (tag_status IS NULL OR tag_status!='Cancelada') GROUP BY mes`, [empresaId, Number(year)])
        : pool.query(`SELECT EXTRACT(MONTH FROM dh_emi)::int as mes, COALESCE(SUM(total_vnf),0) as total_bonif FROM notas_fiscais WHERE empresa_id=$1 AND classificacao='bonificacao' AND (tag_status IS NULL OR tag_status!='Cancelada') GROUP BY mes`, [empresaId]);
      (await q).rows.forEach(row => {
        const v = Number(row.total_bonif || 0);
        if (v !== 0) bonifNode.monthly[Number(row.mes)] += -Math.abs(v);
      });
    } else {
      const { rows } = await pool.query(`SELECT COALESCE(SUM(total_vnf),0) as total_bonif FROM notas_fiscais WHERE empresa_id=$1 AND classificacao='bonificacao' AND dh_emi>=$2 AND dh_emi<=$3 AND (tag_status IS NULL OR tag_status!='Cancelada')`, [empresaId, startDate, endDate]);
      const v = Number(rows[0]?.total_bonif || 0);
      if (v !== 0) bonifNode.value += -Math.abs(v);
    }
  }
}

function rollupAndFlatten(nodeMap, isMonthly) {
  const roots = [];
  nodeMap.forEach(node => {
    if (node.parent_id && nodeMap.has(node.parent_id)) nodeMap.get(node.parent_id).children.push(node);
    else roots.push(node);
  });

  if (isMonthly) {
    const rollup = (node) => {
      if (node.tipo === 'GRUPO') {
        node.children.sort((a, b) => a.ordem - b.ordem);
        const groupMonthly = _emptyMonthly();
        node.children.forEach(child => { rollup(child); _addMonthly(groupMonthly, child.monthly); });
        node.monthly = groupMonthly;
      }
      node.total = 0;
      for (let m = 1; m <= 12; m++) node.total += node.monthly[m];
      return node.total;
    };
    roots.sort((a, b) => a.ordem - b.ordem);
    const totalResultadoMonthly = _emptyMonthly();
    let totalResultado = 0;
    roots.forEach(root => { rollup(root); _addMonthly(totalResultadoMonthly, root.monthly); totalResultado += root.total; });

    let baseValue = roots.length > 0 ? roots[0].total : 0;
    const hasValidBase = baseValue && isFinite(baseValue) && baseValue !== 0;
    const calcPct = (node) => { node.percentage = hasValidBase ? Number(((node.total / baseValue) * 100).toFixed(2)) : 0; node.children.forEach(calcPct); };
    roots.forEach(calcPct);

    const flatReport = [];
    const traverse = (node, depth = 0) => {
      flatReport.push({ id: node.id, label: node.nome, monthly: node.monthly, total: node.total, percentage: node.percentage, depth, isGroup: node.tipo === 'GRUPO', natureza: node.natureza, type: node.tipo, color: node.total >= 0 ? 'text-slate-900' : 'text-red-600' });
      if (node.children) node.children.forEach(child => traverse(child, depth + 1));
    };
    roots.forEach(root => traverse(root));
    flatReport.push({ id: 'result', label: '(=) RESULTADO DO EXERCÍCIO', monthly: totalResultadoMonthly, total: totalResultado, percentage: hasValidBase ? Number(((totalResultado / baseValue) * 100).toFixed(2)) : 0, depth: 0, isGroup: true, isTotal: true, color: totalResultado >= 0 ? 'text-emerald-600' : 'text-red-600' });
    return flatReport;
  } else {
    const rollup = (node) => {
      if (node.tipo === 'GRUPO') {
        node.children.sort((a, b) => a.ordem - b.ordem);
        let sum = 0;
        node.children.forEach(child => { sum += rollup(child); });
        node.value = sum;
      }
      return node.value;
    };
    roots.sort((a, b) => a.ordem - b.ordem);
    let totalResultado = 0;
    roots.forEach(root => { totalResultado += rollup(root); });

    let baseValue = roots.length > 0 ? roots[0].value : 0;
    const hasValidBase = baseValue && isFinite(baseValue) && baseValue !== 0;
    const calcPct = (node) => { node.percentage = hasValidBase ? Number(((node.value / baseValue) * 100).toFixed(2)) : 0; node.children.forEach(calcPct); };
    roots.forEach(calcPct);

    const flatReport = [];
    const traverse = (node, depth = 0) => {
      flatReport.push({ id: node.id, label: node.nome, value: node.value, displayValue: Math.abs(node.value), percentage: node.percentage, depth, isGroup: node.tipo === 'GRUPO', natureza: node.natureza, type: node.tipo, color: node.value >= 0 ? 'text-slate-900' : 'text-red-600' });
      if (node.children) node.children.forEach(child => traverse(child, depth + 1));
    };
    roots.forEach(root => traverse(root));
    flatReport.push({ id: 'result', label: '(=) RESULTADO DO EXERCÍCIO', value: totalResultado, displayValue: totalResultado, percentage: hasValidBase ? Number(((totalResultado / baseValue) * 100).toFixed(2)) : 0, depth: 0, isGroup: true, isTotal: true, color: totalResultado >= 0 ? 'text-emerald-600' : 'text-red-600' });
    return flatReport;
  }
}

export async function getRelatorioDRE(body) {
  const { empresaId, startDate, endDate } = body;
  if (!empresaId || !startDate || !endDate) throw new Error('Missing parameters');
  const allowedIds = await getUserAllowedEmpresaIds(body._user?.email);
  if (!allowedIds.includes(empresaId)) throw new Error('Acesso negado: empresa_id não permitido');

  const [structure, categories] = await Promise.all([
    dbFilter('dre_estrutura', { empresa_id: empresaId }, 'ordem'),
    dbFilter('categorias', { empresa_id: empresaId })
  ]);

  const { nodeMap, categoryToNodeMap } = buildDreNodeMap(structure, categories, false);

  const groupedResult = await pool.query(
    `SELECT categoria_id, tipo, SUM(valor) as total
     FROM lancamentos
     WHERE empresa_id = $1 AND data_competencia >= $2 AND data_competencia <= $3 AND categoria_id IS NOT NULL
     GROUP BY categoria_id, tipo`,
    [empresaId, startDate, endDate]
  );
  groupedResult.rows.forEach(row => {
    const nodes = categoryToNodeMap.get(row.categoria_id);
    if (nodes) {
      let val = Number(row.total);
      if (row.tipo === 'saida') val = -val;
      nodes.forEach(node => { node.value += val; });
    }
  });

  await applyDreSpecialItems(nodeMap, categoryToNodeMap, categories, empresaId, { startDate, endDate }, false);
  return rollupAndFlatten(nodeMap, false);
}

export async function getRelatorioDREMensal(body) {
  const { empresaId, year } = body;
  if (!empresaId) throw new Error('Missing empresaId');

  const allowedIds = await getUserAllowedEmpresaIds(body._user?.email);
  if (!allowedIds.includes(empresaId)) {
    throw new Error('Acesso negado: empresa_id não permitido');
  }

  const [structure, categories] = await Promise.all([
    dbFilter('dre_estrutura', { empresa_id: empresaId }, 'ordem'),
    dbFilter('categorias', { empresa_id: empresaId })
  ]);

  const useYear = year && year !== 'todos';
  const { nodeMap, categoryToNodeMap } = buildDreNodeMap(structure, categories, true);

  let groupedResult;
  if (useYear) {
    groupedResult = await pool.query(
      `SELECT categoria_id, tipo, EXTRACT(MONTH FROM data_competencia::date) as mes, SUM(valor) as total
       FROM lancamentos
       WHERE empresa_id = $1 AND EXTRACT(YEAR FROM data_competencia::date) = $2 AND categoria_id IS NOT NULL
       GROUP BY categoria_id, tipo, mes`,
      [empresaId, Number(year)]
    );
  } else {
    groupedResult = await pool.query(
      `SELECT categoria_id, tipo, EXTRACT(MONTH FROM data_competencia::date) as mes, SUM(valor) as total
       FROM lancamentos
       WHERE empresa_id = $1 AND categoria_id IS NOT NULL
       GROUP BY categoria_id, tipo, mes`,
      [empresaId]
    );
  }

  groupedResult.rows.forEach(row => {
    const nodes = categoryToNodeMap.get(row.categoria_id);
    if (nodes) {
      const mes = Number(row.mes);
      let val = Number(row.total);
      if (row.tipo === 'saida') val = -val;
      nodes.forEach(node => { node.monthly[mes] += val; });
    }
  });

  await applyDreSpecialItems(nodeMap, categoryToNodeMap, categories, empresaId, { year, useYear }, true);
  return rollupAndFlatten(nodeMap, true);
}

export async function getRelatorioDespesasCategoria(body) {
  const { empresaId, startDate, endDate } = body;
  const allowedIds = await getUserAllowedEmpresaIds(body._user?.email);
  if (!allowedIds.includes(empresaId)) throw new Error('Acesso negado: empresa_id não permitido');

  const { rows } = await pool.query(
    `SELECT COALESCE(c.nome, 'Sem Categoria') as categoria_nome,
            COALESCE(SUM(l.valor), 0) as total
     FROM lancamentos l
     LEFT JOIN categorias c ON c.id = l.categoria_id AND c.empresa_id = $1
     WHERE l.empresa_id = $1 AND l.tipo = 'saida' AND l.status = 'pago'
       AND (l.is_contabil IS NULL OR l.is_contabil = false)
       AND l.data_pagamento >= $2 AND l.data_pagamento <= $3
     GROUP BY c.nome
     ORDER BY total DESC`,
    [empresaId, startDate, endDate]
  );

  const totalExpenses = rows.reduce((s, r) => s + Number(r.total), 0);
  const report = rows.map(r => ({
    name: r.categoria_nome,
    value: Number(r.total),
    percentage: totalExpenses ? (Number(r.total) / totalExpenses) * 100 : 0
  }));

  return { data: report, total: totalExpenses };
}

export async function getRelatorioReceitasCliente(body) {
  const { empresaId, startDate, endDate } = body;
  const allowedIds = await getUserAllowedEmpresaIds(body._user?.email);
  if (!allowedIds.includes(empresaId)) throw new Error('Acesso negado: empresa_id não permitido');

  const { rows } = await pool.query(
    `SELECT COALESCE(co.nome, 'Consumidor Final / Não Identificado') as cliente_nome,
            COALESCE(SUM(l.valor), 0) as total
     FROM lancamentos l
     LEFT JOIN contatos co ON co.id = l.contato_id AND co.empresa_id = $1
     WHERE l.empresa_id = $1 AND l.tipo = 'entrada' AND l.status = 'pago'
       AND (l.is_contabil IS NULL OR l.is_contabil = false)
       AND l.data_pagamento >= $2 AND l.data_pagamento <= $3
     GROUP BY co.nome
     ORDER BY total DESC`,
    [empresaId, startDate, endDate]
  );

  const totalRevenue = rows.reduce((s, r) => s + Number(r.total), 0);
  const report = rows.map(r => ({
    name: r.cliente_nome,
    value: Number(r.total),
    percentage: totalRevenue ? (Number(r.total) / totalRevenue) * 100 : 0
  }));

  return { data: report, total: totalRevenue };
}

export async function getAtivoDetalhes(body) {
  const { ativoId } = body;
  if (!ativoId) throw new Error('ativoId is required');

  const assetRes = await pool.query(`SELECT * FROM "patrimonio_ativos" WHERE "id" = $1`, [ativoId]);
  if (assetRes.rows.length === 0) throw new Error('Ativo não encontrado');
  const asset = assetRes.rows[0];

  const allowedIds = await getUserAllowedEmpresaIds(body._user?.email);
  if (!allowedIds.includes(asset.empresa_id)) {
    throw new Error('Acesso negado: empresa_id não permitido');
  }

  const historyRes = await pool.query(
    `SELECT * FROM "patrimonio_depreciacao" WHERE "ativo_id" = $1 ORDER BY "data_referencia" DESC`,
    [ativoId]
  );
  const history = historyRes.rows;

  const totalDep = history.reduce((sum, h) => sum + Number(h.valor), 0);
  const valorAtual = Number(asset.valor_aquisicao) - totalDep;

  return { asset, history, totalDep, valorAtual };
}

export async function getBalancoPatrimonial(body) {
  const { empresaId, dataReferencia } = body;
  if (!empresaId) throw new Error('empresaId é obrigatório');
  const allowedIds = await getUserAllowedEmpresaIds(body._user?.email);
  if (!allowedIds.includes(empresaId)) throw new Error('Acesso negado: empresa_id não permitido');

  const refDate = dataReferencia ? new Date(dataReferencia + 'T23:59:59') : new Date();
  const refDateStr = dataReferencia || new Date().toISOString().split('T')[0];
  const umAnoDepois = new Date(refDate);
  umAnoDepois.setFullYear(umAnoDepois.getFullYear() + 1);
  const umAnoDepoisStr = umAnoDepois.toISOString().split('T')[0];

  const [
    { rows: contasRows },
    { rows: caixaCalcRows },
    { rows: estoqueRows },
    { rows: receberCPRows },
    { rows: receberLPRows },
    { rows: imobRows },
    { rows: pagarRows },
    { rows: faturaRows },
    { rows: emprestimosRows },
    { rows: rotativoRows },
    { rows: finimpCPRows },
    { rows: finimpLPRows },
    { rows: dreAcumuladoRows },
    { rows: empresaPlRows }
  ] = await Promise.all([
    pool.query(
      `SELECT id, nome, tipo, COALESCE(saldo_inicial, 0) as saldo_inicial, data_saldo_inicial FROM contas WHERE empresa_id = $1 AND ativa = true`,
      [empresaId]
    ),
    pool.query(
      `SELECT c.id as conta_id,
              COALESCE(SUM(CASE WHEN l.tipo = 'entrada' THEN l.valor ELSE 0 END), 0) as entradas,
              COALESCE(SUM(CASE WHEN l.tipo = 'saida' THEN l.valor ELSE 0 END), 0) as saidas
       FROM contas c
       LEFT JOIN lancamentos l ON l.conta_id = c.id AND l.empresa_id = c.empresa_id AND l.status = 'pago' AND l.data_pagamento <= $2
       WHERE c.empresa_id = $1 AND c.ativa = true
       GROUP BY c.id`,
      [empresaId, refDateStr]
    ),
    pool.query(
      `SELECT COALESCE(SUM(valor_total), 0) as total FROM estoque_saldos WHERE empresa_id = $1 AND quantidade > 0`,
      [empresaId]
    ),
    // Contas a receber CP: vence em até 12 meses (inclui vencidos e a vencer)
    pool.query(
      `SELECT COALESCE(SUM(valor), 0) as total, COUNT(*) as qtd FROM lancamentos
       WHERE empresa_id = $1 AND tipo = 'entrada' AND status IN ('pendente', 'em_atraso')
         AND data_vencimento IS NOT NULL AND data_vencimento <= $2`,
      [empresaId, umAnoDepoisStr]
    ),
    // Contas a receber LP: vence acima de 12 meses
    pool.query(
      `SELECT COALESCE(SUM(valor), 0) as total FROM lancamentos
       WHERE empresa_id = $1 AND tipo = 'entrada' AND status IN ('pendente', 'em_atraso')
         AND data_vencimento > $2`,
      [empresaId, umAnoDepoisStr]
    ),
    pool.query(`
      SELECT a.categoria,
             SUM(a.valor_aquisicao) as valor_aquisicao,
             SUM(COALESCE(d.dep_acumulada, 0)) as depreciacao_acumulada,
             SUM(GREATEST(a.valor_aquisicao - COALESCE(d.dep_acumulada, 0), 0)) as valor_contabil
      FROM patrimonio_ativos a
      LEFT JOIN (
        SELECT ativo_id, SUM(valor) as dep_acumulada
        FROM patrimonio_depreciacao
        WHERE empresa_id = $1 AND data_referencia <= $2
        GROUP BY ativo_id
      ) d ON d.ativo_id = a.id
      WHERE a.empresa_id = $1 AND a.status NOT IN ('baixado', 'vendido')
      GROUP BY a.categoria
      ORDER BY a.categoria
    `, [empresaId, refDateStr]),
    pool.query(
      `SELECT COALESCE(SUM(valor), 0) as total, COUNT(*) as qtd FROM lancamentos
       WHERE empresa_id = $1 AND tipo = 'saida' AND status IN ('pendente', 'em_atraso')
       AND is_contabil IS NOT TRUE AND cartao_id IS NULL AND data_vencimento <= $2`,
      [empresaId, refDateStr]
    ),
    pool.query(
      `SELECT COALESCE(SUM(fatura_valor), 0) as total, COUNT(*) as qtd
       FROM (
         SELECT f.id,
                COALESCE(
                  (SELECT SUM(l.valor) FROM lancamentos l WHERE l.fatura_id = f.id AND l.empresa_id = f.empresa_id AND l.status != 'pago'),
                  f.valor_total
                ) as fatura_valor
         FROM faturas f
         WHERE f.empresa_id = $1 AND f.status NOT IN ('paga', 'pago') AND f.data_vencimento <= $2
       ) sub`,
      [empresaId, refDateStr]
    ),
    pool.query(
      `SELECT id, descricao, parcelas_planejadas, status FROM emprestimos WHERE empresa_id = $1 AND status = 'ativo'`,
      [empresaId]
    ),
    pool.query(
      `SELECT COALESCE(SUM(CAST(saldo_devedor AS NUMERIC)), 0) as total FROM credito_rotativo
       WHERE empresa_id = $1 AND (situacao IS NULL OR situacao != 'quitado')`,
      [empresaId]
    ),
    // FINIMP CP: vence em até 12 meses
    pool.query(
      `SELECT COALESCE(SUM(CAST(valor_financiar_brl AS NUMERIC)), 0) as total FROM finimp
       WHERE empresa_id = $1
         AND (status IS NULL OR status NOT IN ('liquidado', 'cancelado'))
         AND data_final IS NOT NULL AND data_final <= $2`,
      [empresaId, umAnoDepoisStr]
    ),
    // FINIMP LP: vence além de 12 meses ou sem data (tratamento conservador)
    pool.query(
      `SELECT COALESCE(SUM(CAST(valor_financiar_brl AS NUMERIC)), 0) as total FROM finimp
       WHERE empresa_id = $1
         AND (status IS NULL OR status NOT IN ('liquidado', 'cancelado'))
         AND (data_final IS NULL OR data_final > $2)`,
      [empresaId, umAnoDepoisStr]
    ),
    // FAF-08: resultado acumulado do DRE até a data de referência (proxy do PL)
    pool.query(
      `SELECT COALESCE(SUM(CASE WHEN tipo = 'entrada' THEN valor ELSE -valor END), 0) as resultado
       FROM lancamentos
       WHERE empresa_id = $1 AND status = 'pago'
         AND data_competencia <= $2
         AND (is_contabil IS NULL OR is_contabil = false)`,
      [empresaId, refDateStr]
    ),
    // FAF-08: capital social explicitamente cadastrado na empresa
    pool.query(
      `SELECT COALESCE(capital_social, 0) as capital_social FROM empresas WHERE id = $1`,
      [empresaId]
    )
  ]);

  const caixaCalcMap = new Map(caixaCalcRows.map(r => [r.conta_id, r]));

  const caixaItems = contasRows.map(c => {
    const calc = caixaCalcMap.get(c.id) || { entradas: 0, saidas: 0 };
    const saldo = Number(c.saldo_inicial || 0) + Number(calc.entradas) - Number(calc.saidas);
    return { nome: c.nome, valor: saldo };
  });
  const totalCaixa = caixaItems.reduce((s, i) => s + i.valor, 0);
  const totalEstoque = Number(estoqueRows[0].total);
  const totalReceberCP = Number(receberCPRows[0].total);
  const qtdReceberCP = Number(receberCPRows[0].qtd);
  const totalReceberLP = Number(receberLPRows[0].total);
  const totalAtivoCirculante = totalCaixa + totalEstoque + totalReceberCP;

  const totalImobilizadoBruto = imobRows.reduce((s, r) => s + Number(r.valor_aquisicao), 0);
  const totalDepreciacao = imobRows.reduce((s, r) => s + Number(r.depreciacao_acumulada), 0);
  const totalImobilizadoLiquido = totalImobilizadoBruto - totalDepreciacao;
  const totalAtivoNaoCirculante = totalImobilizadoLiquido + totalReceberLP;

  const totalPagar = Number(pagarRows[0].total);
  const totalFaturas = Number(faturaRows[0].total);

  let totalEmprestimoCP = 0;
  let totalEmprestimoLP = 0;
  emprestimosRows.forEach(emp => {
    const parcelas = emp.parcelas_planejadas || [];
    parcelas.forEach(p => {
      if (p.status === 'pago' || p.status === 'paga') return;
      const venc = p.data_vencimento ? new Date(p.data_vencimento) : null;
      const valor = Number(p.valor) || 0;
      if (!venc || venc <= umAnoDepois) {
        totalEmprestimoCP += valor;
      } else {
        totalEmprestimoLP += valor;
      }
    });
  });

  const totalRotativo = Number(rotativoRows[0].total);
  const totalFinimpCP = Number(finimpCPRows[0].total);
  const totalFinimpLP = Number(finimpLPRows[0].total);
  const totalPassivoCirculante = totalPagar + totalFaturas + totalEmprestimoCP + totalRotativo + totalFinimpCP;

  const totalPassivoNaoCirculante = totalEmprestimoLP + totalFinimpLP;

  const totalAtivo = totalAtivoCirculante + totalAtivoNaoCirculante;
  const totalPassivo = totalPassivoCirculante + totalPassivoNaoCirculante;

  // FAF-08: PL calculado independentemente (NBC TG 26) — não como resíduo A-P
  const resultadoAcumulado = Number(dreAcumuladoRows[0].resultado);
  const capitalSocial = Number(empresaPlRows[0]?.capital_social || 0);
  const patrimonioLiquidoCalculado = capitalSocial + resultadoAcumulado;
  const diferencaBalanco = totalAtivo - (totalPassivo + patrimonioLiquidoCalculado);

  return {
    ativoCirculante: {
      caixa: { items: caixaItems, total: totalCaixa },
      estoques: { total: totalEstoque },
      contasReceber: { total: totalReceberCP, qtd: qtdReceberCP },
      total: totalAtivoCirculante
    },
    ativoNaoCirculante: {
      imobilizado: {
        items: imobRows.map(r => ({ categoria: r.categoria, valorAquisicao: Number(r.valor_aquisicao), depreciacao: Number(r.depreciacao_acumulada), valorContabil: Number(r.valor_contabil) })),
        totalBruto: totalImobilizadoBruto, totalDepreciacao, totalLiquido: totalImobilizadoLiquido
      },
      recebiveisLP: { total: totalReceberLP },
      total: totalAtivoNaoCirculante
    },
    passivoCirculante: {
      contasPagar: { total: totalPagar },
      faturasCartao: { total: totalFaturas },
      emprestimosCP: { total: totalEmprestimoCP },
      creditoRotativo: { total: totalRotativo },
      finimpCP: { total: totalFinimpCP },
      total: totalPassivoCirculante
    },
    passivoNaoCirculante: {
      emprestimosLP: { total: totalEmprestimoLP },
      finimp: { total: totalFinimpLP },
      total: totalPassivoNaoCirculante
    },
    patrimonioLiquido: {
      capitalSocial,
      resultadoAcumulado,
      total: patrimonioLiquidoCalculado
    },
    totalAtivo,
    totalPassivo,
    totalPassivoEPL: totalPassivo + patrimonioLiquidoCalculado,
    consistencia: {
      ok: Math.abs(diferencaBalanco) < 0.01,
      diferenca: diferencaBalanco
    },
    dataReferencia: refDateStr
  };
}

// [REGIME: CAIXA] — usa data_vencimento dos lançamentos pendentes como proxy de data futura de pagamento
export async function getProjecaoFluxoCaixa(body) {
  const { empresaId, horizonte = 90 } = body;
  if (!empresaId) throw new Error('empresaId é obrigatório');
  const allowedIds = await getUserAllowedEmpresaIds(body._user?.email);
  if (!allowedIds.includes(empresaId)) throw new Error('Acesso negado: empresa_id não permitido');

  const hoje = new Date();
  hoje.setHours(0, 0, 0, 0);
  const hojeStr = hoje.toISOString().split('T')[0];
  const dataFim = new Date(hoje);
  dataFim.setDate(dataFim.getDate() + Number(horizonte));
  const dataFimStr = dataFim.toISOString().split('T')[0];

  const [{ rows: [saldoRow] }, { rows: pendentes }, { rows: faturasPendentes }] = await Promise.all([
    // Saldo real atual — soma de todos os lançamentos pagos (regime caixa)
    pool.query(
      `SELECT COALESCE(SUM(CASE WHEN tipo = 'entrada' THEN valor ELSE -valor END), 0) as saldo_atual
       FROM lancamentos
       WHERE empresa_id = $1 AND status = 'pago'
         AND (is_contabil IS NULL OR is_contabil = false)`,
      [empresaId]
    ),
    // Lançamentos pendentes com vencimento no horizonte (excluindo cartão — cobertos pelas faturas)
    pool.query(
      `SELECT l.tipo, l.valor, l.data_vencimento, l.descricao,
              COALESCE(c.nome, 'Sem Categoria') as categoria_nome
       FROM lancamentos l
       LEFT JOIN categorias c ON c.id = l.categoria_id AND c.empresa_id = l.empresa_id
       WHERE l.empresa_id = $1 AND l.status = 'pendente'
         AND l.data_vencimento BETWEEN $2 AND $3
         AND (l.is_contabil IS NULL OR l.is_contabil = false)
         AND l.cartao_id IS NULL
       ORDER BY l.data_vencimento`,
      [empresaId, hojeStr, dataFimStr]
    ),
    // Faturas de cartão pendentes no horizonte
    pool.query(
      `SELECT data_vencimento, COALESCE(valor_total, 0) as valor_total
       FROM faturas
       WHERE empresa_id = $1 AND status NOT IN ('paga', 'pago')
         AND data_vencimento BETWEEN $2 AND $3`,
      [empresaId, hojeStr, dataFimStr]
    )
  ]);

  const saldoAtual = Number(saldoRow.saldo_atual);

  // Agrupar por semana (7 dias corridos a partir de hoje)
  const periodos = {};
  const addToPeriod = (dataStr, tipo, valor, descricao) => {
    const d = new Date(dataStr + 'T12:00:00');
    const diffDays = Math.max(0, Math.floor((d - hoje) / (1000 * 60 * 60 * 24)));
    const weekNum = Math.floor(diffDays / 7);
    const weekStart = new Date(hoje);
    weekStart.setDate(weekStart.getDate() + weekNum * 7);
    const weekEnd = new Date(weekStart);
    weekEnd.setDate(weekEnd.getDate() + 6);
    const key = weekStart.toISOString().split('T')[0];
    if (!periodos[key]) {
      periodos[key] = { periodo: key, periodo_fim: weekEnd.toISOString().split('T')[0], entradas: 0, saidas: 0 };
    }
    if (tipo === 'entrada') {
      periodos[key].entradas += Number(valor);
    } else {
      periodos[key].saidas += Number(valor);
    }
  };

  pendentes.forEach(l => addToPeriod(l.data_vencimento, l.tipo, l.valor, l.descricao || l.categoria_nome));
  faturasPendentes.forEach(f => addToPeriod(f.data_vencimento, 'saida', f.valor_total, 'Fatura de Cartão'));

  // Calcular saldo projetado acumulado
  let saldoAcum = saldoAtual;
  const projecao = Object.values(periodos)
    .sort((a, b) => a.periodo.localeCompare(b.periodo))
    .map(p => {
      saldoAcum = parseFloat((saldoAcum + p.entradas - p.saidas).toFixed(2));
      return { ...p, entradas: parseFloat(p.entradas.toFixed(2)), saidas: parseFloat(p.saidas.toFixed(2)), saldo_projetado: saldoAcum, negativo: saldoAcum < 0 };
    });

  const alertas = projecao.filter(p => p.negativo).map(p => ({ periodo: p.periodo, saldo_projetado: p.saldo_projetado }));

  return {
    saldo_atual: saldoAtual,
    horizonte: Number(horizonte),
    projecao,
    alertas,
    total_entradas_previstas: parseFloat(projecao.reduce((s, p) => s + p.entradas, 0).toFixed(2)),
    total_saidas_previstas: parseFloat(projecao.reduce((s, p) => s + p.saidas, 0).toFixed(2))
  };
}

export async function getRelatorioVendas(body) {
  const { empresaId, dataInicio, dataFim, canal } = body;
  if (!empresaId || !dataInicio || !dataFim) {
    throw new Error('empresaId, dataInicio e dataFim são obrigatórios');
  }
  const allowedIds = await getUserAllowedEmpresaIds(body._user?.email);
  if (!allowedIds.includes(empresaId)) throw new Error('Acesso negado: empresa_id não permitido');

  let query = `
    SELECT 
      nf.id as nf_id, nf.nnf, nf.serie, nf.dh_emi, nf.dest_x_nome, nf.dest_cnpj, nf.dest_cpf,
      nfi.id as item_id, nfi.c_prod, nfi.x_prod, nfi.q_com, nfi.v_un_com, nfi.v_prod, nfi.v_desc,
      ns.nome_canal as canal,
      COALESCE(em_agg.custo_total, 0) as custo_total,
      em_agg.produto_nome, em_agg.produto_sku, em_agg.produto_id
    FROM notas_fiscais nf
    JOIN notas_fiscais_itens nfi ON nfi.nota_fiscal_id = nf.id
    LEFT JOIN nf_series ns ON ns.empresa_id = nf.empresa_id AND ns.serie = nf.serie
    LEFT JOIN LATERAL (
      SELECT 
        SUM(em.custo_total) as custo_total,
        (array_agg(p.nome ORDER BY p.nome))[1] as produto_nome,
        (array_agg(p.sku ORDER BY p.sku))[1] as produto_sku,
        (array_agg(em.produto_id ORDER BY em.produto_id))[1] as produto_id
      FROM estoque_movimentacoes em
      LEFT JOIN produtos p ON p.id = em.produto_id
      WHERE em.nota_fiscal_id = nf.id AND em.nota_fiscal_item_id = nfi.id AND em.tipo = 'saida_nfe'
    ) em_agg ON true
    WHERE nf.empresa_id = $1
      AND (nf.dh_emi AT TIME ZONE 'America/Sao_Paulo') >= $2 AND (nf.dh_emi AT TIME ZONE 'America/Sao_Paulo') <= $3
      AND EXISTS (SELECT 1 FROM estoque_movimentacoes em2 WHERE em2.nota_fiscal_id = nf.id AND em2.tipo = 'saida_nfe')
  `;
  const params = [empresaId, dataInicio, dataFim];

  if (canal) {
    params.push(canal);
    query += ` AND ns.nome_canal = $${params.length}`;
  }

  query += ` ORDER BY nf.dh_emi DESC, nf.nnf, nfi.n_item`;

  const { rows } = await pool.query(query, params);

  const itens = rows.map(r => {
    const vProd = parseFloat(r.v_prod) || 0;
    const vDesc = parseFloat(r.v_desc) || 0;
    const receitaLiquida = vProd - vDesc;
    const custoTotal = parseFloat(r.custo_total) || 0;
    const margem = receitaLiquida - custoTotal;
    const margemPercentual = receitaLiquida !== 0 ? (margem / receitaLiquida) * 100 : 0;

    return {
      nf_id: r.nf_id,
      nnf: r.nnf,
      serie: r.serie,
      canal: r.canal || '',
      data_emissao: r.dh_emi,
      cliente: r.dest_x_nome || '',
      cliente_doc: r.dest_cnpj || r.dest_cpf || '',
      item_id: r.item_id,
      codigo_produto: r.c_prod || '',
      descricao_nfe: r.x_prod || '',
      produto_interno: r.produto_nome || null,
      sku_interno: r.produto_sku || null,
      produto_id: r.produto_id || null,
      quantidade: parseFloat(r.q_com) || 0,
      valor_unitario: parseFloat(r.v_un_com) || 0,
      valor_total: vProd,
      desconto: vDesc,
      receita_liquida: receitaLiquida,
      custo_total: custoTotal,
      margem,
      margem_percentual: parseFloat(margemPercentual.toFixed(2))
    };
  });

  const nfIds = new Set();
  let totalReceita = 0;
  let totalDesconto = 0;
  let totalCusto = 0;

  for (const item of itens) {
    nfIds.add(item.nf_id);
    totalReceita += item.valor_total;
    totalDesconto += item.desconto;
    totalCusto += item.custo_total;
  }

  const totalReceitaLiquida = totalReceita - totalDesconto;
  const totalMargem = totalReceitaLiquida - totalCusto;

  const kpis = {
    totalReceita: parseFloat(totalReceita.toFixed(2)),
    totalDesconto: parseFloat(totalDesconto.toFixed(2)),
    totalReceitaLiquida: parseFloat(totalReceitaLiquida.toFixed(2)),
    totalCusto: parseFloat(totalCusto.toFixed(2)),
    totalMargem: parseFloat(totalMargem.toFixed(2)),
    margemPercentual: totalReceitaLiquida !== 0 ? parseFloat(((totalMargem / totalReceitaLiquida) * 100).toFixed(2)) : 0,
    totalNFs: nfIds.size,
    totalItens: itens.length
  };

  const produtoMap = new Map();
  for (const item of itens) {
    const key = item.produto_id || item.codigo_produto || item.item_id;
    if (!produtoMap.has(key)) {
      produtoMap.set(key, {
        produto_id: item.produto_id || '',
        produto_nome: item.produto_interno || item.descricao_nfe,
        sku: item.sku_interno || item.codigo_produto || '',
        quantidade_total: 0,
        receita_total: 0,
        desconto_total: 0,
        receita_liquida: 0,
        custo_total: 0,
        margem: 0,
        margem_percentual: 0,
        num_vendas: 0
      });
    }
    const p = produtoMap.get(key);
    p.quantidade_total += item.quantidade;
    p.receita_total += item.valor_total;
    p.desconto_total += item.desconto;
    p.receita_liquida += item.receita_liquida;
    p.custo_total += item.custo_total;
    p.num_vendas += 1;
  }

  const porProduto = Array.from(produtoMap.values()).map(p => {
    p.margem = p.receita_liquida - p.custo_total;
    p.margem_percentual = p.receita_liquida !== 0 ? parseFloat(((p.margem / p.receita_liquida) * 100).toFixed(2)) : 0;
    p.quantidade_total = parseFloat(p.quantidade_total.toFixed(4));
    p.receita_total = parseFloat(p.receita_total.toFixed(2));
    p.desconto_total = parseFloat(p.desconto_total.toFixed(2));
    p.receita_liquida = parseFloat(p.receita_liquida.toFixed(2));
    p.custo_total = parseFloat(p.custo_total.toFixed(2));
    p.margem = parseFloat(p.margem.toFixed(2));
    return p;
  }).sort((a, b) => b.receita_total - a.receita_total);

  const canalMap = new Map();
  for (const item of itens) {
    const key = `${item.canal || 'Sem Canal'}|${item.serie || ''}`;
    if (!canalMap.has(key)) {
      canalMap.set(key, {
        canal: item.canal || 'Sem Canal',
        serie: item.serie || '',
        quantidade_total: 0,
        receita_total: 0,
        desconto_total: 0,
        receita_liquida: 0,
        custo_total: 0,
        margem: 0,
        margem_percentual: 0,
        num_nfs: new Set(),
        num_itens: 0
      });
    }
    const c = canalMap.get(key);
    c.quantidade_total += item.quantidade;
    c.receita_total += item.valor_total;
    c.desconto_total += item.desconto;
    c.receita_liquida += item.receita_liquida;
    c.custo_total += item.custo_total;
    c.num_nfs.add(item.nf_id);
    c.num_itens += 1;
  }

  const porCanal = Array.from(canalMap.values()).map(c => {
    c.margem = c.receita_liquida - c.custo_total;
    c.margem_percentual = c.receita_liquida !== 0 ? parseFloat(((c.margem / c.receita_liquida) * 100).toFixed(2)) : 0;
    c.quantidade_total = parseFloat(c.quantidade_total.toFixed(4));
    c.receita_total = parseFloat(c.receita_total.toFixed(2));
    c.desconto_total = parseFloat(c.desconto_total.toFixed(2));
    c.receita_liquida = parseFloat(c.receita_liquida.toFixed(2));
    c.custo_total = parseFloat(c.custo_total.toFixed(2));
    c.margem = parseFloat(c.margem.toFixed(2));
    c.num_nfs = c.num_nfs.size;
    return c;
  }).sort((a, b) => b.receita_total - a.receita_total);

  return { kpis, itens, porProduto, porCanal };
}
