import { v4 as uuidv4 } from 'uuid';
import { pool, insertRecord, dbFilter, dbUpdate, dbDelete, ALLOWED_COLUMNS } from '../utils/db.js';
import { getUserAllowedEmpresaIds } from '../routes/entities.js';
import { ajustarParaDiaUtil, addBusinessDays, calculateDate, isInPeriod, getFeriadosNacionaisSet } from '../utils/dates.js';
import { addMonths, addDays, format, parseISO, getDay, differenceInMonths, startOfMonth, isBefore, isAfter, subDays, differenceInDays } from 'date-fns';

async function recalcFinimpSaldos(finimpId) {
  await pool.query(`
    UPDATE finimp_movimentacoes SET saldo_brl = sub.running_total
    FROM (
      SELECT id, SUM(COALESCE(valor_brl, 0)) OVER (
        ORDER BY data_movimentacao, created_at
      ) AS running_total
      FROM finimp_movimentacoes
      WHERE finimp_id = $1
    ) sub
    WHERE finimp_movimentacoes.id = sub.id
  `, [finimpId]);
}

const ENCARGO_FIELDS = [
  { field: 'tarifa_contrato', tipoMov: 'tarifa_contrato', label: 'Tarifa de Contrato', vencimento: 'data_final' },
  { field: 'juros', tipoMov: 'juros', label: 'Juros', vencimento: 'data_final' },
  { field: 'ir', tipoMov: 'ir', label: 'IR', vencimento: 'data_final' },
  { field: 'iof_credito', tipoMov: 'iof', label: 'IOF Crédito', vencimento: 'data_contratacao_plus2' },
  { field: 'iof_credito_diario', tipoMov: 'iof_diario', label: 'IOF Crédito Diário', vencimento: 'data_contratacao_plus2' },
  { field: 'despesas_banqueiro_exterior', tipoMov: 'despesas_our', label: 'Despesas Bancárias OUR', vencimento: 'data_contratacao_plus2' },
];

async function syncEncargosRecords(finimp, prevFinimp, feriadosCustom) {
  const finimpId = finimp.id;
  const empresaId = finimp.empresa_id;
  const taxa = Number(finimp.taxa_cambio_contratacao || 0);
  const dataContratacao = finimp.data_contratacao || '';
  const dataFinal = finimp.data_final || '';
  const contaId = finimp.conta_id || null;
  const numeroContrato = finimp.numero_contrato || '';

  const empresaRows = await dbFilter('empresas', { id: empresaId });
  const catMap = (empresaRows.length && empresaRows[0].finimp_categorias_padrao) || {};

  const dataContratacaoPlus2 = dataContratacao
    ? addBusinessDays(dataContratacao, 2, feriadosCustom)
    : dataFinal;

  const existingMovs = await dbFilter('finimp_movimentacoes', { finimp_id: finimpId });

  for (const enc of ENCARGO_FIELDS) {
    const valorUsd = Number(finimp[enc.field] || 0);
    const existingMov = existingMovs.find(m => m.tipo_movimentacao === enc.tipoMov);

    const dataVencimento = enc.vencimento === 'data_final' ? dataFinal : dataContratacaoPlus2;
    const valorBrl = Number((valorUsd * taxa).toFixed(2));
    const descricao = `FINIMP ${numeroContrato} - ${enc.label}`;
    const observacoes = `FINIMP - ${enc.label} - USD ${valorUsd} @ ${taxa}`;

    if (valorUsd > 0 && !existingMov) {
      const lanc = await insertRecord('lancamentos', {
        empresa_id: empresaId,
        descricao,
        valor: valorBrl,
        tipo: 'saida',
        status: 'pendente',
        data_vencimento: dataVencimento,
        data_competencia: dataContratacao,
        conta_id: contaId,
        categoria_id: catMap[enc.tipoMov] || null,
        finimp_id: finimpId,
        tags: '{Dólar}',
        observacoes
      });
      await insertRecord('finimp_movimentacoes', {
        finimp_id: finimpId,
        empresa_id: empresaId,
        data_movimentacao: dataContratacao,
        descricao,
        valor_usd: valorUsd,
        valor_brl: valorBrl,
        saldo_brl: 0,
        dolar_operacao: taxa,
        tipo_movimentacao: enc.tipoMov,
        status_movimentacao: 'contratacao',
        lancamento_id: lanc.id
      });
    } else if (valorUsd > 0 && existingMov) {
      if (existingMov.lancamento_id) {
        const lancUpdates = {
          descricao,
          valor: valorBrl,
          observacoes,
          data_vencimento: dataVencimento,
          data_competencia: dataContratacao,
          conta_id: contaId
        };
        await dbUpdate('lancamentos', existingMov.lancamento_id, lancUpdates);
      }
      await dbUpdate('finimp_movimentacoes', existingMov.id, {
        descricao,
        valor_usd: valorUsd,
        valor_brl: valorBrl,
        dolar_operacao: taxa,
        data_movimentacao: dataContratacao
      });
    } else if (valorUsd === 0 && existingMov) {
      if (existingMov.lancamento_id) {
        try { await dbDelete('lancamentos', existingMov.lancamento_id); } catch(e) {}
      }
      await dbDelete('finimp_movimentacoes', existingMov.id);
    }
  }

  if (finimp.tipo_financiamento === 'mercadorias') {
    const valorFinanciarUsd = Number(finimp.valor_financiar || 0);
    const valorFinanciarBrl = Number(finimp.valor_financiar_brl || 0) || Number((valorFinanciarUsd * taxa).toFixed(2));
    const existingLibMov = existingMovs.find(m => m.tipo_movimentacao === 'liberacao_cambio');
    const descLib = `FINIMP ${numeroContrato} - Liberação Câmbio`;
    const obsLib = `FINIMP Mercadorias - Pagamento Futuro - USD ${valorFinanciarUsd} @ ${taxa}`;

    if (valorFinanciarUsd > 0 && !existingLibMov) {
      const lancPagar = await insertRecord('lancamentos', {
        empresa_id: empresaId,
        descricao: descLib,
        valor: valorFinanciarBrl,
        tipo: 'saida',
        status: 'pendente',
        data_vencimento: dataFinal,
        data_competencia: dataContratacao,
        conta_id: contaId,
        categoria_id: catMap['liberacao_cambio'] || null,
        finimp_id: finimpId,
        tags: '{Dólar}',
        observacoes: obsLib
      });
      await insertRecord('finimp_movimentacoes', {
        finimp_id: finimpId,
        empresa_id: empresaId,
        data_movimentacao: dataContratacao,
        descricao: descLib,
        valor_usd: valorFinanciarUsd,
        valor_brl: valorFinanciarBrl,
        saldo_brl: 0,
        dolar_operacao: taxa,
        tipo_movimentacao: 'liberacao_cambio',
        status_movimentacao: 'contratacao',
        lancamento_id: lancPagar.id
      });
    } else if (valorFinanciarUsd > 0 && existingLibMov) {
      if (existingLibMov.lancamento_id) {
        await dbUpdate('lancamentos', existingLibMov.lancamento_id, {
          descricao: descLib,
          valor: valorFinanciarBrl,
          observacoes: obsLib,
          data_vencimento: dataFinal,
          data_competencia: dataContratacao,
          conta_id: contaId
        });
      }
      await dbUpdate('finimp_movimentacoes', existingLibMov.id, {
        descricao: descLib,
        valor_usd: valorFinanciarUsd,
        valor_brl: valorFinanciarBrl,
        dolar_operacao: taxa,
        data_movimentacao: dataContratacao
      });
    } else if (valorFinanciarUsd === 0 && existingLibMov) {
      if (existingLibMov.lancamento_id) {
        try { await dbDelete('lancamentos', existingLibMov.lancamento_id); } catch(e) {}
      }
      await dbDelete('finimp_movimentacoes', existingLibMov.id);
    }
  }

  if (finimp.tipo_financiamento === 'gastos_locais') {
    const valorFinanciarUsd = Number(finimp.valor_financiar || 0);
    const valorFinanciarBrl = Number(finimp.valor_financiar_brl || 0) || Number((valorFinanciarUsd * taxa).toFixed(2));
    const existingLibMov = existingMovs.find(m => m.tipo_movimentacao === 'liberacao_cambio');
    const descLib = `FINIMP ${numeroContrato} - Liberação Saldo em Conta`;
    const obsLibCredito = `FINIMP Gastos Locais - Crédito em Conta - USD ${valorFinanciarUsd} @ ${taxa}`;
    const obsLibDebito = `FINIMP Gastos Locais - Pagamento Futuro - USD ${valorFinanciarUsd} @ ${taxa}`;

    if (valorFinanciarUsd > 0 && !existingLibMov) {
      const lancReceber = await insertRecord('lancamentos', {
        empresa_id: empresaId,
        descricao: `${descLib} (Crédito)`,
        valor: valorFinanciarBrl,
        tipo: 'entrada',
        status: 'pago',
        data_vencimento: dataContratacao,
        data_pagamento: dataContratacao,
        data_competencia: dataContratacao,
        conta_id: contaId,
        categoria_id: catMap['liberacao_cambio'] || null,
        finimp_id: finimpId,
        tags: '{Dólar}',
        observacoes: obsLibCredito
      });
      const lancPagar = await insertRecord('lancamentos', {
        empresa_id: empresaId,
        descricao: `${descLib} (Débito)`,
        valor: valorFinanciarBrl,
        tipo: 'saida',
        status: 'pendente',
        data_vencimento: dataFinal,
        data_competencia: dataContratacao,
        conta_id: contaId,
        categoria_id: catMap['liberacao_cambio'] || null,
        finimp_id: finimpId,
        tags: '{Dólar}',
        observacoes: obsLibDebito
      });
      await insertRecord('finimp_movimentacoes', {
        finimp_id: finimpId,
        empresa_id: empresaId,
        data_movimentacao: dataContratacao,
        descricao: descLib,
        valor_usd: valorFinanciarUsd,
        valor_brl: valorFinanciarBrl,
        saldo_brl: 0,
        dolar_operacao: taxa,
        tipo_movimentacao: 'liberacao_cambio',
        status_movimentacao: 'pagamento',
        lancamento_id: lancReceber.id
      });
    } else if (valorFinanciarUsd > 0 && existingLibMov) {
      const allLancs = await dbFilter('lancamentos', { finimp_id: finimpId });
      const lancCredito = allLancs.find(l => l.tipo === 'entrada' && (l.observacoes || '').includes('Crédito em Conta'));
      const lancDebito = allLancs.find(l => l.tipo === 'saida' && (l.observacoes || '').includes('Pagamento Futuro'));
      if (lancCredito) {
        await dbUpdate('lancamentos', lancCredito.id, {
          descricao: `${descLib} (Crédito)`,
          valor: valorFinanciarBrl,
          observacoes: obsLibCredito,
          data_vencimento: dataContratacao,
          data_pagamento: dataContratacao,
          data_competencia: dataContratacao,
          conta_id: contaId
        });
      }
      if (lancDebito) {
        await dbUpdate('lancamentos', lancDebito.id, {
          descricao: `${descLib} (Débito)`,
          valor: valorFinanciarBrl,
          observacoes: obsLibDebito,
          data_vencimento: dataFinal,
          data_competencia: dataContratacao,
          conta_id: contaId
        });
      }
      await dbUpdate('finimp_movimentacoes', existingLibMov.id, {
        descricao: descLib,
        valor_usd: valorFinanciarUsd,
        valor_brl: valorFinanciarBrl,
        dolar_operacao: taxa,
        data_movimentacao: dataContratacao
      });
    } else if (valorFinanciarUsd === 0 && existingLibMov) {
      const allLancs = await dbFilter('lancamentos', { finimp_id: finimpId });
      const lancCredito = allLancs.find(l => l.tipo === 'entrada' && (l.observacoes || '').includes('Crédito em Conta'));
      const lancDebito = allLancs.find(l => l.tipo === 'saida' && (l.observacoes || '').includes('Pagamento Futuro'));
      if (lancCredito) { try { await dbDelete('lancamentos', lancCredito.id); } catch(e) {} }
      if (lancDebito) { try { await dbDelete('lancamentos', lancDebito.id); } catch(e) {} }
      await dbDelete('finimp_movimentacoes', existingLibMov.id);
    }
  }

  await recalcFinimpSaldos(finimpId);
}

async function manageFinimp(body) {
  const { action, payload } = body;
  const allowedIds = await getUserAllowedEmpresaIds(body._user?.email);

  if (action === 'create') {
    if (!payload.empresa_id) throw new Error('empresa_id é obrigatório');
    if (!allowedIds.includes(payload.empresa_id)) {
      throw new Error('Acesso negado: empresa_id não permitido');
    }
    const allFinimp = await pool.query("SELECT codigo FROM finimp WHERE codigo IS NOT NULL ORDER BY codigo DESC LIMIT 1");
    let nextNum = 1;
    if (allFinimp.rows.length > 0) {
      const lastCode = allFinimp.rows[0].codigo;
      const match = lastCode.match(/FIN_(\d+)/);
      if (match) nextNum = Number(match[1]) + 1;
    }
    const codigo = `FIN_${String(nextNum).padStart(3, '0')}`;

    const record = await insertRecord('finimp', {
      empresa_id: payload.empresa_id,
      codigo,
      titular: payload.titular || '',
      cooperativa_conta: payload.cooperativa_conta || '',
      tipo_financiamento: payload.tipo_financiamento || 'mercadorias',
      cnpj: payload.cnpj || '',
      endereco: payload.endereco || '',
      cidade: payload.cidade || '',
      uf: payload.uf || '',
      tipo_moeda: payload.tipo_moeda || '220',
      valor_financiar: Number(payload.valor_financiar || 0),
      tipo_importacao: payload.tipo_importacao || '1',
      tempo_financiamento: payload.tempo_financiamento || '',
      previsao_embarque: payload.previsao_embarque || '',
      data_contratacao: payload.data_contratacao || '',
      data_final: payload.data_final || '',
      encargos_remuneratorios: Number(payload.encargos_remuneratorios || 0),
      fornecedor: payload.fornecedor || '',
      beneficiario: payload.beneficiario || '',
      swift: payload.swift || '',
      conta_beneficiario: payload.conta_beneficiario || '',
      despesas_banqueiro_exterior: Number(payload.despesas_banqueiro_exterior || 0),
      faturas: payload.faturas || [],
      anexos: payload.anexos || [],
      instituicao_financeira_id: payload.instituicao_financeira_id || null,
      conta_id: payload.conta_id || null,
      numero_contrato: payload.numero_contrato || '',
      descricao: payload.descricao || '',
      valor_financiar_brl: Number(payload.valor_financiar_brl || 0),
      taxa_cambio_contratacao: Number(payload.taxa_cambio_contratacao || 0),
      saldo_devedor_usd: Number(payload.valor_financiar || 0),
      tarifa_contrato: Number(payload.tarifa_contrato || 0),
      juros: Number(payload.juros || 0),
      ir: Number(payload.ir || 0),
      iof_credito: Number(payload.iof_credito || 0),
      iof_credito_diario: Number(payload.iof_credito_diario || 0),
      total_encargos_usd: Number(payload.total_encargos_usd || 0),
      status: payload.status || 'ativo',
      observacoes: payload.observacoes || ''
    });
    const feriadosResult = await dbFilter('feriados', { empresa_id: payload.empresa_id });
    await syncEncargosRecords(record, null, feriadosResult);

    return { success: true, finimp: record };
  }

  if (action === 'update') {
    const { finimp_id, data } = payload;
    if (!finimp_id) throw new Error('finimp_id required');
    const records = await dbFilter('finimp', { id: finimp_id });
    if (!records.length) throw new Error('FINIMP not found');
    const oldFinimp = records[0];
    if (!allowedIds.includes(oldFinimp.empresa_id)) {
      throw new Error('Acesso negado: empresa_id não permitido');
    }
    
    const allowedFields = ALLOWED_COLUMNS.finimp.filter(c => c !== 'id' && c !== 'created_at');
    const updateData = {};
    for (const key of allowedFields) {
      if (data[key] !== undefined) {
        if (['valor_financiar','encargos_remuneratorios','despesas_banqueiro_exterior','valor_financiar_brl','taxa_cambio_contratacao','saldo_devedor_usd','tarifa_contrato','juros','ir','iof_credito','iof_credito_diario','total_encargos_usd'].includes(key)) {
          updateData[key] = Number(data[key] || 0);
        } else {
          updateData[key] = data[key];
        }
      }
    }
    await dbUpdate('finimp', finimp_id, updateData);

    const updatedRecords = await dbFilter('finimp', { id: finimp_id });
    const updatedFinimp = updatedRecords[0];
    const newTaxa = Number(updatedFinimp.taxa_cambio_contratacao || 0);
    const newDataFinal = updatedFinimp.data_final;
    const newContaId = updatedFinimp.conta_id;

    if (data.taxa_cambio_contratacao !== undefined || data.data_final !== undefined || data.conta_id !== undefined) {
      const movs = await dbFilter('finimp_movimentacoes', { finimp_id });
      for (const mov of movs) {
        const movUpdates = {};
        if (data.taxa_cambio_contratacao !== undefined && Number(mov.valor_usd || 0) > 0 && !Number(mov.dolar_pagamento || 0)) {
          const newDolarOp = newTaxa;
          const newValorBrl = Number((Number(mov.valor_usd) * newDolarOp).toFixed(2));
          movUpdates.dolar_operacao = newDolarOp;
          movUpdates.valor_brl = newValorBrl;
        }
        if (Object.keys(movUpdates).length > 0) {
          await dbUpdate('finimp_movimentacoes', mov.id, movUpdates);
        }
      }

      await recalcFinimpSaldos(finimp_id);

      const lancs = await dbFilter('lancamentos', { finimp_id });
      for (const lanc of lancs) {
        const lancUpdates = {};
        if (data.data_final !== undefined && lanc.status === 'pendente' && newDataFinal) {
          lancUpdates.data_vencimento = newDataFinal;
        }
        if (data.conta_id !== undefined && newContaId) {
          lancUpdates.conta_id = newContaId;
        }
        if (data.taxa_cambio_contratacao !== undefined && lanc.status === 'pendente') {
          const usdMatch = (lanc.observacoes || '').match(/USD\s+([\d.]+)/);
          if (usdMatch) {
            const valorUsd = Number(usdMatch[1]);
            lancUpdates.valor = Number((valorUsd * newTaxa).toFixed(2));
            lancUpdates.observacoes = lanc.observacoes.replace(/@\s*[\d.]+/, `@ ${newTaxa}`);
          }
        }
        if (Object.keys(lancUpdates).length > 0) {
          await dbUpdate('lancamentos', lanc.id, lancUpdates);
        }
      }
    }

    const hasEncargoChanges = ['tarifa_contrato','juros','ir','iof_credito','iof_credito_diario','despesas_banqueiro_exterior','taxa_cambio_contratacao','data_final','data_contratacao','conta_id','numero_contrato'].some(k => data[k] !== undefined);
    if (hasEncargoChanges) {
      const feriadosResult = await dbFilter('feriados', { empresa_id: updatedFinimp.empresa_id });
      await syncEncargosRecords(updatedFinimp, oldFinimp, feriadosResult);
    }

    return { success: true };
  }

  if (action === 'delete') {
    const { finimp_id } = payload;
    if (!finimp_id) throw new Error('finimp_id required');
    const records = await dbFilter('finimp', { id: finimp_id });
    if (!records.length) throw new Error('FINIMP not found');
    if (!allowedIds.includes(records[0].empresa_id)) {
      throw new Error('Acesso negado: empresa_id não permitido');
    }

    const movs = await dbFilter('finimp_movimentacoes', { finimp_id });
    for (const m of movs) {
      if (m.lancamento_id) {
        try { await dbDelete('lancamentos', m.lancamento_id); } catch(e) {}
      }
      await dbDelete('finimp_movimentacoes', m.id);
    }

    const lancamentos = await dbFilter('lancamentos', { finimp_id });
    for (const l of lancamentos) {
      await dbDelete('lancamentos', l.id);
    }

    await dbDelete('finimp', finimp_id);
    return { success: true };
  }

  if (action === 'add_movimentacao') {
    const { finimp_id, empresa_id, data_movimentacao, descricao, documento, valor_usd, dolar_operacao, valor_brl, tipo_movimentacao, categoria_id, deixar_pendente } = payload;
    if (!finimp_id) throw new Error('finimp_id required');

    const records = await dbFilter('finimp', { id: finimp_id });
    if (!records.length) throw new Error('FINIMP not found');
    const finimp = records[0];
    if (!allowedIds.includes(finimp.empresa_id)) {
      throw new Error('Acesso negado: empresa_id não permitido');
    }

    let valorUsd = Number(valor_usd || 0);
    const dolarOp = Number(dolar_operacao || finimp.taxa_cambio_contratacao || 0);
    let valorBrl = valor_brl ? Number(Number(valor_brl).toFixed(2)) : Number((valorUsd * dolarOp).toFixed(2));
    const contaId = finimp.conta_id;
    const empresaId = finimp.empresa_id;

    const empresaRows2 = await dbFilter('empresas', { id: empresaId });
    const catMap = (empresaRows2.length && empresaRows2[0].finimp_categorias_padrao) || {};

    let lancamento_ids = [];

    if (tipo_movimentacao === 'amortizacao') {
      valorBrl = -Math.abs(valorBrl);
      valorUsd = -Math.abs(valorUsd);

      const lancAmort = await insertRecord('lancamentos', {
        empresa_id: empresaId,
        descricao: descricao || `FINIMP ${finimp.numero_contrato || ''} - Amortização`,
        valor: Math.abs(valorBrl),
        tipo: 'saida',
        status: 'pago',
        data_vencimento: data_movimentacao,
        data_pagamento: data_movimentacao,
        data_competencia: data_movimentacao,
        conta_id: contaId,
        categoria_id: categoria_id || catMap['amortizacao'] || null,
        finimp_id: finimp_id,
        tags: '{Dólar}',
        observacoes: `FINIMP - Amortização - USD ${Math.abs(valorUsd)} @ ${dolarOp}`
      });
      lancamento_ids.push(lancAmort.id);

      const allMovs = await dbFilter('finimp_movimentacoes', { finimp_id });
      const totalAmortUsdExisting = allMovs
        .filter(m => m.tipo_movimentacao === 'amortizacao')
        .reduce((s, m) => s + Math.abs(Number(m.valor_usd || 0)), 0);
      const totalAmortUsd = totalAmortUsdExisting + Math.abs(valorUsd);

      const allLancs = await dbFilter('lancamentos', { finimp_id });
      const libCambioLanc = allLancs.find(l => l.tipo === 'saida' && (l.observacoes || '').includes('Liberação'));
      if (libCambioLanc) {
        const libDolarMatch = (libCambioLanc.observacoes || '').match(/@\s*([\d.]+)/);
        const libDolar = libDolarMatch ? Number(libDolarMatch[1]) : 0;
        const originalUsd = Number(finimp.valor_financiar || 0);
        const newUsd = Math.max(0, originalUsd - totalAmortUsd);
        const newBrl = libDolar > 0 ? Number((newUsd * libDolar).toFixed(2)) : Number(libCambioLanc.valor);
        const newObs = libCambioLanc.observacoes.replace(/USD\s+[\d.,]+/, `USD ${newUsd.toFixed(2)}`);
        await dbUpdate('lancamentos', libCambioLanc.id, { valor: newBrl, observacoes: newObs });

        const libMov = allMovs.find(m => m.tipo_movimentacao === 'liberacao_cambio');
        if (libMov) {
          await dbUpdate('finimp_movimentacoes', libMov.id, { valor_usd: newUsd, valor_brl: newBrl });
        }
      }
    } else if (tipo_movimentacao === 'liberacao_cambio') {
      if (finimp.tipo_financiamento === 'mercadorias') {
        const lancPagar = await insertRecord('lancamentos', {
          empresa_id: empresaId,
          descricao: descricao || `FINIMP ${finimp.numero_contrato || ''} - Liberação Câmbio Exterior`,
          valor: Math.abs(valorBrl),
          tipo: 'saida',
          status: 'pendente',
          data_vencimento: finimp.data_final || data_movimentacao,
          data_competencia: data_movimentacao,
          conta_id: contaId,
          categoria_id: categoria_id || catMap['liberacao_cambio'] || null,
          finimp_id: finimp_id,
          tags: '{Dólar}',
          observacoes: `FINIMP Mercadorias - Liberação Câmbio Exterior - USD ${valorUsd} @ ${dolarOp}`
        });
        lancamento_ids.push(lancPagar.id);
      } else if (finimp.tipo_financiamento === 'gastos_locais') {
        const lancReceber = await insertRecord('lancamentos', {
          empresa_id: empresaId,
          descricao: descricao || `FINIMP ${finimp.numero_contrato || ''} - Liberação Saldo em Conta (Crédito)`,
          valor: Math.abs(valorBrl),
          tipo: 'entrada',
          status: 'pago',
          data_vencimento: data_movimentacao,
          data_pagamento: data_movimentacao,
          data_competencia: data_movimentacao,
          conta_id: contaId,
          categoria_id: categoria_id || catMap['liberacao_cambio'] || null,
          finimp_id: finimp_id,
          tags: '{Dólar}',
          observacoes: `FINIMP Gastos Locais - Crédito em Conta - USD ${valorUsd} @ ${dolarOp}`
        });
        lancamento_ids.push(lancReceber.id);

        const lancPagar = await insertRecord('lancamentos', {
          empresa_id: empresaId,
          descricao: descricao || `FINIMP ${finimp.numero_contrato || ''} - Liberação Saldo em Conta (Débito)`,
          valor: Math.abs(valorBrl),
          tipo: 'saida',
          status: 'pendente',
          data_vencimento: finimp.data_final || data_movimentacao,
          data_competencia: data_movimentacao,
          conta_id: contaId,
          categoria_id: categoria_id || catMap['liberacao_cambio'] || null,
          finimp_id: finimp_id,
          tags: '{Dólar}',
          observacoes: `FINIMP Gastos Locais - Pagamento Futuro - USD ${valorUsd} @ ${dolarOp}`
        });
        lancamento_ids.push(lancPagar.id);
      }
    } else if (tipo_movimentacao === 'devolucao_iof') {
      valorBrl = -Math.abs(valorBrl);
      valorUsd = -Math.abs(valorUsd);
      const lancDev = await insertRecord('lancamentos', {
        empresa_id: empresaId,
        descricao: descricao || `FINIMP ${finimp.numero_contrato || ''} - Devolução IOF`,
        valor: Math.abs(valorBrl),
        tipo: 'entrada',
        status: 'pago',
        data_vencimento: data_movimentacao,
        data_pagamento: data_movimentacao,
        data_competencia: data_movimentacao,
        conta_id: contaId,
        categoria_id: categoria_id || catMap['devolucao_iof'] || null,
        finimp_id: finimp_id,
        tags: '{Dólar}',
        observacoes: `FINIMP - Devolução IOF - USD ${Math.abs(valorUsd)} @ ${dolarOp}`
      });
      lancamento_ids.push(lancDev.id);
    } else {
      const isPendente = !!deixar_pendente;
      const lancData = {
        empresa_id: empresaId,
        descricao: descricao || `FINIMP ${finimp.numero_contrato || ''} - ${tipo_movimentacao}`,
        valor: Math.abs(valorBrl),
        tipo: 'saida',
        status: isPendente ? 'pendente' : 'pago',
        data_vencimento: isPendente ? (finimp.data_final || data_movimentacao) : data_movimentacao,
        data_competencia: data_movimentacao,
        conta_id: contaId,
        categoria_id: categoria_id || catMap[tipo_movimentacao] || null,
        finimp_id: finimp_id,
        tags: '{Dólar}',
        observacoes: `FINIMP - ${tipo_movimentacao} - USD ${valorUsd} @ ${dolarOp}`
      };
      if (!isPendente) {
        lancData.data_pagamento = data_movimentacao;
      }
      const lanc = await insertRecord('lancamentos', lancData);
      lancamento_ids.push(lanc.id);
    }

    const mov = await insertRecord('finimp_movimentacoes', {
      finimp_id,
      empresa_id: empresaId,
      data_movimentacao: data_movimentacao || '',
      descricao: descricao || '',
      documento: documento || '',
      valor_usd: valorUsd,
      valor_brl: valorBrl,
      saldo_brl: 0,
      dolar_operacao: dolarOp,
      tipo_movimentacao: tipo_movimentacao || '',
      status_movimentacao: finimp.tipo_financiamento === 'mercadorias' ? 'contratacao' : 'pagamento',
      lancamento_id: lancamento_ids[0] || null
    });

    await recalcFinimpSaldos(finimp_id);

    const updatedMovs = await dbFilter('finimp_movimentacoes', { id: mov.id });
    const finalSaldo = updatedMovs.length ? Number(updatedMovs[0].saldo_brl || 0) : 0;

    return { success: true, movimentacao: { ...mov, saldo_brl: finalSaldo }, lancamento_ids };
  }

  if (action === 'delete_movimentacao') {
    const { movimentacao_id, finimp_id } = payload;
    if (!movimentacao_id) throw new Error('movimentacao_id required');

    const movs = await dbFilter('finimp_movimentacoes', { id: movimentacao_id });
    if (!movs.length) throw new Error('Movimentação not found');
    const mov = movs[0];

    // Verificar ownership via finimp associado à movimentação (fail-closed)
    const finimpForMov = await dbFilter('finimp', { id: mov.finimp_id });
    if (!finimpForMov.length) {
      throw new Error('FINIMP associado não encontrado');
    }
    if (!allowedIds.includes(finimpForMov[0].empresa_id)) {
      throw new Error('Acesso negado: empresa_id não permitido');
    }

    if (mov.lancamento_id) {
      try { await dbDelete('lancamentos', mov.lancamento_id); } catch(e) {}
    }
    if (mov.finimp_id) {
      const allLancs = await dbFilter('lancamentos', { finimp_id: mov.finimp_id });
      for (const l of allLancs) {
        if (l.id !== mov.lancamento_id && l.data_competencia === mov.data_movimentacao && l.descricao === mov.descricao) {
          try { await dbDelete('lancamentos', l.id); } catch(e) {}
        }
      }
    }
    const wasAmortizacao = mov.tipo_movimentacao === 'amortizacao';
    const deletedFinimpId = mov.finimp_id || finimp_id;
    await dbDelete('finimp_movimentacoes', movimentacao_id);

    if (deletedFinimpId) {
      await recalcFinimpSaldos(deletedFinimpId);
      const remainingMovs = await dbFilter('finimp_movimentacoes', { finimp_id: deletedFinimpId });

      if (wasAmortizacao) {
        const finimpRecs = await dbFilter('finimp', { id: deletedFinimpId });
        if (finimpRecs.length) {
          const fin = finimpRecs[0];
          const totalAmortUsd = remainingMovs
            .filter(m => m.tipo_movimentacao === 'amortizacao')
            .reduce((s, m) => s + Math.abs(Number(m.valor_usd || 0)), 0);
          const allLancs = await dbFilter('lancamentos', { finimp_id: deletedFinimpId });
          const libCambioLanc = allLancs.find(l => l.tipo === 'saida' && (l.observacoes || '').includes('Liberação'));
          if (libCambioLanc) {
            const libDolarMatch = (libCambioLanc.observacoes || '').match(/@\s*([\d.]+)/);
            const libDolar = libDolarMatch ? Number(libDolarMatch[1]) : 0;
            const originalUsd = Number(fin.valor_financiar || 0);
            const newUsd = Math.max(0, originalUsd - totalAmortUsd);
            const newBrl = libDolar > 0 ? Number((newUsd * libDolar).toFixed(2)) : Number(libCambioLanc.valor);
            const newObs = libCambioLanc.observacoes.replace(/USD\s+[\d.,]+/, `USD ${newUsd.toFixed(2)}`);
            await dbUpdate('lancamentos', libCambioLanc.id, { valor: newBrl, observacoes: newObs });

            const libMov = remainingMovs.find(m => m.tipo_movimentacao === 'liberacao_cambio');
            if (libMov) {
              await dbUpdate('finimp_movimentacoes', libMov.id, { valor_usd: newUsd, valor_brl: newBrl });
            }
          }
        }
      }
    }

    return { success: true };
  }

  if (action === 'recalculate_saldo') {
    const { finimp_id } = payload;
    if (!finimp_id) throw new Error('finimp_id required');

    const records = await dbFilter('finimp', { id: finimp_id });
    if (!records.length) throw new Error('FINIMP not found');
    if (!allowedIds.includes(records[0].empresa_id)) {
      throw new Error('Acesso negado: empresa_id não permitido');
    }

    await recalcFinimpSaldos(finimp_id);
    const lastMovResult = await pool.query(
      `SELECT saldo_brl FROM finimp_movimentacoes WHERE finimp_id = $1 ORDER BY data_movimentacao DESC, created_at DESC LIMIT 1`,
      [finimp_id]
    );
    const saldoAtual = lastMovResult.rows.length ? Number(lastMovResult.rows[0].saldo_brl || 0) : 0;
    return { success: true, saldo_atual: saldoAtual };
  }

  throw new Error(`Unknown manageFinimp action: ${action}`);
}

export { recalcFinimpSaldos, syncEncargosRecords, manageFinimp };
