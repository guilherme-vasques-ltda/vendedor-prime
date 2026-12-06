import test from 'node:test';
import assert from 'node:assert/strict';
import { createAmazonSpClient } from './amazonSpClient.js';

function createCapturingFetch(responseBody = { payload: {} }) {
  const calls = [];
  const fetchImpl = async (url, options) => {
    calls.push({ url, options });
    return {
      ok: true,
      json: async () => responseBody,
    };
  };
  return { calls, fetchImpl };
}

function createFailingFetch(status, responseBody) {
  const fetchImpl = async () => ({
    ok: false,
    status,
    json: async () => responseBody,
  });
  return fetchImpl;
}

function createSequenceFetch(responses) {
  const calls = [];
  const fetchImpl = async (url, options) => {
    calls.push({ url, options });
    const next = responses.shift();
    return {
      ok: next.ok,
      status: next.status,
      headers: { get: () => null },
      json: async () => next.body,
    };
  };
  return { calls, fetchImpl };
}

test('listOrders calls Orders API with marketplace and date filters', async () => {
  const { calls, fetchImpl } = createCapturingFetch({ payload: { Orders: [] } });
  const client = createAmazonSpClient({
    endpoint: 'https://sellingpartnerapi-na.amazon.com',
    marketplaceId: 'A2Q3Y263D00KWC',
    accessToken: 'access-token',
    fetchImpl,
  });

  await client.listOrders({
    createdAfter: '2026-05-01T00:00:00Z',
    createdBefore: '2026-05-30T00:00:00Z',
  });

  const url = new URL(calls[0].url);
  assert.equal(url.origin + url.pathname, 'https://sellingpartnerapi-na.amazon.com/orders/v0/orders');
  assert.equal(url.searchParams.get('MarketplaceIds'), 'A2Q3Y263D00KWC');
  assert.equal(url.searchParams.get('CreatedAfter'), '2026-05-01T00:00:00Z');
  assert.equal(url.searchParams.get('CreatedBefore'), '2026-05-30T00:00:00Z');
  assert.equal(url.searchParams.get('MaxResultsPerPage'), '100');
  assert.equal(calls[0].options.headers['x-amz-access-token'], 'access-token');
});

test('listOrders preserves page size when continuing with NextToken', async () => {
  const { calls, fetchImpl } = createCapturingFetch({ payload: { Orders: [] } });
  const client = createAmazonSpClient({
    endpoint: 'https://sellingpartnerapi-na.amazon.com',
    marketplaceId: 'A2Q3Y263D00KWC',
    accessToken: 'access-token',
    fetchImpl,
  });

  await client.listOrders({ nextToken: 'next-token-1' });

  const url = new URL(calls[0].url);
  assert.equal(url.searchParams.get('NextToken'), 'next-token-1');
  assert.equal(url.searchParams.get('MaxResultsPerPage'), '100');
  assert.equal(url.searchParams.has('CreatedAfter'), false);
});

test('listOrderItems encodes Amazon order id in the path', async () => {
  const { calls, fetchImpl } = createCapturingFetch({ payload: { OrderItems: [] } });
  const client = createAmazonSpClient({
    endpoint: 'https://sellingpartnerapi-na.amazon.com',
    marketplaceId: 'A2Q3Y263D00KWC',
    accessToken: 'access-token',
    fetchImpl,
  });

  await client.listOrderItems({ amazonOrderId: '701-1234567-1234567' });

  assert.equal(
    calls[0].url,
    'https://sellingpartnerapi-na.amazon.com/orders/v0/orders/701-1234567-1234567/orderItems'
  );
});

test('getOrder fetches one Amazon order by id', async () => {
  const { calls, fetchImpl } = createCapturingFetch({ payload: { AmazonOrderId: '701-1234567-1234567' } });
  const client = createAmazonSpClient({
    endpoint: 'https://sellingpartnerapi-na.amazon.com',
    marketplaceId: 'A2Q3Y263D00KWC',
    accessToken: 'access-token',
    fetchImpl,
  });

  await client.getOrder({ amazonOrderId: '701-1234567-1234567' });

  assert.equal(
    calls[0].url,
    'https://sellingpartnerapi-na.amazon.com/orders/v0/orders/701-1234567-1234567'
  );
});

test('listFinancialTransactions calls Finances API with posted date filters', async () => {
  const { calls, fetchImpl } = createCapturingFetch({ transactions: [] });
  const client = createAmazonSpClient({
    endpoint: 'https://sellingpartnerapi-na.amazon.com',
    marketplaceId: 'A2Q3Y263D00KWC',
    accessToken: 'access-token',
    fetchImpl,
  });

  await client.listFinancialTransactions({
    postedAfter: '2026-05-01T00:00:00Z',
    postedBefore: '2026-05-30T00:00:00Z',
    orderId: '701-1234567-1234567',
  });

  const url = new URL(calls[0].url);
  assert.equal(url.origin + url.pathname, 'https://sellingpartnerapi-na.amazon.com/finances/2024-06-19/transactions');
  assert.equal(url.searchParams.get('marketplaceId'), 'A2Q3Y263D00KWC');
  assert.equal(url.searchParams.get('postedAfter'), '2026-05-01T00:00:00Z');
  assert.equal(url.searchParams.get('postedBefore'), '2026-05-30T00:00:00Z');
  assert.equal(url.searchParams.get('relatedIdentifierName'), 'ORDER_ID');
  assert.equal(url.searchParams.get('relatedIdentifierValue'), '701-1234567-1234567');
});

test('Amazon SP-API client preserves external validation status on errors', async () => {
  const client = createAmazonSpClient({
    endpoint: 'https://sellingpartnerapi-na.amazon.com',
    marketplaceId: 'A2Q3Y263D00KWC',
    accessToken: 'access-token',
    fetchImpl: createFailingFetch(400, { errors: [{ message: 'End date must be no later than 2 minutes before current time' }] }),
  });

  await assert.rejects(
    () => client.listOrders({ createdAfter: '2026-05-31T00:00:00Z', createdBefore: '2026-05-31T23:59:59Z' }),
    (err) => {
      assert.equal(err.message, 'End date must be no later than 2 minutes before current time');
      assert.equal(err.status, 400);
      return true;
    }
  );
});

test('Amazon SP-API client retries quota responses before failing the request', async () => {
  const waits = [];
  const { calls, fetchImpl } = createSequenceFetch([
    { ok: false, status: 429, body: { errors: [{ message: 'You exceeded your quota for the requested resource.' }] } },
    { ok: true, status: 200, body: { payload: { Orders: [] } } },
  ]);
  const client = createAmazonSpClient({
    endpoint: 'https://sellingpartnerapi-na.amazon.com',
    marketplaceId: 'A2Q3Y263D00KWC',
    accessToken: 'access-token',
    fetchImpl,
    sleep: async (ms) => waits.push(ms),
    retryBaseDelayMs: 25,
  });

  const result = await client.listOrders({ createdAfter: '2026-05-31T00:00:00Z' });

  assert.deepEqual(result, { payload: { Orders: [] } });
  assert.equal(calls.length, 2);
  assert.deepEqual(waits, [25]);
});
