function money(value) {
  const n = Number(value || 0);
  return Number.isFinite(n) ? n : 0;
}

function normalizeAmazonOrder(order) {
  return {
    externalOrderId: order.AmazonOrderId,
    orderNumber: order.AmazonOrderId,
    orderStatus: order.OrderStatus,
    purchaseDate: order.PurchaseDate || null,
    lastUpdatedAt: order.LastUpdateDate || null,
    currency: order.OrderTotal?.CurrencyCode || 'BRL',
    grossAmount: money(order.OrderTotal?.Amount),
    rawStatus: order.OrderStatus,
  };
}

function normalizeAmazonOrderItem(item) {
  const quantity = money(item.QuantityOrdered);
  const grossAmount = money(item.ItemPrice?.Amount);

  return {
    externalItemId: item.OrderItemId,
    channelSku: item.SellerSKU || null,
    asin: item.ASIN || null,
    productName: item.Title || null,
    quantity,
    unitPrice: quantity > 0 ? grossAmount / quantity : grossAmount,
    grossAmount,
    discountAmount: money(item.PromotionDiscount?.Amount),
    taxAmount: money(item.ItemTax?.Amount),
  };
}

export { normalizeAmazonOrder, normalizeAmazonOrderItem, money };
