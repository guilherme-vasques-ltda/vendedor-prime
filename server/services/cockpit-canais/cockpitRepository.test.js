import test from 'node:test';
import assert from 'node:assert/strict';
import { createCockpitRepository } from './cockpitRepository.js';
import { decryptCredentialPayload } from './credentialVault.js';

function createFakePool(responses = []) {
  return {
    calls: [],
    async query(sql, params = []) {
      this.calls.push({ sql, params });
      return responses.shift() || { rows: [], rowCount: 0 };
    },
  };
}

test('assertEmpresaAccess throws 403 when user cannot access empresa', async () => {
  const pool = createFakePool([{ rows: [] }]);
  const repository = createCockpitRepository({ pool });

  await assert.rejects(
    () => repository.assertEmpresaAccess('user@example.com', 'empresa-1'),
    err => err.status === 403 && /Acesso negado/.test(err.message)
  );

  assert.match(pool.calls[0].sql, /user_empresas/);
  assert.deepEqual(pool.calls[0].params, ['user@example.com', 'empresa-1']);
});

test('bootstrapAmazonSellerAccount stores encrypted refresh token without leaking plaintext params', async () => {
  const pool = createFakePool([
    { rows: [{ id: 'account-1', empresa_id: 'empresa-1', provider: 'amazon_seller' }] },
    { rows: [{ id: 'credential-1' }] },
  ]);
  const repository = createCockpitRepository({
    pool,
    uuid: () => 'generated-id',
    env: {
      AMAZON_SP_APP_ID: 'app-id',
      AMAZON_SP_LWA_CLIENT_ID: 'client-id',
      AMAZON_SP_LWA_CLIENT_SECRET: 'client-secret',
      AMAZON_SP_ENDPOINT: 'https://sellingpartnerapi-na.amazon.com',
      AMAZON_SP_MARKETPLACE_ID: 'A2Q3Y263D00KWC',
      AMAZON_SP_MARKETPLACE_COUNTRY: 'BR',
    },
    vaultSecret: 'vault-secret',
  });

  await repository.bootstrapAmazonSellerAccount({
    empresaId: 'empresa-1',
    displayName: 'Amazon BR',
    refreshToken: 'refresh-token',
  });

  const allParams = JSON.stringify(pool.calls.flatMap(call => call.params));
  assert.doesNotMatch(allParams, /refresh-token/);

  const credentialCall = pool.calls.find(call => /integration_credentials/.test(call.sql));
  const encryptedPayload = credentialCall.params[4];
  assert.deepEqual(decryptCredentialPayload(encryptedPayload, 'vault-secret'), {
    refreshToken: 'refresh-token',
    appId: 'app-id',
    clientId: 'client-id',
    marketplaceId: 'A2Q3Y263D00KWC',
    marketplaceCountry: 'BR',
  });
});

test('upsertMarketplaceOrder persists calculated profit fields', async () => {
  const pool = createFakePool([{ rows: [{ id: 'order-1', profit_amount: '155.00' }] }]);
  const repository = createCockpitRepository({ pool, uuid: () => 'order-1' });

  await repository.upsertMarketplaceOrder({
    empresaId: 'empresa-1',
    integrationAccountId: 'account-1',
    provider: 'amazon_seller',
    order: {
      externalOrderId: '701-1234567-1234567',
      grossAmount: 200,
      marketplaceFeeAmount: 30,
      paymentFeeAmount: 5,
      cogsAmount: 10,
    },
  });

  const call = pool.calls[0];
  assert.match(call.sql, /marketplace_orders/);
  assert.ok(call.params.includes(155));
  assert.ok(call.params.includes('closed'));
});

test('applyFinancialEventsToOrder rolls up financial events into marketplace order cost fields', async () => {
  const pool = createFakePool([
    {
      rows: [{
        id: 'order-1',
        empresa_id: 'empresa-1',
        integration_account_id: 'account-1',
        provider: 'amazon_seller',
        external_order_id: '701-1234567-1234567',
        gross_amount: '200.00',
        cogs_amount: '0.00',
        tax_amount: '0.00',
      }],
    },
    {
      rows: [
        { event_type: 'Shipment', fee_type: 'Expenses', amount: '-30.00' },
        { event_type: 'Shipment', fee_type: 'Shipping', amount: '8.00' },
        { event_type: 'Refund', fee_type: 'Refunded Sales', amount: '-20.00' },
      ],
    },
    { rows: [{ id: 'order-1', marketplace_fee_amount: '30.00', profit_amount: '150.00' }] },
  ]);
  const repository = createCockpitRepository({ pool });

  await repository.applyFinancialEventsToOrder({
    empresaId: 'empresa-1',
    integrationAccountId: 'account-1',
    provider: 'amazon_seller',
    externalOrderId: '701-1234567-1234567',
  });

  const updateCall = pool.calls[2];
  assert.match(updateCall.sql, /marketplace_fee_amount = \$5/);
  assert.deepEqual(updateCall.params.slice(0, 8), [
    'empresa-1',
    'account-1',
    'amazon_seller',
    '701-1234567-1234567',
    30,
    0,
    8,
    20,
  ]);
  assert.ok(updateCall.params.includes(150));
  assert.ok(updateCall.params.includes('partial'));
});

test('getLatestHistoricalBackfillRun returns latest Amazon historical run for an account', async () => {
  const pool = createFakePool([
    { rows: [{ id: 'run-1', status: 'partial', cursor_after: { phase: 'orders' } }] },
  ]);
  const repository = createCockpitRepository({ pool });

  const run = await repository.getLatestHistoricalBackfillRun({
    empresaId: 'empresa-1',
    integrationAccountId: 'account-1',
    provider: 'amazon_seller',
  });

  assert.equal(run.id, 'run-1');
  assert.match(pool.calls[0].sql, /sync_type = 'historical_backfill'/);
  assert.deepEqual(pool.calls[0].params, ['empresa-1', 'account-1', 'amazon_seller']);
});

test('getRunningHistoricalBackfillRun returns a recent running historical import', async () => {
  const pool = createFakePool([
    { rows: [{ id: 'run-running', status: 'running', cursor_before: { phase: 'orders' } }] },
  ]);
  const repository = createCockpitRepository({ pool });

  const run = await repository.getRunningHistoricalBackfillRun({
    empresaId: 'empresa-1',
    integrationAccountId: 'account-1',
    provider: 'amazon_seller',
  });

  assert.equal(run.id, 'run-running');
  assert.match(pool.calls[0].sql, /status = 'running'/);
  assert.match(pool.calls[0].sql, /started_at > NOW\(\) - INTERVAL '30 minutes'/);
  assert.deepEqual(pool.calls[0].params, ['empresa-1', 'account-1', 'amazon_seller']);
});

test('listHistoricalBackfillAccounts returns active Amazon accounts for the queue', async () => {
  const pool = createFakePool([
    { rows: [{ id: 'account-1', empresa_id: 'empresa-1', provider: 'amazon_seller' }] },
  ]);
  const repository = createCockpitRepository({ pool });

  const accounts = await repository.listHistoricalBackfillAccounts({
    provider: 'amazon_seller',
  });

  assert.equal(accounts[0].id, 'account-1');
  assert.match(pool.calls[0].sql, /FROM integration_accounts/);
  assert.match(pool.calls[0].sql, /status = 'active'/);
  assert.deepEqual(pool.calls[0].params, ['amazon_seller']);
});

test('updateIntegrationAccountLastSyncAt updates account timestamp', async () => {
  const pool = createFakePool([{ rows: [{ id: 'account-1', last_sync_at: '2026-05-31T18:00:00.000Z' }] }]);
  const repository = createCockpitRepository({ pool });

  await repository.updateIntegrationAccountLastSyncAt({
    empresaId: 'empresa-1',
    integrationAccountId: 'account-1',
  });

  assert.match(pool.calls[0].sql, /UPDATE integration_accounts/);
  assert.match(pool.calls[0].sql, /last_sync_at = NOW\(\)/);
  assert.deepEqual(pool.calls[0].params, ['empresa-1', 'account-1']);
});
