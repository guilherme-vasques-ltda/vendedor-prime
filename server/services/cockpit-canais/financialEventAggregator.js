const MARKETPLACE_FEE_TYPES = new Set([
  'AmazonForAllFee',
  'Commission',
  'GiftwrapChargeback',
  'ShippingChargeback',
]);

function number(value) {
  const parsed = Number(value || 0);
  return Number.isFinite(parsed) ? parsed : 0;
}

function field(row, camel, snake) {
  return row?.[camel] ?? row?.[snake];
}

function roundMoney(value) {
  return Number(number(value).toFixed(2));
}

function isReleasedEvent(event) {
  const status = field(event, 'eventStatus', 'event_status');
  return !status || status === 'RELEASED';
}

function aggregateOrderFinancialEvents(events = []) {
  let shipmentExpenses = 0;
  let amazonFeesParent = 0;
  let specificMarketplaceFees = 0;
  let fulfillmentFees = 0;
  let shippingCharged = 0;
  let refundAmount = 0;
  let adsAttributed = 0;
  let otherAdjustments = 0;

  for (const event of events) {
    if (!isReleasedEvent(event)) {
      continue;
    }

    const eventType = field(event, 'eventType', 'event_type');
    const feeType = field(event, 'feeType', 'fee_type');
    const amount = number(field(event, 'amount', 'amount'));

    if (eventType === 'Shipment' && feeType === 'Expenses') {
      shipmentExpenses += amount;
    }
    if (feeType === 'AmazonFees') {
      amazonFeesParent += amount;
    }
    if (MARKETPLACE_FEE_TYPES.has(feeType)) {
      specificMarketplaceFees += amount;
    }
    if (/FBA|Fulfillment/i.test(feeType || '')) {
      fulfillmentFees += amount;
    }
    if (eventType === 'Shipment' && feeType === 'Shipping') {
      shippingCharged += amount;
    }
    if (eventType === 'Refund' && (feeType === 'Refunded Sales' || feeType === 'ProductCharges')) {
      refundAmount += amount;
    }
    if (eventType === 'Refund' && feeType === 'Refunded Expenses') {
      otherAdjustments += amount;
    }
    if (eventType === 'ProductAdsPayment' || feeType === 'AdvertisingFee') {
      adsAttributed += amount;
    }
  }

  const marketplaceSource = amazonFeesParent !== 0
    ? amazonFeesParent
    : specificMarketplaceFees !== 0
      ? specificMarketplaceFees
      : shipmentExpenses;

  return {
    marketplaceFeeAmount: roundMoney(Math.abs(Math.min(marketplaceSource, 0))),
    fulfillmentFeeAmount: roundMoney(Math.abs(Math.min(fulfillmentFees, 0))),
    shippingChargedAmount: roundMoney(Math.max(shippingCharged, 0)),
    refundAmount: roundMoney(Math.abs(Math.min(refundAmount, 0))),
    adsAttributedAmount: roundMoney(Math.abs(Math.min(adsAttributed, 0))),
    otherAdjustmentsAmount: roundMoney(otherAdjustments),
  };
}

export { aggregateOrderFinancialEvents };
