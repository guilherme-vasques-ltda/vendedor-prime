import test from 'node:test';
import assert from 'node:assert/strict';
import { calculateMarketplaceOrderProfit } from './profitCalculator.js';

test('calculateMarketplaceOrderProfit returns estimated profit when fees are absent', () => {
  assert.deepEqual(calculateMarketplaceOrderProfit({
    grossAmount: 200,
    discountAmount: 10,
  }), {
    netRevenueAmount: 190,
    profitAmount: 190,
    marginPercent: 100,
    profitStatus: 'estimated',
  });
});

test('calculateMarketplaceOrderProfit returns partial profit when fees are confirmed but costs are absent', () => {
  assert.deepEqual(calculateMarketplaceOrderProfit({
    grossAmount: 200,
    marketplaceFeeAmount: 30,
    paymentFeeAmount: 5,
  }), {
    netRevenueAmount: 200,
    profitAmount: 165,
    marginPercent: 82.5,
    profitStatus: 'partial',
  });
});

test('calculateMarketplaceOrderProfit returns closed profit when fees and cost basis are present', () => {
  assert.deepEqual(calculateMarketplaceOrderProfit({
    grossAmount: 200,
    discountAmount: 10,
    refundAmount: 20,
    marketplaceFeeAmount: 30,
    paymentFeeAmount: 5,
    fulfillmentFeeAmount: 12,
    shippingPaidAmount: 8,
    cogsAmount: 70,
    taxAmount: 6,
    adsAttributedAmount: 4,
    otherAdjustmentsAmount: 3,
  }), {
    netRevenueAmount: 170,
    profitAmount: 38,
    marginPercent: 22.3529,
    profitStatus: 'closed',
  });
});
