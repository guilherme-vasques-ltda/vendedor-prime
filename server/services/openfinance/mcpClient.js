import { buildMcpError } from './mcpErrors.js';
import { createOpenFinanceMcpStreamClient, DEFAULT_MCP_URL } from './mcpStreamClient.js';

const DEFAULT_BASE_URL = 'https://api.mcp.ai/api/openfinance';

const ENDPOINTS = {
  listConnections: '/connections/list',
  getItemStatus: '/connections/status',
  forceSync: '/connections/sync',
  disconnectBank: '/connections/disconnect',
  listAccounts: '/accounts/list',
  getAccountsDetail: '/accounts/detail',
  getAccountBalance: '/accounts/balance',
  listTransactions: '/transactions/list',
  listCreditCardBills: '/credit-card-bills/list',
  getCreditCardBill: '/credit-card-bills/detail',
  listInvestments: '/investments/list',
  listInvestmentTransactions: '/investments/transactions/list',
  listLoans: '/loans/list',
  listCategories: '/categories/list',
};

function looksLikeJwt(value) {
  return typeof value === 'string' && value.startsWith('eyJ') && value.split('.').length === 3;
}

function resolveOpenFinanceTransport(env = process.env) {
  const explicit = String(env.MCP_OPENFINANCE_TRANSPORT || '').trim().toLowerCase();
  const jwt = String(env.MCP_OPENFINANCE_JWT || '').trim();
  const apiKey = String(env.MCP_OPENFINANCE_API_KEY || '').trim();
  const mcpUrl = env.MCP_OPENFINANCE_MCP_URL || DEFAULT_MCP_URL;
  const baseUrl = env.MCP_OPENFINANCE_BASE_URL || DEFAULT_BASE_URL;

  let mode = explicit;
  if (mode !== 'mcp' && mode !== 'rest') {
    mode = jwt || looksLikeJwt(apiKey) ? 'mcp' : 'rest';
  }

  const mcpToken = jwt || (looksLikeJwt(apiKey) ? apiKey : '');
  const ready = mode === 'mcp' ? Boolean(mcpToken) : Boolean(apiKey);

  return { mode, ready, mcpUrl, baseUrl, mcpToken, apiKey };
}

function createOpenFinanceRestClient({
  apiKey = process.env.MCP_OPENFINANCE_API_KEY,
  baseUrl = process.env.MCP_OPENFINANCE_BASE_URL || DEFAULT_BASE_URL,
  fetchImpl = globalThis.fetch,
} = {}) {
  if (!apiKey) throw new Error('MCP_OPENFINANCE_API_KEY must be defined');
  if (!fetchImpl) throw new Error('fetch implementation unavailable');

  async function post(endpoint, body = {}) {
    const response = await fetchImpl(`${baseUrl}${endpoint}`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${apiKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(body),
    });
    const payload = await response.json().catch(() => ({}));
    if (!response.ok || payload.error) {
      throw buildMcpError({ status: response.status, payload });
    }
    return payload.result;
  }

  return {
    transport: 'rest',
    baseUrl,
    listConnections: () => post(ENDPOINTS.listConnections),
    getItemStatus: (body = {}) => post(ENDPOINTS.getItemStatus, body),
    forceSync: ({ items }) => post(ENDPOINTS.forceSync, { items }),
    disconnectBank: ({ item }) => post(ENDPOINTS.disconnectBank, { item }),
    listAccounts: (body = {}) => post(ENDPOINTS.listAccounts, body),
    getAccountsDetail: ({ account_ids }) => post(ENDPOINTS.getAccountsDetail, { account_ids }),
    getAccountBalance: ({ account_ids }) => post(ENDPOINTS.getAccountBalance, { account_ids }),
    listTransactions: (body) => post(ENDPOINTS.listTransactions, body),
    listCreditCardBills: (body) => post(ENDPOINTS.listCreditCardBills, body),
    getCreditCardBill: ({ bill_ids }) => post(ENDPOINTS.getCreditCardBill, { bill_ids }),
    listInvestments: (body = {}) => post(ENDPOINTS.listInvestments, body),
    listInvestmentTransactions: (body) => post(ENDPOINTS.listInvestmentTransactions, body),
    listLoans: ({ items }) => post(ENDPOINTS.listLoans, { items }),
    listCategories: () => post(ENDPOINTS.listCategories),
  };
}

function createOpenFinanceMcpClient(options = {}) {
  const transport = options.transport || resolveOpenFinanceTransport().mode;

  if (transport === 'mcp') {
    return createOpenFinanceMcpStreamClient({
      mcpUrl: options.mcpUrl,
      token: options.token || options.jwt || options.apiKey,
      fetchImpl: options.fetchImpl,
    });
  }

  return createOpenFinanceRestClient({
    apiKey: options.apiKey,
    baseUrl: options.baseUrl,
    fetchImpl: options.fetchImpl,
  });
}

export {
  buildMcpError,
  createOpenFinanceMcpClient,
  createOpenFinanceRestClient,
  resolveOpenFinanceTransport,
  DEFAULT_BASE_URL,
};
