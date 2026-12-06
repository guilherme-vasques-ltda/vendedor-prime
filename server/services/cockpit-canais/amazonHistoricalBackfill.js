import { readAmazonSpConfig } from './amazonSpConfig.js';
import { exchangeRefreshTokenForAccessToken as defaultExchangeRefreshTokenForAccessToken } from './amazonLwaClient.js';
import { createAmazonSpClient as defaultCreateAmazonSpClient } from './amazonSpClient.js';
import {
  extractAmazonFinancialBreakdownEvents,
  isAmazonOrderId,
  normalizeAmazonFinancialTransaction,
} from './amazonFinancesNormalizer.js';
import {
  normalizeAmazonOrder,
  normalizeAmazonOrderItem,
} from './amazonOrdersNormalizer.js';
import {
  AMAZON_SELLER_PROVIDER,
  defaultRepository,
} from './cockpitRepository.js';
import {
  advanceBackfillCursor,
  buildBackfillCursorFrom,
  normalizeBackfillCursor,
} from './backfillWindow.js';

function readOrdersPayload(response) {
  return response?.payload?.Orders || response?.Orders || [];
}

function readOrderItemsPayload(response) {
  return response?.payload?.OrderItems || response?.OrderItems || [];
}

function readOrderPayload(response) {
  return response?.payload?.Order || response?.payload?.order || response?.payload || response;
}

function readTransactionsPayload(response) {
  return response?.transactions || response?.payload?.transactions || response?.payload?.Transactions || response?.Transactions || [];
}

function readOrdersNextToken(response) {
  return response?.payload?.NextToken || response?.NextToken || null;
}

function readFinancesNextToken(response) {
  return response?.nextToken || response?.payload?.nextToken || response?.payload?.NextToken || response?.NextToken || null;
}

function isQuotaError(err) {
  return err?.status === 429 || /quota|rate limit/i.test(err?.message || '');
}

function quotaWarning() {
  return 'Amazon limitou a quota da importacao historica. Os dados ja lidos foram salvos; continue a importacao em alguns minutos.';
}

async function createAuthorizedClient({
  empresaId,
  integrationAccountId,
  env,
  repository,
  exchangeRefreshTokenForAccessToken,
  createAmazonSpClient,
}) {
  const config = readAmazonSpConfig(env);
  const credential = await repository.getDecryptedCredentialPayload({ empresaId, integrationAccountId });
  const token = await exchangeRefreshTokenForAccessToken({
    clientId: config.clientId,
    clientSecret: config.clientSecret,
    refreshToken: credential.refreshToken,
  });

  return createAmazonSpClient({
    endpoint: config.endpoint,
    marketplaceId: config.marketplaceId,
    accessToken: token.accessToken,
  });
}

async function persistOrder({ empresaId, integrationAccountId, client, repository, rawOrder }) {
  const externalOrderId = rawOrder?.AmazonOrderId;
  if (!externalOrderId) return 0;

  await repository.upsertRawEvent({
    empresaId,
    integrationAccountId,
    provider: AMAZON_SELLER_PROVIDER,
    externalId: externalOrderId,
    eventType: 'amazon_order',
    payload: rawOrder,
    occurredAt: rawOrder.LastUpdateDate || rawOrder.PurchaseDate || null,
  });

  const order = await repository.upsertMarketplaceOrder({
    empresaId,
    integrationAccountId,
    provider: AMAZON_SELLER_PROVIDER,
    order: normalizeAmazonOrder(rawOrder),
  });

  const itemsResponse = await client.listOrderItems({ amazonOrderId: externalOrderId });
  const items = readOrderItemsPayload(itemsResponse).map(normalizeAmazonOrderItem);
  await repository.replaceMarketplaceOrderItems({
    empresaId,
    marketplaceOrderId: order.id,
    items,
  });

  return 1 + items.length;
}

async function hydrateMissingOrder({ empresaId, integrationAccountId, externalOrderId, client, repository }) {
  if (!client.getOrder || !isAmazonOrderId(externalOrderId)) return 0;
  const orderResponse = await client.getOrder({ amazonOrderId: externalOrderId });
  const rawOrder = readOrderPayload(orderResponse);
  const normalizedOrder = normalizeAmazonOrder(rawOrder || {});
  if (!normalizedOrder.externalOrderId) return 0;
  return persistOrder({ empresaId, integrationAccountId, client, repository, rawOrder });
}

async function runOrdersWindow({ empresaId, integrationAccountId, cursor, client, repository }) {
  const response = await client.listOrders({
    createdAfter: cursor.windowStart,
    createdBefore: cursor.windowEnd,
    nextToken: cursor.nextToken,
  });
  const orders = readOrdersPayload(response);
  let recordsWritten = 0;

  for (const rawOrder of orders) {
    recordsWritten += await persistOrder({ empresaId, integrationAccountId, client, repository, rawOrder });
  }

  return {
    cursor: advanceBackfillCursor({ cursor, nextToken: readOrdersNextToken(response) }),
    recordsRead: orders.length,
    recordsWritten,
  };
}

async function runFinancesWindow({ empresaId, integrationAccountId, cursor, client, repository }) {
  const response = await client.listFinancialTransactions({
    postedAfter: cursor.windowStart,
    postedBefore: cursor.windowEnd,
    nextToken: cursor.nextToken,
  });
  const transactions = readTransactionsPayload(response);
  const affectedOrderIds = new Set();
  let recordsWritten = 0;

  for (const transaction of transactions) {
    const externalId = transaction.transactionId || transaction.TransactionId;
    await repository.upsertRawEvent({
      empresaId,
      integrationAccountId,
      provider: AMAZON_SELLER_PROVIDER,
      externalId,
      eventType: 'amazon_financial_transaction',
      payload: transaction,
      occurredAt: transaction.postedDate || transaction.PostedDate || null,
    });

    const events = [
      normalizeAmazonFinancialTransaction(transaction),
      ...extractAmazonFinancialBreakdownEvents(transaction),
    ];
    for (const event of events) {
      if (event.externalOrderId) affectedOrderIds.add(event.externalOrderId);
      await repository.upsertFinancialEvent({
        empresaId,
        integrationAccountId,
        provider: AMAZON_SELLER_PROVIDER,
        event,
      });
      recordsWritten += 1;
    }
  }

  for (const externalOrderId of affectedOrderIds) {
    const applied = await repository.applyFinancialEventsToOrder({
      empresaId,
      integrationAccountId,
      provider: AMAZON_SELLER_PROVIDER,
      externalOrderId,
    });
    if (!applied) {
      recordsWritten += await hydrateMissingOrder({ empresaId, integrationAccountId, externalOrderId, client, repository });
      await repository.applyFinancialEventsToOrder({
        empresaId,
        integrationAccountId,
        provider: AMAZON_SELLER_PROVIDER,
        externalOrderId,
      });
    }
  }

  return {
    cursor: advanceBackfillCursor({ cursor, nextToken: readFinancesNextToken(response) }),
    recordsRead: transactions.length,
    recordsWritten,
  };
}

async function runAmazonHistoricalBackfill({
  empresaId,
  integrationAccountId,
  env = process.env,
  repository = defaultRepository,
  exchangeRefreshTokenForAccessToken = defaultExchangeRefreshTokenForAccessToken,
  createAmazonSpClient = defaultCreateAmazonSpClient,
  now = new Date(),
} = {}) {
  const runningRun = repository.getRunningHistoricalBackfillRun
    ? await repository.getRunningHistoricalBackfillRun({
      empresaId,
      integrationAccountId,
      provider: AMAZON_SELLER_PROVIDER,
    })
    : null;
  if (runningRun) {
    return {
      syncRunId: runningRun.id,
      status: 'running',
      phase: (runningRun.cursor_after || runningRun.cursor_before || {}).phase || 'orders',
      recordsRead: 0,
      recordsWritten: 0,
      cursor: runningRun.cursor_after || runningRun.cursor_before || null,
    };
  }

  const latestRun = await repository.getLatestHistoricalBackfillRun({
    empresaId,
    integrationAccountId,
    provider: AMAZON_SELLER_PROVIDER,
  });
  const latestCursor = latestRun?.cursor_after || latestRun?.cursor_before;
  const cursorBefore = latestCursor?.phase === 'done'
    ? buildBackfillCursorFrom({ start: latestCursor.finalEnd || latestCursor.windowEnd, now })
    : normalizeBackfillCursor({ cursor: latestCursor, now });
  const syncRun = await repository.createSyncRun({
    empresaId,
    integrationAccountId,
    provider: AMAZON_SELLER_PROVIDER,
    syncType: 'historical_backfill',
    cursorBefore,
  });

  let recordsRead = 0;
  let recordsWritten = 0;
  let cursorAfter = cursorBefore;

  try {
    if (cursorBefore.phase === 'done') {
      await repository.finishSyncRun({ syncRunId: syncRun.id, status: 'success', cursorAfter, recordsRead, recordsWritten });
      return { syncRunId: syncRun.id, status: 'success', phase: 'done', recordsRead, recordsWritten, cursor: cursorAfter };
    }

    const client = await createAuthorizedClient({
      empresaId,
      integrationAccountId,
      env,
      repository,
      exchangeRefreshTokenForAccessToken,
      createAmazonSpClient,
    });

    const result = cursorBefore.phase === 'finances'
      ? await runFinancesWindow({ empresaId, integrationAccountId, cursor: cursorBefore, client, repository })
      : await runOrdersWindow({ empresaId, integrationAccountId, cursor: cursorBefore, client, repository });
    recordsRead = result.recordsRead;
    recordsWritten = result.recordsWritten;
    cursorAfter = result.cursor;

    if (cursorAfter.phase === 'done') {
      await repository.updateIntegrationAccountLastSyncAt({ empresaId, integrationAccountId });
      await repository.finishSyncRun({ syncRunId: syncRun.id, status: 'success', cursorAfter, recordsRead, recordsWritten });
      return { syncRunId: syncRun.id, status: 'success', phase: 'done', recordsRead, recordsWritten, cursor: cursorAfter };
    }

    await repository.finishSyncRun({ syncRunId: syncRun.id, status: 'partial', cursorAfter, recordsRead, recordsWritten });
    return { syncRunId: syncRun.id, status: 'partial', phase: cursorAfter.phase, recordsRead, recordsWritten, cursor: cursorAfter };
  } catch (err) {
    if (isQuotaError(err)) {
      await repository.finishSyncRun({
        syncRunId: syncRun.id,
        status: 'partial',
        cursorAfter,
        recordsRead,
        recordsWritten,
        errorMessage: err.message,
      });
      return {
        syncRunId: syncRun.id,
        status: 'partial',
        phase: cursorAfter.phase,
        recordsRead,
        recordsWritten,
        cursor: cursorAfter,
        warning: quotaWarning(),
      };
    }
    await repository.finishSyncRun({
      syncRunId: syncRun.id,
      status: 'failed',
      cursorAfter,
      recordsRead,
      recordsWritten,
      errorMessage: err.message,
    });
    throw err;
  }
}

export { runAmazonHistoricalBackfill };
