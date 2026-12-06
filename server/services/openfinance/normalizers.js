import crypto from 'crypto';

function normalizeDocumentDigits(value) {
  return String(value || '').replace(/\D/g, '');
}

function inferOwnerType(documentDigits) {
  if (documentDigits?.length === 11) return 'CPF';
  if (documentDigits?.length === 14) return 'CNPJ';
  return null;
}

function normalizeText(value) {
  return String(value || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/\s+/g, ' ')
    .trim()
    .toUpperCase();
}

function pickFirst(...values) {
  return values.find(value => value !== undefined && value !== null && String(value).trim() !== '') ?? null;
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

function cents(value) {
  return Math.round(Number(value || 0) * 100);
}

function normalizeAccount({ itemId, connectorId, connectorName, payload }) {
  const bankData = payload.bankData || payload.bank_data || {};
  const parsedTransferNumber = parseTransferNumber(
    pickFirst(bankData.transferNumber, bankData.transfer_number, payload.transferNumber, payload.transfer_number)
  );
  const ownerDocument = normalizeDocumentDigits(
    pickFirst(payload.ownerDocument, payload.owner_document, payload.taxNumber, payload.tax_number, payload.taxId, payload.document)
  );
  return {
    externalAccountId: payload.id || payload.account_id || payload.accountId,
    itemId,
    connectorId,
    connectorName,
    accountType: payload.type || payload.account_type,
    accountSubtype: payload.subtype || payload.account_subtype || null,
    displayName: payload.name || payload.marketingName || payload.number || connectorName || 'Conta Open Finance',
    ownerDocument: ownerDocument || null,
    ownerDocumentType: inferOwnerType(ownerDocument),
    ownerName: pickFirst(payload.owner, payload.ownerName, payload.owner_name) || null,
    bankCode: pickFirst(bankData.compeCode, bankData.compe_code, bankData.bankCode, bankData.bank_code, parsedTransferNumber.bankCode),
    agency: pickFirst(bankData.branch, bankData.branchCode, bankData.agency, payload.branch, payload.agency, parsedTransferNumber.agency),
    accountNumber: pickFirst(bankData.accountNumber, bankData.account_number, payload.number, payload.accountNumber, parsedTransferNumber.accountNumber),
    currency: payload.currencyCode || payload.currency || 'BRL',
    rawPayload: payload,
  };
}

function normalizeBalance({ payload }) {
  const nestedBalance = payload?.balance && typeof payload.balance === 'object' ? payload.balance : {};
  const balanceAmount = Number(pickFirst(
    nestedBalance.amount,
    nestedBalance.balance,
    payload.balance,
    payload.balanceAmount,
    payload.balance_amount,
    payload.currentBalance,
    payload.current_balance,
    payload.closingBalance,
    payload.closing_balance
  ) || 0);
  const availableAmount = pickFirst(
    nestedBalance.availableAmount,
    nestedBalance.available_amount,
    payload.availableAmount,
    payload.available_amount,
    payload.available,
    payload.availableBalance,
    payload.available_balance,
    payload.bankData?.closingBalance,
    payload.bank_data?.closing_balance
  );

  return {
    balanceAmount,
    availableAmount: availableAmount === null ? null : Number(availableAmount),
    currency: pickFirst(nestedBalance.currencyCode, nestedBalance.currency, payload.currencyCode, payload.currency) || 'BRL',
    capturedAt: pickFirst(payload.capturedAt, payload.captured_at, payload.updatedAt, payload.updated_at, payload.date, payload.referenceDate) || new Date().toISOString(),
    rawPayload: payload,
  };
}

function buildTransactionHash(input) {
  const normalizedDescription = normalizeText(input.normalizedDescription);
  const stable = [
    input.openfinanceAccountId,
    input.externalTransactionId || '',
    input.direction,
    cents(input.amount),
    input.transactionDate,
    normalizedDescription,
  ].join('|');
  return crypto.createHash('sha256').update(stable).digest('hex');
}

function normalizeTransaction({ openfinanceAccountId, payload }) {
  const rawAmount = Number(payload.amount ?? payload.value ?? 0);
  const amount = Math.abs(rawAmount);
  const direction = rawAmount < 0 || payload.type === 'DEBIT' ? 'saida' : 'entrada';
  const transactionDate = String(payload.date || payload.transactionDate || payload.postedDate).slice(0, 10);
  const description = payload.description || payload.name || payload.memo || '';
  const normalizedDescription = normalizeText(description);
  const externalTransactionId = payload.id || payload.transaction_id || payload.transactionId || null;
  const normalized = {
    openfinanceAccountId,
    externalTransactionId,
    amount,
    direction,
    description,
    normalizedDescription,
    transactionDate,
    postedAt: payload.postedAt || payload.createdAt || null,
    categoryExternalId: payload.categoryId || payload.category_id || null,
    rawPayload: payload,
  };
  return {
    ...normalized,
    transactionHash: buildTransactionHash(normalized),
  };
}

function ownerMatchesEmpresa({ ownerDocument, empresa }) {
  const ownerDigits = normalizeDocumentDigits(ownerDocument);
  if (!ownerDigits) return { status: 'unknown', reason: 'owner_document_missing' };
  const empresaCpf = normalizeDocumentDigits(empresa?.cpf);
  const empresaCnpj = normalizeDocumentDigits(empresa?.cnpj);
  if (empresaCnpj && ownerDigits === empresaCnpj) return { status: 'matched', ownerType: 'CNPJ' };
  if (empresaCpf && ownerDigits === empresaCpf) return { status: 'matched', ownerType: 'CPF' };
  return { status: 'mismatch', reason: 'owner_document_differs' };
}

export {
  buildTransactionHash,
  inferOwnerType,
  normalizeAccount,
  normalizeBalance,
  normalizeDocumentDigits,
  normalizeText,
  normalizeTransaction,
  ownerMatchesEmpresa,
};
