import test from 'node:test';
import assert from 'node:assert/strict';
import { getOpenFinanceSchemaStatements } from './schema.js';

test('openfinance schema declares canonical tables', () => {
  const sql = getOpenFinanceSchemaStatements().join('\n');
  for (const table of [
    'openfinance_accounts',
    'openfinance_transactions',
    'openfinance_balances',
    'openfinance_credit_card_bills',
    'openfinance_reconciliation_audit',
  ]) {
    assert.match(sql, new RegExp(`CREATE TABLE IF NOT EXISTS ${table}`));
  }
});

test('openfinance transactions are unique by account and provider identity', () => {
  const sql = getOpenFinanceSchemaStatements().join('\n');
  assert.match(sql, /UNIQUE\(openfinance_account_id, external_transaction_id\)/);
  assert.match(sql, /UNIQUE\(openfinance_account_id, transaction_hash\)/);
});

test('openfinance reconciliation statuses are constrained', () => {
  const sql = getOpenFinanceSchemaStatements().join('\n');
  assert.match(sql, /reconciliation_status TEXT NOT NULL DEFAULT 'new'/);
  assert.match(sql, /CHECK \(reconciliation_status IN \('new', 'matched', 'candidate', 'posted', 'duplicate', 'ignored', 'conflict'\)\)/);
});
