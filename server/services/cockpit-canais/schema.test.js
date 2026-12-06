import test from 'node:test';
import assert from 'node:assert/strict';
import { getCockpitCanaisSchemaStatements } from './schema.js';

test('cockpit canais schema includes the canonical marketplace tables', () => {
  const sql = getCockpitCanaisSchemaStatements().join('\n');
  for (const table of [
    'integration_accounts',
    'integration_credentials',
    'integration_sync_runs',
    'marketplace_raw_events',
    'marketplace_orders',
    'marketplace_order_items',
    'marketplace_financial_events',
  ]) {
    assert.match(sql, new RegExp(`CREATE TABLE IF NOT EXISTS ${table}`));
  }
});

test('marketplace_orders is unique per account provider and external order', () => {
  const sql = getCockpitCanaisSchemaStatements().join('\n');
  assert.match(sql, /UNIQUE\(integration_account_id, provider, external_order_id\)/);
});
