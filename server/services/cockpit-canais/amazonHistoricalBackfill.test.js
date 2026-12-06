import test from 'node:test';
import assert from 'node:assert/strict';
import { runAmazonHistoricalBackfill } from './amazonHistoricalBackfill.js';

const env = {
  AMAZON_SP_APP_ID: 'app-id',
  AMAZON_SP_LWA_CLIENT_ID: 'client-id',
  AMAZON_SP_LWA_CLIENT_SECRET: 'client-secret',
  AMAZON_SP_ENDPOINT: 'https://sellingpartnerapi-na.amazon.com',
  AMAZON_SP_MARKETPLACE_ID: 'A2Q3Y263D00KWC',
  AMAZON_SP_MARKETPLACE_COUNTRY: 'BR',
};

function repositoryStub(extra = {}) {
  const calls = [];
  return {
    calls,
    getRunningHistoricalBackfillRun: async () => extra.runningRun || null,
    getLatestHistoricalBackfillRun: async () => extra.latestRun || null,
    createSyncRun: async input => {
      calls.push(['createSyncRun', input]);
      return { id: 'run-1' };
    },
    finishSyncRun: async input => calls.push(['finishSyncRun', input]),
    getDecryptedCredentialPayload: async () => ({ refreshToken: 'refresh-token' }),
    upsertRawEvent: async input => calls.push(['upsertRawEvent', input]),
    upsertMarketplaceOrder: async input => {
      calls.push(['upsertMarketplaceOrder', input]);
      return { id: 'order-row-1' };
    },
    replaceMarketplaceOrderItems: async input => calls.push(['replaceMarketplaceOrderItems', input]),
    upsertFinancialEvent: async input => calls.push(['upsertFinancialEvent', input]),
    applyFinancialEventsToOrder: async input => {
      calls.push(['applyFinancialEventsToOrder', input]);
      return { id: 'order-row-1' };
    },
    updateIntegrationAccountLastSyncAt: async input => calls.push(['updateIntegrationAccountLastSyncAt', input]),
    ...extra.repository,
  };
}

test('runAmazonHistoricalBackfill imports one orders window and persists cursor', async () => {
  const repository = repositoryStub({
    latestRun: {
      cursor_after: {
        mode: 'historical_backfill',
        phase: 'orders',
        windowStart: '2023-01-01T00:00:00.000Z',
        windowEnd: '2023-01-08T00:00:00.000Z',
        nextToken: null,
        completedWindows: 0,
        finalEnd: '2023-01-08T00:00:00.000Z',
      },
    },
  });
  const createAmazonSpClient = () => ({
    listOrders: async () => ({
      payload: {
        Orders: [{
          AmazonOrderId: '701-1234567-1234567',
          OrderStatus: 'Shipped',
          PurchaseDate: '2023-01-03T10:00:00Z',
          OrderTotal: { CurrencyCode: 'BRL', Amount: '200.00' },
        }],
      },
    }),
    listOrderItems: async () => ({
      payload: {
        OrderItems: [{
          OrderItemId: 'item-1',
          SellerSKU: 'SKU-1',
          QuantityOrdered: 1,
          ItemPrice: { Amount: '200.00' },
        }],
      },
    }),
  });

  const result = await runAmazonHistoricalBackfill({
    empresaId: 'empresa-1',
    integrationAccountId: 'account-1',
    env,
    repository,
    exchangeRefreshTokenForAccessToken: async () => ({ accessToken: 'access-token' }),
    createAmazonSpClient,
  });

  assert.equal(result.status, 'partial');
  assert.equal(result.phase, 'finances');
  assert.equal(repository.calls.some(([name]) => name === 'upsertMarketplaceOrder'), true);
  assert.equal(repository.calls.some(([name]) => name === 'replaceMarketplaceOrderItems'), true);
  assert.equal(repository.calls.at(-1)[0], 'finishSyncRun');
  assert.equal(repository.calls.at(-1)[1].status, 'partial');
});

test('runAmazonHistoricalBackfill finishes partial when Amazon quota is reached', async () => {
  const quota = new Error('You exceeded your quota for the requested resource.');
  quota.status = 429;
  const repository = repositoryStub({
    latestRun: {
      cursor_after: {
        mode: 'historical_backfill',
        phase: 'orders',
        windowStart: '2023-01-01T00:00:00.000Z',
        windowEnd: '2023-01-08T00:00:00.000Z',
        nextToken: null,
        completedWindows: 0,
        finalEnd: '2023-01-15T00:00:00.000Z',
      },
    },
  });
  const createAmazonSpClient = () => ({
    listOrders: async () => { throw quota; },
  });

  const result = await runAmazonHistoricalBackfill({
    empresaId: 'empresa-1',
    integrationAccountId: 'account-1',
    env,
    repository,
    exchangeRefreshTokenForAccessToken: async () => ({ accessToken: 'access-token' }),
    createAmazonSpClient,
  });

  assert.equal(result.status, 'partial');
  assert.match(result.warning, /quota/i);
  assert.equal(repository.calls.at(-1)[0], 'finishSyncRun');
  assert.equal(repository.calls.at(-1)[1].status, 'partial');
});

test('runAmazonHistoricalBackfill does not start a duplicate while a recent run is active', async () => {
  const repository = repositoryStub({
    runningRun: {
      id: 'run-active',
      status: 'running',
      cursor_before: {
        mode: 'historical_backfill',
        phase: 'orders',
        windowStart: '2023-01-08T00:00:00.000Z',
        windowEnd: '2023-01-15T00:00:00.000Z',
        nextToken: null,
        completedWindows: 1,
        finalEnd: '2023-02-01T00:00:00.000Z',
      },
    },
  });

  const result = await runAmazonHistoricalBackfill({
    empresaId: 'empresa-1',
    integrationAccountId: 'account-1',
    env,
    repository,
    exchangeRefreshTokenForAccessToken: async () => ({ accessToken: 'access-token' }),
    createAmazonSpClient: () => {
      throw new Error('should not create client');
    },
  });

  assert.equal(result.status, 'running');
  assert.equal(result.syncRunId, 'run-active');
  assert.equal(result.cursor.windowStart, '2023-01-08T00:00:00.000Z');
  assert.equal(repository.calls.some(([name]) => name === 'createSyncRun'), false);
});

test('runAmazonHistoricalBackfill resumes cursor_before when latest run crashed before cursor_after', async () => {
  const listOrdersCalls = [];
  const repository = repositoryStub({
    latestRun: {
      cursor_before: {
        mode: 'historical_backfill',
        phase: 'orders',
        windowStart: '2023-01-08T00:00:00.000Z',
        windowEnd: '2023-01-15T00:00:00.000Z',
        nextToken: null,
        completedWindows: 1,
        finalEnd: '2023-02-01T00:00:00.000Z',
      },
      cursor_after: null,
    },
  });
  const createAmazonSpClient = () => ({
    listOrders: async (input) => {
      listOrdersCalls.push(input);
      return { payload: { Orders: [] } };
    },
  });

  await runAmazonHistoricalBackfill({
    empresaId: 'empresa-1',
    integrationAccountId: 'account-1',
    env,
    repository,
    exchangeRefreshTokenForAccessToken: async () => ({ accessToken: 'access-token' }),
    createAmazonSpClient,
  });

  assert.equal(listOrdersCalls[0].createdAfter, '2023-01-08T00:00:00.000Z');
  assert.equal(listOrdersCalls[0].createdBefore, '2023-01-15T00:00:00.000Z');
});

test('runAmazonHistoricalBackfill opens a catch-up window after a completed historical cursor', async () => {
  const listOrdersCalls = [];
  const repository = repositoryStub({
    latestRun: {
      cursor_after: {
        mode: 'historical_backfill',
        phase: 'done',
        windowStart: '2026-05-31T19:00:00.000Z',
        windowEnd: '2026-05-31T19:00:00.000Z',
        nextToken: null,
        completedWindows: 1,
        finalEnd: '2026-05-31T19:00:00.000Z',
      },
    },
  });
  const createAmazonSpClient = () => ({
    listOrders: async (input) => {
      listOrdersCalls.push(input);
      return { payload: { Orders: [] } };
    },
  });

  const result = await runAmazonHistoricalBackfill({
    empresaId: 'empresa-1',
    integrationAccountId: 'account-1',
    env,
    repository,
    now: new Date('2026-05-31T20:10:00.000Z'),
    exchangeRefreshTokenForAccessToken: async () => ({ accessToken: 'access-token' }),
    createAmazonSpClient,
  });

  assert.equal(result.status, 'partial');
  assert.equal(result.phase, 'finances');
  assert.equal(listOrdersCalls[0].createdAfter, '2026-05-31T19:00:00.000Z');
  assert.equal(listOrdersCalls[0].createdBefore, '2026-05-31T20:08:00.000Z');
});
