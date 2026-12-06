import crypto from 'crypto';
import { v4 as uuidv4 } from 'uuid';
import { pool as defaultPool } from '../../utils/db.js';
import { readAmazonSpConfig } from './amazonSpConfig.js';
import { decryptCredentialPayload, encryptCredentialPayload } from './credentialVault.js';
import { aggregateOrderFinancialEvents } from './financialEventAggregator.js';
import { calculateMarketplaceOrderProfit } from './profitCalculator.js';

const AMAZON_SELLER_PROVIDER = 'amazon_seller';
const AMAZON_LWA_REFRESH_TOKEN = 'lwa_refresh_token';

function httpError(status, message) {
  const err = new Error(message);
  err.status = status;
  return err;
}

function hashPayload(payload) {
  return crypto.createHash('sha256').update(JSON.stringify(payload)).digest('hex');
}

function toNumber(value) {
  const n = Number(value || 0);
  return Number.isFinite(n) ? n : 0;
}

function createCockpitRepository({
  pool = defaultPool,
  uuid = uuidv4,
  env = process.env,
  vaultSecret,
} = {}) {
  async function assertEmpresaAccess(userEmail, empresaId) {
    if (!empresaId) throw httpError(400, 'empresaId obrigatório');
    const { rows } = await pool.query(
      'SELECT 1 FROM user_empresas WHERE user_email = $1 AND empresa_id = $2 LIMIT 1',
      [userEmail, empresaId]
    );
    if (rows.length === 0) throw httpError(403, 'Acesso negado');
  }

  async function bootstrapAmazonSellerAccount({ empresaId, displayName = 'Amazon Seller', refreshToken }) {
    const config = readAmazonSpConfig(env);
    const token = refreshToken || env.AMAZON_SP_BOOTSTRAP_REFRESH_TOKEN;
    if (!token) throw httpError(400, 'Refresh token Amazon ausente');

    const accountId = uuid();
    const externalAccountId = config.appId;
    const accountRes = await pool.query(
      `INSERT INTO integration_accounts
        (id, empresa_id, provider, display_name, external_account_id, marketplace_id, country_code, status)
       VALUES ($1, $2, $3, $4, $5, $6, $7, 'active')
       ON CONFLICT (empresa_id, provider, external_account_id, marketplace_id)
       DO UPDATE SET display_name = EXCLUDED.display_name, country_code = EXCLUDED.country_code, status = 'active', updated_at = NOW()
       RETURNING *`,
      [
        accountId,
        empresaId,
        AMAZON_SELLER_PROVIDER,
        displayName,
        externalAccountId,
        config.marketplaceId,
        config.marketplaceCountry,
      ]
    );
    const account = accountRes.rows[0] || { id: accountId, empresa_id: empresaId, provider: AMAZON_SELLER_PROVIDER };

    const encryptedPayload = encryptCredentialPayload({
      refreshToken: token,
      appId: config.appId,
      clientId: config.clientId,
      marketplaceId: config.marketplaceId,
      marketplaceCountry: config.marketplaceCountry,
    }, vaultSecret);

    await pool.query(
      `INSERT INTO integration_credentials
        (id, empresa_id, integration_account_id, credential_type, encrypted_payload)
       VALUES ($1, $2, $3, $4, $5)
       ON CONFLICT (integration_account_id, credential_type)
       DO UPDATE SET encrypted_payload = EXCLUDED.encrypted_payload, updated_at = NOW()
       RETURNING id`,
      [uuid(), empresaId, account.id, AMAZON_LWA_REFRESH_TOKEN, encryptedPayload]
    );

    return { ...account, has_refresh_token: true };
  }

  async function listIntegrationAccounts({ empresaId }) {
    const { rows } = await pool.query(
      `SELECT id, empresa_id, provider, display_name, external_account_id, marketplace_id, country_code, status, last_sync_at, created_at, updated_at
       FROM integration_accounts
       WHERE empresa_id = $1
       ORDER BY created_at DESC`,
      [empresaId]
    );
    return rows;
  }

  async function getDecryptedCredentialPayload({ empresaId, integrationAccountId, credentialType = AMAZON_LWA_REFRESH_TOKEN }) {
    const { rows } = await pool.query(
      `SELECT encrypted_payload
       FROM integration_credentials
       WHERE empresa_id = $1 AND integration_account_id = $2 AND credential_type = $3
       LIMIT 1`,
      [empresaId, integrationAccountId, credentialType]
    );
    if (rows.length === 0) throw httpError(404, 'Credencial da integração não encontrada');
    return decryptCredentialPayload(rows[0].encrypted_payload, vaultSecret);
  }

  async function createSyncRun({ empresaId, integrationAccountId, provider, syncType, cursorBefore = null }) {
    const id = uuid();
    const { rows } = await pool.query(
      `INSERT INTO integration_sync_runs
        (id, empresa_id, integration_account_id, provider, sync_type, status, cursor_before)
       VALUES ($1, $2, $3, $4, $5, 'running', $6)
       RETURNING *`,
      [id, empresaId, integrationAccountId, provider, syncType, cursorBefore]
    );
    return rows[0] || { id };
  }

  async function finishSyncRun({ syncRunId, status, cursorAfter = null, recordsRead = 0, recordsWritten = 0, errorMessage = null }) {
    const { rows } = await pool.query(
      `UPDATE integration_sync_runs
       SET status = $2, finished_at = NOW(), cursor_after = $3, records_read = $4, records_written = $5, error_message = $6
       WHERE id = $1
       RETURNING *`,
      [syncRunId, status, cursorAfter, recordsRead, recordsWritten, errorMessage]
    );
    return rows[0] || { id: syncRunId, status };
  }

  async function getLatestHistoricalBackfillRun({ empresaId, integrationAccountId, provider }) {
    const { rows } = await pool.query(
      `SELECT *
       FROM integration_sync_runs
       WHERE empresa_id = $1
         AND integration_account_id = $2
         AND provider = $3
         AND sync_type = 'historical_backfill'
       ORDER BY started_at DESC
       LIMIT 1`,
      [empresaId, integrationAccountId, provider]
    );
    return rows[0] || null;
  }

  async function getRunningHistoricalBackfillRun({ empresaId, integrationAccountId, provider }) {
    const { rows } = await pool.query(
      `SELECT *
       FROM integration_sync_runs
       WHERE empresa_id = $1
         AND integration_account_id = $2
         AND provider = $3
         AND sync_type = 'historical_backfill'
         AND status = 'running'
         AND started_at > NOW() - INTERVAL '30 minutes'
       ORDER BY started_at DESC
       LIMIT 1`,
      [empresaId, integrationAccountId, provider]
    );
    return rows[0] || null;
  }

  async function listHistoricalBackfillAccounts({ provider }) {
    const { rows } = await pool.query(
      `SELECT id, empresa_id, provider, display_name, marketplace_id, country_code, status, last_sync_at, created_at, updated_at
       FROM integration_accounts
       WHERE provider = $1 AND status = 'active'
       ORDER BY created_at ASC`,
      [provider]
    );
    return rows;
  }

  async function updateIntegrationAccountLastSyncAt({ empresaId, integrationAccountId }) {
    const { rows } = await pool.query(
      `UPDATE integration_accounts
       SET last_sync_at = NOW(), updated_at = NOW()
       WHERE empresa_id = $1 AND id = $2
       RETURNING *`,
      [empresaId, integrationAccountId]
    );
    return rows[0] || null;
  }

  async function upsertRawEvent({ empresaId, integrationAccountId, provider, externalId, eventType, payload, occurredAt = null }) {
    const id = uuid();
    const payloadHash = hashPayload(payload);
    const { rows } = await pool.query(
      `INSERT INTO marketplace_raw_events
        (id, empresa_id, integration_account_id, provider, external_id, event_type, payload, payload_hash, occurred_at)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)
       ON CONFLICT (integration_account_id, provider, event_type, external_id, payload_hash)
       DO UPDATE SET ingested_at = NOW()
       RETURNING *`,
      [id, empresaId, integrationAccountId, provider, externalId, eventType, payload, payloadHash, occurredAt]
    );
    return rows[0] || { id };
  }

  async function upsertMarketplaceOrder({ empresaId, integrationAccountId, provider, order }) {
    const id = uuid();
    const profit = calculateMarketplaceOrderProfit(order);
    const values = [
      id,
      empresaId,
      integrationAccountId,
      provider,
      order.externalOrderId,
      order.orderNumber || order.externalOrderId,
      order.orderStatus || null,
      order.purchaseDate || null,
      order.lastUpdatedAt || null,
      order.currency || 'BRL',
      toNumber(order.grossAmount),
      toNumber(order.discountAmount),
      toNumber(order.shippingChargedAmount),
      toNumber(order.shippingPaidAmount),
      toNumber(order.refundAmount),
      toNumber(order.marketplaceFeeAmount),
      toNumber(order.paymentFeeAmount),
      toNumber(order.fulfillmentFeeAmount),
      toNumber(order.adsAttributedAmount),
      toNumber(order.taxAmount),
      toNumber(order.cogsAmount),
      toNumber(order.otherAdjustmentsAmount),
      profit.netRevenueAmount,
      profit.profitAmount,
      profit.marginPercent,
      profit.profitStatus,
      order.rawStatus || order.orderStatus || null,
    ];

    const { rows } = await pool.query(
      `INSERT INTO marketplace_orders
        (id, empresa_id, integration_account_id, provider, external_order_id, order_number, order_status, purchase_date, last_updated_at, currency,
         gross_amount, discount_amount, shipping_charged_amount, shipping_paid_amount, refund_amount, marketplace_fee_amount, payment_fee_amount,
         fulfillment_fee_amount, ads_attributed_amount, tax_amount, cogs_amount, other_adjustments_amount, net_revenue_amount, profit_amount,
         margin_percent, profit_status, raw_status)
       VALUES (${values.map((_, index) => `$${index + 1}`).join(', ')})
       ON CONFLICT (integration_account_id, provider, external_order_id)
       DO UPDATE SET
         order_number = EXCLUDED.order_number,
         order_status = EXCLUDED.order_status,
         purchase_date = EXCLUDED.purchase_date,
         last_updated_at = EXCLUDED.last_updated_at,
         currency = EXCLUDED.currency,
         gross_amount = EXCLUDED.gross_amount,
         discount_amount = EXCLUDED.discount_amount,
         shipping_charged_amount = EXCLUDED.shipping_charged_amount,
         shipping_paid_amount = EXCLUDED.shipping_paid_amount,
         refund_amount = EXCLUDED.refund_amount,
         marketplace_fee_amount = EXCLUDED.marketplace_fee_amount,
         payment_fee_amount = EXCLUDED.payment_fee_amount,
         fulfillment_fee_amount = EXCLUDED.fulfillment_fee_amount,
         ads_attributed_amount = EXCLUDED.ads_attributed_amount,
         tax_amount = EXCLUDED.tax_amount,
         cogs_amount = EXCLUDED.cogs_amount,
         other_adjustments_amount = EXCLUDED.other_adjustments_amount,
         net_revenue_amount = EXCLUDED.net_revenue_amount,
         profit_amount = EXCLUDED.profit_amount,
         margin_percent = EXCLUDED.margin_percent,
         profit_status = EXCLUDED.profit_status,
         raw_status = EXCLUDED.raw_status,
         updated_at = NOW()
       RETURNING *`,
      values
    );
    return rows[0] || { id };
  }

  async function replaceMarketplaceOrderItems({ empresaId, marketplaceOrderId, items }) {
    await pool.query('DELETE FROM marketplace_order_items WHERE empresa_id = $1 AND marketplace_order_id = $2', [empresaId, marketplaceOrderId]);
    const created = [];
    for (const item of items) {
      const profit = calculateMarketplaceOrderProfit({
        grossAmount: item.grossAmount,
        discountAmount: item.discountAmount,
        marketplaceFeeAmount: item.feeAmount,
        cogsAmount: item.cogsAmount,
        taxAmount: item.taxAmount,
      });
      const { rows } = await pool.query(
        `INSERT INTO marketplace_order_items
          (id, empresa_id, marketplace_order_id, external_item_id, channel_sku, internal_sku, asin, product_name, quantity, unit_price,
           gross_amount, discount_amount, tax_amount, fee_amount, cogs_amount, profit_amount, margin_percent)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16, $17)
         RETURNING *`,
        [
          uuid(),
          empresaId,
          marketplaceOrderId,
          item.externalItemId || null,
          item.channelSku || null,
          item.internalSku || null,
          item.asin || null,
          item.productName || null,
          toNumber(item.quantity),
          toNumber(item.unitPrice),
          toNumber(item.grossAmount),
          toNumber(item.discountAmount),
          toNumber(item.taxAmount),
          toNumber(item.feeAmount),
          toNumber(item.cogsAmount),
          profit.profitAmount,
          profit.marginPercent,
        ]
      );
      created.push(rows[0]);
    }
    return created;
  }

  async function upsertFinancialEvent({ empresaId, integrationAccountId, provider, event }) {
    const id = uuid();
    const { rows } = await pool.query(
      `INSERT INTO marketplace_financial_events
        (id, empresa_id, integration_account_id, provider, external_event_id, external_order_id, event_type, event_status, posted_at, currency, amount, fee_type, description, payload)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14)
       ON CONFLICT (integration_account_id, provider, external_event_id)
       DO UPDATE SET
         external_order_id = EXCLUDED.external_order_id,
         event_type = EXCLUDED.event_type,
         event_status = EXCLUDED.event_status,
         posted_at = EXCLUDED.posted_at,
         currency = EXCLUDED.currency,
         amount = EXCLUDED.amount,
         fee_type = EXCLUDED.fee_type,
         description = EXCLUDED.description,
         payload = EXCLUDED.payload,
         updated_at = NOW()
       RETURNING *`,
      [
        id,
        empresaId,
        integrationAccountId,
        provider,
        event.externalEventId,
        event.externalOrderId || null,
        event.eventType || null,
        event.eventStatus || null,
        event.postedAt || null,
        event.currency || 'BRL',
        toNumber(event.amount),
        event.feeType || null,
        event.description || null,
        event.payload || {},
      ]
    );
    return rows[0] || { id };
  }

  async function applyFinancialEventsToOrder({ empresaId, integrationAccountId, provider, externalOrderId }) {
    const orderRes = await pool.query(
      `SELECT *
       FROM marketplace_orders
       WHERE empresa_id = $1 AND integration_account_id = $2 AND provider = $3 AND external_order_id = $4
       LIMIT 1`,
      [empresaId, integrationAccountId, provider, externalOrderId]
    );
    const order = orderRes.rows[0];
    if (!order) return null;

    const eventsRes = await pool.query(
      `SELECT event_status, event_type, fee_type, COALESCE(SUM(amount), 0)::numeric AS amount
       FROM marketplace_financial_events
       WHERE empresa_id = $1
         AND integration_account_id = $2
         AND provider = $3
         AND external_order_id = $4
       GROUP BY event_status, event_type, fee_type`,
      [empresaId, integrationAccountId, provider, externalOrderId]
    );
    const totals = aggregateOrderFinancialEvents(eventsRes.rows);
    const nextOrder = {
      ...order,
      marketplace_fee_amount: totals.marketplaceFeeAmount,
      fulfillment_fee_amount: totals.fulfillmentFeeAmount,
      shipping_charged_amount: totals.shippingChargedAmount,
      refund_amount: totals.refundAmount,
      ads_attributed_amount: totals.adsAttributedAmount,
      other_adjustments_amount: totals.otherAdjustmentsAmount,
    };
    const profit = calculateMarketplaceOrderProfit(nextOrder);

    const update = await pool.query(
      `UPDATE marketplace_orders
       SET marketplace_fee_amount = $5,
           fulfillment_fee_amount = $6,
           shipping_charged_amount = $7,
           refund_amount = $8,
           ads_attributed_amount = $9,
           other_adjustments_amount = $10,
           net_revenue_amount = $11,
           profit_amount = $12,
           margin_percent = $13,
           profit_status = $14,
           updated_at = NOW()
       WHERE empresa_id = $1 AND integration_account_id = $2 AND provider = $3 AND external_order_id = $4
       RETURNING *`,
      [
        empresaId,
        integrationAccountId,
        provider,
        externalOrderId,
        totals.marketplaceFeeAmount,
        totals.fulfillmentFeeAmount,
        totals.shippingChargedAmount,
        totals.refundAmount,
        totals.adsAttributedAmount,
        totals.otherAdjustmentsAmount,
        profit.netRevenueAmount,
        profit.profitAmount,
        profit.marginPercent,
        profit.profitStatus,
      ]
    );
    return update.rows[0] || null;
  }

  async function recalculateOrderProfit({ empresaId, marketplaceOrderId }) {
    const { rows } = await pool.query(
      'SELECT * FROM marketplace_orders WHERE empresa_id = $1 AND id = $2 LIMIT 1',
      [empresaId, marketplaceOrderId]
    );
    if (rows.length === 0) throw httpError(404, 'Pedido do Cockpit Canais não encontrado');
    const profit = calculateMarketplaceOrderProfit(rows[0]);
    const update = await pool.query(
      `UPDATE marketplace_orders
       SET net_revenue_amount = $3, profit_amount = $4, margin_percent = $5, profit_status = $6, updated_at = NOW()
       WHERE empresa_id = $1 AND id = $2
       RETURNING *`,
      [empresaId, marketplaceOrderId, profit.netRevenueAmount, profit.profitAmount, profit.marginPercent, profit.profitStatus]
    );
    return update.rows[0];
  }

  function buildOrderWhere(filters = {}) {
    const conditions = ['o.empresa_id = $1'];
    const values = [filters.empresaId];
    let idx = 2;

    for (const [field, column] of [
      ['provider', 'o.provider'],
      ['integrationAccountId', 'o.integration_account_id'],
      ['orderStatus', 'o.order_status'],
      ['profitStatus', 'o.profit_status'],
    ]) {
      if (filters[field]) {
        conditions.push(`${column} = $${idx}`);
        values.push(filters[field]);
        idx++;
      }
    }
    if (filters.dateFrom) {
      conditions.push(`o.purchase_date >= $${idx}`);
      values.push(filters.dateFrom);
      idx++;
    }
    if (filters.dateTo) {
      conditions.push(`o.purchase_date <= $${idx}`);
      values.push(filters.dateTo);
      idx++;
    }
    if (filters.sku) {
      conditions.push(`EXISTS (
        SELECT 1 FROM marketplace_order_items i
        WHERE i.marketplace_order_id = o.id
          AND i.empresa_id = o.empresa_id
          AND (i.channel_sku ILIKE $${idx} OR i.internal_sku ILIKE $${idx} OR i.product_name ILIKE $${idx})
      )`);
      values.push(`%${filters.sku}%`);
      idx++;
    }
    return { where: conditions.join(' AND '), values };
  }

  async function getDashboard({ empresaId, filters = {} }) {
    const { where, values } = buildOrderWhere({ ...filters, empresaId });
    const { rows } = await pool.query(
      `SELECT
         COUNT(*)::int AS orders_count,
         COALESCE(SUM(o.gross_amount), 0)::numeric AS gross_amount,
         COALESCE(SUM(o.net_revenue_amount), 0)::numeric AS net_revenue_amount,
         COALESCE(SUM(o.profit_amount), 0)::numeric AS profit_amount,
         CASE WHEN COALESCE(SUM(o.net_revenue_amount), 0) > 0
           THEN (COALESCE(SUM(o.profit_amount), 0) / COALESCE(SUM(o.net_revenue_amount), 0)) * 100
           ELSE 0
         END::numeric AS margin_percent,
         COALESCE(SUM(o.marketplace_fee_amount), 0)::numeric AS marketplace_fee_amount,
         COALESCE(SUM(o.fulfillment_fee_amount), 0)::numeric AS fulfillment_fee_amount,
         COALESCE(SUM(o.shipping_paid_amount), 0)::numeric AS shipping_paid_amount,
         COALESCE(SUM(o.refund_amount), 0)::numeric AS refund_amount
       FROM marketplace_orders o
       WHERE ${where}`,
      values
    );
    return rows[0] || {};
  }

  async function listOrders({ empresaId, filters = {}, limit = 50, offset = 0 }) {
    const { where, values } = buildOrderWhere({ ...filters, empresaId });
    values.push(Math.min(Math.max(Number(limit) || 50, 1), 200));
    values.push(Math.max(Number(offset) || 0, 0));
    const limitIndex = values.length - 1;
    const offsetIndex = values.length;
    const { rows } = await pool.query(
      `SELECT o.*
       FROM marketplace_orders o
       WHERE ${where}
       ORDER BY o.purchase_date DESC NULLS LAST, o.created_at DESC
       LIMIT $${limitIndex} OFFSET $${offsetIndex}`,
      values
    );
    return rows;
  }

  async function getOrderDetail({ empresaId, orderId }) {
    const orderRes = await pool.query(
      'SELECT * FROM marketplace_orders WHERE empresa_id = $1 AND id = $2 LIMIT 1',
      [empresaId, orderId]
    );
    if (orderRes.rows.length === 0) throw httpError(404, 'Pedido do Cockpit Canais não encontrado');
    const itemsRes = await pool.query(
      'SELECT * FROM marketplace_order_items WHERE empresa_id = $1 AND marketplace_order_id = $2 ORDER BY created_at ASC',
      [empresaId, orderId]
    );
    const eventsRes = await pool.query(
      `SELECT * FROM marketplace_financial_events
       WHERE empresa_id = $1 AND external_order_id = $2
       ORDER BY posted_at DESC NULLS LAST, created_at DESC`,
      [empresaId, orderRes.rows[0].external_order_id]
    );
    return { ...orderRes.rows[0], items: itemsRes.rows, financial_events: eventsRes.rows };
  }

  return {
    assertEmpresaAccess,
    bootstrapAmazonSellerAccount,
    listIntegrationAccounts,
    getDecryptedCredentialPayload,
    createSyncRun,
    finishSyncRun,
    getLatestHistoricalBackfillRun,
    getRunningHistoricalBackfillRun,
    listHistoricalBackfillAccounts,
    updateIntegrationAccountLastSyncAt,
    upsertRawEvent,
    upsertMarketplaceOrder,
    replaceMarketplaceOrderItems,
    upsertFinancialEvent,
    applyFinancialEventsToOrder,
    recalculateOrderProfit,
    getDashboard,
    listOrders,
    getOrderDetail,
  };
}

const defaultRepository = createCockpitRepository();

export {
  AMAZON_LWA_REFRESH_TOKEN,
  AMAZON_SELLER_PROVIDER,
  createCockpitRepository,
  defaultRepository,
};
