import test from 'node:test';
import assert from 'node:assert/strict';
import {
  extractAmazonFinancialBreakdownEvents,
  normalizeAmazonFinancialTransaction,
} from './amazonFinancesNormalizer.js';

test('normalizeAmazonFinancialTransaction maps a transaction into one canonical financial event', () => {
  const event = normalizeAmazonFinancialTransaction({
    transactionId: 'txn-1',
    transactionType: 'Order',
    transactionStatus: 'Released',
    postedDate: '2026-05-30T12:00:00Z',
    description: 'Order payment',
    relatedIdentifiers: [{ name: 'ORDER_ID', value: '701-1234567-1234567' }],
    totalAmount: { currencyCode: 'BRL', currencyAmount: '184.90' },
  });

  assert.deepEqual(event, {
    externalEventId: 'txn-1',
    externalOrderId: '701-1234567-1234567',
    eventType: 'Order',
    eventStatus: 'Released',
    postedAt: '2026-05-30T12:00:00Z',
    currency: 'BRL',
    amount: 184.9,
    feeType: null,
    description: 'Order payment',
    payload: {
      transactionId: 'txn-1',
      transactionType: 'Order',
      transactionStatus: 'Released',
      postedDate: '2026-05-30T12:00:00Z',
      description: 'Order payment',
      relatedIdentifiers: [{ name: 'ORDER_ID', value: '701-1234567-1234567' }],
      totalAmount: { currencyCode: 'BRL', currencyAmount: '184.90' },
    },
  });
});

test('normalizeAmazonFinancialTransaction reads Amazon relatedIdentifierName order ids', () => {
  const event = normalizeAmazonFinancialTransaction({
    transactionId: 'txn-1',
    transactionType: 'Shipment',
    relatedIdentifiers: [{
      relatedIdentifierName: 'ORDER_ID',
      relatedIdentifierValue: '701-1234567-1234567',
    }],
    totalAmount: { currencyCode: 'BRL', currencyAmount: '184.90' },
  });

  assert.equal(event.externalOrderId, '701-1234567-1234567');
});

test('normalizeAmazonFinancialTransaction ignores non-order ORDER_ID values', () => {
  const event = normalizeAmazonFinancialTransaction({
    transactionId: 'txn-service-fee',
    transactionType: 'ServiceFee',
    relatedIdentifiers: [{
      relatedIdentifierName: 'ORDER_ID',
      relatedIdentifierValue: '7EcYNJXQDk',
    }],
    totalAmount: { currencyCode: 'BRL', currencyAmount: '-4.28' },
  });

  assert.equal(event.externalOrderId, null);
});

test('extractAmazonFinancialBreakdownEvents maps fee breakdowns with stable ids', () => {
  const events = extractAmazonFinancialBreakdownEvents({
    transactionId: 'txn-1',
    transactionType: 'Order',
    transactionStatus: 'Released',
    postedDate: '2026-05-30T12:00:00Z',
    relatedIdentifiers: [{ name: 'ORDER_ID', value: '701-1234567-1234567' }],
    breakdowns: [
      { breakdownType: 'Commission', breakdownAmount: { currencyCode: 'BRL', currencyAmount: '-18.50' } },
      { breakdownType: 'FBAPerUnitFulfillmentFee', breakdownAmount: { currencyCode: 'BRL', currencyAmount: '-12.00' } },
    ],
  });

  assert.deepEqual(events.map(event => ({
    externalEventId: event.externalEventId,
    externalOrderId: event.externalOrderId,
    feeType: event.feeType,
    amount: event.amount,
  })), [
    {
      externalEventId: 'txn-1:Commission:0',
      externalOrderId: '701-1234567-1234567',
      feeType: 'Commission',
      amount: -18.5,
    },
    {
      externalEventId: 'txn-1:FBAPerUnitFulfillmentFee:1',
      externalOrderId: '701-1234567-1234567',
      feeType: 'FBAPerUnitFulfillmentFee',
      amount: -12,
    },
  ]);
});

test('extractAmazonFinancialBreakdownEvents flattens nested Amazon breakdowns', () => {
  const events = extractAmazonFinancialBreakdownEvents({
    transactionId: 'txn-1',
    transactionType: 'Shipment',
    relatedIdentifiers: [{ relatedIdentifierName: 'ORDER_ID', relatedIdentifierValue: '701-1234567-1234567' }],
    breakdowns: [{
      breakdownType: 'Sales',
      breakdownAmount: { currencyCode: 'BRL', currencyAmount: '237.50' },
      breakdowns: [
        { breakdownType: 'ProductCharges', breakdownAmount: { currencyCode: 'BRL', currencyAmount: '229.00' } },
        { breakdownType: 'Shipping', breakdownAmount: { currencyCode: 'BRL', currencyAmount: '8.50' } },
      ],
    }],
  });

  assert.deepEqual(events.map(event => ({
    externalEventId: event.externalEventId,
    feeType: event.feeType,
    amount: event.amount,
  })), [
    { externalEventId: 'txn-1:Sales:0', feeType: 'Sales', amount: 237.5 },
    { externalEventId: 'txn-1:ProductCharges:0.0', feeType: 'ProductCharges', amount: 229 },
    { externalEventId: 'txn-1:Shipping:0.1', feeType: 'Shipping', amount: 8.5 },
  ]);
});
