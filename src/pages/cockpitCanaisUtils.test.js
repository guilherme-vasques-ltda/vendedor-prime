import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildCockpitCanaisParams,
  formatMoney,
  formatPercent,
} from './cockpitCanaisUtils.js';

test('buildCockpitCanaisParams includes empresa and non-empty filters only', () => {
  const query = buildCockpitCanaisParams({
    empresaId: 'empresa-1',
    provider: 'amazon_seller',
    integrationAccountId: '',
    dateFrom: '2026-05-01',
    sku: 'ABC',
    limit: 50,
    offset: 0,
  });

  assert.equal(query, 'empresaId=empresa-1&provider=amazon_seller&dateFrom=2026-05-01&sku=ABC&limit=50&offset=0');
});

test('format helpers keep Cockpit Canais values readable in pt-BR', () => {
  assert.equal(formatMoney(1234.5), 'R$ 1.234,50');
  assert.equal(formatMoney(null), 'R$ 0,00');
  assert.equal(formatPercent(12.3456), '12,35%');
});
