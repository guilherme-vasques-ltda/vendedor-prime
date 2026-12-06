import test from 'node:test';
import assert from 'node:assert/strict';
import { syncOpenFinanceConnection } from './syncOpenFinance.js';

test('sync persists transaction before running reconciliation', async () => {
  const order = [];
  const client = {
    forceSync: async () => ({ ok: true }),
    getItemStatus: async () => ({ status: 'UPDATED' }),
    listAccounts: async ({ type }) => type === 'BANK'
      ? ({ accounts: [{ id: 'acc-1', type: 'BANK', name: 'Conta', ownerDocument: '12.345.678/0001-90' }] })
      : ({ accounts: [] }),
    getAccountsDetail: async () => ({ accounts: [] }),
    getAccountBalance: async () => ({ balances: [] }),
    listTransactions: async () => ({ transactions: [{ id: 'tx-1', amount: -100, date: '2026-05-30', description: 'PIX' }], page: 1, total_pages: 1 }),
  };
  const repository = {
    getEmpresa: async () => ({ id: 'emp-1', cnpj: '12.345.678/0001-90' }),
    findIntegrationAccountOwner: async () => null,
    upsertOpenFinanceIntegrationAccount: async () => ({ id: 'ia-1' }),
    upsertAccount: async () => ({ id: 'ofa-1', local_conta_id: 'conta-1' }),
    upsertTransaction: async () => { order.push('stage'); return { id: 'oft-1', inserted: true, reconciliation_status: 'new' }; },
    findCandidateLancamentos: async () => { order.push('candidates'); return []; },
    listExistingLinks: async () => [],
    updateReconciliationResult: async () => { order.push('reconcile'); },
    insertAudit: async () => {},
  };

  await syncOpenFinanceConnection({
    empresaId: 'emp-1',
    connection: { item_id: 'item-1', connector_id: '612', connector_name: 'Nubank', status: 'UPDATED' },
    client,
    repository,
    from: '2026-05-01',
    to: '2026-05-31',
  });

  assert.deepEqual(order, ['stage', 'candidates', 'reconcile']);
});

test('sync does not re-reconcile transactions already matched on repeated sync', async () => {
  const order = [];
  const client = {
    forceSync: async () => ({ ok: true }),
    getItemStatus: async () => ({ status: 'UPDATED' }),
    listAccounts: async ({ type }) => type === 'BANK'
      ? ({ accounts: [{ id: 'acc-1', type: 'BANK', name: 'Conta' }] })
      : ({ accounts: [] }),
    listTransactions: async () => ({ transactions: [{ id: 'tx-1', amount: 100, date: '2026-05-30', description: 'PIX' }], total_pages: 1 }),
  };
  const repository = {
    getEmpresa: async () => ({ id: 'emp-1', cnpj: '12.345.678/0001-90' }),
    findIntegrationAccountOwner: async () => null,
    upsertOpenFinanceIntegrationAccount: async () => ({ id: 'ia-1' }),
    upsertAccount: async () => ({ id: 'ofa-1', local_conta_id: 'conta-1' }),
    upsertTransaction: async () => ({ id: 'oft-1', inserted: false, reconciliation_status: 'matched', reconciliation_score: 100 }),
    findCandidateLancamentos: async () => { order.push('candidates'); return []; },
    listExistingLinks: async () => [],
    updateReconciliationResult: async () => { order.push('reconcile'); },
    insertAudit: async ({ action }) => { order.push(action); },
  };

  await syncOpenFinanceConnection({
    empresaId: 'emp-1',
    connection: { item_id: 'item-1', connector_id: '612', connector_name: 'Nubank', status: 'UPDATED' },
    client,
    repository,
    from: '2026-05-01',
    to: '2026-05-31',
  });

  assert.deepEqual(order, ['duplicate_seen_again']);
});

test('sync stores balances before reconciling account transactions', async () => {
  const order = [];
  const client = {
    forceSync: async () => ({ ok: true }),
    getItemStatus: async () => ({ status: 'UPDATED' }),
    listAccounts: async ({ type }) => type === 'BANK'
      ? ({ accounts: [{ id: 'acc-1', type: 'BANK', name: 'Conta', ownerDocument: '12.345.678/0001-90' }] })
      : ({ accounts: [] }),
    getAccountsDetail: async () => ({ accounts: [{ id: 'acc-1', bankData: { transferNumber: '260 / 0001 / 12345-6' } }] }),
    getAccountBalance: async () => ({ balances: [{ id: 'acc-1', balance: 250, availableAmount: 200, capturedAt: '2026-05-31T12:00:00.000Z' }] }),
    listTransactions: async () => ({ transactions: [{ id: 'tx-1', amount: 100, date: '2026-05-30', description: 'PIX' }], total_pages: 1 }),
  };
  const repository = {
    getEmpresa: async () => ({ id: 'emp-1', cnpj: '12.345.678/0001-90' }),
    findIntegrationAccountOwner: async () => null,
    upsertOpenFinanceIntegrationAccount: async () => ({ id: 'ia-1' }),
    findLocalContaForOpenFinanceAccount: async () => 'conta-1',
    upsertAccount: async () => ({ id: 'ofa-1', local_conta_id: 'conta-1' }),
    upsertBalance: async () => { order.push('balance'); },
    upsertTransaction: async () => { order.push('stage'); return { id: 'oft-1', inserted: true, reconciliation_status: 'new' }; },
    findCandidateLancamentos: async () => { order.push('candidates'); return []; },
    listExistingLinks: async () => [],
    updateReconciliationResult: async () => { order.push('reconcile'); },
    insertAudit: async () => {},
  };

  await syncOpenFinanceConnection({
    empresaId: 'emp-1',
    connection: { item_id: 'item-1', connector_id: '612', connector_name: 'Nubank', status: 'UPDATED' },
    client,
    repository,
    from: '2026-05-01',
    to: '2026-05-31',
  });

  assert.deepEqual(order, ['balance', 'stage', 'candidates', 'reconcile']);
});

test('sync skips transaction import when account owner document mismatches selected empresa', async () => {
  const order = [];
  const client = {
    forceSync: async () => ({ ok: true }),
    getItemStatus: async () => ({ status: 'UPDATED' }),
    listAccounts: async ({ type }) => type === 'BANK'
      ? ({ accounts: [{ id: 'acc-1', type: 'BANK', name: 'Conta PF', ownerDocument: '123.456.789-09' }] })
      : ({ accounts: [] }),
    listTransactions: async () => {
      order.push('transactions');
      return { transactions: [{ id: 'tx-1', amount: 100, date: '2026-05-30', description: 'PIX' }], total_pages: 1 };
    },
  };
  const repository = {
    getEmpresa: async () => ({ id: 'emp-1', cnpj: '12.345.678/0001-90' }),
    findIntegrationAccountOwner: async () => null,
    upsertOpenFinanceIntegrationAccount: async () => ({ id: 'ia-1' }),
    findLocalContaForOpenFinanceAccount: async () => null,
    upsertAccount: async ({ account }) => {
      order.push(account.status);
      return { id: 'ofa-1', local_conta_id: null };
    },
    upsertTransaction: async () => { order.push('stage'); },
    findCandidateLancamentos: async () => [],
    listExistingLinks: async () => [],
    updateReconciliationResult: async () => {},
    insertAudit: async () => {},
  };

  const result = await syncOpenFinanceConnection({
    empresaId: 'emp-1',
    connection: { item_id: 'item-1', connector_id: '612', connector_name: 'Nubank', status: 'UPDATED' },
    client,
    repository,
    from: '2026-05-01',
    to: '2026-05-31',
  });

  assert.deepEqual(order, ['owner_mismatch']);
  assert.equal(result.ownerMismatches, 1);
});
