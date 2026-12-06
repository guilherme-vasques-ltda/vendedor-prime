const USER_AGENT = 'VendedorPrime/0.0.0 (Language=JavaScript; Platform=Node.js)';
const DEFAULT_MAX_RETRIES = 3;
const DEFAULT_RETRY_BASE_DELAY_MS = 1000;
const DEFAULT_ORDERS_PAGE_SIZE = 100;

function defaultSleep(ms) {
  return new Promise(resolve => setTimeout(resolve, ms));
}

function formatAmazonDate(date = new Date()) {
  return date.toISOString().replace(/[:-]|\.\d{3}/g, '');
}

function appendParam(searchParams, key, value) {
  if (value !== undefined && value !== null && value !== '') {
    searchParams.set(key, value);
  }
}

function retryDelayMs(response, attempt, retryBaseDelayMs) {
  const retryAfter = response.headers?.get?.('retry-after');
  const retryAfterSeconds = Number(retryAfter);
  if (Number.isFinite(retryAfterSeconds) && retryAfterSeconds > 0) {
    return retryAfterSeconds * 1000;
  }
  return retryBaseDelayMs * Math.max(1, attempt + 1);
}

function createAmazonSpClient({
  endpoint,
  marketplaceId,
  accessToken,
  fetchImpl = fetch,
  sleep = defaultSleep,
  maxRetries = DEFAULT_MAX_RETRIES,
  retryBaseDelayMs = DEFAULT_RETRY_BASE_DELAY_MS,
}) {
  if (!endpoint) throw new Error('Amazon SP-API endpoint ausente');
  if (!marketplaceId) throw new Error('Amazon marketplaceId ausente');
  if (!accessToken) throw new Error('Amazon access token ausente');

  async function request(path, searchParams = new URLSearchParams()) {
    const url = new URL(path, endpoint);
    for (const [key, value] of searchParams.entries()) {
      url.searchParams.append(key, value);
    }

    for (let attempt = 0; attempt <= maxRetries; attempt++) {
      const response = await fetchImpl(url.toString(), {
        method: 'GET',
        headers: {
          accept: 'application/json',
          'user-agent': USER_AGENT,
          'x-amz-access-token': accessToken,
          'x-amz-date': formatAmazonDate(),
        },
      });

      const data = await response.json().catch(() => ({}));
      if (response.ok) {
        return data;
      }

      const message = data?.errors?.[0]?.message || data?.message || `Amazon SP-API error ${response.status}`;
      const err = new Error(message);
      err.status = response.status;

      if (response.status === 429 && attempt < maxRetries) {
        await sleep(retryDelayMs(response, attempt, retryBaseDelayMs));
        continue;
      }

      throw err;
    }
  }

  async function listOrders({ createdAfter, createdBefore, nextToken, maxResultsPerPage = DEFAULT_ORDERS_PAGE_SIZE } = {}) {
    const searchParams = new URLSearchParams();
    appendParam(searchParams, 'MaxResultsPerPage', maxResultsPerPage);
    if (nextToken) {
      appendParam(searchParams, 'NextToken', nextToken);
    } else {
      appendParam(searchParams, 'MarketplaceIds', marketplaceId);
      appendParam(searchParams, 'CreatedAfter', createdAfter);
      appendParam(searchParams, 'CreatedBefore', createdBefore);
    }
    return request('/orders/v0/orders', searchParams);
  }

  async function listOrderItems({ amazonOrderId }) {
    if (!amazonOrderId) throw new Error('amazonOrderId obrigatório');
    return request(`/orders/v0/orders/${encodeURIComponent(amazonOrderId)}/orderItems`);
  }

  async function getOrder({ amazonOrderId }) {
    if (!amazonOrderId) throw new Error('amazonOrderId obrigatório');
    return request(`/orders/v0/orders/${encodeURIComponent(amazonOrderId)}`);
  }

  async function listFinancialTransactions({ postedAfter, postedBefore, orderId, nextToken } = {}) {
    const searchParams = new URLSearchParams();
    appendParam(searchParams, 'marketplaceId', marketplaceId);
    appendParam(searchParams, 'postedAfter', postedAfter);
    appendParam(searchParams, 'postedBefore', postedBefore);
    appendParam(searchParams, 'nextToken', nextToken);
    if (orderId) {
      appendParam(searchParams, 'relatedIdentifierName', 'ORDER_ID');
      appendParam(searchParams, 'relatedIdentifierValue', orderId);
    }
    return request('/finances/2024-06-19/transactions', searchParams);
  }

  return { getOrder, listOrders, listOrderItems, listFinancialTransactions };
}

export { createAmazonSpClient, formatAmazonDate };
