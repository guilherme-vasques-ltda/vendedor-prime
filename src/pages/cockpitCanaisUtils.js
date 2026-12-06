function appendParam(params, key, value) {
  if (value !== undefined && value !== null && value !== '') {
    params.append(key, String(value));
  }
}

function buildCockpitCanaisParams(filters = {}) {
  const params = new URLSearchParams();
  appendParam(params, 'empresaId', filters.empresaId);
  appendParam(params, 'provider', filters.provider);
  appendParam(params, 'integrationAccountId', filters.integrationAccountId);
  appendParam(params, 'orderStatus', filters.orderStatus);
  appendParam(params, 'profitStatus', filters.profitStatus);
  appendParam(params, 'dateFrom', filters.dateFrom);
  appendParam(params, 'dateTo', filters.dateTo);
  appendParam(params, 'sku', filters.sku);
  appendParam(params, 'limit', filters.limit);
  appendParam(params, 'offset', filters.offset);
  return params.toString();
}

function formatMoney(value) {
  return Number(value || 0).toLocaleString('pt-BR', {
    style: 'currency',
    currency: 'BRL',
  }).replace(/\u00a0/g, ' ');
}

function formatPercent(value) {
  return `${Number(value || 0).toLocaleString('pt-BR', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}%`;
}

function formatDateTime(value) {
  if (!value) return '-';
  return new Date(value).toLocaleString('pt-BR', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

function toIsoStartOfDay(date) {
  if (!date) return undefined;
  return `${date}T00:00:00.000Z`;
}

function toIsoEndOfDay(date) {
  if (!date) return undefined;
  return `${date}T23:59:59.999Z`;
}

export {
  buildCockpitCanaisParams,
  formatDateTime,
  formatMoney,
  formatPercent,
  toIsoEndOfDay,
  toIsoStartOfDay,
};
