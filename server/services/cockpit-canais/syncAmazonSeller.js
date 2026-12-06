import { readAmazonSpConfig } from './amazonSpConfig.js';
import { exchangeRefreshTokenForAccessToken as defaultExchangeRefreshTokenForAccessToken } from './amazonLwaClient.js';
import { createAmazonSpClient as defaultCreateAmazonSpClient } from './amazonSpClient.js';
import {
  AMAZON_SELLER_PROVIDER,
  defaultRepository,
} from './cockpitRepository.js';
import {
  normalizeAmazonOrder,
  normalizeAmazonOrderItem,
} from './amazonOrdersNormalizer.js';
import {
  extractAmazonFinancialBreakdownEvents,
  isAmazonOrderId,
  normalizeAmazonFinancialTransaction,
} from './amazonFinancesNormalizer.js';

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

function isQuotaError(err) {
  return err?.status === 429 || /quota|rate limit/i.test(err?.message || '');
}

function quotaWarning() {
  return 'Amazon limitou a quota desta sincronização. Os dados já lidos foram salvos; aguarde alguns minutos e sincronize novamente para continuar.';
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

async function syncAmazonSellerOrders({
  empresaId,
  integrationAccountId,
  createdAfter,
  createdBefore,
  env = process.env,
  repository = defaultRepository,
  exchangeRefreshTokenForAccessToken = defaultExchangeRefreshTokenForAccessToken,
  createAmazonSpClient = defaultCreateAmazonSpClient,
} = {}) {
  const syncRun = await repository.createSyncRun({
    empresaId,
    integrationAccountId,
    provider: AMAZON_SELLER_PROVIDER,
    syncType: 'orders',
    cursorBefore: { createdAfter, createdBefore },
  });

  let recordsRead = 0;
  let recordsWritten = 0;

  try {
    const client = await createAuthorizedClient({
      empresaId,
      integrationAccountId,
      env,
      repository,
      exchangeRefreshTokenForAccessToken,
      createAmazonSpClient,
    });

    const response = await client.listOrders({ createdAfter, createdBefore });
    const orders = readOrdersPayload(response);
    recordsRead = orders.length;

    for (const rawOrder of orders) {
      const externalOrderId = rawOrder.AmazonOrderId;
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
      recordsWritten++;

      const itemsResponse = await client.listOrderItems({ amazonOrderId: externalOrderId });
      const items = readOrderItemsPayload(itemsResponse).map(normalizeAmazonOrderItem);
      await repository.replaceMarketplaceOrderItems({
        empresaId,
        marketplaceOrderId: order.id,
        items,
      });
      recordsWritten += items.length;
    }

    await repository.finishSyncRun({
      syncRunId: syncRun.id,
      status: 'success',
      cursorAfter: { createdAfter, createdBefore },
      recordsRead,
      recordsWritten,
    });

    return { syncRunId: syncRun.id, recordsRead, recordsWritten };
  } catch (err) {
    if (isQuotaError(err)) {
      const warning = quotaWarning();
      await repository.finishSyncRun({
        syncRunId: syncRun.id,
        status: 'partial',
        cursorAfter: { createdAfter, createdBefore },
        recordsRead,
        recordsWritten,
        errorMessage: err.message,
      });
      return {
        syncRunId: syncRun.id,
        status: 'partial',
        recordsRead,
        recordsWritten,
        warning,
      };
    }
    await repository.finishSyncRun({
      syncRunId: syncRun.id,
      status: 'failed',
      cursorAfter: { createdAfter, createdBefore },
      recordsRead,
      recordsWritten,
      errorMessage: err.message,
    });
    throw err;
  }
}

async function syncAmazonSellerFinances({
  empresaId,
  integrationAccountId,
  postedAfter,
  postedBefore,
  orderId,
  env = process.env,
  repository = defaultRepository,
  exchangeRefreshTokenForAccessToken = defaultExchangeRefreshTokenForAccessToken,
  createAmazonSpClient = defaultCreateAmazonSpClient,
} = {}) {
  const syncRun = await repository.createSyncRun({
    empresaId,
    integrationAccountId,
    provider: AMAZON_SELLER_PROVIDER,
    syncType: 'finances',
    cursorBefore: { postedAfter, postedBefore, orderId },
  });

  let recordsRead = 0;
  let recordsWritten = 0;

  try {
    const client = await createAuthorizedClient({
      empresaId,
      integrationAccountId,
      env,
      repository,
      exchangeRefreshTokenForAccessToken,
      createAmazonSpClient,
    });

    const response = await client.listFinancialTransactions({ postedAfter, postedBefore, orderId });
    const transactions = readTransactionsPayload(response);
    recordsRead = transactions.length;
    const affectedOrderIds = new Set();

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
        recordsWritten++;
      }
    }

    for (const externalOrderId of affectedOrderIds) {
      const applied = await repository.applyFinancialEventsToOrder({
        empresaId,
        integrationAccountId,
        provider: AMAZON_SELLER_PROVIDER,
        externalOrderId,
      });
      if (!applied && client.getOrder && isAmazonOrderId(externalOrderId)) {
        const orderResponse = await client.getOrder({ amazonOrderId: externalOrderId });
        const rawOrder = readOrderPayload(orderResponse);
        const normalizedOrder = normalizeAmazonOrder(rawOrder || {});
        if (!normalizedOrder.externalOrderId) {
          continue;
        }
        await repository.upsertRawEvent({
          empresaId,
          integrationAccountId,
          provider: AMAZON_SELLER_PROVIDER,
          externalId: normalizedOrder.externalOrderId,
          eventType: 'amazon_order',
          payload: rawOrder,
          occurredAt: rawOrder.LastUpdateDate || rawOrder.PurchaseDate || null,
        });
        const order = await repository.upsertMarketplaceOrder({
          empresaId,
          integrationAccountId,
          provider: AMAZON_SELLER_PROVIDER,
          order: normalizedOrder,
        });
        recordsWritten++;

        const itemsResponse = await client.listOrderItems({ amazonOrderId: externalOrderId });
        const items = readOrderItemsPayload(itemsResponse).map(normalizeAmazonOrderItem);
        await repository.replaceMarketplaceOrderItems({
          empresaId,
          marketplaceOrderId: order.id,
          items,
        });
        recordsWritten += items.length;

        await repository.applyFinancialEventsToOrder({
          empresaId,
          integrationAccountId,
          provider: AMAZON_SELLER_PROVIDER,
          externalOrderId,
        });
      }
    }

    await repository.finishSyncRun({
      syncRunId: syncRun.id,
      status: 'success',
      cursorAfter: { postedAfter, postedBefore, orderId },
      recordsRead,
      recordsWritten,
    });

    return { syncRunId: syncRun.id, recordsRead, recordsWritten };
  } catch (err) {
    if (isQuotaError(err)) {
      const warning = quotaWarning();
      await repository.finishSyncRun({
        syncRunId: syncRun.id,
        status: 'partial',
        cursorAfter: { postedAfter, postedBefore, orderId },
        recordsRead,
        recordsWritten,
        errorMessage: err.message,
      });
      return {
        syncRunId: syncRun.id,
        status: 'partial',
        recordsRead,
        recordsWritten,
        warning,
      };
    }
    await repository.finishSyncRun({
      syncRunId: syncRun.id,
      status: 'failed',
      cursorAfter: { postedAfter, postedBefore, orderId },
      recordsRead,
      recordsWritten,
      errorMessage: err.message,
    });
    throw err;
  }
}

export { syncAmazonSellerFinances, syncAmazonSellerOrders };
