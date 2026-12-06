import { buildMcpError } from './mcpErrors.js';

const DEFAULT_MCP_URL = 'https://api.mcp.ai/tk_pub_openfinance';

const TOOL_BY_METHOD = {
  listConnections: 'openfinance_list_connections',
  getItemStatus: 'openfinance_get_item_status',
  forceSync: 'openfinance_force_sync',
  disconnectBank: 'openfinance_disconnect_bank',
  listAccounts: 'openfinance_list_accounts',
  getAccountsDetail: 'openfinance_get_accounts_detail',
  getAccountBalance: 'openfinance_get_account_balance',
  listTransactions: 'openfinance_list_transactions',
  listCreditCardBills: 'openfinance_list_credit_card_bills',
  getCreditCardBill: 'openfinance_get_credit_card_bill',
  listInvestments: 'openfinance_list_investments',
  listInvestmentTransactions: 'openfinance_list_investment_transactions',
  listLoans: 'openfinance_list_loans',
  listCategories: 'openfinance_list_categories',
};

function parseSseJsonMessages(bodyText) {
  const messages = [];
  let dataLines = [];

  for (const line of bodyText.split('\n')) {
    if (line.startsWith('data:')) {
      dataLines.push(line.slice(5).trimStart());
      continue;
    }
    if (line.trim() === '' && dataLines.length > 0) {
      const payload = dataLines.join('\n');
      dataLines = [];
      try {
        messages.push(JSON.parse(payload));
      } catch {
        // ignore malformed SSE chunks
      }
    }
  }

  if (dataLines.length > 0) {
    try {
      messages.push(JSON.parse(dataLines.join('\n')));
    } catch {
      // ignore
    }
  }

  return messages;
}

function pickJsonRpcResult(messages, requestId) {
  const match = [...messages].reverse().find(msg => msg.id === requestId && (msg.result || msg.error));
  if (!match) {
    const err = new Error('Resposta MCP vazia ou sem resultado');
    err.status = 502;
    err.code = 'mcp_empty_response';
    throw err;
  }
  if (match.error) {
    const err = new Error(match.error.message || 'Erro MCP');
    err.status = 502;
    err.code = match.error.code || 'mcp_error';
    throw err;
  }
  return match.result;
}

function parseToolTextPayload(result) {
  const textBlock = result?.content?.find(block => block.type === 'text' && block.text);
  if (!textBlock?.text) return result;

  try {
    return JSON.parse(textBlock.text);
  } catch {
    return { message: textBlock.text };
  }
}

function normalizeToolFailure(payload) {
  if (!payload || typeof payload !== 'object') return null;
  if (payload.error?.message) return payload;
  if (payload.code && payload.message) return { error: payload };
  if (typeof payload.message === 'string' && /erro|error|failed|obrigat/i.test(payload.message)) {
    return { error: { code: 'tool_failed', message: payload.message } };
  }
  return null;
}

function createOpenFinanceMcpStreamClient({
  mcpUrl = process.env.MCP_OPENFINANCE_MCP_URL || DEFAULT_MCP_URL,
  token = process.env.MCP_OPENFINANCE_JWT || process.env.MCP_OPENFINANCE_API_KEY,
  fetchImpl = globalThis.fetch,
} = {}) {
  if (!token) throw new Error('MCP_OPENFINANCE_JWT (ou Bearer JWT em MCP_OPENFINANCE_API_KEY) é obrigatório para transport=mcp');
  if (!fetchImpl) throw new Error('fetch implementation unavailable');

  let sessionId = null;
  let sessionReady = null;
  let authenticated = false;
  let nextId = 1;

  async function postJsonRpc(method, params, { id } = {}) {
    const headers = {
      'Content-Type': 'application/json',
      Accept: 'application/json, text/event-stream',
      Authorization: `Bearer ${token}`,
    };
    if (sessionId) headers['mcp-session-id'] = sessionId;

    const body = params === undefined
      ? { jsonrpc: '2.0', method }
      : { jsonrpc: '2.0', method, params };

    if (id !== undefined) body.id = id;

    const response = await fetchImpl(mcpUrl, {
      method: 'POST',
      headers,
      body: JSON.stringify(body),
    });

    const newSession = response.headers.get('mcp-session-id');
    if (newSession) sessionId = newSession;

    const raw = await response.text();
    if (!response.ok) {
      throw buildMcpError({
        status: response.status,
        payload: { error: { message: raw.slice(0, 500) || `HTTP ${response.status}` } },
      });
    }

    const messages = parseSseJsonMessages(raw);
    if (id === undefined) return { messages, raw };
    return pickJsonRpcResult(messages, id);
  }

  async function ensureSession() {
    if (sessionReady) return sessionReady;

    sessionReady = (async () => {
      const initId = nextId++;
      const initResult = await postJsonRpc('initialize', {
        protocolVersion: '2024-11-05',
        capabilities: {},
        clientInfo: { name: 'vendedor-prime', version: '1.0.0' },
      }, { id: initId });

      if (!sessionId) {
        const err = new Error('MCP não retornou mcp-session-id');
        err.status = 502;
        err.code = 'mcp_no_session';
        throw err;
      }

      await postJsonRpc('notifications/initialized');
      return initResult;
    })();

    return sessionReady;
  }

  async function ensureAuthenticated() {
    await ensureSession();
    if (authenticated) return;

    const authResult = await callToolRaw('authenticate', { token });
    const failure = normalizeToolFailure(parseToolTextPayload(authResult));
    if (failure) throw buildMcpError({ status: 401, payload: failure });
    authenticated = true;
  }

  async function callToolRaw(name, args = {}) {
    await ensureSession();
    const requestId = nextId++;
    const result = await postJsonRpc('tools/call', { name, arguments: args }, { id: requestId });
    if (result?.isError) {
      const payload = parseToolTextPayload(result);
      throw buildMcpError({ status: 502, payload: normalizeToolFailure(payload) || { error: { message: 'Ferramenta MCP falhou' } } });
    }
    return result;
  }

  async function callTool(name, args = {}) {
    await ensureAuthenticated();
    const result = await callToolRaw(name, args);
    const payload = parseToolTextPayload(result);
    const failure = normalizeToolFailure(payload);
    if (failure) throw buildMcpError({ status: 502, payload: failure });
    return payload;
  }

  function bind(methodName) {
    const toolName = TOOL_BY_METHOD[methodName];
    return (args = {}) => callTool(toolName, args);
  }

  return {
    transport: 'mcp',
    mcpUrl,
    listConnections: bind('listConnections'),
    getItemStatus: bind('getItemStatus'),
    forceSync: bind('forceSync'),
    disconnectBank: bind('disconnectBank'),
    listAccounts: bind('listAccounts'),
    getAccountsDetail: bind('getAccountsDetail'),
    getAccountBalance: bind('getAccountBalance'),
    listTransactions: bind('listTransactions'),
    listCreditCardBills: bind('listCreditCardBills'),
    getCreditCardBill: bind('getCreditCardBill'),
    listInvestments: bind('listInvestments'),
    listInvestmentTransactions: bind('listInvestmentTransactions'),
    listLoans: bind('listLoans'),
    listCategories: bind('listCategories'),
  };
}

export {
  createOpenFinanceMcpStreamClient,
  DEFAULT_MCP_URL,
  TOOL_BY_METHOD,
  parseSseJsonMessages,
  parseToolTextPayload,
};
