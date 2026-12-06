import { normalizeDocumentDigits, ownerMatchesEmpresa } from './normalizers.js';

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

function parseTransferNumber(value) {
  const parts = String(value || '')
    .split('/')
    .map(part => part.trim())
    .filter(Boolean);
  if (parts.length < 3) return {};
  return {
    bankCode: parts[0],
    agency: parts[1],
    accountNumber: parts.slice(2).join('/'),
  };
}

function pickFirst(...values) {
  return values.find(value => value !== undefined && value !== null && String(value).trim() !== '') ?? null;
}

function formatPreviewAccount({ connection, payload }) {
  const bankData = payload.bankData || payload.bank_data || {};
  const creditData = payload.creditData || payload.credit_data || {};
  const parsedTransfer = parseTransferNumber(
    pickFirst(bankData.transferNumber, bankData.transfer_number, payload.transferNumber, payload.transfer_number)
  );
  const accountType = payload.type || payload.account_type || null;
  const subtype = payload.subtype || payload.account_subtype || null;
  const balanceRaw = pickFirst(
    payload.balance,
    bankData.closingBalance,
    bankData.closing_balance,
    bankData.automaticallyInvestedBalance,
    creditData.availableCreditLimit
  );

  return {
    external_account_id: payload.id || payload.account_id || payload.accountId,
    connector_name: connection.connector_name || connection.connectorName || null,
    connector_id: connection.connector_id || connection.connectorId || null,
    item_id: connection.item_id || connection.itemId || null,
    connection_status: connection.status || null,
    account_type: accountType,
    account_subtype: subtype,
    display_name: pickFirst(payload.name, payload.marketingName, payload.number) || 'Conta',
    account_number: pickFirst(payload.number, bankData.accountNumber, bankData.account_number, parsedTransfer.accountNumber),
    agency: pickFirst(bankData.branch, bankData.branchCode, bankData.agency, parsedTransfer.agency),
    bank_code: pickFirst(bankData.compeCode, bankData.compe_code, parsedTransfer.bankCode),
    transfer_number: pickFirst(bankData.transferNumber, bankData.transfer_number),
    owner_document: pickFirst(payload.taxNumber, payload.tax_number, payload.ownerDocument, payload.owner_document),
    balance: balanceRaw != null ? Number(balanceRaw) : null,
    currency: payload.currencyCode || payload.currency || 'BRL',
    credit_brand: creditData.brand || null,
    credit_limit: creditData.creditLimit != null ? Number(creditData.creditLimit) : null,
  };
}

function httpError(status, message) {
  const err = new Error(message);
  err.status = status;
  return err;
}

// Falha fechada: so retorna contas cujo titular casa com o CNPJ/CPF da empresa
// selecionada. Contas de outros tenants (owner divergente) e contas sem
// documento de titular sao descartadas. Evita vazar dados bancarios/PII entre
// empresas atraves da credencial global do MCP.
async function listOpenFinancePreviewAccounts({
  empresaId,
  client,
  repository,
  types = ['BANK', 'CREDIT'],
} = {}) {
  if (!empresaId) throw httpError(400, 'empresaId obrigatorio');
  if (!client) throw httpError(500, 'client obrigatorio');
  if (!repository) throw httpError(500, 'repository obrigatorio');

  const empresa = await repository.getEmpresa(empresaId);
  if (!empresa) throw httpError(404, 'Empresa nao encontrada');

  const connectionsResult = await client.listConnections();
  const connections = resultArray(connectionsResult, 'connections');
  const accounts = [];
  const errors = [];
  let filteredOut = 0;

  await Promise.all(connections.map(async (connection) => {
    const item = pickConnectionItem(connection);
    if (!item) return;

    await Promise.all(types.map(async (type) => {
      try {
        const result = await client.listAccounts({ item, type });
        const rows = resultArray(result, 'accounts');
        for (const payload of rows) {
          const account = formatPreviewAccount({ connection, payload });
          const ownerCheck = ownerMatchesEmpresa({
            ownerDocument: normalizeDocumentDigits(account.owner_document),
            empresa,
          });
          if (ownerCheck.status !== 'matched') {
            filteredOut += 1;
            continue;
          }
          accounts.push(account);
        }
      } catch (err) {
        errors.push({
          item,
          connector_name: connection.connector_name || connection.connectorName,
          type,
          message: err.publicMessage || err.message,
        });
      }
    }));
  }));

  accounts.sort((a, b) => {
    const bank = String(a.connector_name || '').localeCompare(String(b.connector_name || ''), 'pt-BR');
    if (bank !== 0) return bank;
    return String(a.display_name || '').localeCompare(String(b.display_name || ''), 'pt-BR');
  });

  return {
    accounts,
    count: accounts.length,
    connections_count: connections.length,
    filtered_out: filteredOut,
    errors,
  };
}

export {
  formatPreviewAccount,
  listOpenFinancePreviewAccounts,
};
