import { normalizeAccount, normalizeBalance, ownerMatchesEmpresa } from './normalizers.js';

function resultArray(result, key) {
  if (Array.isArray(result)) return result;
  return result?.[key] || result?.results || result?.items || result?.data || [];
}

function pickConnectionItem(connection) {
  return connection.item_id
    || connection.itemId
    || connection.connector_id
    || connection.connectorId
    || connection.connector_name
    || connection.connectorName;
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

async function materializeOpenFinanceAccounts({
  empresaId,
  client,
  repository,
  accountTypes = ['BANK'],
}) {
  const empresa = await repository.getEmpresa(empresaId);
  const connectionsResult = await client.listConnections();
  const connections = resultArray(connectionsResult, 'connections');
  let materialized = 0;

  for (const connection of connections) {
    const item = pickConnectionItem(connection);
    if (!item) continue;

    // Pular conexoes que ja pertencem a outra empresa
    const existingOwner = await repository.findIntegrationAccountOwner({
      externalAccountId: item,
      marketplaceId: (connection.connector_id || connection.connectorId || null),
    });
    if (existingOwner && existingOwner !== empresaId) continue;

    const integrationAccount = await repository.upsertOpenFinanceIntegrationAccount({
      empresaId,
      connection,
    });

    for (const type of accountTypes) {
      let accountsResult;
      try {
        accountsResult = await client.listAccounts({ item, type });
      } catch {
        continue;
      }

      const rawAccounts = resultArray(accountsResult, 'accounts');
      for (const rawAccount of rawAccounts) {
        const normalizedAccount = normalizeAccount({
          itemId: connection.item_id || connection.itemId,
          connectorId: connection.connector_id || connection.connectorId,
          connectorName: connection.connector_name || connection.connectorName,
          payload: rawAccount,
        });
        const ownerCheck = ownerMatchesEmpresa({
          ownerDocument: normalizedAccount.ownerDocument,
          empresa,
        });
        const savedAccount = await repository.upsertAccount({
          empresaId,
          integrationAccountId: integrationAccount.id,
          account: {
            ...normalizedAccount,
            status: ownerCheck.status === 'mismatch' ? 'owner_mismatch' : 'active',
            rawPayload: { ...rawAccount, ownerCheck },
          },
        });
        materialized += 1;

        if (hasBalancePayload(rawAccount) && repository.upsertBalance) {
          await repository.upsertBalance({
            empresaId,
            openfinanceAccountId: savedAccount.id,
            balance: normalizeBalance({ payload: rawAccount }),
          });
        }
      }
    }
  }

  const accounts = await repository.listAccountsForLinking({
    empresaId,
    accountType: accountTypes.length === 1 ? accountTypes[0] : null,
  });

  return { accounts, materialized, connections_count: connections.length };
}

export { materializeOpenFinanceAccounts };
