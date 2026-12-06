import test from 'node:test';
import assert from 'node:assert/strict';
import { syncAmazonSellerFinances, syncAmazonSellerOrders } from './syncAmazonSeller.js';

test('syncAmazonSellerOrders exchanges token, fetches orders/items, and persists normalized records', async () => {
  const calls = [];
  const repository = {
    getDecryptedCredentialPayload: async () => ({ refreshToken: 'refresh-token' }),
    createSyncRun: async (input) => {
      calls.push(['createSyncRun', input]);
      return { id: 'sync-1' };
    },
    finishSyncRun: async (input) => calls.push(['finishSyncRun', input]),
    upsertRawEvent: async (input) => calls.push(['upsertRawEvent', input]),
    upsertMarketplaceOrder: async (input) => {
      calls.push(['upsertMarketplaceOrder', input]);
      return { id: 'order-row-1' };
    },
    replaceMarketplaceOrderItems: async (input) => calls.push(['replaceMarketplaceOrderItems', input]),
  };
  const exchangeRefreshTokenForAccessToken = async (input) => {
    calls.push(['exchange', { ...input, clientSecret: '<redacted>' }]);
    return { accessToken: 'access-token' };
  };
  const createAmazonSpClient = () => ({
    listOrders: async () => ({
      payload: {
        Orders: [{
          AmazonOrderId: '701-1234567-1234567',
          OrderStatus: 'Shipped',
          PurchaseDate: '2026-05-29T10:20:30Z',
          OrderTotal: { CurrencyCode: 'BRL', Amount: '199.90' },
        }],
      },
    }),
    listOrderItems: async () => ({
      payload: {
        OrderItems: [{
          OrderItemId: 'item-1',
          SellerSKU: 'SKU-123',
          QuantityOrdered: 1,
          ItemPrice: { Amount: '199.90' },
        }],
      },
    }),
  });

  const result = await syncAmazonSellerOrders({
    empresaId: 'empresa-1',
    integrationAccountId: 'account-1',
    createdAfter: '2026-05-01T00:00:00Z',
    env: {
      AMAZON_SP_APP_ID: 'app-id',
      AMAZON_SP_LWA_CLIENT_ID: 'client-id',
      AMAZON_SP_LWA_CLIENT_SECRET: 'client-secret',
      AMAZON_SP_ENDPOINT: 'https://sellingpartnerapi-na.amazon.com',
      AMAZON_SP_MARKETPLACE_ID: 'A2Q3Y263D00KWC',
      AMAZON_SP_MARKETPLACE_COUNTRY: 'BR',
    },
    repository,
    exchangeRefreshTokenForAccessToken,
    createAmazonSpClient,
  });

  assert.deepEqual(result, { syncRunId: 'sync-1', recordsRead: 1, recordsWritten: 2 });
  assert.equal(calls.find(([name]) => name === 'upsertMarketplaceOrder')[1].order.externalOrderId, '701-1234567-1234567');
  assert.equal(calls.find(([name]) => name === 'replaceMarketplaceOrderItems')[1].items[0].channelSku, 'SKU-123');
  assert.equal(calls.at(-1)[0], 'finishSyncRun');
  assert.equal(calls.at(-1)[1].status, 'success');
});

test('syncAmazonSellerOrders finishes partial when Amazon quota is reached after persisting orders', async () => {
  const calls = [];
  const repository = {
    getDecryptedCredentialPayload: async () => ({ refreshToken: 'refresh-token' }),
    createSyncRun: async (input) => {
      calls.push(['createSyncRun', input]);
      return { id: 'sync-partial' };
    },
    finishSyncRun: async (input) => calls.push(['finishSyncRun', input]),
    upsertRawEvent: async (input) => calls.push(['upsertRawEvent', input]),
    upsertMarketplaceOrder: async (input) => {
      calls.push(['upsertMarketplaceOrder', input]);
      return { id: `order-row-${calls.filter(([name]) => name === 'upsertMarketplaceOrder').length}` };
    },
    replaceMarketplaceOrderItems: async (input) => calls.push(['replaceMarketplaceOrderItems', input]),
  };
  let itemCalls = 0;
  const quotaErr = new Error('You exceeded your quota for the requested resource.');
  quotaErr.status = 429;
  const createAmazonSpClient = () => ({
    listOrders: async () => ({
      payload: {
        Orders: [
          {
            AmazonOrderId: '701-1234567-1234567',
            OrderStatus: 'Shipped',
            PurchaseDate: '2026-05-29T10:20:30Z',
            OrderTotal: { CurrencyCode: 'BRL', Amount: '199.90' },
          },
          {
            AmazonOrderId: '701-7654321-7654321',
            OrderStatus: 'Shipped',
            PurchaseDate: '2026-05-29T11:20:30Z',
            OrderTotal: { CurrencyCode: 'BRL', Amount: '99.90' },
          },
        ],
      },
    }),
    listOrderItems: async () => {
      itemCalls += 1;
      if (itemCalls === 2) throw quotaErr;
      return {
        payload: {
          OrderItems: [{
            OrderItemId: 'item-1',
            SellerSKU: 'SKU-123',
            QuantityOrdered: 1,
            ItemPrice: { Amount: '199.90' },
          }],
        },
      };
    },
  });

  const result = await syncAmazonSellerOrders({
    empresaId: 'empresa-1',
    integrationAccountId: 'account-1',
    createdAfter: '2026-05-01T00:00:00Z',
    env: {
      AMAZON_SP_APP_ID: 'app-id',
      AMAZON_SP_LWA_CLIENT_ID: 'client-id',
      AMAZON_SP_LWA_CLIENT_SECRET: 'client-secret',
      AMAZON_SP_ENDPOINT: 'https://sellingpartnerapi-na.amazon.com',
      AMAZON_SP_MARKETPLACE_ID: 'A2Q3Y263D00KWC',
      AMAZON_SP_MARKETPLACE_COUNTRY: 'BR',
    },
    repository,
    exchangeRefreshTokenForAccessToken: async () => ({ accessToken: 'access-token' }),
    createAmazonSpClient,
  });

  assert.equal(result.status, 'partial');
  assert.equal(result.syncRunId, 'sync-partial');
  assert.equal(result.recordsRead, 2);
  assert.equal(result.recordsWritten, 3);
  assert.match(result.warning, /quota/i);
  assert.equal(calls.at(-1)[0], 'finishSyncRun');
  assert.equal(calls.at(-1)[1].status, 'partial');
});

test('syncAmazonSellerFinances applies order financial totals after saving events', async () => {
  const calls = [];
  const repository = {
    getDecryptedCredentialPayload: async () => ({ refreshToken: 'refresh-token' }),
    createSyncRun: async (input) => {
      calls.push(['createSyncRun', input]);
      return { id: 'sync-finances' };
    },
    finishSyncRun: async (input) => calls.push(['finishSyncRun', input]),
    upsertRawEvent: async (input) => calls.push(['upsertRawEvent', input]),
    upsertFinancialEvent: async (input) => calls.push(['upsertFinancialEvent', input]),
    applyFinancialEventsToOrder: async (input) => calls.push(['applyFinancialEventsToOrder', input]),
  };
  const createAmazonSpClient = () => ({
    listFinancialTransactions: async () => ({
      transactions: [{
        transactionId: 'txn-1',
        transactionType: 'Shipment',
        postedDate: '2026-05-31T10:00:00Z',
        totalAmount: { currencyCode: 'BRL', currencyAmount: 169.08 },
        relatedIdentifiers: [{ relatedIdentifierName: 'ORDER_ID', relatedIdentifierValue: '701-1234567-1234567' }],
        breakdowns: [{ breakdownType: 'Expenses', breakdownAmount: { currencyCode: 'BRL', currencyAmount: -30.92 } }],
      }],
    }),
  });

  const result = await syncAmazonSellerFinances({
    empresaId: 'empresa-1',
    integrationAccountId: 'account-1',
    postedAfter: '2026-05-01T00:00:00Z',
    env: {
      AMAZON_SP_APP_ID: 'app-id',
      AMAZON_SP_LWA_CLIENT_ID: 'client-id',
      AMAZON_SP_LWA_CLIENT_SECRET: 'client-secret',
      AMAZON_SP_ENDPOINT: 'https://sellingpartnerapi-na.amazon.com',
      AMAZON_SP_MARKETPLACE_ID: 'A2Q3Y263D00KWC',
      AMAZON_SP_MARKETPLACE_COUNTRY: 'BR',
    },
    repository,
    exchangeRefreshTokenForAccessToken: async () => ({ accessToken: 'access-token' }),
    createAmazonSpClient,
  });

  assert.equal(result.recordsRead, 1);
  const applyCall = calls.find(([name]) => name === 'applyFinancialEventsToOrder');
  assert.deepEqual(applyCall[1], {
    empresaId: 'empresa-1',
    integrationAccountId: 'account-1',
    provider: 'amazon_seller',
    externalOrderId: '701-1234567-1234567',
  });
  assert.equal(calls.at(-1)[0], 'finishSyncRun');
  assert.equal(calls.at(-1)[1].status, 'success');
});

test('syncAmazonSellerFinances hydrates missing orders before applying financial totals', async () => {
  const calls = [];
  let applyCalls = 0;
  const repository = {
    getDecryptedCredentialPayload: async () => ({ refreshToken: 'refresh-token' }),
    createSyncRun: async (input) => {
      calls.push(['createSyncRun', input]);
      return { id: 'sync-finances' };
    },
    finishSyncRun: async (input) => calls.push(['finishSyncRun', input]),
    upsertRawEvent: async (input) => calls.push(['upsertRawEvent', input]),
    upsertFinancialEvent: async (input) => calls.push(['upsertFinancialEvent', input]),
    upsertMarketplaceOrder: async (input) => {
      calls.push(['upsertMarketplaceOrder', input]);
      return { id: 'order-row-1' };
    },
    replaceMarketplaceOrderItems: async (input) => calls.push(['replaceMarketplaceOrderItems', input]),
    applyFinancialEventsToOrder: async (input) => {
      applyCalls += 1;
      calls.push(['applyFinancialEventsToOrder', input]);
      return applyCalls === 1 ? null : { id: 'order-row-1' };
    },
  };
  const createAmazonSpClient = () => ({
    listFinancialTransactions: async () => ({
      transactions: [{
        transactionId: 'txn-1',
        transactionType: 'Shipment',
        relatedIdentifiers: [{ relatedIdentifierName: 'ORDER_ID', relatedIdentifierValue: '701-1234567-1234567' }],
        totalAmount: { currencyCode: 'BRL', currencyAmount: 169.08 },
        breakdowns: [{ breakdownType: 'Expenses', breakdownAmount: { currencyCode: 'BRL', currencyAmount: -30.92 } }],
      }],
    }),
    getOrder: async () => ({
      payload: {
        AmazonOrderId: '701-1234567-1234567',
        OrderStatus: 'Shipped',
        PurchaseDate: '2026-04-01T10:00:00Z',
        OrderTotal: { CurrencyCode: 'BRL', Amount: '200.00' },
      },
    }),
    listOrderItems: async () => ({ payload: { OrderItems: [] } }),
  });

  await syncAmazonSellerFinances({
    empresaId: 'empresa-1',
    integrationAccountId: 'account-1',
    postedAfter: '2026-05-01T00:00:00Z',
    env: {
      AMAZON_SP_APP_ID: 'app-id',
      AMAZON_SP_LWA_CLIENT_ID: 'client-id',
      AMAZON_SP_LWA_CLIENT_SECRET: 'client-secret',
      AMAZON_SP_ENDPOINT: 'https://sellingpartnerapi-na.amazon.com',
      AMAZON_SP_MARKETPLACE_ID: 'A2Q3Y263D00KWC',
      AMAZON_SP_MARKETPLACE_COUNTRY: 'BR',
    },
    repository,
    exchangeRefreshTokenForAccessToken: async () => ({ accessToken: 'access-token' }),
    createAmazonSpClient,
  });

  assert.equal(calls.filter(([name]) => name === 'applyFinancialEventsToOrder').length, 2);
  assert.equal(calls.find(([name]) => name === 'upsertMarketplaceOrder')[1].order.externalOrderId, '701-1234567-1234567');
  assert.equal(calls.find(([name]) => name === 'replaceMarketplaceOrderItems')[1].marketplaceOrderId, 'order-row-1');
});

test('syncAmazonSellerFinances skips empty getOrder responses during hydration', async () => {
  const calls = [];
  const repository = {
    getDecryptedCredentialPayload: async () => ({ refreshToken: 'refresh-token' }),
    createSyncRun: async (input) => {
      calls.push(['createSyncRun', input]);
      return { id: 'sync-finances' };
    },
    finishSyncRun: async (input) => calls.push(['finishSyncRun', input]),
    upsertRawEvent: async (input) => calls.push(['upsertRawEvent', input]),
    upsertFinancialEvent: async (input) => calls.push(['upsertFinancialEvent', input]),
    upsertMarketplaceOrder: async (input) => calls.push(['upsertMarketplaceOrder', input]),
    replaceMarketplaceOrderItems: async (input) => calls.push(['replaceMarketplaceOrderItems', input]),
    applyFinancialEventsToOrder: async (input) => {
      calls.push(['applyFinancialEventsToOrder', input]);
      return null;
    },
  };
  const createAmazonSpClient = () => ({
    listFinancialTransactions: async () => ({
      transactions: [{
        transactionId: 'txn-1',
        transactionType: 'Shipment',
        relatedIdentifiers: [{ relatedIdentifierName: 'ORDER_ID', relatedIdentifierValue: '701-1234567-1234567' }],
        totalAmount: { currencyCode: 'BRL', currencyAmount: 169.08 },
        breakdowns: [{ breakdownType: 'Expenses', breakdownAmount: { currencyCode: 'BRL', currencyAmount: -30.92 } }],
      }],
    }),
    getOrder: async () => ({ payload: {} }),
    listOrderItems: async () => {
      throw new Error('listOrderItems should not be called');
    },
  });

  const result = await syncAmazonSellerFinances({
    empresaId: 'empresa-1',
    integrationAccountId: 'account-1',
    postedAfter: '2026-05-01T00:00:00Z',
    env: {
      AMAZON_SP_APP_ID: 'app-id',
      AMAZON_SP_LWA_CLIENT_ID: 'client-id',
      AMAZON_SP_LWA_CLIENT_SECRET: 'client-secret',
      AMAZON_SP_ENDPOINT: 'https://sellingpartnerapi-na.amazon.com',
      AMAZON_SP_MARKETPLACE_ID: 'A2Q3Y263D00KWC',
      AMAZON_SP_MARKETPLACE_COUNTRY: 'BR',
    },
    repository,
    exchangeRefreshTokenForAccessToken: async () => ({ accessToken: 'access-token' }),
    createAmazonSpClient,
  });

  assert.equal(result.recordsRead, 1);
  assert.equal(calls.some(([name]) => name === 'upsertMarketplaceOrder'), false);
  assert.equal(calls.at(-1)[0], 'finishSyncRun');
  assert.equal(calls.at(-1)[1].status, 'success');
});
