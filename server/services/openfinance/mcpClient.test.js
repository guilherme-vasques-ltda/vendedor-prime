import test from 'node:test';
import assert from 'node:assert/strict';
import {
  createOpenFinanceMcpClient,
  createOpenFinanceRestClient,
  resolveOpenFinanceTransport,
} from './mcpClient.js';

test('resolveOpenFinanceTransport prefers mcp when JWT is set', () => {
  const transport = resolveOpenFinanceTransport({
    MCP_OPENFINANCE_JWT: 'eyJhbGciOiJIUzI1NiJ9.x.y',
    MCP_OPENFINANCE_API_KEY: 'sk_live_test',
  });
  assert.equal(transport.mode, 'mcp');
  assert.equal(transport.ready, true);
});

test('resolveOpenFinanceTransport uses rest when only sk_live key exists', () => {
  const transport = resolveOpenFinanceTransport({
    MCP_OPENFINANCE_API_KEY: 'sk_live_test',
  });
  assert.equal(transport.mode, 'rest');
  assert.equal(transport.ready, true);
});

test('client sends bearer key and JSON body to MCP endpoint', async () => {
  const calls = [];
  const client = createOpenFinanceRestClient({
    apiKey: 'sk_live_test',
    baseUrl: 'https://api.mcp.ai/api/openfinance',
    fetchImpl: async (url, options) => {
      calls.push({ url, options });
      return {
        ok: true,
        status: 200,
        json: async () => ({ ok: true, result: { count: 0, connections: [] } }),
      };
    },
  });

  await client.listConnections();

  assert.equal(calls[0].url, 'https://api.mcp.ai/api/openfinance/connections/list');
  assert.equal(calls[0].options.method, 'POST');
  assert.equal(calls[0].options.headers.Authorization, 'Bearer sk_live_test');
  assert.equal(calls[0].options.body, '{}');
});

test('client normalizes MCP error responses', async () => {
  const client = createOpenFinanceRestClient({
    apiKey: 'sk_live_test',
    fetchImpl: async () => ({
      ok: false,
      status: 409,
      json: async () => ({
        error: {
          code: 'not_connected',
          message: 'Connect first',
          connect_url: 'https://app.mcp.ai/connect/x',
        },
      }),
    }),
  });

  await assert.rejects(
    () => client.listAccounts({ item: '612', type: 'BANK' }),
    err => err.status === 409 && err.code === 'not_connected' && err.connectUrl === 'https://app.mcp.ai/connect/x'
  );
});

test('client exposes Pluggy credential setup errors as actionable configuration errors', async () => {
  const client = createOpenFinanceRestClient({
    apiKey: 'sk_live_test',
    fetchImpl: async () => ({
      ok: false,
      status: 500,
      json: async () => ({
        error: {
          code: 'tool_failed',
          message: 'Pluggy: client_id e client_secret são obrigatórios (configure app_credentials no install, ou PLUGGY_CLIENT_ID / PLUGGY_CLIENT_SECRET no .env).',
        },
      }),
    }),
  });

  await assert.rejects(
    () => client.listConnections(),
    err => err.status === 424
      && err.code === 'pluggy_credentials_missing'
      && err.publicMessage === 'Open Finance MCP sem credenciais Pluggy configuradas'
  );
});

test('rest client requires api key', () => {
  assert.throws(() => createOpenFinanceRestClient({ apiKey: '' }), /MCP_OPENFINANCE_API_KEY/);
});

test('factory selects mcp transport when requested', () => {
  const client = createOpenFinanceMcpClient({
    transport: 'mcp',
    token: 'eyJhbGciOiJIUzI1NiJ9.x.y',
    fetchImpl: async () => ({ ok: true, headers: { get: () => null }, text: async () => '' }),
  });
  assert.equal(client.transport, 'mcp');
});
