import { money } from './amazonOrdersNormalizer.js';

const AMAZON_ORDER_ID_RE = /^\d{3}-\d{7}-\d{7}$/;

function isAmazonOrderId(value) {
  return AMAZON_ORDER_ID_RE.test(String(value || ''));
}

function findRelatedOrderId(transaction) {
  const identifiers = transaction.relatedIdentifiers || transaction.RelatedIdentifiers || [];
  const match = identifiers.find(identifier => {
    const name = identifier.name || identifier.Name || identifier.relatedIdentifierName || identifier.RelatedIdentifierName;
    return String(name || '').toUpperCase() === 'ORDER_ID';
  });
  const candidate = match?.value
    || match?.Value
    || match?.relatedIdentifierValue
    || match?.RelatedIdentifierValue
    || transaction.amazonOrderId
    || transaction.AmazonOrderId
    || null;
  return isAmazonOrderId(candidate) ? candidate : null;
}

function readAmount(amount) {
  return {
    currency: amount?.currencyCode || amount?.CurrencyCode || 'BRL',
    value: money(amount?.currencyAmount ?? amount?.CurrencyAmount ?? amount?.Amount),
  };
}

function normalizeAmazonFinancialTransaction(transaction) {
  const total = readAmount(transaction.totalAmount || transaction.TotalAmount);

  return {
    externalEventId: transaction.transactionId || transaction.TransactionId,
    externalOrderId: findRelatedOrderId(transaction),
    eventType: transaction.transactionType || transaction.TransactionType || null,
    eventStatus: transaction.transactionStatus || transaction.TransactionStatus || null,
    postedAt: transaction.postedDate || transaction.PostedDate || null,
    currency: total.currency,
    amount: total.value,
    feeType: null,
    description: transaction.description || transaction.Description || null,
    payload: transaction,
  };
}

function extractAmazonFinancialBreakdownEvents(transaction) {
  const breakdowns = transaction.breakdowns || transaction.Breakdowns || [];
  const externalOrderId = findRelatedOrderId(transaction);
  const transactionId = transaction.transactionId || transaction.TransactionId;

  function walk(breakdown, path) {
    const feeType = breakdown.breakdownType || breakdown.BreakdownType || null;
    const amount = readAmount(breakdown.breakdownAmount || breakdown.BreakdownAmount);
    const event = {
      externalEventId: `${transactionId}:${feeType || 'breakdown'}:${path}`,
      externalOrderId,
      eventType: transaction.transactionType || transaction.TransactionType || null,
      eventStatus: transaction.transactionStatus || transaction.TransactionStatus || null,
      postedAt: transaction.postedDate || transaction.PostedDate || null,
      currency: amount.currency,
      amount: amount.value,
      feeType,
      description: breakdown.description || breakdown.Description || feeType,
      payload: breakdown,
    };
    const children = breakdown.breakdowns || breakdown.Breakdowns || [];
    return [
      event,
      ...(Array.isArray(children) ? children.flatMap((child, index) => walk(child, `${path}.${index}`)) : []),
    ];
  }

  return Array.isArray(breakdowns) ? breakdowns.flatMap((breakdown, index) => walk(breakdown, String(index))) : [];
}

export { normalizeAmazonFinancialTransaction, extractAmazonFinancialBreakdownEvents, isAmazonOrderId };
