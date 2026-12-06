function buildMcpError({ status, payload }) {
  const message = payload?.error?.message || `Open Finance MCP error ${status}`;
  const error = new Error(message);
  error.status = status;
  error.code = payload?.error?.code || 'openfinance_error';
  error.details = payload?.error?.details;
  error.connectUrl = payload?.error?.connect_url;
  error.checkoutUrls = payload?.error?.checkout_urls;
  if (error.code === 'tool_failed' && /Pluggy:.*client_id.*client_secret/i.test(message)) {
    error.status = 424;
    error.code = 'pluggy_credentials_missing';
    error.publicMessage = 'Open Finance MCP sem credenciais Pluggy configuradas';
  }
  return error;
}

export { buildMcpError };
