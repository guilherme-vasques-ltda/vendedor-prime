import express from 'express';
import { authMiddleware } from '../utils/auth.js';
import { safeErr } from '../utils/errors.js';
import { readAmazonSpConfig, redactAmazonSpConfig } from '../services/cockpit-canais/amazonSpConfig.js';
import { AMAZON_SELLER_PROVIDER, defaultRepository } from '../services/cockpit-canais/cockpitRepository.js';
import { runAmazonHistoricalBackfill } from '../services/cockpit-canais/amazonHistoricalBackfill.js';
import { AMAZON_HISTORICAL_START } from '../services/cockpit-canais/backfillWindow.js';
import {
  syncAmazonSellerFinances,
  syncAmazonSellerOrders,
} from '../services/cockpit-canais/syncAmazonSeller.js';

const AMAZON_REQUIRED_ENV = [
  'AMAZON_SP_APP_ID',
  'AMAZON_SP_LWA_CLIENT_ID',
  'AMAZON_SP_LWA_CLIENT_SECRET',
  'AMAZON_SP_ENDPOINT',
  'AMAZON_SP_MARKETPLACE_ID',
  'AMAZON_SP_MARKETPLACE_COUNTRY',
];
const AMAZON_DATA_DELAY_MS = 2 * 60 * 1000;

function httpError(status, message) {
  const err = new Error(message);
  err.status = status;
  return err;
}

function buildConfigStatus(env = process.env) {
  const missing = AMAZON_REQUIRED_ENV.filter(key => !env[key]);
  const fallbackConfig = {
    appId: env.AMAZON_SP_APP_ID || null,
    clientId: env.AMAZON_SP_LWA_CLIENT_ID || null,
    clientSecret: env.AMAZON_SP_LWA_CLIENT_SECRET || null,
    endpoint: env.AMAZON_SP_ENDPOINT || null,
    marketplaceId: env.AMAZON_SP_MARKETPLACE_ID || null,
    marketplaceCountry: env.AMAZON_SP_MARKETPLACE_COUNTRY || null,
  };

  return {
    amazonSeller: {
      ready: missing.length === 0,
      missing,
      bootstrapRefreshTokenConfigured: Boolean(env.AMAZON_SP_BOOTSTRAP_REFRESH_TOKEN),
      config: missing.length === 0
        ? redactAmazonSpConfig(readAmazonSpConfig(env))
        : redactAmazonSpConfig(fallbackConfig),
    },
  };
}

function pickEmpresaId(source = {}) {
  return source.empresaId || source.empresa_id || null;
}

function buildFilters(query = {}) {
  return {
    provider: query.provider || undefined,
    integrationAccountId: query.integrationAccountId || query.integration_account_id || undefined,
    orderStatus: query.orderStatus || query.order_status || undefined,
    profitStatus: query.profitStatus || query.profit_status || undefined,
    dateFrom: query.dateFrom || query.date_from || undefined,
    dateTo: query.dateTo || query.date_to || undefined,
    sku: query.sku || undefined,
  };
}

function defaultDateBefore(days) {
  return new Date(Date.now() - days * 24 * 60 * 60 * 1000).toISOString();
}

function clampAmazonBeforeDate(value, now = new Date()) {
  if (!value) return value;
  const safeBefore = new Date(now.getTime() - AMAZON_DATA_DELAY_MS);
  const requested = new Date(value);
  if (Number.isNaN(requested.getTime())) return value;
  return requested > safeBefore ? safeBefore.toISOString() : value;
}

function normalizeAmazonSellerSyncWindow(input = {}, now = new Date()) {
  return {
    ...input,
    createdBefore: clampAmazonBeforeDate(input.createdBefore, now),
    postedBefore: clampAmazonBeforeDate(input.postedBefore, now),
  };
}

function buildHistoricalBackfillStatus(run) {
  if (!run) {
    return {
      status: 'not_started',
      phase: 'orders',
      windowStart: AMAZON_HISTORICAL_START,
      windowEnd: null,
      completedWindows: 0,
      errorMessage: null,
    };
  }

  const cursor = run.cursor_after || run.cursorAfter || {};
  return {
    status: run.status,
    phase: cursor.phase || 'orders',
    windowStart: cursor.windowStart || AMAZON_HISTORICAL_START,
    windowEnd: cursor.windowEnd || null,
    completedWindows: Number(cursor.completedWindows || 0),
    errorMessage: run.error_message || run.errorMessage || null,
  };
}

function sendError(res, err) {
  const status = err.status || 500;
  res.status(status).json({
    error: status >= 500 ? safeErr(err) : err.message,
  });
}

async function requireEmpresaAccess(req, repository) {
  const empresaId = pickEmpresaId(req.query) || pickEmpresaId(req.body);
  if (!empresaId) throw httpError(400, 'empresaId obrigatório');
  await repository.assertEmpresaAccess(req.user.email, empresaId);
  return empresaId;
}

function createCockpitCanaisRouter({
  repository = defaultRepository,
  syncOrders = syncAmazonSellerOrders,
  syncFinances = syncAmazonSellerFinances,
  historicalBackfill = runAmazonHistoricalBackfill,
  env = process.env,
} = {}) {
  const router = express.Router();

  router.use(authMiddleware);

  router.get('/config/status', (req, res) => {
    res.json(buildConfigStatus(env));
  });

  router.post('/integrations/amazon-seller/bootstrap', async (req, res) => {
    try {
      const empresaId = await requireEmpresaAccess(req, repository);
      const account = await repository.bootstrapAmazonSellerAccount({
        empresaId,
        displayName: req.body.displayName || req.body.display_name || 'Amazon Seller',
        refreshToken: req.body.refreshToken || req.body.refresh_token || undefined,
      });
      res.status(201).json({ account });
    } catch (err) {
      sendError(res, err);
    }
  });

  router.get('/integrations', async (req, res) => {
    try {
      const empresaId = await requireEmpresaAccess(req, repository);
      const accounts = await repository.listIntegrationAccounts({ empresaId });
      res.json({ accounts });
    } catch (err) {
      sendError(res, err);
    }
  });

  router.get('/integrations/:integrationAccountId/historical-backfill', async (req, res) => {
    try {
      const empresaId = await requireEmpresaAccess(req, repository);
      const run = await repository.getLatestHistoricalBackfillRun({
        empresaId,
        integrationAccountId: req.params.integrationAccountId,
        provider: AMAZON_SELLER_PROVIDER,
      });
      res.json({ backfill: buildHistoricalBackfillStatus(run) });
    } catch (err) {
      sendError(res, err);
    }
  });

  router.post('/integrations/:integrationAccountId/historical-backfill', async (req, res) => {
    try {
      const empresaId = await requireEmpresaAccess(req, repository);
      const result = await historicalBackfill({
        empresaId,
        integrationAccountId: req.params.integrationAccountId,
        env,
        repository,
      });
      res.json(result);
    } catch (err) {
      sendError(res, err);
    }
  });

  router.post('/sync/amazon-seller', async (req, res) => {
    try {
      const empresaId = await requireEmpresaAccess(req, repository);
      const integrationAccountId = req.body.integrationAccountId || req.body.integration_account_id;
      if (!integrationAccountId) throw httpError(400, 'integrationAccountId obrigatório');

      const syncType = req.body.syncType || req.body.sync_type || req.body.type || 'orders';
      const runner = syncType === 'finances' || syncType === 'financial_events' ? syncFinances : syncOrders;
      const window = normalizeAmazonSellerSyncWindow({
        createdAfter: req.body.createdAfter || req.body.created_after || defaultDateBefore(7),
        createdBefore: req.body.createdBefore || req.body.created_before || undefined,
        postedAfter: req.body.postedAfter || req.body.posted_after || req.body.createdAfter || req.body.created_after || defaultDateBefore(7),
        postedBefore: req.body.postedBefore || req.body.posted_before || req.body.createdBefore || req.body.created_before || undefined,
      });
      const result = await runner({
        empresaId,
        integrationAccountId,
        createdAfter: window.createdAfter,
        createdBefore: window.createdBefore,
        postedAfter: window.postedAfter,
        postedBefore: window.postedBefore,
        orderId: req.body.orderId || req.body.order_id || undefined,
        env,
        repository,
      });
      res.json(result);
    } catch (err) {
      sendError(res, err);
    }
  });

  router.get('/dashboard', async (req, res) => {
    try {
      const empresaId = await requireEmpresaAccess(req, repository);
      const dashboard = await repository.getDashboard({
        empresaId,
        filters: buildFilters(req.query),
      });
      res.json({ dashboard });
    } catch (err) {
      sendError(res, err);
    }
  });

  router.get('/orders', async (req, res) => {
    try {
      const empresaId = await requireEmpresaAccess(req, repository);
      const limit = req.query.limit || 50;
      const offset = req.query.offset || 0;
      const rows = await repository.listOrders({
        empresaId,
        filters: buildFilters(req.query),
        limit,
        offset,
      });
      res.json({ rows, limit: Number(limit), offset: Number(offset) });
    } catch (err) {
      sendError(res, err);
    }
  });

  router.get('/orders/:id', async (req, res) => {
    try {
      const empresaId = await requireEmpresaAccess(req, repository);
      const order = await repository.getOrderDetail({ empresaId, orderId: req.params.id });
      res.json({ order });
    } catch (err) {
      sendError(res, err);
    }
  });

  return router;
}

const cockpitCanaisRouter = createCockpitCanaisRouter();

export { buildConfigStatus, buildHistoricalBackfillStatus, createCockpitCanaisRouter, normalizeAmazonSellerSyncWindow };
export default cockpitCanaisRouter;
