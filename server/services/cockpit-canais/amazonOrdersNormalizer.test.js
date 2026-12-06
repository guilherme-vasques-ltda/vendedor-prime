import test from 'node:test';
import assert from 'node:assert/strict';
import { normalizeAmazonOrder, normalizeAmazonOrderItem } from './amazonOrdersNormalizer.js';

test('normalizeAmazonOrder maps Amazon order totals into canonical order fields', () => {
  const order = normalizeAmazonOrder({
    AmazonOrderId: '701-1234567-1234567',
    OrderStatus: 'Shipped',
    PurchaseDate: '2026-05-29T10:20:30Z',
    LastUpdateDate: '2026-05-30T11:20:30Z',
    OrderTotal: { CurrencyCode: 'BRL', Amount: '199.90' },
  });

  assert.deepEqual(order, {
    externalOrderId: '701-1234567-1234567',
    orderNumber: '701-1234567-1234567',
    orderStatus: 'Shipped',
    purchaseDate: '2026-05-29T10:20:30Z',
    lastUpdatedAt: '2026-05-30T11:20:30Z',
    currency: 'BRL',
    grossAmount: 199.9,
    rawStatus: 'Shipped',
  });
});

test('normalizeAmazonOrderItem maps Amazon item values and computes unit price', () => {
  const item = normalizeAmazonOrderItem({
    OrderItemId: 'item-1',
    SellerSKU: 'SKU-123',
    ASIN: 'B000123',
    Title: 'Produto Amazon',
    QuantityOrdered: 2,
    ItemPrice: { CurrencyCode: 'BRL', Amount: '100.00' },
    PromotionDiscount: { CurrencyCode: 'BRL', Amount: '10.00' },
    ItemTax: { CurrencyCode: 'BRL', Amount: '4.50' },
  });

  assert.deepEqual(item, {
    externalItemId: 'item-1',
    channelSku: 'SKU-123',
    asin: 'B000123',
    productName: 'Produto Amazon',
    quantity: 2,
    unitPrice: 50,
    grossAmount: 100,
    discountAmount: 10,
    taxAmount: 4.5,
  });
});
