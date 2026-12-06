function calculateMarketplaceOrderProfit(order) {
  const gross = Number(order.grossAmount || order.gross_amount || 0);
  const discount = Number(order.discountAmount || order.discount_amount || 0);
  const refund = Number(order.refundAmount || order.refund_amount || 0);
  const marketplaceFee = Number(order.marketplaceFeeAmount || order.marketplace_fee_amount || 0);
  const paymentFee = Number(order.paymentFeeAmount || order.payment_fee_amount || 0);
  const fulfillmentFee = Number(order.fulfillmentFeeAmount || order.fulfillment_fee_amount || 0);
  const shippingPaid = Number(order.shippingPaidAmount || order.shipping_paid_amount || 0);
  const cogs = Number(order.cogsAmount || order.cogs_amount || 0);
  const tax = Number(order.taxAmount || order.tax_amount || 0);
  const ads = Number(order.adsAttributedAmount || order.ads_attributed_amount || 0);
  const other = Number(order.otherAdjustmentsAmount || order.other_adjustments_amount || 0);

  const netRevenue = gross - discount - refund;
  const profit = netRevenue - marketplaceFee - paymentFee - fulfillmentFee - shippingPaid - cogs - tax - ads + other;
  const marginPercent = netRevenue > 0 ? (profit / netRevenue) * 100 : 0;
  const hasConfirmedFees = marketplaceFee !== 0 || paymentFee !== 0 || fulfillmentFee !== 0 || refund !== 0;
  const hasCostBasis = cogs !== 0 || tax !== 0 || shippingPaid !== 0;
  const profitStatus = hasConfirmedFees && hasCostBasis ? 'closed' : hasConfirmedFees ? 'partial' : 'estimated';

  return {
    netRevenueAmount: Number(netRevenue.toFixed(2)),
    profitAmount: Number(profit.toFixed(2)),
    marginPercent: Number(marginPercent.toFixed(4)),
    profitStatus,
  };
}

export { calculateMarketplaceOrderProfit };
