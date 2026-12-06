import test from 'node:test';
import assert from 'node:assert/strict';
import { aggregateOrderFinancialEvents } from './financialEventAggregator.js';

test('aggregateOrderFinancialEvents converts Amazon order financial events into order cost fields', () => {
  const totals = aggregateOrderFinancialEvents([
    { eventType: 'Shipment', feeType: 'Sales', amount: 229 },
    { eventType: 'Shipment', feeType: 'Expenses', amount: -30.92 },
    { eventType: 'Shipment', feeType: 'Shipping', amount: 7.5 },
    { eventType: 'Refund', feeType: 'Refunded Sales', amount: -20 },
    { eventType: 'Refund', feeType: 'Refunded Expenses', amount: 3 },
  ]);

  assert.deepEqual(totals, {
    marketplaceFeeAmount: 30.92,
    fulfillmentFeeAmount: 0,
    shippingChargedAmount: 7.5,
    refundAmount: 20,
    adsAttributedAmount: 0,
    otherAdjustmentsAmount: 3,
  });
});

test('aggregateOrderFinancialEvents prefers specific marketplace and fulfillment fees when available', () => {
  const totals = aggregateOrderFinancialEvents([
    { event_type: 'Shipment', fee_type: 'Expenses', amount: -50 },
    { event_type: 'Shipment', fee_type: 'Commission', amount: -30 },
    { event_type: 'Shipment', fee_type: 'AmazonForAllFee', amount: -4 },
    { event_type: 'Shipment', fee_type: 'FBAPerUnitFulfillmentFee', amount: -12 },
  ]);

  assert.equal(totals.marketplaceFeeAmount, 34);
  assert.equal(totals.fulfillmentFeeAmount, 12);
});

test('aggregateOrderFinancialEvents ignores deferred Amazon settlement mirrors', () => {
  const totals = aggregateOrderFinancialEvents([
    { event_status: 'DEFERRED_RELEASED', event_type: 'Shipment', fee_type: 'Expenses', amount: -256.37 },
    { event_status: 'DEFERRED_RELEASED', event_type: 'Shipment', fee_type: 'AmazonFees', amount: -256.37 },
    { event_status: 'DEFERRED_RELEASED', event_type: 'Shipment', fee_type: 'Commission', amount: -227.88 },
    { event_status: 'DEFERRED_RELEASED', event_type: 'Shipment', fee_type: 'AmazonForAllFee', amount: -28.49 },
    { event_status: 'DEFERRED_RELEASED', event_type: 'Shipment', fee_type: 'Shipping', amount: 6.8 },
    { event_status: 'RELEASED', event_type: 'Shipment', fee_type: 'Expenses', amount: -256.37 },
    { event_status: 'RELEASED', event_type: 'Shipment', fee_type: 'AmazonFees', amount: -256.37 },
    { event_status: 'RELEASED', event_type: 'Shipment', fee_type: 'Commission', amount: -227.88 },
    { event_status: 'RELEASED', event_type: 'Shipment', fee_type: 'AmazonForAllFee', amount: -28.49 },
    { event_status: 'RELEASED', event_type: 'Shipment', fee_type: 'Shipping', amount: 6.8 },
  ]);

  assert.equal(totals.marketplaceFeeAmount, 256.37);
  assert.equal(totals.shippingChargedAmount, 6.8);
});
