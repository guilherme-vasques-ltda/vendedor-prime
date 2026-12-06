import { v4 as uuidv4 } from 'uuid';
import { pool as defaultPool } from '../../utils/db.js';

function httpError(status, message) {
  const err = new Error(message);
  err.status = status;
  return err;
}

function digits(value) {
  const normalized = String(value || '').replace(/\D/g, '');
  return normalized || null;
}

const LINKABLE_CONTA_TYPES = new Set(['corrente', 'poupanca', 'carteira_digital']);

function createOpenFinanceRepository({ pool = defaultPool, uuid = uuidv4 } = {}) {
  async function assertEmpresaAccess(userEmail, empresaId) {
    const { rows } = await pool.query(
      'SELECT 1 FROM user_empresas WHERE user_email = $1 AND empresa_id = $2 LIMIT 1',
      [userEmail, empresaId]
    );
    if (rows.length === 0) throw httpError(403, 'Acesso negado');
  }

  async function getEmpresa(empresaId) {
    const { rows } = await pool.query('SELECT * FROM empresas WHERE id = $1 LIMIT 1', [empresaId]);
    return rows[0] || null;
  }

  async function upsertOpenFinanceIntegrationAccount({ empresaId, connection }) {
    const id = uuid();
    const { rows } = await pool.query(
      `INSERT INTO integration_accounts
        (id, empresa_id, provider, display_name, external_account_id, marketplace_id, country_code, status, last_sync_at)
       VALUES ($1, $2, 'openfinance', $3, $4, $5, 'BR', $6, NOW())
       ON CONFLICT (empresa_id, provider, external_account_id, marketplace_id)
       DO UPDATE SET display_name = EXCLUDED.display_name, status = EXCLUDED.status, last_sync_at = NOW(), updated_at = NOW()
       RETURNING *`,
      [
        id,
        empresaId,
        connection.connector_name || connection.connectorName || 'Banco Open Finance',
        connection.item_id || connection.itemId,
        connection.connector_id || connection.connectorId || null,
        connection.status || 'active',
      ]
    );
    return rows[0];
  }

  async function findLocalContaForOpenFinanceAccount({ empresaId, account }) {
    if (account.accountType !== 'BANK') return null;
    const accountDigits = digits(account.accountNumber);
    if (!accountDigits) return null;
    const agencyDigits = digits(account.agency);
    const { rows } = await pool.query(
      `SELECT id
       FROM contas
       WHERE empresa_id = $1
         AND COALESCE(ativa, true) = true
         AND tipo IN ('corrente', 'poupanca', 'carteira_digital')
         AND regexp_replace(COALESCE(numero_conta, ''), '\\D', '', 'g') = $2
         AND (
           $3::text IS NULL
           OR regexp_replace(COALESCE(agencia, ''), '\\D', '', 'g') = $3
           OR COALESCE(agencia, '') = ''
         )
       ORDER BY
         CASE WHEN regexp_replace(COALESCE(agencia, ''), '\\D', '', 'g') = $3 THEN 0 ELSE 1 END
       LIMIT 2`,
      [empresaId, accountDigits, agencyDigits]
    );
    return rows.length === 1 ? rows[0].id : null;
  }

  async function upsertAccount({ empresaId, integrationAccountId, account }) {
    const id = uuid();
    const { rows } = await pool.query(
      `INSERT INTO openfinance_accounts
        (id, empresa_id, integration_account_id, external_account_id, item_id, connector_id, connector_name,
         account_type, account_subtype, display_name, owner_name, owner_document, owner_document_type,
         bank_code, agency, account_number, currency, local_conta_id, local_cartao_id, status, raw_payload, last_detail_at)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16, $17, $18, $19, $20, $21, NOW())
       ON CONFLICT (empresa_id, external_account_id)
       DO UPDATE SET
         integration_account_id = EXCLUDED.integration_account_id,
         item_id = EXCLUDED.item_id,
         connector_id = EXCLUDED.connector_id,
         connector_name = EXCLUDED.connector_name,
         account_type = EXCLUDED.account_type,
         account_subtype = EXCLUDED.account_subtype,
         display_name = EXCLUDED.display_name,
         owner_name = EXCLUDED.owner_name,
         owner_document = EXCLUDED.owner_document,
         owner_document_type = EXCLUDED.owner_document_type,
         bank_code = EXCLUDED.bank_code,
         agency = EXCLUDED.agency,
         account_number = EXCLUDED.account_number,
         currency = EXCLUDED.currency,
         local_conta_id = COALESCE(openfinance_accounts.local_conta_id, EXCLUDED.local_conta_id),
         local_cartao_id = COALESCE(openfinance_accounts.local_cartao_id, EXCLUDED.local_cartao_id),
         status = EXCLUDED.status,
         raw_payload = EXCLUDED.raw_payload,
         last_detail_at = NOW(),
         updated_at = NOW()
       RETURNING *`,
      [
        id,
        empresaId,
        integrationAccountId,
        account.externalAccountId,
        account.itemId,
        account.connectorId,
        account.connectorName,
        account.accountType,
        account.accountSubtype,
        account.displayName,
        account.ownerName,
        account.ownerDocument,
        account.ownerDocumentType,
        account.bankCode,
        account.agency,
        account.accountNumber,
        account.currency,
        account.localContaId || null,
        account.localCartaoId || null,
        account.status || 'active',
        account.rawPayload,
      ]
    );
    return rows[0];
  }

  async function upsertBalance({ empresaId, openfinanceAccountId, balance }) {
    const client = await pool.connect();
    try {
      const balanceId = uuid();
      const { rows } = await client.query(
        `INSERT INTO openfinance_balances
          (id, empresa_id, openfinance_account_id, balance_amount, available_amount, currency, captured_at, raw_payload)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
         ON CONFLICT (openfinance_account_id, captured_at)
         DO UPDATE SET
           balance_amount = EXCLUDED.balance_amount,
           available_amount = EXCLUDED.available_amount,
           currency = EXCLUDED.currency,
           raw_payload = EXCLUDED.raw_payload
         RETURNING *`,
        [
          balanceId,
          empresaId,
          openfinanceAccountId,
          balance.balanceAmount,
          balance.availableAmount,
          balance.currency,
          balance.capturedAt,
          balance.rawPayload,
        ]
      );
      await client.query(
        `UPDATE openfinance_accounts
         SET last_balance_amount = $1,
             last_balance_at = $2,
             updated_at = NOW()
         WHERE id = $3 AND empresa_id = $4`,
        [balance.balanceAmount, balance.capturedAt, openfinanceAccountId, empresaId]
      );
      return rows[0];
    } finally {
      client.release();
    }
  }

  async function upsertTransaction({ empresaId, openfinanceAccountId, transaction }) {
    const id = uuid();
    const { rows } = await pool.query(
      `INSERT INTO openfinance_transactions
        (id, empresa_id, openfinance_account_id, external_transaction_id, transaction_hash, amount, direction,
         description, normalized_description, transaction_date, posted_at, category_external_id, raw_payload)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13)
       ON CONFLICT (openfinance_account_id, transaction_hash)
       DO UPDATE SET
         external_transaction_id = COALESCE(openfinance_transactions.external_transaction_id, EXCLUDED.external_transaction_id),
         raw_payload = EXCLUDED.raw_payload,
         imported_at = NOW(),
         updated_at = NOW()
       RETURNING *, (xmax = 0) AS inserted`,
      [
        id,
        empresaId,
        openfinanceAccountId,
        transaction.externalTransactionId,
        transaction.transactionHash,
        transaction.amount,
        transaction.direction,
        transaction.description,
        transaction.normalizedDescription,
        transaction.transactionDate,
        transaction.postedAt,
        transaction.categoryExternalId,
        transaction.rawPayload,
      ]
    );
    return rows[0];
  }

  async function findCandidateLancamentos({ empresaId, localContaId, amount, direction, transactionDate }) {
    const { rows } = await pool.query(
      `SELECT *
       FROM lancamentos
       WHERE empresa_id = $1
         AND ABS(valor - $2) < 0.01
         AND tipo = $3
         AND (
           data_pagamento BETWEEN ($4::date - INTERVAL '3 days') AND ($4::date + INTERVAL '3 days')
           OR data_vencimento BETWEEN ($4::date - INTERVAL '3 days') AND ($4::date + INTERVAL '3 days')
           OR data_competencia BETWEEN ($4::date - INTERVAL '3 days') AND ($4::date + INTERVAL '3 days')
         )
         AND ($5::text IS NULL OR conta_id = $5 OR conta_id IS NULL)
       ORDER BY
         CASE WHEN conta_id = $5 THEN 0 ELSE 1 END,
         ABS((COALESCE(data_pagamento, data_vencimento, data_competencia)::date - $4::date))
       LIMIT 20`,
      [empresaId, amount, direction, transactionDate, localContaId || null]
    );
    return rows;
  }

  async function listExistingLinks({ empresaId, lancamentoIds }) {
    if (!lancamentoIds.length) return [];
    const { rows } = await pool.query(
      `SELECT id AS openfinance_transaction_id, matched_lancamento_id AS lancamento_id
       FROM openfinance_transactions
       WHERE empresa_id = $1 AND matched_lancamento_id = ANY($2)`,
      [empresaId, lancamentoIds]
    );
    return rows;
  }

  async function updateReconciliationResult({ transactionId, empresaId, result, userEmail = null }) {
    const { rows } = await pool.query(
      `UPDATE openfinance_transactions
       SET reconciliation_status = $1,
           reconciliation_score = $2,
           matched_lancamento_id = $3,
           candidate_lancamento_ids = $4,
           match_reason = $5,
           reconciled_at = CASE WHEN $1 IN ('matched', 'posted', 'ignored') THEN NOW() ELSE reconciled_at END,
           reconciled_by = COALESCE($6, reconciled_by),
           updated_at = NOW()
       WHERE id = $7 AND empresa_id = $8
       RETURNING *`,
      [
        result.status,
        result.score,
        result.matchedLancamentoId,
        JSON.stringify(result.candidateLancamentoIds || []),
        result.reason || {},
        userEmail,
        transactionId,
        empresaId,
      ]
    );
    return rows[0];
  }

  async function insertAudit({
    empresaId,
    openfinanceTransactionId,
    lancamentoId = null,
    action,
    score = null,
    reason = {},
    beforePayload = {},
    afterPayload = {},
    userEmail = null,
    client = pool,
  }) {
    const { rows } = await client.query(
      `INSERT INTO openfinance_reconciliation_audit
        (id, empresa_id, openfinance_transaction_id, lancamento_id, action, score, reason, before_payload, after_payload, user_email)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)
       RETURNING *`,
      [uuid(), empresaId, openfinanceTransactionId, lancamentoId, action, score, reason, beforePayload, afterPayload, userEmail]
    );
    return rows[0];
  }

  async function listReconciliationQueue({ empresaId, status, limit = 100 }) {
    const values = [empresaId];
    let statusClause = '';
    if (status) {
      values.push(status);
      statusClause = `AND oft.reconciliation_status = $${values.length}`;
    }
    values.push(limit);
    const { rows } = await pool.query(
      `SELECT
         oft.*,
         ofa.display_name AS account_name,
         ofa.local_conta_id,
         ofa.local_cartao_id
       FROM openfinance_transactions oft
       JOIN openfinance_accounts ofa ON ofa.id = oft.openfinance_account_id
       WHERE oft.empresa_id = $1 ${statusClause}
       ORDER BY oft.transaction_date DESC, oft.created_at DESC
       LIMIT $${values.length}`,
      values
    );
    return rows;
  }

  async function listAccountsForLinking({ empresaId, accountType = 'BANK' }) {
    const { rows } = await pool.query(
      `SELECT
         ofa.*,
         ia.display_name AS integration_display_name,
         ia.status AS integration_status,
         c.nome AS local_conta_nome,
         c.tipo AS local_conta_tipo
       FROM openfinance_accounts ofa
       JOIN integration_accounts ia ON ia.id = ofa.integration_account_id
       LEFT JOIN contas c ON c.id = ofa.local_conta_id AND c.empresa_id = ofa.empresa_id
       WHERE ofa.empresa_id = $1
         AND ($2::text IS NULL OR ofa.account_type = $2)
       ORDER BY
         CASE WHEN ofa.local_conta_id IS NULL THEN 1 ELSE 0 END,
         COALESCE(ofa.connector_name, ia.display_name),
         ofa.display_name`,
      [empresaId, accountType || null]
    );
    return rows;
  }

  async function linkAccountToConta({ empresaId, openfinanceAccountId, localContaId }) {
    const client = await pool.connect();
    try {
      await client.query('BEGIN');

      const { rows: accountRows } = await client.query(
        `SELECT * FROM openfinance_accounts
         WHERE id = $1 AND empresa_id = $2
         FOR UPDATE`,
        [openfinanceAccountId, empresaId]
      );
      const account = accountRows[0];
      if (!account) throw httpError(404, 'Conta Open Finance nao encontrada');
      if (account.account_type !== 'BANK') throw httpError(400, 'Apenas contas bancarias podem ser vinculadas em Contas');
      if (account.status === 'owner_mismatch') throw httpError(409, 'Titular da conta Open Finance diverge do perfil selecionado');

      const { rows: contaRows } = await client.query(
        `SELECT * FROM contas
         WHERE id = $1
           AND empresa_id = $2
           AND COALESCE(ativa, true) = true
         FOR UPDATE`,
        [localContaId, empresaId]
      );
      const conta = contaRows[0];
      if (!conta) throw httpError(404, 'Conta local nao encontrada');
      if (!LINKABLE_CONTA_TYPES.has(conta.tipo)) {
        throw httpError(400, 'Tipo de conta local nao aceita para Open Finance');
      }

      const { rows: duplicateRows } = await client.query(
        `SELECT id FROM openfinance_accounts
         WHERE empresa_id = $1
           AND local_conta_id = $2
           AND id <> $3
         LIMIT 1`,
        [empresaId, localContaId, openfinanceAccountId]
      );
      if (duplicateRows.length > 0) throw httpError(409, 'Conta local ja vinculada a outra conta Open Finance');

      const { rows: updatedRows } = await client.query(
        `UPDATE openfinance_accounts
         SET local_conta_id = $1,
             local_cartao_id = NULL,
             updated_at = NOW()
         WHERE id = $2 AND empresa_id = $3
         RETURNING *`,
        [localContaId, openfinanceAccountId, empresaId]
      );

      await client.query('COMMIT');
      return updatedRows[0];
    } catch (err) {
      await client.query('ROLLBACK');
      throw err;
    } finally {
      client.release();
    }
  }

  async function unlinkAccountFromConta({ empresaId, openfinanceAccountId }) {
    const client = await pool.connect();
    try {
      await client.query('BEGIN');

      const { rows: accountRows } = await client.query(
        `SELECT * FROM openfinance_accounts
         WHERE id = $1 AND empresa_id = $2
         FOR UPDATE`,
        [openfinanceAccountId, empresaId]
      );
      if (!accountRows[0]) throw httpError(404, 'Conta Open Finance nao encontrada');

      const { rows: updatedRows } = await client.query(
        `UPDATE openfinance_accounts
         SET local_conta_id = NULL,
             updated_at = NOW()
         WHERE id = $1 AND empresa_id = $2
         RETURNING *`,
        [openfinanceAccountId, empresaId]
      );

      await client.query('COMMIT');
      return updatedRows[0];
    } catch (err) {
      await client.query('ROLLBACK');
      throw err;
    } finally {
      client.release();
    }
  }

  async function listIntegrationAccountItems({ empresaId }) {
    const { rows } = await pool.query(
      `SELECT external_account_id, marketplace_id, display_name AS connector_name
       FROM integration_accounts
       WHERE empresa_id = $1 AND provider = 'openfinance'`,
      [empresaId]
    );
    return rows;
  }

  async function findIntegrationAccountOwner({ externalAccountId, marketplaceId }) {
    const { rows } = await pool.query(
      `SELECT empresa_id
       FROM integration_accounts
       WHERE provider = 'openfinance'
         AND external_account_id = $1
         AND marketplace_id = $2
       LIMIT 1`,
      [externalAccountId, marketplaceId || null]
    );
    return rows[0]?.empresa_id || null;
  }

  async function assertItemBelongsToEmpresa({ empresaId, itemId, connectorId }) {
    if (!itemId) throw httpError(400, 'itemId obrigatorio');
    const owner = await findIntegrationAccountOwner({ externalAccountId: itemId, marketplaceId: connectorId || null });
    if (!owner) throw httpError(404, 'Conexao nao encontrada para esta empresa');
    if (owner !== empresaId) throw httpError(403, 'Conexao pertence a outra empresa');
  }

  async function manualLinkTransaction({ empresaId, transactionId, lancamentoId, userEmail }) {
    const client = await pool.connect();
    try {
      await client.query('BEGIN');
      const { rows: txRows } = await client.query(
        `SELECT * FROM openfinance_transactions WHERE id = $1 AND empresa_id = $2 FOR UPDATE`,
        [transactionId, empresaId]
      );
      const transaction = txRows[0];
      if (!transaction) throw httpError(404, 'Transacao Open Finance nao encontrada');

      const { rows: lancRows } = await client.query(
        `SELECT * FROM lancamentos WHERE id = $1 AND empresa_id = $2 FOR UPDATE`,
        [lancamentoId, empresaId]
      );
      const lancamento = lancRows[0];
      if (!lancamento) throw httpError(404, 'Lancamento nao encontrado');

      const { rows: accountRows } = await client.query(
        `SELECT local_conta_id FROM openfinance_accounts WHERE id = $1 AND empresa_id = $2`,
        [transaction.openfinance_account_id, empresaId]
      );
      const localContaId = accountRows[0]?.local_conta_id || null;

      let updatedLancamento = lancamento;
      if (lancamento.status !== 'pago' || !lancamento.data_pagamento || (!lancamento.conta_id && localContaId)) {
        const { rows } = await client.query(
          `UPDATE lancamentos
           SET status = 'pago',
               data_pagamento = COALESCE(data_pagamento, $1),
               conta_id = COALESCE(conta_id, $2),
               updated_at = NOW()
           WHERE id = $3 AND empresa_id = $4
           RETURNING *`,
          [transaction.transaction_date, localContaId, lancamentoId, empresaId]
        );
        updatedLancamento = rows[0];
      }

      const { rows: matchedRows } = await client.query(
        `UPDATE openfinance_transactions
         SET reconciliation_status = 'matched',
             reconciliation_score = 100,
             matched_lancamento_id = $1,
             candidate_lancamento_ids = $2,
             match_reason = $3,
             reconciled_at = NOW(),
             reconciled_by = $4,
             updated_at = NOW()
         WHERE id = $5 AND empresa_id = $6
         RETURNING *`,
        [lancamentoId, JSON.stringify([lancamentoId]), { reasons: ['manual_link'] }, userEmail, transactionId, empresaId]
      );

      await insertAudit({
        empresaId,
        openfinanceTransactionId: transactionId,
        lancamentoId,
        action: 'manual_link',
        score: 100,
        reason: { reasons: ['manual_link'] },
        beforePayload: { transaction, lancamento },
        afterPayload: { transaction: matchedRows[0], lancamento: updatedLancamento },
        userEmail,
        client,
      });

      await client.query('COMMIT');
      return matchedRows[0];
    } catch (err) {
      await client.query('ROLLBACK');
      throw err;
    } finally {
      client.release();
    }
  }

  async function manualIgnoreTransaction({ empresaId, transactionId, userEmail }) {
    const client = await pool.connect();
    try {
      await client.query('BEGIN');
      const { rows: txRows } = await client.query(
        `SELECT * FROM openfinance_transactions WHERE id = $1 AND empresa_id = $2 FOR UPDATE`,
        [transactionId, empresaId]
      );
      const transaction = txRows[0];
      if (!transaction) throw httpError(404, 'Transacao Open Finance nao encontrada');

      const { rows: ignoredRows } = await client.query(
        `UPDATE openfinance_transactions
         SET reconciliation_status = 'ignored',
             reconciled_at = NOW(),
             reconciled_by = $1,
             updated_at = NOW()
         WHERE id = $2 AND empresa_id = $3
         RETURNING *`,
        [userEmail, transactionId, empresaId]
      );

      await insertAudit({
        empresaId,
        openfinanceTransactionId: transactionId,
        action: 'manual_ignore',
        reason: { reasons: ['manual_ignore'] },
        beforePayload: { transaction },
        afterPayload: { transaction: ignoredRows[0] },
        userEmail,
        client,
      });

      await client.query('COMMIT');
      return ignoredRows[0];
    } catch (err) {
      await client.query('ROLLBACK');
      throw err;
    } finally {
      client.release();
    }
  }

  async function manualCreateLancamento({
    empresaId,
    transactionId,
    categoriaId = null,
    centroCustoId = null,
    contatoId = null,
    userEmail,
  }) {
    const client = await pool.connect();
    try {
      await client.query('BEGIN');
      const { rows: txRows } = await client.query(
        `SELECT oft.*, ofa.local_conta_id
         FROM openfinance_transactions oft
         JOIN openfinance_accounts ofa ON ofa.id = oft.openfinance_account_id
         WHERE oft.id = $1 AND oft.empresa_id = $2
         FOR UPDATE`,
        [transactionId, empresaId]
      );
      const transaction = txRows[0];
      if (!transaction) throw httpError(404, 'Transacao Open Finance nao encontrada');
      if (!transaction.local_conta_id) throw httpError(400, 'Conta local nao vinculada');

      const lancamentoId = uuid();
      const descricao = transaction.description || 'Transacao Open Finance';
      const observacoes = `Criado por conciliacao Open Finance | Transaction ID: ${transaction.id}`;
      const { rows: lancRows } = await client.query(
        `INSERT INTO lancamentos
          (id, empresa_id, descricao, valor, tipo, status, data_vencimento, data_competencia, data_pagamento,
           conta_id, categoria_id, centro_custo_id, contato_id, observacoes)
         VALUES ($1, $2, $3, $4, $5, 'pago', $6, $6, $6, $7, $8, $9, $10, $11)
         RETURNING *`,
        [
          lancamentoId,
          empresaId,
          descricao,
          Number(transaction.amount || 0),
          transaction.direction,
          transaction.transaction_date,
          transaction.local_conta_id,
          categoriaId,
          centroCustoId,
          contatoId,
          observacoes,
        ]
      );
      const lancamento = lancRows[0];

      const { rows: postedRows } = await client.query(
        `UPDATE openfinance_transactions
         SET reconciliation_status = 'posted',
             reconciliation_score = 100,
             matched_lancamento_id = $1,
             candidate_lancamento_ids = $2,
             match_reason = $3,
             reconciled_at = NOW(),
             reconciled_by = $4,
             updated_at = NOW()
         WHERE id = $5 AND empresa_id = $6
         RETURNING *`,
        [lancamento.id, JSON.stringify([lancamento.id]), { reasons: ['manual_create_lancamento'] }, userEmail, transactionId, empresaId]
      );

      await insertAudit({
        empresaId,
        openfinanceTransactionId: transactionId,
        lancamentoId: lancamento.id,
        action: 'manual_create_lancamento',
        score: 100,
        reason: { reasons: ['manual_create_lancamento'] },
        beforePayload: { transaction },
        afterPayload: { transaction: postedRows[0], lancamento },
        userEmail,
        client,
      });

      await client.query('COMMIT');
      return { transaction: postedRows[0], lancamento };
    } catch (err) {
      await client.query('ROLLBACK');
      throw err;
    } finally {
      client.release();
    }
  }

  return {
    assertEmpresaAccess,
    getEmpresa,
    upsertOpenFinanceIntegrationAccount,
    findLocalContaForOpenFinanceAccount,
    upsertAccount,
    upsertBalance,
    upsertTransaction,
    findCandidateLancamentos,
    listExistingLinks,
    updateReconciliationResult,
    insertAudit,
    listReconciliationQueue,
    listAccountsForLinking,
    linkAccountToConta,
    unlinkAccountFromConta,
    listIntegrationAccountItems,
    findIntegrationAccountOwner,
    assertItemBelongsToEmpresa,
    manualLinkTransaction,
    manualIgnoreTransaction,
    manualCreateLancamento,
  };
}

export { createOpenFinanceRepository };
