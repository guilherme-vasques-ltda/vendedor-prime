import test from 'node:test';
import assert from 'node:assert/strict';
import {
  createOpenFinanceMcpStreamClient,
  parseSseJsonMessages,
  parseToolTextPayload,
} from './mcpStreamClient.js';

test('parseSseJsonMessages extracts JSON-RPC payloads from SSE body', () => {
  const body = 'event: message\ndata: {"jsonrpc":"2.0","id":1,"result":{"ok":true}}\n\n';
  const messages = parseSseJsonMessages(body);
  assert.equal(messages.length, 1);
  assert.equal(messages[0].id, 1);
  assert.deepEqual(messages[0].result, { ok: true });
});

test('parseToolTextPayload parses JSON tool output', () => {
  const payload = parseToolTextPayload({
    content: [{ type: 'text', text: '{"count":2,"connections":[]}' }],
  });
  assert.equal(payload.count, 2);
});

test('stream client initializes session, authenticates, and calls openfinance tools', async () => {
  const calls = [];
  let sessionCounter = 0;

  const fetchImpl = async (url, options) => {
    calls.push({ url, options, body: JSON.parse(options.body) });
    const headers = new Map(Object.entries(options.headers));
    const body = JSON.parse(options.body);

    if (body.method === 'initialize') {
      sessionCounter += 1;
      return {
        ok: true,
        status: 200,
        headers: { get: (key) => (key === 'mcp-session-id' ? `sess-${sessionCounter}` : null) },
        text: async () => 'event: message\ndata: {"jsonrpc":"2.0","id":1,"result":{"protocolVersion":"2024-11-05"}}\n\n',
      };
    }

    if (body.method === 'notifications/initialized') {
      return {
        ok: true,
        status: 200,
        headers: { get: () => 'sess-1' },
        text: async () => '',
      };
    }

    if (body.method === 'tools/call' && body.params?.name === 'authenticate') {
      return {
        ok: true,
        status: 200,
        headers: { get: () => headers.get('mcp-session-id') || 'sess-1' },
        text: async () => 'event: message\ndata: {"jsonrpc":"2.0","id":2,"result":{"content":[{"type":"text","text":"Authenticated"}]}}\n\n',
      };
    }

    if (body.method === 'tools/call' && body.params?.name === 'openfinance_list_connections') {
      return {
        ok: true,
        status: 200,
        headers: { get: () => 'sess-1' },
        text: async () => 'event: message\ndata: {"jsonrpc":"2.0","id":3,"result":{"content":[{"type":"text","text":"{\\"count\\":1,\\"connections\\":[{\\"connector_name\\":\\"Inter\\"}]}"}]}}\n\n',
      };
    }

    throw new Error(`unexpected call ${body.method}`);
  };

  const client = createOpenFinanceMcpStreamClient({
    mcpUrl: 'https://api.mcp.ai/tk_pub_openfinance',
    token: 'eyJ.test.token',
    fetchImpl,
  });

  const result = await client.listConnections();

  assert.equal(result.count, 1);
  assert.equal(result.connections[0].connector_name, 'Inter');
  assert.ok(calls.some(call => call.body.method === 'initialize'));
  assert.ok(calls.some(call => call.body.params?.name === 'authenticate'));
  assert.ok(calls.some(call => call.body.params?.name === 'openfinance_list_connections'));
  assert.ok(calls.every(call => call.options.headers.Authorization === 'Bearer eyJ.test.token'));
});
