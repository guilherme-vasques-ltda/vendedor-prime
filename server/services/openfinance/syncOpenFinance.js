import { normalizeAccount, normalizeBalance, normalizeTransaction, ownerMatchesEmpresa } from './normalizers.js';
import { classifyReconciliation } from './reconciliation.js';

function resultArray(result, key) {
  if (Array.isArray(result)) return result;
  return result?.[key] || result?.results || result?.items || result?.data || [];
}

function chunks(items, size) {
  const out = [];
  for (let i = 0; i < items.length; i += size) out.push(items.slice(i, i + size));
  return out;
}

function payloadAccountId(payload) {
  return payload?.id || payload?.account_id || payload?.accountId;
}

function hasBalancePayload(payload) {
  return payload && (
    payload.balance !== undefined
    || payload.balanceAmount !== undefined
    || payload.balance_amount !== undefined
    || payload.currentBalance !== undefined
    || payload.current_balance !== undefined
    || payload.closingBalance !== undefined
  );
}

async function batchByAccountId({ accountIds, fetcher, resultKey }) {
  if (!fetcher || accountIds.length === 0) return new Map();
  const rows = [];
  for (const batch of chunks(accountIds, 50)) {
    const result = await fetcher({ account_ids: batch });
    rows.push(...resultArray(result, resultKey));
  }
  return new Map(rows.map(row => [payloadAccountId(row), row]).filter(([id]) => id));
}

function pickConnectionItem(connection) {
  return connection.item_id
    || connection.itemId
    || connection.connector_id
    || connection.connectorId
    || connection.connector_name
    || connection.connectorName;
}

async function syncOpenFinanceConnection({
  empresaId,
  connection,
  client,
  repository,
  from,
  to,
  pageSize = 500,
}) {
  const empresa = await repository.getEmpresa(empresaId);
  const item = pickConnectionItem(connection);

  // Verificar se a conexao ja pertence a outra empresa
  if (item) {
    const connectorId = connection.connector_id || connection.connectorId;
    const owner = await repository.findIntegrationAccountOwner({
      externalAccountId: item,
      marketplaceId: connectorId || null,
    });
    if (owner && owner !== empresaId) {
      const err = new Error(`Conexao "${connection.connector_name || connection.connectorName || item}" pertence a outra empresa`);
      err.status = 403;
      throw err;
    }
  }

  await client.forceSync({ items: [item] });
  const status = await client.getItemStatus({ item });
  const integrationAccount = await repository.upsertOpenFinanceIntegrationAccount({
    empresaId,
    connection: { ...connection, status: status.status || connection.status },
  });

  const bankAccountsResult = await client.listAccounts({ item, type: 'BANK' });
  const creditAccountsResult = await client.listAccounts({ item, type: 'CREDIT' });
  const accounts = [
    ...resultArray(bankAccountsResult, 'accounts'),
    ...resultArray(creditAccountsResult, 'accounts'),
  ];
  const accountIds = accounts.map(payloadAccountId).filter(Boolean);
  const accountDetailsById = await batchByAccountId({
    accountIds,
    fetcher: client.getAccountsDetail?.bind(client),
    resultKey: 'accounts',
  });
  const accountBalancesById = await batchByAccountId({
    accountIds,
    fetcher: client.getAccountBalance?.bind(client),
    resultKey: 'balances',
  });

  let staged = 0;
  let matched = 0;
  let candidates = 0;
  let conflicts = 0;
  let createdAsNew = 0;
  let ownerMismatches = 0;

  for (const rawAccount of accounts) {
    const rawAccountId = payloadAccountId(rawAccount);
    const detailPayload = accountDetailsById.get(rawAccountId);
    const accountPayload = detailPayload ? { ...rawAccount, ...detailPayload } : rawAccount;
    const normalizedAccount = normalizeAccount({
      itemId: connection.item_id || connection.itemId,
      connectorId: connection.connector_id || connection.connectorId,
      connectorName: connection.connector_name || connection.connectorName,
      payload: accountPayload,
    });
    const ownerCheck = ownerMatchesEmpresa({ ownerDocument: normalizedAccount.ownerDocument, empresa });
    const localContaId = await repository.findLocalContaForOpenFinanceAccount?.({
      empresaId,
      account: normalizedAccount,
    });
    const account = await repository.upsertAccount({
      empresaId,
      integrationAccountId: integrationAccount.id,
      account: {
        ...normalizedAccount,
        localContaId,
        status: ownerCheck.status === 'mismatch' ? 'owner_mismatch' : 'active',
        rawPayload: { ...normalizedAccount.rawPayload, detailPayload: detailPayload || null, ownerCheck },
      },
    });

    const balancePayload = accountBalancesById.get(rawAccountId) || (hasBalancePayload(accountPayload) ? accountPayload : null);
    if (balancePayload && repository.upsertBalance) {
      await repository.upsertBalance({
        empresaId,
        openfinanceAccountId: account.id,
        balance: normalizeBalance({ payload: balancePayload }),
      });
    }

    if (ownerCheck.status === 'mismatch') {
      ownerMismatches += 1;
      continue;
    }

    if (normalizedAccount.accountType !== 'BANK') continue;

    let page = 1;
    let keepGoing = true;
    while (keepGoing) {
      const transactionResult = await client.listTransactions({
        account_id: normalizedAccount.externalAccountId,
        from,
        to,
        page,
        page_size: pageSize,
      });
      const transactions = resultArray(transactionResult, 'transactions');

      for (const rawTransaction of transactions) {
        const normalizedTransaction = normalizeTransaction({
          openfinanceAccountId: account.id,
          payload: rawTransaction,
        });
        const stagedTransaction = await repository.upsertTransaction({
          empresaId,
          openfinanceAccountId: account.id,
          transaction: normalizedTransaction,
        });
        staged += 1;

        if (stagedTransaction.inserted === false && ['matched', 'posted', 'ignored'].includes(stagedTransaction.reconciliation_status)) {
          await repository.insertAudit({
            empresaId,
            openfinanceTransactionId: stagedTransaction.id,
            action: 'duplicate_seen_again',
            score: stagedTransaction.reconciliation_score || null,
            reason: { status: stagedTransaction.reconciliation_status },
          });
          continue;
        }

        const candidateRows = await repository.findCandidateLancamentos({
          empresaId,
          localContaId: account.local_conta_id,
          amount: normalizedTransaction.amount,
          direction: normalizedTransaction.direction,
          transactionDate: normalizedTransaction.transactionDate,
        });
        const existingLinks = await repository.listExistingLinks({
          empresaId,
          lancamentoIds: candidateRows.map(row => row.id),
        });
        const reconciliation = classifyReconciliation({
          transaction: {
            id: stagedTransaction.id,
            externalTransactionId: normalizedTransaction.externalTransactionId,
            localContaId: account.local_conta_id,
            amount: normalizedTransaction.amount,
            direction: normalizedTransaction.direction,
            transactionDate: normalizedTransaction.transactionDate,
            normalizedDescription: normalizedTransaction.normalizedDescription,
          },
          candidates: candidateRows,
          existingLinks,
        });
        await repository.updateReconciliationResult({
          transactionId: stagedTransaction.id,
          empresaId,
          result: reconciliation,
        });
        await repository.insertAudit({
          empresaId,
          openfinanceTransactionId: stagedTransaction.id,
          lancamentoId: reconciliation.matchedLancamentoId,
          action: `auto_${reconciliation.status}`,
          score: reconciliation.score,
          reason: reconciliation.reason,
        });

        if (reconciliation.status === 'matched') matched += 1;
        else if (reconciliation.status === 'candidate') candidates += 1;
        else if (reconciliation.status === 'conflict') conflicts += 1;
        else if (reconciliation.status === 'new') createdAsNew += 1;
      }

      const totalPages = Number(transactionResult?.total_pages || transactionResult?.totalPages || page);
      keepGoing = page < totalPages && transactions.length > 0;
      page += 1;
    }
  }

  return { staged, matched, candidates, conflicts, new: createdAsNew, ownerMismatches };
}

export { syncOpenFinanceConnection };
