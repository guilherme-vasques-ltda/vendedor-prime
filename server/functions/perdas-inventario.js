import { v4 as uuidv4 } from 'uuid';
import { pool, insertRecord } from '../utils/db.js';
import { getUserAllowedEmpresaIds } from '../routes/entities.js';
import { calcularCustoMedioNaData } from '../routes/estoque.js';
import { buscarAliquotasTributarias } from './helpers.js';

async function registrarBaixaPorPerda(body) {
  const { empresaId, depositoId, produtoId, quantidade, motivo, observacao, documentos, _user } = body;
  if (!empresaId || !depositoId || !produtoId || !quantidade || !motivo) {
    throw new Error('empresaId, depositoId, produtoId, quantidade e motivo são obrigatórios');
  }

  const allowedIds = await getUserAllowedEmpresaIds(_user.email);
  if (!allowedIds.includes(empresaId)) throw new Error('Acesso negado');

  const qtd = Number(quantidade);
  if (qtd <= 0) throw new Error('Quantidade deve ser maior que zero');

  const client = await pool.connect();
  try {
    await client.query('BEGIN');

    const { rows: depRows } = await client.query('SELECT id FROM estoque_depositos WHERE id = $1 AND empresa_id = $2', [depositoId, empresaId]);
    if (!depRows.length) throw new Error('Depósito não encontrado');

    const { rows: prodRows } = await client.query('SELECT id, nome, sku FROM produtos WHERE id = $1 AND empresa_id = $2', [produtoId, empresaId]);
    if (!prodRows.length) throw new Error('Produto não encontrado');

    const dataMov = new Date().toISOString().substring(0, 10);
    const d = new Date(dataMov);
    const periodo = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
    await client.query('SELECT pg_advisory_xact_lock(hashtext($1 || $2))', [empresaId, periodo]);
    const { rows: fechRows } = await client.query(
      `SELECT id FROM estoque_fechamentos WHERE empresa_id = $1 AND periodo = $2 AND status = 'fechado'`,
      [empresaId, periodo]
    );
    if (fechRows.length > 0) throw new Error(`Período ${periodo} está fechado.`);

    const { rows: saldoRows } = await client.query(
      'SELECT * FROM estoque_saldos WHERE empresa_id = $1 AND produto_id = $2 AND deposito_id = $3',
      [empresaId, produtoId, depositoId]
    );
    const saldoAtual = saldoRows.length > 0 ? saldoRows[0] : null;
    const qtdAnterior = saldoAtual ? Number(saldoAtual.quantidade) : 0;
    const custoMedioAnterior = saldoAtual ? Number(saldoAtual.custo_medio) : 0;


    const { aliquotaIcms, aliquotaPis, aliquotaCofins } = await buscarAliquotasTributarias(client, empresaId, produtoId);

    const valorTotal = qtd * custoMedioAnterior;
    const estornoIcms = valorTotal * (aliquotaIcms / 100);
    const estornoPis = valorTotal * (aliquotaPis / 100);
    const estornoCofins = valorTotal * (aliquotaCofins / 100);

    const custoUnit = custoMedioAnterior;
    const custoTotal = qtd * custoUnit;
    const novaQtd = qtdAnterior - qtd;
    const novoCustoMedio = custoMedioAnterior;
    const novoValorTotal = novaQtd * novoCustoMedio;

    const movId = uuidv4();
    await client.query(
      `INSERT INTO estoque_movimentacoes (id, empresa_id, produto_id, deposito_id, tipo, quantidade, custo_unitario, custo_total,
       custo_medio_anterior, custo_medio_posterior, quantidade_anterior, quantidade_posterior,
       data_movimento, referencia, motivo_perda, observacao_perda, estorno_icms, estorno_pis, estorno_cofins, aliquota_icms_entrada, usuario_id)
       VALUES ($1, $2, $3, $4, 'perda', $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16, $17, $18, $19, $20)`,
      [movId, empresaId, produtoId, depositoId, qtd, custoUnit, custoTotal,
       custoMedioAnterior, novoCustoMedio, qtdAnterior, novaQtd,
       dataMov, `Baixa por perda - ${motivo}`, motivo, observacao || null,
       estornoIcms, estornoPis, estornoCofins, aliquotaIcms, (_user.id || _user.email)]
    );

    if (saldoAtual) {
      await client.query(
        `UPDATE estoque_saldos SET quantidade = $1, custo_medio = $2, valor_total = $3, updated_at = NOW()
         WHERE empresa_id = $4 AND produto_id = $5 AND deposito_id = $6`,
        [novaQtd, novoCustoMedio, novoValorTotal, empresaId, produtoId, depositoId]
      );
    }

    if (documentos && Array.isArray(documentos) && documentos.length > 0) {
      for (const doc of documentos) {
        const docId = uuidv4();
        await client.query(
          `INSERT INTO estoque_perda_documentos (id, empresa_id, movimentacao_id, object_path, filename, content_type, size)
           VALUES ($1, $2, $3, $4, $5, $6, $7)`,
          [docId, empresaId, movId, doc.objectPath, doc.filename, doc.contentType || null, doc.size || null]
        );
      }
    }

    await client.query('COMMIT');

    const { rows: empresaRows } = await pool.query('SELECT * FROM empresas WHERE id = $1', [empresaId]);
    const empresa = empresaRows[0] || {};

    return {
      success: true,
      movimentacao_id: movId,
      produto: prodRows[0],
      quantidade: qtd,
      custo_unitario: custoUnit,
      valor_total: valorTotal,
      motivo,
      observacao: observacao || null,
      estorno: {
        icms: Number(estornoIcms.toFixed(2)),
        pis: Number(estornoPis.toFixed(2)),
        cofins: Number(estornoCofins.toFixed(2)),
        total: Number((estornoIcms + estornoPis + estornoCofins).toFixed(2)),
        aliquota_icms: aliquotaIcms,
      },
      nfe_dados: {
        cfop: '5.927',
        natureza_operacao: 'Lançamento efetuado a título de baixa de estoque',
        destinatario: {
          razao_social: empresa.razao_social || empresa.nome || '',
          cnpj: empresa.cnpj || '',
          ie: empresa.ie || '',
          endereco: empresa.endereco || '',
        },
        informacoes_adicionais: `Baixa de estoque por ${motivo}. Produto: ${prodRows[0].nome} (SKU: ${prodRows[0].sku || 'N/A'}). Qtd: ${qtd}. Valor: R$ ${valorTotal.toFixed(2)}. Estorno ICMS: R$ ${estornoIcms.toFixed(2)}. Estorno PIS: R$ ${estornoPis.toFixed(2)}. Estorno COFINS: R$ ${estornoCofins.toFixed(2)}.`,
      },
    };
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
  }
}

async function getHistoricoPerdas(body) {
  const { empresaId, filtros, _user } = body;
  if (!empresaId) throw new Error('empresaId é obrigatório');

  const allowedIds = await getUserAllowedEmpresaIds(_user.email);
  if (!allowedIds.includes(empresaId)) throw new Error('Acesso negado');

  let whereClause = `em.empresa_id = $1 AND em.tipo = 'perda'`;
  const params = [empresaId];
  let paramIdx = 2;

  if (filtros) {
    if (filtros.motivo) {
      whereClause += ` AND em.motivo_perda = $${paramIdx}`;
      params.push(filtros.motivo);
      paramIdx++;
    }
    if (filtros.produtoId) {
      whereClause += ` AND em.produto_id = $${paramIdx}`;
      params.push(filtros.produtoId);
      paramIdx++;
    }
    if (filtros.dataInicio) {
      whereClause += ` AND em.data_movimento >= $${paramIdx}`;
      params.push(filtros.dataInicio);
      paramIdx++;
    }
    if (filtros.dataFim) {
      whereClause += ` AND em.data_movimento <= $${paramIdx}`;
      params.push(filtros.dataFim);
      paramIdx++;
    }
    if (filtros.depositoId) {
      whereClause += ` AND em.deposito_id = $${paramIdx}`;
      params.push(filtros.depositoId);
      paramIdx++;
    }
  }

  const { rows } = await pool.query(
    `SELECT em.*, p.nome as produto_nome, p.sku as produto_sku, ed.nome as deposito_nome,
     (SELECT json_agg(json_build_object('id', pd.id, 'filename', pd.filename, 'object_path', pd.object_path, 'content_type', pd.content_type, 'size', pd.size))
      FROM estoque_perda_documentos pd WHERE pd.movimentacao_id = em.id) as documentos
     FROM estoque_movimentacoes em
     LEFT JOIN produtos p ON p.id = em.produto_id
     LEFT JOIN estoque_depositos ed ON ed.id = em.deposito_id
     WHERE ${whereClause}
     ORDER BY em.data_movimento DESC, em.created_at DESC`,
    params
  );

  let totalValor = 0, totalEstornoIcms = 0, totalEstornoPis = 0, totalEstornoCofins = 0;
  rows.forEach(r => {
    totalValor += Number(r.custo_total) || 0;
    totalEstornoIcms += Number(r.estorno_icms) || 0;
    totalEstornoPis += Number(r.estorno_pis) || 0;
    totalEstornoCofins += Number(r.estorno_cofins) || 0;
  });

  return {
    perdas: rows,
    totais: {
      quantidade_registros: rows.length,
      valor_total: Number(totalValor.toFixed(2)),
      estorno_icms: Number(totalEstornoIcms.toFixed(2)),
      estorno_pis: Number(totalEstornoPis.toFixed(2)),
      estorno_cofins: Number(totalEstornoCofins.toFixed(2)),
      estorno_total: Number((totalEstornoIcms + totalEstornoPis + totalEstornoCofins).toFixed(2)),
    }
  };
}

async function previewEstornoPerda(body) {
  const { empresaId, produtoId, depositoId, quantidade, _user } = body;
  if (!empresaId || !produtoId || !quantidade) throw new Error('empresaId, produtoId e quantidade são obrigatórios');

  const allowedIds = await getUserAllowedEmpresaIds(_user.email);
  if (!allowedIds.includes(empresaId)) throw new Error('Acesso negado');

  const qtd = Number(quantidade);

  let custoMedio = 0;
  if (depositoId) {
    const { rows: saldoRows } = await pool.query(
      `SELECT quantidade, custo_medio FROM estoque_saldos WHERE empresa_id = $1 AND produto_id = $2 AND deposito_id = $3`,
      [empresaId, produtoId, depositoId]
    );
    custoMedio = Number(saldoRows[0]?.custo_medio) || 0;
  } else {
    const { rows: saldoRows } = await pool.query(
      `SELECT SUM(quantidade) as qtd_total, 
       CASE WHEN SUM(quantidade) > 0 THEN SUM(valor_total) / SUM(quantidade) ELSE 0 END as custo_medio
       FROM estoque_saldos WHERE empresa_id = $1 AND produto_id = $2`,
      [empresaId, produtoId]
    );
    custoMedio = Number(saldoRows[0]?.custo_medio) || 0;
  }

  const { aliquotaIcms, aliquotaPis, aliquotaCofins } = await buscarAliquotasTributarias(pool, empresaId, produtoId);

  const valorTotal = qtd * custoMedio;
  const estornoIcms = valorTotal * (aliquotaIcms / 100);
  const estornoPis = valorTotal * (aliquotaPis / 100);
  const estornoCofins = valorTotal * (aliquotaCofins / 100);

  return {
    custo_medio: custoMedio,
    valor_total: Number(valorTotal.toFixed(2)),
    aliquota_icms: aliquotaIcms,
    aliquota_pis: aliquotaPis,
    aliquota_cofins: aliquotaCofins,
    estorno_icms: Number(estornoIcms.toFixed(2)),
    estorno_pis: Number(estornoPis.toFixed(2)),
    estorno_cofins: Number(estornoCofins.toFixed(2)),
    estorno_total: Number((estornoIcms + estornoPis + estornoCofins).toFixed(2)),
  };
}

async function criarInventario(body) {
  const { empresaId, depositoId, observacoes, _user } = body;
  if (!empresaId || !depositoId) throw new Error('empresaId e depositoId são obrigatórios');

  const allowedIds = await getUserAllowedEmpresaIds(_user.email);
  if (!allowedIds.includes(empresaId)) throw new Error('Acesso negado');

  const client = await pool.connect();
  try {
    await client.query('BEGIN');

    const { rows: depRows } = await client.query(
      'SELECT id, nome FROM estoque_depositos WHERE id = $1 AND empresa_id = $2',
      [depositoId, empresaId]
    );
    if (!depRows.length) throw new Error('Depósito não encontrado');

    const { rows: existingInv } = await client.query(
      `SELECT id FROM estoque_inventarios WHERE empresa_id = $1 AND deposito_id = $2 AND status IN ('rascunho', 'em_contagem')`,
      [empresaId, depositoId]
    );
    if (existingInv.length > 0) throw new Error('Já existe um inventário em andamento para este depósito. Finalize ou cancele antes de criar outro.');

    const inventarioId = uuidv4();
    const dataReferencia = new Date().toISOString().substring(0, 10);
    const userId = _user.id || _user.email;

    await client.query(
      `INSERT INTO estoque_inventarios (id, empresa_id, deposito_id, data_referencia, status, observacoes, usuario_id)
       VALUES ($1, $2, $3, $4, 'rascunho', $5, $6)`,
      [inventarioId, empresaId, depositoId, dataReferencia, observacoes || null, userId]
    );

    const { rows: produtosAtivos } = await client.query(
      `SELECT p.id, p.nome, p.sku FROM produtos p WHERE p.empresa_id = $1 AND p.ativo = true`,
      [empresaId]
    );

    const { rows: produtosSaldo } = await client.query(
      `SELECT DISTINCT s.produto_id, p.nome, p.sku
       FROM estoque_saldos s
       JOIN produtos p ON p.id = s.produto_id
       WHERE s.empresa_id = $1 AND s.deposito_id = $2 AND s.quantidade > 0
         AND s.produto_id NOT IN (SELECT id FROM produtos WHERE empresa_id = $1 AND ativo = true)`,
      [empresaId, depositoId]
    );

    const allProdutos = new Map();
    for (const p of produtosAtivos) {
      allProdutos.set(p.id, { id: p.id, nome: p.nome, sku: p.sku });
    }
    for (const p of produtosSaldo) {
      if (!allProdutos.has(p.produto_id)) {
        allProdutos.set(p.produto_id, { id: p.produto_id, nome: p.nome, sku: p.sku });
      }
    }

    let totalItens = 0;
    for (const [produtoId, prod] of allProdutos) {
      const { rows: saldoRows } = await client.query(
        'SELECT quantidade, custo_medio FROM estoque_saldos WHERE empresa_id = $1 AND produto_id = $2 AND deposito_id = $3',
        [empresaId, produtoId, depositoId]
      );
      const qtdSistema = saldoRows.length > 0 ? Number(saldoRows[0].quantidade) : 0;
      const custoMedio = saldoRows.length > 0 ? Number(saldoRows[0].custo_medio) : 0;

      const itemId = uuidv4();
      await client.query(
        `INSERT INTO estoque_inventario_itens (id, inventario_id, empresa_id, produto_id, produto_nome, produto_sku, quantidade_sistema, custo_medio_sistema)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8)`,
        [itemId, inventarioId, empresaId, produtoId, prod.nome, prod.sku, qtdSistema, custoMedio]
      );
      totalItens++;
    }

    await client.query(
      'UPDATE estoque_inventarios SET total_itens = $1, updated_at = NOW() WHERE id = $2',
      [totalItens, inventarioId]
    );

    await client.query('COMMIT');

    const { rows: [inventario] } = await pool.query('SELECT * FROM estoque_inventarios WHERE id = $1', [inventarioId]);
    return { ...inventario, deposito_nome: depRows[0].nome };
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
}

async function registrarContagem(body) {
  const { inventarioId, empresaId, contagens, _user } = body;
  if (!inventarioId || !empresaId || !contagens || !Array.isArray(contagens)) {
    throw new Error('inventarioId, empresaId e contagens são obrigatórios');
  }

  const allowedIds = await getUserAllowedEmpresaIds(_user.email);
  if (!allowedIds.includes(empresaId)) throw new Error('Acesso negado');

  const { rows: [inventario] } = await pool.query(
    'SELECT * FROM estoque_inventarios WHERE id = $1 AND empresa_id = $2',
    [inventarioId, empresaId]
  );
  if (!inventario) throw new Error('Inventário não encontrado');
  if (!['rascunho', 'em_contagem'].includes(inventario.status)) {
    throw new Error('Inventário não está em status que permite contagem');
  }

  const client = await pool.connect();
  try {
    await client.query('BEGIN');

    for (const c of contagens) {
      const qtdContada = Number(c.quantidadeContada);
      if (isNaN(qtdContada) || qtdContada < 0) throw new Error(`Quantidade contada inválida para produto ${c.produtoId}`);

      const { rows: itemRows } = await client.query(
        'SELECT * FROM estoque_inventario_itens WHERE inventario_id = $1 AND produto_id = $2',
        [inventarioId, c.produtoId]
      );
      if (!itemRows.length) throw new Error(`Produto ${c.produtoId} não encontrado no inventário`);

      const item = itemRows[0];
      const diferenca = qtdContada - Number(item.quantidade_sistema);

      await client.query(
        `UPDATE estoque_inventario_itens SET quantidade_contada = $1, contado = true, diferenca = $2, updated_at = NOW()
         WHERE inventario_id = $3 AND produto_id = $4`,
        [qtdContada, diferenca, inventarioId, c.produtoId]
      );
    }

    const { rows: [countResult] } = await client.query(
      'SELECT COUNT(*) as total FROM estoque_inventario_itens WHERE inventario_id = $1 AND contado = true',
      [inventarioId]
    );
    const itensContados = Number(countResult.total);

    await client.query(
      `UPDATE estoque_inventarios SET status = 'em_contagem', itens_contados = $1, updated_at = NOW() WHERE id = $2`,
      [itensContados, inventarioId]
    );

    await client.query('COMMIT');

    return { success: true, itens_contados: itensContados, total_itens: inventario.total_itens };
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
}

async function apurarInventario(body) {
  const { inventarioId, empresaId, _user } = body;
  if (!inventarioId || !empresaId) throw new Error('inventarioId e empresaId são obrigatórios');

  const allowedIds = await getUserAllowedEmpresaIds(_user.email);
  if (!allowedIds.includes(empresaId)) throw new Error('Acesso negado');

  const { rows: [inventario] } = await pool.query(
    'SELECT * FROM estoque_inventarios WHERE id = $1 AND empresa_id = $2',
    [inventarioId, empresaId]
  );
  if (!inventario) throw new Error('Inventário não encontrado');
  if (inventario.status !== 'em_contagem') throw new Error('Inventário precisa estar em contagem para ser apurado');

  const { rows: [naoContados] } = await pool.query(
    'SELECT COUNT(*) as total FROM estoque_inventario_itens WHERE inventario_id = $1 AND contado = false',
    [inventarioId]
  );
  if (Number(naoContados.total) > 0) {
    throw new Error(`Ainda existem ${naoContados.total} itens não contados. Todos os itens devem ser contados antes da apuração.`);
  }

  const { rows: itens } = await pool.query(
    'SELECT * FROM estoque_inventario_itens WHERE inventario_id = $1',
    [inventarioId]
  );

  let itensDivergentes = 0;
  let sobras = 0;
  let faltas = 0;
  let valorSobras = 0;
  let valorFaltas = 0;

  for (const item of itens) {
    const dif = Number(item.diferenca) || 0;
    if (dif !== 0) {
      itensDivergentes++;
      if (dif > 0) {
        sobras++;
        valorSobras += dif * Number(item.custo_medio_sistema);
      } else {
        faltas++;
        valorFaltas += Math.abs(dif) * Number(item.custo_medio_sistema);
      }
    }
  }

  await pool.query(
    `UPDATE estoque_inventarios SET status = 'apurado', itens_divergentes = $1, updated_at = NOW() WHERE id = $2`,
    [itensDivergentes, inventarioId]
  );

  return {
    total_itens: itens.length,
    itens_contados: itens.length,
    itens_divergentes: itensDivergentes,
    sobras,
    faltas,
    valor_sobras: Number(valorSobras.toFixed(2)),
    valor_faltas: Number(valorFaltas.toFixed(2)),
  };
}

async function finalizarInventario(body) {
  const { inventarioId, empresaId, _user } = body;
  if (!inventarioId || !empresaId) throw new Error('inventarioId e empresaId são obrigatórios');

  const allowedIds = await getUserAllowedEmpresaIds(_user.email);
  if (!allowedIds.includes(empresaId)) throw new Error('Acesso negado');

  const { rows: [inventario] } = await pool.query(
    'SELECT * FROM estoque_inventarios WHERE id = $1 AND empresa_id = $2',
    [inventarioId, empresaId]
  );
  if (!inventario) throw new Error('Inventário não encontrado');
  if (inventario.status !== 'apurado') throw new Error('Inventário precisa estar apurado para ser finalizado');

  const client = await pool.connect();
  try {
    await client.query('BEGIN');

    const dataMov = new Date().toISOString().substring(0, 10);
    const d = new Date(dataMov);
    const periodo = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
    const { rows: fechRows } = await client.query(
      `SELECT id FROM estoque_fechamentos WHERE empresa_id = $1 AND periodo = $2 AND status = 'fechado'`,
      [empresaId, periodo]
    );
    if (fechRows.length > 0) throw new Error(`Período ${periodo} está fechado. Não é possível finalizar o inventário.`);

    const { rows: itensDivergentes } = await client.query(
      'SELECT * FROM estoque_inventario_itens WHERE inventario_id = $1 AND diferenca != 0',
      [inventarioId]
    );

    const inventarioIdShort = inventarioId.substring(0, 8);
    let ajustesPositivos = 0;
    let ajustesNegativos = 0;

    for (const item of itensDivergentes) {
      const dif = Number(item.diferenca);
      const custoMedioSistema = Number(item.custo_medio_sistema) || 0;
      const produtoId = item.produto_id;
      const depositoId = inventario.deposito_id;

      const { rows: saldoRows } = await client.query(
        'SELECT * FROM estoque_saldos WHERE empresa_id = $1 AND produto_id = $2 AND deposito_id = $3',
        [empresaId, produtoId, depositoId]
      );
      const saldoAtual = saldoRows.length > 0 ? saldoRows[0] : null;
      const qtdAnterior = saldoAtual ? Number(saldoAtual.quantidade) : 0;
      const custoMedioAnterior = saldoAtual ? Number(saldoAtual.custo_medio) : 0;

      let tipoMov, novaQtd, novoCustoMedio, custoUnit, custoTotal;
      const absDif = Math.abs(dif);

      if (dif > 0) {
        tipoMov = 'ajuste_positivo';
        custoUnit = custoMedioSistema;
        custoTotal = absDif * custoUnit;
        novaQtd = qtdAnterior + absDif;
        novoCustoMedio = novaQtd > 0
          ? ((qtdAnterior * custoMedioAnterior) + (absDif * custoMedioSistema)) / novaQtd
          : custoUnit;
        ajustesPositivos++;
      } else {
        tipoMov = 'ajuste_negativo';
        custoUnit = custoMedioAnterior;
        custoTotal = absDif * custoUnit;
        novaQtd = qtdAnterior - absDif;
        novoCustoMedio = custoMedioAnterior;
        ajustesNegativos++;
      }

      const novoValorTotal = novaQtd * novoCustoMedio;
      const movId = uuidv4();
      const referencia = `Ajuste inventário #${inventarioIdShort}`;

      const userId = _user.id || _user.email;
      await client.query(
        `INSERT INTO estoque_movimentacoes (id, empresa_id, produto_id, deposito_id, tipo, quantidade, custo_unitario, custo_total,
         custo_medio_anterior, custo_medio_posterior, quantidade_anterior, quantidade_posterior,
         data_movimento, referencia, usuario_id)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15)`,
        [movId, empresaId, produtoId, depositoId, tipoMov, absDif, custoUnit, custoTotal,
         custoMedioAnterior, novoCustoMedio, qtdAnterior, novaQtd,
         dataMov, referencia, userId]
      );

      if (saldoAtual) {
        await client.query(
          `UPDATE estoque_saldos SET quantidade = $1, custo_medio = $2, valor_total = $3, updated_at = NOW() WHERE id = $4`,
          [novaQtd, novoCustoMedio, novoValorTotal, saldoAtual.id]
        );
      } else if (dif > 0) {
        const saldoId = uuidv4();
        await client.query(
          `INSERT INTO estoque_saldos (id, empresa_id, produto_id, deposito_id, quantidade, custo_medio, valor_total)
           VALUES ($1, $2, $3, $4, $5, $6, $7)`,
          [saldoId, empresaId, produtoId, depositoId, novaQtd, novoCustoMedio, novoValorTotal]
        );
      }

      await client.query(
        `UPDATE estoque_inventario_itens SET custo_ajuste = $1, movimentacao_id = $2, updated_at = NOW() WHERE id = $3`,
        [custoTotal, movId, item.id]
      );
    }

    await client.query(
      `UPDATE estoque_inventarios SET itens_contados = (SELECT COUNT(*) FROM estoque_inventario_itens WHERE inventario_id = $1 AND contado = true),
       itens_divergentes = (SELECT COUNT(*) FROM estoque_inventario_itens WHERE inventario_id = $1 AND diferenca != 0)
       WHERE id = $1`,
      [inventarioId]
    );

    await client.query(
      `UPDATE estoque_inventarios SET status = 'finalizado', finalizado_at = NOW(), updated_at = NOW() WHERE id = $1`,
      [inventarioId]
    );

    await client.query('COMMIT');

    return { success: true, ajustes_positivos: ajustesPositivos, ajustes_negativos: ajustesNegativos };
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
}

async function cancelarInventario(body) {
  const { inventarioId, empresaId, _user } = body;
  if (!inventarioId || !empresaId) throw new Error('inventarioId e empresaId são obrigatórios');

  const allowedIds = await getUserAllowedEmpresaIds(_user.email);
  if (!allowedIds.includes(empresaId)) throw new Error('Acesso negado');

  const { rows: [inventario] } = await pool.query(
    'SELECT * FROM estoque_inventarios WHERE id = $1 AND empresa_id = $2',
    [inventarioId, empresaId]
  );
  if (!inventario) throw new Error('Inventário não encontrado');
  if (inventario.status === 'finalizado') throw new Error('Não é possível cancelar um inventário já finalizado');

  await pool.query(
    `UPDATE estoque_inventarios SET status = 'cancelado', cancelado_at = NOW(), updated_at = NOW() WHERE id = $1`,
    [inventarioId]
  );

  return { success: true };
}

async function getInventarioDetalhes(body) {
  const { inventarioId, empresaId, _user } = body;
  if (!inventarioId || !empresaId) throw new Error('inventarioId e empresaId são obrigatórios');

  const allowedIds = await getUserAllowedEmpresaIds(_user.email);
  if (!allowedIds.includes(empresaId)) throw new Error('Acesso negado');

  const { rows: [inventario] } = await pool.query(
    `SELECT i.*, d.nome as deposito_nome
     FROM estoque_inventarios i
     JOIN estoque_depositos d ON d.id = i.deposito_id
     WHERE i.id = $1 AND i.empresa_id = $2`,
    [inventarioId, empresaId]
  );
  if (!inventario) throw new Error('Inventário não encontrado');

  const { rows: itens } = await pool.query(
    'SELECT * FROM estoque_inventario_itens WHERE inventario_id = $1 ORDER BY produto_nome',
    [inventarioId]
  );

  return { inventario, itens };
}

async function listarInventarios(body) {
  const { empresaId, depositoId, status, _user } = body;
  if (!empresaId) throw new Error('empresaId é obrigatório');

  const allowedIds = await getUserAllowedEmpresaIds(_user.email);
  if (!allowedIds.includes(empresaId)) throw new Error('Acesso negado');

  let query = `SELECT i.*, d.nome as deposito_nome
               FROM estoque_inventarios i
               JOIN estoque_depositos d ON d.id = i.deposito_id
               WHERE i.empresa_id = $1`;
  const params = [empresaId];
  let paramIdx = 2;

  if (depositoId) {
    query += ` AND i.deposito_id = $${paramIdx}`;
    params.push(depositoId);
    paramIdx++;
  }
  if (status) {
    query += ` AND i.status = $${paramIdx}`;
    params.push(status);
    paramIdx++;
  }

  query += ' ORDER BY i.created_at DESC';

  const { rows } = await pool.query(query, params);
  return rows;
}

export {
  registrarBaixaPorPerda,
  getHistoricoPerdas,
  previewEstornoPerda,
  criarInventario,
  registrarContagem,
  apurarInventario,
  finalizarInventario,
  cancelarInventario,
  getInventarioDetalhes,
  listarInventarios
};
