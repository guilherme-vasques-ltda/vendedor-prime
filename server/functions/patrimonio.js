import { v4 as uuidv4 } from 'uuid';
import { pool, insertRecord, dbFilter, dbUpdate, dbDelete } from '../utils/db.js';
import { getUserAllowedEmpresaIds } from '../routes/entities.js';
import { addMonths, format, parseISO, differenceInMonths, startOfMonth } from 'date-fns';

async function managePatrimonio(body) {
  const { action, payload } = body;
  const allowedIds = await getUserAllowedEmpresaIds(body._user?.email);

  if (action === 'create') {
    const {
      empresa_id, descricao, codigo, categoria, localizacao,
      data_aquisicao, valor_aquisicao, fornecedor_id, numero_nf,
      inicio_depreciacao, vida_util_meses, valor_residual, conta_origem_id
    } = payload;

    if (!empresa_id) throw new Error('empresa_id é obrigatório');
    if (!allowedIds.includes(empresa_id)) {
      throw new Error('Acesso negado: empresa_id não permitido');
    }

    const client = await pool.connect();
    try {
      await client.query('BEGIN');

      const txInsert = async (table, data) => {
        const keys = Object.keys(data).filter(k => data[k] !== undefined);
        const cols = keys.map(k => `"${k}"`).join(', ');
        const vals = keys.map((_, i) => `$${i + 1}`).join(', ');
        const values = keys.map(k => {
          const v = data[k];
          if (v === null || v === undefined) return null;
          if (typeof v === 'object' && !Array.isArray(v) && !(v instanceof Date)) return JSON.stringify(v);
          if (Array.isArray(v)) return JSON.stringify(v);
          return v;
        });
        const result = await client.query(
          `INSERT INTO "${table}" (${cols}) VALUES (${vals}) RETURNING *`,
          values
        );
        return result.rows[0];
      };

      const ativo = await txInsert('patrimonio_ativos', {
        empresa_id, descricao, codigo, categoria, localizacao,
        data_aquisicao, valor_aquisicao: Number(valor_aquisicao),
        fornecedor_id: fornecedor_id || null, numero_nf: numero_nf || null, inicio_depreciacao,
        vida_util_meses: Number(vida_util_meses),
        valor_residual: Number(valor_residual || 0),
        status: 'em_uso',
        conta_origem_id: conta_origem_id || null
      });

      const catRes = await client.query(
        `SELECT * FROM "categorias" WHERE "empresa_id" = $1 AND "nome" = $2 LIMIT 1`,
        [empresa_id, 'Investimentos']
      );
      let catInvest = catRes.rows[0];
      if (!catInvest) {
        catInvest = await txInsert('categorias', { empresa_id, nome: 'Investimentos' });
      }

      await txInsert('lancamentos', {
        empresa_id, descricao: `Compra de Ativo: ${descricao}`,
        valor: Number(valor_aquisicao), tipo: 'saida', status: 'pago',
        data_vencimento: data_aquisicao, data_competencia: data_aquisicao,
        data_pagamento: data_aquisicao, conta_id: conta_origem_id || null,
        contato_id: fornecedor_id || null, categoria_id: catInvest.id, is_contabil: false
      });

      await client.query('COMMIT');
      return { success: true, ativo };
    } catch (err) {
      await client.query('ROLLBACK');
      throw err;
    } finally {
      client.release();
    }
  }

  if (action === 'writeOff') {
    const { id, data_baixa, valor_baixa, motivo_baixa } = payload;

    const client = await pool.connect();
    try {
      await client.query('BEGIN');

      // Verificar ownership antes de mutar
      const ownRes = await client.query(`SELECT empresa_id FROM "patrimonio_ativos" WHERE "id" = $1`, [id]);
      if (!ownRes.rows.length) throw new Error('Ativo não encontrado');
      if (!allowedIds.includes(ownRes.rows[0].empresa_id)) {
        throw new Error('Acesso negado: empresa_id não permitido');
      }

      await client.query(
        `UPDATE "patrimonio_ativos" SET "status" = $1, "data_baixa" = $2, "valor_baixa" = $3, "motivo_baixa" = $4, "updated_at" = NOW() WHERE "id" = $5`,
        ['baixado', data_baixa, Number(valor_baixa || 0), motivo_baixa || null, id]
      );

      if (Number(valor_baixa) > 0) {
        const assetRes = await client.query(`SELECT * FROM "patrimonio_ativos" WHERE "id" = $1`, [id]);
        const asset = assetRes.rows[0];

        const catRes = await client.query(
          `SELECT * FROM "categorias" WHERE "empresa_id" = $1 AND "nome" = $2 LIMIT 1`,
          [asset.empresa_id, 'Receita Não Operacional']
        );
        let catReceita = catRes.rows[0];
        if (!catReceita) {
          const keys = ['empresa_id', 'nome'];
          const result = await client.query(
            `INSERT INTO "categorias" ("empresa_id", "nome") VALUES ($1, $2) RETURNING *`,
            [asset.empresa_id, 'Receita Não Operacional']
          );
          catReceita = result.rows[0];
        }

        await client.query(
          `INSERT INTO "lancamentos" ("empresa_id", "descricao", "valor", "tipo", "status", "data_vencimento", "data_competencia", "data_pagamento", "categoria_id", "is_contabil") VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)`,
          [asset.empresa_id, `Venda de Ativo: ${asset.descricao}`, Number(valor_baixa), 'entrada', 'pago', data_baixa, data_baixa, data_baixa, catReceita.id, false]
        );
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

  if (action === 'deleteAsset') {
    const { id } = payload;
    if (!id) throw new Error('id is required');

    const client = await pool.connect();
    try {
      await client.query('BEGIN');

      const assetRes = await client.query(
        `SELECT * FROM "patrimonio_ativos" WHERE "id" = $1`, [id]
      );
      if (assetRes.rows.length === 0) throw new Error('Ativo não encontrado');
      const asset = assetRes.rows[0];

      if (!allowedIds.includes(asset.empresa_id)) {
        throw new Error('Acesso negado: empresa_id não permitido');
      }

      await client.query(
        'DELETE FROM "lancamentos" WHERE "descricao" = $1 AND "empresa_id" = $2',
        [`Compra de Ativo: ${asset.descricao}`, asset.empresa_id]
      );
      await client.query('DELETE FROM "patrimonio_depreciacao" WHERE "ativo_id" = $1', [id]);
      await client.query('DELETE FROM "patrimonio_ativos" WHERE "id" = $1', [id]);
      await client.query('COMMIT');
      return { success: true };
    } catch (err) {
      await client.query('ROLLBACK');
      throw err;
    } finally {
      client.release();
    }
  }

  throw new Error('Invalid action');
}

async function calculateDepreciation(body) {
  const { empresaId } = body || {};

  if (!empresaId) throw new Error('empresaId é obrigatório');
  const allowedIds = await getUserAllowedEmpresaIds(body._user?.email);
  if (!allowedIds.includes(empresaId)) {
    throw new Error('Acesso negado: empresa_id não permitido');
  }

  const assets = (await pool.query(
    `SELECT * FROM "patrimonio_ativos" WHERE "empresa_id" = $1 AND "status" = 'em_uso'`, [empresaId]
  )).rows;

  if (assets.length === 0) return { success: true, processed: 0 };

  const assetIds = assets.map(a => a.id);
  const existingDeps = (await pool.query(
    `SELECT "ativo_id", "data_referencia" FROM "patrimonio_depreciacao" WHERE "ativo_id" = ANY($1)`,
    [assetIds]
  )).rows;

  // O acumulado usa a quantidade de registros, mesmo quando duas datas coincidem.
  const existingByAsset = new Map();
  const referenceDates = new Map();
  for (const { ativo_id, data_referencia } of existingDeps) {
    let history = existingByAsset.get(ativo_id);
    if (!history) {
      history = { count: 0, dates: new Set() };
      existingByAsset.set(ativo_id, history);
    }
    let date = referenceDates.get(data_referencia);
    if (!date) {
      date = format(new Date(data_referencia), 'yyyy-MM-dd');
      referenceDates.set(data_referencia, date);
    }
    history.dates.add(date);
    history.count++;
  }
  // Ativos com a mesma competência compartilham a data já formatada.
  const monthlyDates = new Map();

  const today = new Date();
  const currentMonthStart = startOfMonth(today);

  const assetsByCompany = assets.reduce((acc, asset) => {
    if (!acc[asset.empresa_id]) acc[asset.empresa_id] = [];
    acc[asset.empresa_id].push(asset);
    return acc;
  }, {});

  const client = await pool.connect();
  let totalProcessed = 0;

  try {
    await client.query('BEGIN');

    for (const [empId, companyAssets] of Object.entries(assetsByCompany)) {
      const depInserts = [];

      for (const asset of companyAssets) {
        if (!asset.inicio_depreciacao) continue;
        const depStartDate = startOfMonth(parseISO(asset.inicio_depreciacao));
        if (currentMonthStart < depStartDate) continue;

        const depreciableAmount = Number(asset.valor_aquisicao) - Number(asset.valor_residual || 0);
        if (!asset.vida_util_meses || asset.vida_util_meses <= 0) continue;
        const monthlyValue = Math.round((depreciableAmount / asset.vida_util_meses) * 100) / 100;
        if (monthlyValue <= 0) continue;

        const totalMonths = Math.min(
          differenceInMonths(currentMonthStart, depStartDate) + 1,
          asset.vida_util_meses
        );

        const history = existingByAsset.get(asset.id);
        let accumulatedDep = (history?.count || 0) * monthlyValue;
        const firstMonth = depStartDate.getFullYear() * 12 + depStartDate.getMonth();

        for (let m = 0; m < totalMonths; m++) {
          const month = firstMonth + m;
          let competencyDate = monthlyDates.get(month);
          if (!competencyDate) {
            competencyDate = format(addMonths(depStartDate, m), 'yyyy-MM-dd');
            monthlyDates.set(month, competencyDate);
          }
          if (history?.dates.has(competencyDate)) continue;

          const isLastMonth = m === asset.vida_util_meses - 1;
          let depValue = isLastMonth
            ? Number((depreciableAmount - monthlyValue * (asset.vida_util_meses - 1)).toFixed(2))
            : monthlyValue;
          if (accumulatedDep + depValue > depreciableAmount) {
            depValue = Math.round((depreciableAmount - accumulatedDep) * 100) / 100;
          }
          if (depValue <= 0) break;
          accumulatedDep += depValue;

          depInserts.push([empId, asset.id, competencyDate, depValue]);
          totalProcessed++;
        }
      }

      if (depInserts.length > 0) {
        const depValues = depInserts.map((row, i) => {
          const offset = i * 4;
          return `($${offset + 1}, $${offset + 2}, $${offset + 3}, $${offset + 4})`;
        }).join(', ');
        const depParams = depInserts.flat();
        await client.query(
          `INSERT INTO "patrimonio_depreciacao" ("empresa_id", "ativo_id", "data_referencia", "valor") VALUES ${depValues}`,
          depParams
        );
      }
    }

    await client.query('COMMIT');
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }

  return { success: true, processed: totalProcessed };
}

async function criarAtivosFromNFe(body) {
  const { notaFiscalId, empresaId, vidaUtilDias, _user } = body;
  if (!notaFiscalId || !empresaId || !vidaUtilDias) throw new Error('notaFiscalId, empresaId e vidaUtilDias são obrigatórios');

  const allowedIds = await getUserAllowedEmpresaIds(_user.email);
  if (!allowedIds.includes(empresaId)) throw new Error('Acesso negado');

  const client = await pool.connect();
  try {
    await client.query('BEGIN');

    const { rows: nfRows } = await client.query('SELECT * FROM notas_fiscais WHERE id = $1 AND empresa_id = $2', [notaFiscalId, empresaId]);
    if (!nfRows.length) throw new Error('Nota fiscal não encontrada');
    const nf = nfRows[0];

    const { rows: existingAssets } = await client.query('SELECT id FROM patrimonio_ativos WHERE nota_fiscal_id = $1 AND empresa_id = $2', [notaFiscalId, empresaId]);
    if (existingAssets.length > 0) throw new Error('Ativos já foram criados para esta NF-e');

    const { rows: itens } = await client.query('SELECT * FROM notas_fiscais_itens WHERE nota_fiscal_id = $1 ORDER BY n_item ASC', [notaFiscalId]);
    if (!itens.length) throw new Error('Nenhum item encontrado na NF-e');

    const { rows: codeRows } = await client.query(
      `SELECT codigo FROM patrimonio_ativos WHERE empresa_id = $1 AND codigo LIKE 'BKZA-%' ORDER BY codigo DESC LIMIT 1`,
      [empresaId]
    );
    let nextNum = 1;
    if (codeRows.length > 0) {
      const match = codeRows[0].codigo.match(/BKZA-(\d+)/);
      if (match) nextNum = parseInt(match[1], 10) + 1;
    }

    const vidaUtilMeses = Math.ceil(Number(vidaUtilDias) / 30);
    const dataAquisicao = (() => {
      const d = nf.dh_emi instanceof Date ? nf.dh_emi : (nf.dh_emi ? new Date(nf.dh_emi) : new Date());
      return d.toLocaleDateString('sv-SE', { timeZone: 'America/Sao_Paulo' });
    })();

    const createdAssets = [];
    for (const item of itens) {
      const codigo = `BKZA-${String(nextNum).padStart(4, '0')}`;
      nextNum++;

      const vProd = Number(item.v_prod || 0);
      const icmsVst = Number(item.icms_vst || 0);
      const ipiVipi = Number(item.ipi_vipi || 0);
      const valorAquisicao = vProd + (icmsVst > 0 ? icmsVst : 0) + (ipiVipi > 0 ? ipiVipi : 0);

      const { rows: assetRows } = await client.query(
        `INSERT INTO patrimonio_ativos (empresa_id, descricao, codigo, categoria, data_aquisicao, valor_aquisicao, fornecedor_id, numero_nf, inicio_depreciacao, vida_util_meses, valor_residual, status, nota_fiscal_id, nota_fiscal_item_num)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14) RETURNING *`,
        [empresaId, item.x_prod || 'Sem descrição', codigo, 'Compra de Ativos', dataAquisicao, valorAquisicao, nf.contato_id || null, nf.nnf || null, dataAquisicao, vidaUtilMeses, 0, 'em_uso', notaFiscalId, item.n_item || null]
      );
      createdAssets.push(assetRows[0]);
    }

    await client.query('COMMIT');
    return { success: true, ativos: createdAssets };
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
}

export { managePatrimonio, calculateDepreciation, criarAtivosFromNFe };
