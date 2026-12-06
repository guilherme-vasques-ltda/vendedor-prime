import test from 'node:test';
import assert from 'node:assert/strict';
import {
  normalizeDocumentDigits,
  inferOwnerType,
  normalizeAccount,
  normalizeBalance,
  normalizeTransaction,
  buildTransactionHash,
  ownerMatchesEmpresa,
} from './normalizers.js';

test('normalizes CPF and CNPJ digits', () => {
  assert.equal(normalizeDocumentDigits('123.456.789-09'), '12345678909');
  assert.equal(normalizeDocumentDigits('12.345.678/0001-90'), '12345678000190');
  assert.equal(inferOwnerType('12345678909'), 'CPF');
  assert.equal(inferOwnerType('12345678000190'), 'CNPJ');
});

test('normalizes bank account payload', () => {
  const account = normalizeAccount({
    itemId: 'item-1',
    connectorId: '612',
    connectorName: 'Nubank',
    payload: {
      id: 'acc-1',
      type: 'BANK',
      name: 'Conta PJ',
      ownerDocument: '12.345.678/0001-90',
      bankData: {
        transferNumber: '260 / 0001 / 12345-6',
      },
    },
  });

  assert.equal(account.externalAccountId, 'acc-1');
  assert.equal(account.accountType, 'BANK');
  assert.equal(account.ownerDocument, '12345678000190');
  assert.equal(account.ownerDocumentType, 'CNPJ');
  assert.equal(account.bankCode, '260');
  assert.equal(account.agency, '0001');
  assert.equal(account.accountNumber, '12345-6');
});

test('normalizes balance snapshots', () => {
  const balance = normalizeBalance({
    payload: {
      balance: 1234.56,
      availableAmount: 1200,
      currencyCode: 'BRL',
      capturedAt: '2026-05-31T12:00:00.000Z',
    },
  });

  assert.equal(balance.balanceAmount, 1234.56);
  assert.equal(balance.availableAmount, 1200);
  assert.equal(balance.currency, 'BRL');
  assert.equal(balance.capturedAt, '2026-05-31T12:00:00.000Z');
});

test('normalizes transaction amount and direction', () => {
  const tx = normalizeTransaction({
    openfinanceAccountId: 'ofa-1',
    payload: { id: 'tx-1', amount: -123.45, date: '2026-05-30', description: 'PIX FORNECEDOR LTDA' },
  });

  assert.equal(tx.externalTransactionId, 'tx-1');
  assert.equal(tx.amount, 123.45);
  assert.equal(tx.direction, 'saida');
  assert.equal(tx.transactionDate, '2026-05-30');
  assert.equal(tx.normalizedDescription, 'PIX FORNECEDOR LTDA');
});

test('buildTransactionHash is stable for equivalent payloads', () => {
  const a = buildTransactionHash({
    openfinanceAccountId: 'ofa-1',
    externalTransactionId: null,
    amount: 25,
    direction: 'entrada',
    transactionDate: '2026-05-30',
    normalizedDescription: 'PIX CLIENTE',
  });
  const b = buildTransactionHash({
    openfinanceAccountId: 'ofa-1',
    externalTransactionId: undefined,
    amount: 25.0,
    direction: 'entrada',
    transactionDate: '2026-05-30',
    normalizedDescription: 'PIX  CLIENTE',
  });

  assert.equal(a, b);
});

test('owner document must match selected company when available', () => {
  assert.deepEqual(
    ownerMatchesEmpresa({
      ownerDocument: '12.345.678/0001-90',
      empresa: { cnpj: '12.345.678/0001-90', cpf: null },
    }),
    { status: 'matched', ownerType: 'CNPJ' }
  );
  assert.equal(
    ownerMatchesEmpresa({
      ownerDocument: '123.456.789-09',
      empresa: { cnpj: '12.345.678/0001-90', cpf: null },
    }).status,
    'mismatch'
  );
});
