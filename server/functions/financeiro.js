import { v4 as uuidv4 } from 'uuid';
import { pool, sanitizeKeys, toDbValue, insertRecord, dbFilter, dbUpdate, dbDelete } from '../utils/db.js';
import { getUserAllowedEmpresaIds } from '../routes/entities.js';
import { ajustarParaDiaUtil, addBusinessDays, calculateDate, isInPeriod, getFeriadosNacionaisSet } from '../utils/dates.js';
import {
  addMonths, addDays, addWeeks, addQuarters, addYears,
  format, parseISO, getDay, differenceInMonths, startOfMonth,
  startOfDay, endOfDay, isBefore, isAfter, isSameDay,
  subDays, differenceInDays, isWithinInterval
} from 'date-fns';

export async function manageLancamentos(body) {
  const { action, payload } = body;

  if (action === 'create') {
    const { type, data, recurrence, transferData } = payload;
    const createdRecords = [];
    const grupo_id = uuidv4();

    const empresaId = data?.empresa_id;
    if (!empresaId) throw new Error('empresa_id é obrigatório');
    const allowedIds = await getUserAllowedEmpresaIds(body._user?.email);
    if (!allowedIds.includes(empresaId)) {
      throw new Error('Acesso negado: empresa_id não permitido');
    }
    let feriadosCustom = [];
    if (empresaId) {
      feriadosCustom = await dbFilter('feriados', { empresa_id: empresaId });
    }

    if (type === 'transferencia') {
      const saida = await insertRecord('lancamentos', {
        descricao: `Transferência para ${transferData.contaDestinoNome}`,
        valor: transferData.valor,
        tipo: 'saida',
        status: 'pago',
        data_vencimento: transferData.data,
        data_competencia: transferData.data,
        data_pagamento: transferData.data,
        conta_id: transferData.contaOrigemId,
        empresa_id: data.empresa_id,
        categoria_id: 'transferencia',
        observacoes: data.observacoes,
        grupo_id
      });
      createdRecords.push(saida);

      const entrada = await insertRecord('lancamentos', {
        descricao: `Transferência de ${transferData.contaOrigemNome}`,
        valor: transferData.valor,
        tipo: 'entrada',
        status: 'pago',
        data_vencimento: transferData.data,
        data_competencia: transferData.data,
        data_pagamento: transferData.data,
        conta_id: transferData.contaDestinoId,
        empresa_id: data.empresa_id,
        categoria_id: 'transferencia',
        observacoes: data.observacoes,
        grupo_id
      });
      createdRecords.push(entrada);
    } else {
      const isRecurrent = recurrence && recurrence.enabled;
      const count = isRecurrent ? parseInt(recurrence.quantidade) : 1;
      const isInstallment = isRecurrent && recurrence.tipo === 'Parcelado';
      const baseValue = isInstallment ? (data.valor / count) : data.valor;
      const baseValueRounded = parseFloat(baseValue.toFixed(2));
      const lastInstallmentValue = isInstallment ? Number((data.valor - baseValueRounded * (count - 1)).toFixed(2)) : baseValueRounded;

      for (let i = 0; i < count; i++) {
        const rawDateVencimento = calculateDate(data.data_vencimento, recurrence?.frequencia, i);
        const newDateVencimento = ajustarParaDiaUtil(rawDateVencimento, feriadosCustom);
        const newDateCompetencia = calculateDate(data.data_competencia, recurrence?.frequencia, i);

        const record = {
          ...data,
          valor: (isInstallment && i === count - 1) ? lastInstallmentValue : baseValueRounded,
          data_vencimento: newDateVencimento,
          data_competencia: newDateCompetencia,
          grupo_id: isRecurrent ? grupo_id : undefined,
          parcela_atual: isRecurrent ? (i + 1) : undefined,
          total_parcelas: isRecurrent ? count : undefined,
          descricao: isRecurrent
            ? `${data.descricao} ${isInstallment ? `(${i+1}/${count})` : ''}`
            : data.descricao
        };

        const created = await insertRecord('lancamentos', record);
        createdRecords.push(created);
      }
    }

    return { success: true, count: createdRecords.length };
  }

  if (action === 'bulkDelete') {
    const { ids, empresa_id } = payload;
    if (!empresa_id) throw new Error('empresa_id é obrigatório');
    const allowedIds = await getUserAllowedEmpresaIds(body._user?.email);
    if (!allowedIds.includes(empresa_id)) {
      throw new Error('Acesso negado: empresa_id não permitido');
    }
    if (!Array.isArray(ids) || ids.length === 0) return { success: true };
    await pool.query('DELETE FROM lancamentos WHERE id = ANY($1) AND empresa_id = $2', [ids, empresa_id]);
    return { success: true };
  }

  if (action === 'bulkUpdate') {
    const { ids, updateData, empresa_id } = payload;
    if (!empresa_id) throw new Error('empresa_id é obrigatório');
    const allowedIds = await getUserAllowedEmpresaIds(body._user?.email);
    if (!allowedIds.includes(empresa_id)) {
      throw new Error('Acesso negado: empresa_id não permitido');
    }
    if (!Array.isArray(ids) || ids.length === 0) return { success: true };
    const keys = sanitizeKeys('lancamentos', Object.keys(updateData).filter(k => k !== 'id' && k !== 'created_at' && k !== 'updated_at' && k !== 'empresa_id'));
    if (keys.length === 0) throw new Error('Nenhum campo válido para atualizar');
    const setClauses = keys.map((k, i) => `"${k}" = $${i + 3}`);
    const values = keys.map(k => toDbValue(updateData[k]));
    await pool.query(
      `UPDATE lancamentos SET ${setClauses.join(', ')}, updated_at = NOW() WHERE id = ANY($1) AND empresa_id = $2`,
      [ids, empresa_id, ...values]
    );
    return { success: true };
  }

  throw new Error('Invalid action');
}

export async function manageEmprestimos(body) {
  const { action, payload } = body;
  const allowedIds = await getUserAllowedEmpresaIds(body._user?.email);

  if (action === 'create') {
    const {
      empresa_id, descricao, instituicao_financeira_id, valor_principal,
      data_contratacao, conta_id, numero_parcelas, valor_parcela,
      data_primeira_parcela, categoria_parcelas_id, carencia_meses,
      taxa_juros_mensal, sistema_amortizacao, indicador_tipo,
      indicador_descricao, parcelas_customizadas
    } = payload;

    if (!empresa_id) throw new Error('empresa_id é obrigatório');
    if (!allowedIds.includes(empresa_id)) {
      throw new Error('Acesso negado: empresa_id não permitido');
    }

    const parcelasNormalizadas = (parcelas_customizadas || []).map(p => ({
      ...p,
      data_vencimento: p.data_vencimento ? String(p.data_vencimento) : '',
      valor: Number(p.valor || 0),
      valor_amortizacao: Number(p.valor_amortizacao || 0),
      valor_juros: Number(p.valor_juros || 0),
    }));

    const emprestimo = await insertRecord('emprestimos', {
      empresa_id, descricao, instituicao_financeira_id,
      valor_principal: Number(valor_principal), data_contratacao, conta_id,
      numero_parcelas: Number(numero_parcelas), valor_parcela: Number(valor_parcela),
      data_primeira_parcela, categoria_parcelas_id,
      carencia_meses: Number(carencia_meses || 0),
      taxa_juros_mensal: Number(taxa_juros_mensal || 0),
      sistema_amortizacao: sistema_amortizacao || 'MANUAL',
      indicador_tipo: indicador_tipo || 'prefixado',
      indicador_descricao: indicador_descricao || '',
      status: 'simulacao',
      parcelas_planejadas: parcelasNormalizadas
    });

    return { success: true, emprestimo };
  }

  if (action === 'approve') {
    const { emprestimo_id } = payload;
    const loans = await dbFilter('emprestimos', { id: emprestimo_id });
    if (!loans.length) throw new Error('Emprestimo not found');
    const loan = loans[0];
    if (!allowedIds.includes(loan.empresa_id)) {
      throw new Error('Acesso negado: empresa_id não permitido');
    }
    if (loan.status === 'ativo') throw new Error('Emprestimo already active');

    const parcelas = (loan.parcelas_planejadas || []).map(p => ({
      ...p, data_vencimento: p.data_vencimento ? String(p.data_vencimento) : ''
    }));

    let feriadosCustom = [];
    try { feriadosCustom = await dbFilter('feriados', { empresa_id: loan.empresa_id }); } catch(e) { console.error('Erro ao buscar feriados:', e.message); }

    const tituloRef = loan.numero_titulo ? `${loan.numero_titulo} - ` : '';
    await insertRecord('lancamentos', {
      empresa_id: loan.empresa_id,
      descricao: `Entrada ref. ${tituloRef}${loan.descricao}`,
      valor: Number(loan.valor_principal),
      tipo: 'entrada', status: 'pago',
      data_vencimento: loan.data_contratacao,
      data_pagamento: loan.data_contratacao,
      data_competencia: loan.data_contratacao,
      conta_id: loan.conta_id,
      contato_id: loan.instituicao_financeira_id,
      emprestimo_id: loan.id,
      categoria_id: loan.categoria_parcelas_id
    });

    const installments = [];
    if (parcelas.length > 0) {
      parcelas.forEach(p => {
        const dataVencAjustada = ajustarParaDiaUtil(p.data_vencimento, feriadosCustom);
        installments.push({
          empresa_id: loan.empresa_id,
          descricao: `Parcela ${p.numero}/${loan.numero_parcelas} - ${loan.descricao}`,
          valor: Number(p.valor),
          valor_amortizacao: Number(p.valor_amortizacao || 0),
          valor_juros: Number(p.valor_juros || 0),
          tipo: 'saida', status: 'pendente',
          data_vencimento: dataVencAjustada,
          data_competencia: p.data_vencimento,
          categoria_id: loan.categoria_parcelas_id,
          conta_id: loan.conta_id,
          contato_id: loan.instituicao_financeira_id,
          emprestimo_id: loan.id,
          parcela_atual: p.numero,
          total_parcelas: Number(loan.numero_parcelas)
        });
      });
    } else {
      const firstDate = parseISO(loan.data_primeira_parcela);
      for (let i = 0; i < Number(loan.numero_parcelas); i++) {
        const dueDate = addMonths(firstDate, i);
        const rawDate = format(dueDate, 'yyyy-MM-dd');
        const dataVencAjustada = ajustarParaDiaUtil(rawDate, feriadosCustom);
        installments.push({
          empresa_id: loan.empresa_id,
          descricao: `Parcela ${i + 1}/${loan.numero_parcelas} - ${loan.descricao}`,
          valor: Number(loan.valor_parcela),
          tipo: 'saida', status: 'pendente',
          data_vencimento: dataVencAjustada,
          data_competencia: rawDate,
          categoria_id: loan.categoria_parcelas_id,
          conta_id: loan.conta_id,
          contato_id: loan.instituicao_financeira_id,
          emprestimo_id: loan.id,
          parcela_atual: i + 1,
          total_parcelas: Number(loan.numero_parcelas)
        });
      }
    }

    if (installments.length > 0) {
      const columns = [
        'empresa_id', 'descricao', 'valor', 'valor_amortizacao', 'valor_juros',
        'tipo', 'status', 'data_vencimento', 'data_competencia',
        'categoria_id', 'conta_id', 'contato_id', 'emprestimo_id',
        'parcela_atual', 'total_parcelas'
      ];
      const placeholders = [];
      const values = [];
      let idx = 1;
      for (const inst of installments) {
        const row = columns.map(() => `$${idx++}`);
        placeholders.push(`(${row.join(', ')})`);
        values.push(
          inst.empresa_id, inst.descricao, inst.valor,
          inst.valor_amortizacao || 0, inst.valor_juros || 0,
          inst.tipo, inst.status, inst.data_vencimento, inst.data_competencia,
          inst.categoria_id || null, inst.conta_id || null, inst.contato_id || null,
          inst.emprestimo_id, inst.parcela_atual, inst.total_parcelas
        );
      }
      const colNames = columns.map(c => `"${c}"`).join(', ');
      await pool.query(
        `INSERT INTO "lancamentos" (${colNames}) VALUES ${placeholders.join(', ')}`,
        values
      );
    }

    await dbUpdate('emprestimos', loan.id, { status: 'ativo' });
    return { success: true };
  }

  if (action === 'delete') {
    const { emprestimo_id } = payload;
    if (!emprestimo_id) throw new Error('ID required');
    const loans = await dbFilter('emprestimos', { id: emprestimo_id });
    if (!loans.length) throw new Error('Emprestimo not found');
    if (!allowedIds.includes(loans[0].empresa_id)) {
      throw new Error('Acesso negado: empresa_id não permitido');
    }
    const transactions = await dbFilter('lancamentos', { emprestimo_id });
    await Promise.all(transactions.map(t => dbDelete('lancamentos', t.id)));
    await dbDelete('emprestimos', emprestimo_id);
    return { success: true };
  }

  if (action === 'pay_installment') {
    const { lancamento_id, data_pagamento, conta_id, valor, valor_amortizacao, valor_juros } = payload;
    if (!lancamento_id) throw new Error('lancamento_id required');
    const lancs = await dbFilter('lancamentos', { id: lancamento_id });
    if (!lancs.length) throw new Error('Lancamento not found');
    if (!allowedIds.includes(lancs[0].empresa_id)) {
      throw new Error('Acesso negado: empresa_id não permitido');
    }
    const updateData = { status: 'pago', data_pagamento: data_pagamento || null };
    if (conta_id) updateData.conta_id = conta_id;
    if (valor !== undefined) updateData.valor = Number(valor);
    if (valor_amortizacao !== undefined) updateData.valor_amortizacao = Number(valor_amortizacao);
    if (valor_juros !== undefined) updateData.valor_juros = Number(valor_juros);
    await dbUpdate('lancamentos', lancamento_id, updateData);
    return { success: true };
  }

  if (action === 'unpay_installment') {
    const { lancamento_id } = payload;
    if (!lancamento_id) throw new Error('lancamento_id required');
    const lancs = await dbFilter('lancamentos', { id: lancamento_id });
    if (!lancs.length) throw new Error('Lancamento not found');
    if (!allowedIds.includes(lancs[0].empresa_id)) {
      throw new Error('Acesso negado: empresa_id não permitido');
    }
    await dbUpdate('lancamentos', lancamento_id, { status: 'pendente', data_pagamento: null });
    return { success: true };
  }

  if (action === 'update_installment') {
    const { id, is_simulation, emprestimo_id, data } = payload;
    if (is_simulation) {
      const loans = await dbFilter('emprestimos', { id: emprestimo_id });
      if (!loans.length) throw new Error('Loan not found');
      const loan = loans[0];
      if (!allowedIds.includes(loan.empresa_id)) {
        throw new Error('Acesso negado: empresa_id não permitido');
      }
      const newParcelas = (loan.parcelas_planejadas || []).map(p => {
        if (p.numero === data.numero) return { ...p, ...data };
        return p;
      });
      await dbUpdate('emprestimos', emprestimo_id, { parcelas_planejadas: newParcelas });
    } else {
      if (!id) throw new Error('lancamento id required');
      const lancamentos = await dbFilter('lancamentos', { id });
      if (!lancamentos.length) throw new Error('Lancamento not found');
      if (!allowedIds.includes(lancamentos[0].empresa_id)) {
        throw new Error('Acesso negado: empresa_id não permitido');
      }
      if (lancamentos[0].status === 'pago') {
        throw new Error('Não é possível editar uma parcela já paga. Despague primeiro.');
      }
      await dbUpdate('lancamentos', id, {
        data_vencimento: data.data_vencimento,
        data_competencia: data.data_vencimento,
        valor: Number(data.valor),
        valor_amortizacao: Number(data.valor_amortizacao || 0),
        valor_juros: Number(data.valor_juros || 0),
      });
    }
    return { success: true };
  }

  if (action === 'amortizacao_extra') {
    const { emprestimo_id, valor, data, conta_id, modo } = payload;
    if (!emprestimo_id || !valor) throw new Error('emprestimo_id and valor required');

    const loans = await dbFilter('emprestimos', { id: emprestimo_id });
    if (!loans.length) throw new Error('Loan not found');
    const loan = loans[0];
    if (!allowedIds.includes(loan.empresa_id)) {
      throw new Error('Acesso negado: empresa_id não permitido');
    }

    await insertRecord('lancamentos', {
      empresa_id: loan.empresa_id,
      descricao: `Amortização Extraordinária - ${loan.descricao}`,
      valor: Number(valor), valor_amortizacao: Number(valor), valor_juros: 0,
      tipo: 'saida', status: 'pago',
      data_vencimento: data, data_pagamento: data, data_competencia: data,
      conta_id: conta_id || loan.conta_id,
      contato_id: loan.instituicao_financeira_id,
      emprestimo_id: loan.id,
      categoria_id: loan.categoria_parcelas_id,
      parcela_atual: 0,
      total_parcelas: Number(loan.numero_parcelas)
    });

    const allInstallments = await dbFilter('lancamentos', { empresa_id: loan.empresa_id, emprestimo_id: loan.id, tipo: 'saida' });
    const pendentes = allInstallments
      .filter(i => i.status !== 'pago' && i.parcela_atual > 0)
      .sort((a, b) => new Date(a.data_vencimento) - new Date(b.data_vencimento));

    if (pendentes.length === 0) return { success: true, message: 'No pending installments to adjust' };

    const amortValue = Number(valor);

    if (modo === 'reduzir_prazo') {
      let remaining = amortValue;
      const reversed = [...pendentes].reverse();
      for (const inst of reversed) {
        if (remaining <= 0) break;
        if (remaining >= Number(inst.valor)) {
          remaining -= Number(inst.valor);
          await dbDelete('lancamentos', inst.id);
        } else {
          const newVal = Number(inst.valor) - remaining;
          const ratio = newVal / Number(inst.valor);
          await dbUpdate('lancamentos', inst.id, {
            valor: Number(newVal.toFixed(2)),
            valor_amortizacao: Number(((inst.valor_amortizacao || 0) * ratio).toFixed(2)),
            valor_juros: Number(((inst.valor_juros || 0) * ratio).toFixed(2)),
          });
          remaining = 0;
        }
      }
    } else {
      const totalPendente = pendentes.reduce((s, i) => s + Number(i.valor), 0);
      const novoTotal = totalPendente - amortValue;
      if (novoTotal <= 0) {
        // Amortização total: quitar todas as parcelas pendentes
        for (const p of pendentes) {
          await pool.query('UPDATE emprestimo_parcelas SET status = $1, valor_pago = valor WHERE id = $2', ['pago', p.id]);
        }
      } else {
        const ratio = novoTotal / totalPendente;
        if (pendentes.length > 0) {
          const ids = pendentes.map(i => i.id);
          const casesValor = [];
          const casesAmort = [];
          const casesJuros = [];
          const values = [];
          let idx = 1;
          for (const inst of pendentes) {
            const newValor = Number((Number(inst.valor) * ratio).toFixed(2));
            const newAmort = Number(((Number(inst.valor_amortizacao) || 0) * ratio).toFixed(2));
            const newJuros = Number(((Number(inst.valor_juros) || 0) * ratio).toFixed(2));
            casesValor.push(`WHEN id = $${idx} THEN $${idx + 1}`);
            casesAmort.push(`WHEN id = $${idx} THEN $${idx + 2}`);
            casesJuros.push(`WHEN id = $${idx} THEN $${idx + 3}`);
            values.push(inst.id, newValor, newAmort, newJuros);
            idx += 4;
          }
          const idPlaceholders = ids.map((_, i) => `$${i * 4 + 1}`).join(', ');
          await pool.query(
            `UPDATE "lancamentos" SET
              "valor" = CASE ${casesValor.join(' ')} END,
              "valor_amortizacao" = CASE ${casesAmort.join(' ')} END,
              "valor_juros" = CASE ${casesJuros.join(' ')} END
            WHERE id IN (${idPlaceholders})`,
            values
          );
        }
      }
    }

    return { success: true };
  }

  throw new Error('Invalid action');
}

export async function lancarContasPagarNFe(body) {
  const { notaFiscalId, contaId, empresaId, categoriaId, centroCustoId } = body;
  if (!notaFiscalId || !contaId || !empresaId) throw new Error('notaFiscalId, contaId e empresaId são obrigatórios');

  const client = await pool.connect();
  try {
    await client.query('BEGIN');

    const { rows: nfRows } = await client.query('SELECT * FROM notas_fiscais WHERE id = $1 AND empresa_id = $2', [notaFiscalId, empresaId]);
    if (!nfRows.length) throw new Error('Nota fiscal não encontrada');
    const nf = nfRows[0];

    if (!nf.total_vnf || Number(nf.total_vnf) <= 0) {
      throw new Error('Nota fiscal sem valor total. Não é possível gerar lançamento.');
    }

    const isDevolucaoCompra = nf.classificacao === 'devolucao_compra';
    const tipoLancamento = isDevolucaoCompra ? 'entrada' : 'saida';

    let contatoId = null;
    // Para devolução de compra, o emitente é a própria empresa e o destinatário é o fornecedor
    const docFornecedor = isDevolucaoCompra
      ? (nf.dest_cnpj || nf.dest_cpf || '').replace(/\D/g, '')
      : (nf.emit_cnpj || nf.emit_cpf || '').replace(/\D/g, '');
    const nomeFornecedor = isDevolucaoCompra
      ? (nf.dest_x_nome || 'Fornecedor')
      : (nf.emit_x_nome || 'Fornecedor');
    if (docFornecedor) {
      const { rows: contatoRows } = await client.query(
        `SELECT id FROM contatos WHERE empresa_id = $1 AND REPLACE(REPLACE(REPLACE(cpf_cnpj, '.', ''), '-', ''), '/', '') = $2 AND is_fornecedor = true LIMIT 1`,
        [empresaId, docFornecedor]
      );
      if (contatoRows.length > 0) contatoId = contatoRows[0].id;
    }

    const { rows: existingLanc } = await client.query('SELECT id FROM lancamentos WHERE nota_fiscal_id = $1 AND empresa_id = $2', [notaFiscalId, empresaId]);
    if (existingLanc.length > 0) throw new Error(isDevolucaoCompra ? 'Contas a receber já foram lançadas para esta NF-e' : 'Contas a pagar já foram lançadas para esta NF-e');

    const { rows: duplicatas } = await client.query('SELECT * FROM notas_fiscais_duplicatas WHERE nota_fiscal_id = $1 ORDER BY d_venc ASC, n_dup ASC', [notaFiscalId]);

    if (duplicatas.length === 0) {
      const feriadosCustom = await dbFilter('feriados', { empresa_id: empresaId });
      const rawEmi = (() => {
        const d = nf.dh_emi instanceof Date ? nf.dh_emi : (nf.dh_emi ? new Date(nf.dh_emi) : null);
        return d ? d.toLocaleDateString('sv-SE', { timeZone: 'America/Sao_Paulo' }) : null;
      })();
      const dataVenc = rawEmi ? ajustarParaDiaUtil(rawEmi, feriadosCustom) : format(new Date(), 'yyyy-MM-dd');

      const lancId = uuidv4();
      const grupoId = uuidv4();
      const descricaoPrefix = isDevolucaoCompra ? 'Dev. Compra' : 'NF';
      await client.query(
        `INSERT INTO lancamentos (id, empresa_id, descricao, valor, tipo, status, data_vencimento, data_competencia, conta_id, contato_id, nota_fiscal_id, parcela_atual, total_parcelas, grupo_id, categoria_id, centro_custo_id)
         VALUES ($1, $2, $3, $4, $5, 'pendente', $6, $7, $8, $9, $10, 1, 1, $11, $12, $13)`,
        [lancId, empresaId, `${descricaoPrefix} ${nf.nnf || ''} - ${nomeFornecedor}`, Number(nf.total_vnf || 0), tipoLancamento, dataVenc, dataVenc, contaId, contatoId, notaFiscalId, grupoId, categoriaId || null, centroCustoId || null]
      );
    } else {
      const feriadosCustom = await dbFilter('feriados', { empresa_id: empresaId });
      const grupoId = uuidv4();
      const totalParcelas = duplicatas.length;

      for (let i = 0; i < duplicatas.length; i++) {
        const dup = duplicatas[i];
        const rawDate = dup.d_venc instanceof Date ? format(dup.d_venc, 'yyyy-MM-dd') : (dup.d_venc ? dup.d_venc.substring(0, 10) : null);
        const dataVenc = rawDate ? ajustarParaDiaUtil(rawDate, feriadosCustom) : format(new Date(), 'yyyy-MM-dd');
        const lancId = uuidv4();

        const descricaoPrefix = isDevolucaoCompra ? 'Dev. Compra' : 'NF';
        await client.query(
          `INSERT INTO lancamentos (id, empresa_id, descricao, valor, tipo, status, data_vencimento, data_competencia, conta_id, contato_id, nota_fiscal_id, duplicata_id, parcela_atual, total_parcelas, grupo_id, categoria_id, centro_custo_id)
           VALUES ($1, $2, $3, $4, $5, 'pendente', $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16)`,
          [lancId, empresaId, `${descricaoPrefix} ${nf.nnf || ''} - ${nomeFornecedor} (${dup.n_dup || (i+1)}/${totalParcelas})`, Number(dup.v_dup || 0), tipoLancamento, dataVenc, dataVenc, contaId, contatoId, notaFiscalId, dup.id, i + 1, totalParcelas, grupoId, categoriaId || null, centroCustoId || null]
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

export async function estornarContasPagarNFe(body) {
  const { notaFiscalId, empresaId } = body;
  if (!notaFiscalId || !empresaId) throw new Error('notaFiscalId e empresaId são obrigatórios');

  const { rows: paidRows } = await pool.query(
    `SELECT id FROM lancamentos WHERE nota_fiscal_id = $1 AND empresa_id = $2 AND status = 'pago'`,
    [notaFiscalId, empresaId]
  );
  if (paidRows.length > 0) throw new Error('Não é possível estornar: existem parcelas já pagas');

  await pool.query(
    `DELETE FROM lancamentos WHERE nota_fiscal_id = $1 AND empresa_id = $2 AND status = 'pendente'`,
    [notaFiscalId, empresaId]
  );

  return { success: true };
}

export async function manageRotativo(body) {
  const { action, payload } = body;
  const allowedIds = await getUserAllowedEmpresaIds(body._user?.email);

  if (action === 'delete_rotativo') {
    const { credito_rotativo_id } = payload;
    if (!credito_rotativo_id) throw new Error('credito_rotativo_id required');

    const crResult = await pool.query('SELECT empresa_id FROM "credito_rotativo" WHERE "id" = $1', [credito_rotativo_id]);
    if (!crResult.rows.length) throw new Error('Crédito rotativo not found');
    if (!allowedIds.includes(crResult.rows[0].empresa_id)) {
      throw new Error('Acesso negado: empresa_id não permitido');
    }

    const client = await pool.connect();
    try {
      await client.query('BEGIN');
      await client.query('DELETE FROM "lancamentos" WHERE "credito_rotativo_id" = $1 AND "empresa_id" = $2', [credito_rotativo_id, crResult.rows[0].empresa_id]);
      await client.query('DELETE FROM "movimentacoes_rotativo" WHERE "credito_rotativo_id" = $1', [credito_rotativo_id]);
      await client.query('DELETE FROM "credito_rotativo" WHERE "id" = $1', [credito_rotativo_id]);
      await client.query('COMMIT');
    } catch (err) {
      await client.query('ROLLBACK');
      throw err;
    } finally {
      client.release();
    }

    return { success: true };
  }

  if (action === 'create_movimentacao') {
    const {
      empresa_id, credito_rotativo_id, data_movimentacao, tipo, descricao,
      valor, numero_parcela, categoria_id, centro_custo_id
    } = payload;

    if (!empresa_id || !credito_rotativo_id || !data_movimentacao || !tipo || !valor) {
      throw new Error('Missing required fields');
    }
    if (!allowedIds.includes(empresa_id)) {
      throw new Error('Acesso negado: empresa_id não permitido');
    }
    
    const client = await pool.connect();
    try {
      await client.query('BEGIN');
      
      const txInsert = async (table, data) => {
        const id = data.id || uuidv4();
        const record = { ...data, id };
        const keys = sanitizeKeys(table, Object.keys(record));
        const cols = keys.map(k => `"${k}"`).join(', ');
        const vals = keys.map((_, i) => `$${i + 1}`).join(', ');
        const values = keys.map(k => toDbValue(record[k]));
        const result = await client.query(
          `INSERT INTO "${table}" (${cols}) VALUES (${vals}) RETURNING *`,
          values
        );
        return result.rows[0];
      };
      
      const txUpdate = async (table, id, data) => {
        const keys = sanitizeKeys(table, Object.keys(data).filter(k => k !== 'id'));
        if (keys.length === 0) return;
        const sets = keys.map((k, i) => `"${k}" = $${i + 1}`);
        const values = keys.map(k => toDbValue(data[k]));
        values.push(id);
        await client.query(
          `UPDATE "${table}" SET ${sets.join(', ')}, updated_at = NOW() WHERE id = $${values.length}`,
          values
        );
      };
      
      const crResult = await client.query('SELECT * FROM "credito_rotativo" WHERE "id" = $1', [credito_rotativo_id]);
      if (!crResult.rows.length) throw new Error('Crédito rotativo not found');
      const cr = crResult.rows[0];
      
      const valorNum = Number(valor);
      const absValor = Math.abs(valorNum);
      const chargeTypes = ['juros', 'correcao_monetaria', 'iof'];
      const isCharge = chargeTypes.includes(tipo);
      const isNegative = tipo !== 'liberacao';
      const saldoAtual = parseFloat(cr.saldo_devedor) || 0;
      // FAF-11: encargos (juros/IOF/CM) capitalizam no saldo_devedor em vez de ficarem fora
      const novoSaldo = isCharge ? saldoAtual + absValor : (isNegative ? saldoAtual - absValor : saldoAtual + absValor);
      const jurosAcumuladosAtual = parseFloat(cr.juros_acumulados) || 0;
      const novoJurosAcumulados = isCharge ? jurosAcumuladosAtual + absValor : jurosAcumuladosAtual;

      const valorFinal = isNegative ? -absValor : absValor;

      const createdMov = await txInsert('movimentacoes_rotativo', {
        empresa_id,
        credito_rotativo_id,
        data_movimentacao,
        tipo,
        descricao: descricao || tipo,
        valor: valorFinal,
        saldo_devedor: Number(novoSaldo.toFixed(2)),
        numero_parcela: numero_parcela ? parseInt(numero_parcela) : null,
      });

      await txUpdate('credito_rotativo', credito_rotativo_id, {
        saldo_devedor: Number(novoSaldo.toFixed(2)),
        juros_acumulados: Number(novoJurosAcumulados.toFixed(2))
      });
      
      const tituloRef = cr.descricao || cr.numero_titulo;
      
      if (tipo === 'liberacao') {
        const lancamentoEntrada = await txInsert('lancamentos', {
          empresa_id,
          descricao: `Liberação Rotativo - ${tituloRef}`,
          valor: absValor,
          tipo: 'entrada',
          status: 'pago',
          data_vencimento: data_movimentacao,
          data_pagamento: data_movimentacao,
          data_competencia: data_movimentacao,
          conta_id: cr.conta_id,
          contato_id: cr.instituicao_financeira_id,
          categoria_id: categoria_id || null,
          centro_custo_id: centro_custo_id || null,
          credito_rotativo_id,
        });
        await txUpdate('movimentacoes_rotativo', createdMov.id, { lancamento_id: lancamentoEntrada.id });
        
        const dataVencRotativo = cr.data_vencimento || data_movimentacao;
        await txInsert('lancamentos', {
          empresa_id,
          descricao: `Devolução Rotativo - ${tituloRef}`,
          valor: absValor,
          tipo: 'saida',
          status: 'pendente',
          data_vencimento: dataVencRotativo,
          data_competencia: data_movimentacao,
          conta_id: cr.conta_id,
          contato_id: cr.instituicao_financeira_id,
          categoria_id: categoria_id || null,
          centro_custo_id: centro_custo_id || null,
          credito_rotativo_id,
        });
      }
      
      if (isCharge) {
        const tipoLabel = { juros: 'Juros', correcao_monetaria: 'Correção Monetária', iof: 'IOF' };
        const lancamentoCharge = await txInsert('lancamentos', {
          empresa_id,
          descricao: `${tipoLabel[tipo]} - ${tituloRef}`,
          valor: absValor,
          tipo: 'saida',
          status: 'pendente',
          data_vencimento: data_movimentacao,
          data_competencia: data_movimentacao,
          conta_id: cr.conta_id,
          categoria_id: categoria_id || cr.categoria_id || null,
          centro_custo_id: centro_custo_id || null,
          contato_id: cr.instituicao_financeira_id,
          credito_rotativo_id,
        });
        await txUpdate('movimentacoes_rotativo', createdMov.id, { lancamento_id: lancamentoCharge.id });
      }
      
      if (tipo === 'amortizacao') {
        const lancamentoPgto = await txInsert('lancamentos', {
          empresa_id,
          descricao: `Amortização Rotativo - ${tituloRef}`,
          valor: absValor,
          tipo: 'saida',
          status: 'pago',
          data_vencimento: data_movimentacao,
          data_pagamento: data_movimentacao,
          data_competencia: data_movimentacao,
          conta_id: cr.conta_id,
          categoria_id: categoria_id || cr.categoria_id || null,
          centro_custo_id: centro_custo_id || null,
          contato_id: cr.instituicao_financeira_id,
          credito_rotativo_id,
        });
        await txUpdate('movimentacoes_rotativo', createdMov.id, { lancamento_id: lancamentoPgto.id });
        
        const lancamentosResult = await client.query(
          'SELECT * FROM "lancamentos" WHERE "credito_rotativo_id" = $1 ORDER BY created_at DESC',
          [credito_rotativo_id]
        );
        const devolucoesPendentes = lancamentosResult.rows
          .filter(l => l.tipo === 'saida' && l.status === 'pendente' && (l.descricao || '').startsWith('Devolução Rotativo'))
          .sort((a, b) => new Date(a.data_vencimento) - new Date(b.data_vencimento));
        
        let valorAbater = absValor;
        for (const dev of devolucoesPendentes) {
          if (valorAbater <= 0) break;
          const valorDev = parseFloat(dev.valor) || 0;
          if (valorAbater >= valorDev) {
            await txUpdate('lancamentos', dev.id, {
              status: 'pago',
              data_pagamento: data_movimentacao,
            });
            valorAbater -= valorDev;
          } else {
            await txUpdate('lancamentos', dev.id, {
              valor: Number((valorDev - valorAbater).toFixed(2)),
            });
            valorAbater = 0;
          }
        }
      }
      
      const paymentTypes = ['pagamento_juros', 'pagamento_cm', 'pagamento_iof'];
      if (paymentTypes.includes(tipo)) {
        const tipoLabel = { pagamento_juros: 'Pgto Juros', pagamento_cm: 'Pgto CM', pagamento_iof: 'Pgto IOF' };
        const lancamentoPgto = await txInsert('lancamentos', {
          empresa_id,
          descricao: `${tipoLabel[tipo]} - ${tituloRef}`,
          valor: absValor,
          tipo: 'saida',
          status: 'pago',
          data_vencimento: data_movimentacao,
          data_pagamento: data_movimentacao,
          data_competencia: data_movimentacao,
          conta_id: cr.conta_id,
          categoria_id: categoria_id || cr.categoria_id || null,
          centro_custo_id: centro_custo_id || null,
          contato_id: cr.instituicao_financeira_id,
          credito_rotativo_id,
        });
        await txUpdate('movimentacoes_rotativo', createdMov.id, { lancamento_id: lancamentoPgto.id });
      }
      
      await client.query('COMMIT');
      return { success: true, movimentacao: createdMov };
    } catch (err) {
      await client.query('ROLLBACK');
      throw err;
    } finally {
      client.release();
    }
  }

  throw new Error(`Unknown action: ${action}`);
}

export async function getCartoesResumo(body) {
  const { empresaId } = body;

  const cartoesRes = await pool.query(
    `SELECT * FROM "cartoes_credito" WHERE "empresa_id" = $1 ORDER BY "nome"`, [empresaId]
  );
  const cartoes = cartoesRes.rows;
  if (cartoes.length === 0) return { cartoes: [], totalLimite: 0, totalUsado: 0 };

  const cartaoIds = cartoes.map(c => c.id);

  const usadoRes = await pool.query(`
    SELECT f.cartao_id, COALESCE(SUM(l.valor), 0) AS limite_usado
    FROM "faturas" f
    LEFT JOIN "lancamentos" l ON l.fatura_id = f.id AND l.cartao_id = f.cartao_id
    WHERE f.cartao_id = ANY($1) AND f.status != 'paga'
    GROUP BY f.cartao_id
  `, [cartaoIds]);

  const usadoMap = {};
  usadoRes.rows.forEach(r => { usadoMap[r.cartao_id] = Number(r.limite_usado); });

  let totalLimite = 0;
  let totalUsado = 0;

  const result = cartoes.map(c => {
    const limiteUsado = usadoMap[c.id] || 0;
    totalLimite += Number(c.limite_total || 0);
    totalUsado += limiteUsado;
    return { ...c, limite_usado: limiteUsado };
  });

  return { cartoes: result, totalLimite, totalUsado };
}

export async function getCartaoDetalhes(body) {
  const { cartaoId, empresaId } = body;

  const cartaoRes = await pool.query(
    `SELECT * FROM "cartoes_credito" WHERE "id" = $1 AND "empresa_id" = $2`, [cartaoId, empresaId]
  );
  if (cartaoRes.rows.length === 0) throw new Error('Cartão não encontrado');
  const cartao = cartaoRes.rows[0];

  const hoje = new Date().toISOString().split('T')[0];
  await pool.query(
    `UPDATE "faturas" SET "status" = 'fechada', "updated_at" = NOW()
     WHERE "cartao_id" = $1 AND "status" = 'aberta' AND "data_fechamento" < $2 AND "empresa_id" = $3`,
    [cartaoId, hoje, empresaId]
  );

  const faturasRes = await pool.query(
    `SELECT * FROM "faturas" WHERE "cartao_id" = $1 AND "empresa_id" = $2 ORDER BY "mes_referencia" DESC`, [cartaoId, empresaId]
  );
  const faturas = faturasRes.rows;

  const lancRes = await pool.query(
    `SELECT * FROM "lancamentos" WHERE "cartao_id" = $1 AND "empresa_id" = $2 ORDER BY "data_competencia", "created_at"`, [cartaoId, empresaId]
  );
  const lancamentos = lancRes.rows;

  const faturasNaoPagas = faturas.filter(f => f.status !== 'paga');
  const faturaIdsSet = new Set(faturasNaoPagas.map(f => f.id));
  const limiteUsado = lancamentos.filter(l => faturaIdsSet.has(l.fatura_id)).reduce((s, l) => s + Number(l.valor || 0), 0);

  return { cartao, faturas, lancamentos, limiteUsado };
}

export async function manageCartaoCredito(body) {
  const { action, payload } = body;
  const allowedIds = await getUserAllowedEmpresaIds(body._user?.email);

  // Validação de empresa_id para todas as ações (create/update/delete/createGasto/pagarFatura)
  const empresa_id = payload.empresa_id;
  if (!empresa_id) throw new Error('empresa_id é obrigatório');
  if (!allowedIds.includes(empresa_id)) {
    throw new Error('Acesso negado: empresa_id não permitido');
  }

  if (action === 'create') {
    const { nome, bandeira, limite_total, dia_fechamento, dia_vencimento, conta_pagamento_id } = payload;
    const client = await pool.connect();
    try {
      await client.query('BEGIN');
      const cartaoRes = await client.query(
        `INSERT INTO "cartoes_credito" ("empresa_id", "nome", "bandeira", "limite_total", "dia_fechamento", "dia_vencimento", "conta_pagamento_id", "ativo")
         VALUES ($1, $2, $3, $4, $5, $6, $7, true) RETURNING *`,
        [empresa_id, nome, bandeira || 'visa', Number(limite_total) || 0, Number(dia_fechamento) || 1, Number(dia_vencimento) || 10, conta_pagamento_id || null]
      );
      const cartao = cartaoRes.rows[0];
      await client.query(
        `INSERT INTO "contas" ("empresa_id", "nome", "tipo", "saldo_inicial", "data_saldo_inicial", "cartao_id")
         VALUES ($1, $2, 'cartao_credito', 0, $3, $4)`,
        [empresa_id, `Cartão - ${nome}`, new Date().toISOString().split('T')[0], cartao.id]
      );
      await client.query('COMMIT');
      return { success: true, cartao };
    } catch (err) {
      await client.query('ROLLBACK');
      throw err;
    } finally {
      client.release();
    }
  }

  if (action === 'update') {
    const { id, empresa_id, nome, bandeira, limite_total, dia_fechamento, dia_vencimento, conta_pagamento_id } = payload;
    const client = await pool.connect();
    try {
      await client.query('BEGIN');
      await client.query(
        `UPDATE "cartoes_credito" SET "nome" = $1, "bandeira" = $2, "limite_total" = $3, "dia_fechamento" = $4, "dia_vencimento" = $5, "conta_pagamento_id" = $6, "updated_at" = NOW() WHERE "id" = $7 AND "empresa_id" = $8`,
        [nome, bandeira, Number(limite_total) || 0, Number(dia_fechamento) || 1, Number(dia_vencimento) || 10, conta_pagamento_id || null, id, empresa_id]
      );
      await client.query(
        `UPDATE "contas" SET "nome" = $1, "updated_at" = NOW() WHERE "cartao_id" = $2 AND "empresa_id" = $3`,
        [`Cartão - ${nome}`, id, empresa_id]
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

  if (action === 'delete') {
    const { id, empresa_id } = payload;
    const client = await pool.connect();
    try {
      await client.query('BEGIN');
      await client.query('DELETE FROM "lancamentos" WHERE "cartao_id" = $1 AND "empresa_id" = $2', [id, empresa_id]);
      await client.query('DELETE FROM "faturas" WHERE "cartao_id" = $1 AND "empresa_id" = $2', [id, empresa_id]);
      await client.query('DELETE FROM "contas" WHERE "cartao_id" = $1 AND "empresa_id" = $2', [id, empresa_id]);
      await client.query('DELETE FROM "cartoes_credito" WHERE "id" = $1 AND "empresa_id" = $2', [id, empresa_id]);
      await client.query('COMMIT');
      return { success: true };
    } catch (err) {
      await client.query('ROLLBACK');
      throw err;
    } finally {
      client.release();
    }
  }

  if (action === 'createGasto') {
    const { empresa_id, cartao_id, descricao, valor, data_competencia, categoria_id, contato_id, parcelado, total_parcelas, dia_fechamento, dia_vencimento } = payload;
    const client = await pool.connect();
    try {
      await client.query('BEGIN');

      const cartaoCheck = await client.query(
        'SELECT id FROM "cartoes_credito" WHERE "id" = $1 AND "empresa_id" = $2',
        [cartao_id, empresa_id]
      );
      if (cartaoCheck.rows.length === 0) throw new Error('Cartão não encontrado');

      const numParcelas = parcelado && total_parcelas > 1 ? total_parcelas : 1;
      const valorParcela = numParcelas > 1 ? Math.round((Number(valor) / numParcelas) * 100) / 100 : Number(valor);
      const valorUltimaParcela = numParcelas > 1 ? Number((Number(valor) - valorParcela * (numParcelas - 1)).toFixed(2)) : Number(valor);
      const grupoId = numParcelas > 1 ? 'cc_' + Date.now() : null;

      for (let i = 0; i < numParcelas; i++) {
        const parcelaDate = new Date(data_competencia + 'T12:00:00');
        parcelaDate.setMonth(parcelaDate.getMonth() + i);
        const dataCompra = parcelaDate.toISOString().split('T')[0];

        const purchaseDay = parcelaDate.getDate();
        let faturaYear = parcelaDate.getFullYear();
        let faturaMonth = parcelaDate.getMonth();
        if (purchaseDay > (dia_fechamento || 1)) {
          faturaMonth += 1;
          if (faturaMonth > 11) { faturaMonth = 0; faturaYear += 1; }
        }
        const mesRef = `${faturaYear}-${String(faturaMonth + 1).padStart(2, '0')}`;

        const faturaRes = await client.query(
          `SELECT * FROM "faturas" WHERE "cartao_id" = $1 AND "mes_referencia" = $2 AND "empresa_id" = $3 LIMIT 1`,
          [cartao_id, mesRef, empresa_id]
        );
        let faturaId;
        if (faturaRes.rows.length > 0) {
          faturaId = faturaRes.rows[0].id;
        } else {
          const dFechamento = `${mesRef}-${String(dia_fechamento || 1).padStart(2, '0')}`;
          let vencMonth = faturaMonth;
          let vencYear = faturaYear;
          if ((dia_vencimento || 10) <= (dia_fechamento || 1)) {
            vencMonth += 1;
            if (vencMonth > 11) { vencMonth = 0; vencYear += 1; }
          }
          const dVencimento = `${vencYear}-${String(vencMonth + 1).padStart(2, '0')}-${String(dia_vencimento || 10).padStart(2, '0')}`;
          const newFaturaRes = await client.query(
            `INSERT INTO "faturas" ("empresa_id", "cartao_id", "mes_referencia", "data_fechamento", "data_vencimento", "valor_total", "status")
             VALUES ($1, $2, $3, $4, $5, 0, 'aberta') RETURNING *`,
            [empresa_id, cartao_id, mesRef, dFechamento, dVencimento]
          );
          faturaId = newFaturaRes.rows[0].id;
        }

        const valorParcAtual = (i === numParcelas - 1) ? valorUltimaParcela : valorParcela;
        const lancFields = [empresa_id, descricao, valorParcAtual, 'saida', 'pendente', dataCompra, dataCompra, cartao_id, faturaId];
        const lancExtraCols = [];
        const lancExtraVals = [];
        let paramIdx = 10;
        if (categoria_id) { lancExtraCols.push('"categoria_id"'); lancExtraVals.push(categoria_id); paramIdx++; }
        if (contato_id) { lancExtraCols.push('"contato_id"'); lancExtraVals.push(contato_id); paramIdx++; }
        if (grupoId) { lancExtraCols.push('"grupo_id"'); lancExtraVals.push(grupoId); paramIdx++; }
        if (numParcelas > 1) {
          lancExtraCols.push('"parcela_atual"', '"total_parcelas"');
          lancExtraVals.push(i + 1, numParcelas);
        }

        const allCols = ['"empresa_id"', '"descricao"', '"valor"', '"tipo"', '"status"', '"data_vencimento"', '"data_competencia"', '"cartao_id"', '"fatura_id"', ...lancExtraCols];
        const allVals = [...lancFields, ...lancExtraVals];
        const placeholders = allVals.map((_, idx) => `$${idx + 1}`);

        await client.query(
          `INSERT INTO "lancamentos" (${allCols.join(', ')}) VALUES (${placeholders.join(', ')})`,
          allVals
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

  if (action === 'pagarFatura') {
    const { fatura_id, cartao_id, empresa_id, conta_pagamento_id, categoria_id } = payload;
    const client = await pool.connect();
    try {
      await client.query('BEGIN');

      const faturaLancsRes = await client.query(
        `SELECT * FROM "lancamentos" WHERE "fatura_id" = $1 AND "cartao_id" = $2 AND "empresa_id" = $3`,
        [fatura_id, cartao_id, empresa_id]
      );
      const faturaLancs = faturaLancsRes.rows;
      const valorTotal = faturaLancs.reduce((s, l) => s + Number(l.valor || 0), 0);

      const faturaRes = await client.query(`SELECT * FROM "faturas" WHERE "id" = $1 AND "empresa_id" = $2`, [fatura_id, empresa_id]);
      const fatura = faturaRes.rows[0];
      if (!fatura) throw new Error('Fatura não encontrada');

      const hoje = new Date().toISOString().split('T')[0];

      const pagRes = await client.query(
        `INSERT INTO "lancamentos" ("empresa_id", "descricao", "valor", "tipo", "status", "data_vencimento", "data_pagamento", "conta_id", "categoria_id")
         VALUES ($1, $2, $3, 'saida', 'pago', $4, $5, $6, $7) RETURNING *`,
        [empresa_id, `Pagamento fatura ${fatura.mes_referencia}`, valorTotal, fatura.data_vencimento, hoje, conta_pagamento_id || null, categoria_id || null]
      );
      const lancPagamento = pagRes.rows[0];

      if (faturaLancs.length > 0) {
        const ids = faturaLancs.map(l => l.id);
        await client.query(
          `UPDATE "lancamentos" SET "status" = 'pago', "data_pagamento" = $1, "updated_at" = NOW() WHERE "id" = ANY($2) AND "empresa_id" = $3`,
          [hoje, ids, empresa_id]
        );
      }

      await client.query(
        `UPDATE "faturas" SET "status" = 'paga', "valor_total" = $1, "data_pagamento" = $2, "lancamento_pagamento_id" = $3, "updated_at" = NOW() WHERE "id" = $4 AND "empresa_id" = $5`,
        [valorTotal, hoje, lancPagamento.id, fatura_id, empresa_id]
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

  throw new Error(`Unknown action: ${action}`);
}

export async function setContaPadrao(body) {
  const { empresaId, contaId } = body;
  if (!empresaId || !contaId) throw new Error('empresaId e contaId são obrigatórios');
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    await client.query('UPDATE contas SET conta_padrao = FALSE WHERE empresa_id = $1', [empresaId]);
    await client.query('UPDATE contas SET conta_padrao = TRUE WHERE id = $1 AND empresa_id = $2', [contaId, empresaId]);
    await client.query('COMMIT');
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
  return { success: true };
}

export async function removeContaPadrao(body) {
  const { empresaId, contaId } = body;
  if (!empresaId || !contaId) throw new Error('empresaId e contaId são obrigatórios');
  await pool.query('UPDATE contas SET conta_padrao = FALSE WHERE id = $1 AND empresa_id = $2', [contaId, empresaId]);
  return { success: true };
}

export async function setCategoriaCmv(body) {
  const { empresaId, categoriaCmvId, _user } = body;
  const allowedIds = await getUserAllowedEmpresaIds(_user.email);
  if (!allowedIds.includes(empresaId)) throw new Error('Acesso negado');
  await pool.query('UPDATE empresas SET categoria_cmv_id = $1 WHERE id = $2', [categoriaCmvId || null, empresaId]);
  return { success: true };
}

export async function getCategoriaCmv(body) {
  const { empresaId, _user } = body;
  const allowedIds = await getUserAllowedEmpresaIds(_user.email);
  if (!allowedIds.includes(empresaId)) throw new Error('Acesso negado');
  const { rows } = await pool.query('SELECT categoria_cmv_id FROM empresas WHERE id = $1', [empresaId]);
  return { categoria_cmv_id: rows.length > 0 ? rows[0].categoria_cmv_id : null };
}
