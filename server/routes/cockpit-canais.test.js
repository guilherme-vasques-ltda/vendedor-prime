import test from 'node:test';
import assert from 'node:assert/strict';

process.env.JWT_SECRET = process.env.JWT_SECRET || 'test-secret';

const { buildConfigStatus, buildHistoricalBackfillStatus, normalizeAmazonSellerSyncWindow } = await import('./cockpit-canais.js');

test('buildConfigStatus reports readiness and redacts Amazon secrets', () => {
  const status = buildConfigStatus({
    AMAZON_SP_APP_ID: 'app-id',
    AMAZON_SP_LWA_CLIENT_ID: 'client-id',
    AMAZON_SP_LWA_CLIENT_SECRET: 'secret-value',
    AMAZON_SP_ENDPOINT: 'https://sellingpartnerapi-na.amazon.com',
    AMAZON_SP_MARKETPLACE_ID: 'A2Q3Y263D00KWC',
    AMAZON_SP_MARKETPLACE_COUNTRY: 'BR',
    AMAZON_SP_BOOTSTRAP_REFRESH_TOKEN: 'refresh-token',
  });

  assert.equal(status.amazonSeller.ready, true);
  assert.equal(status.amazonSeller.bootstrapRefreshTokenConfigured, true);
  assert.equal(status.amazonSeller.config.clientSecret, '<redacted>');
  assert.doesNotMatch(JSON.stringify(status), /secret-value|refresh-token/);
});

test('buildConfigStatus lists missing Amazon configuration variables', () => {
  const status = buildConfigStatus({
    AMAZON_SP_APP_ID: 'app-id',
  });

  assert.equal(status.amazonSeller.ready, false);
  assert.deepEqual(status.amazonSeller.missing, [
    'AMAZON_SP_LWA_CLIENT_ID',
    'AMAZON_SP_LWA_CLIENT_SECRET',
    'AMAZON_SP_ENDPOINT',
    'AMAZON_SP_MARKETPLACE_ID',
    'AMAZON_SP_MARKETPLACE_COUNTRY',
  ]);
});

test('normalizeAmazonSellerSyncWindow caps Amazon before dates two minutes behind now', () => {
  const window = normalizeAmazonSellerSyncWindow({
    createdAfter: '2026-05-01T00:00:00.000Z',
    createdBefore: '2026-05-31T23:59:59.999Z',
    postedAfter: '2026-05-01T00:00:00.000Z',
    postedBefore: '2026-05-31T23:59:59.999Z',
  }, new Date('2026-05-31T17:28:00.000Z'));

  assert.equal(window.createdBefore, '2026-05-31T17:26:00.000Z');
  assert.equal(window.postedBefore, '2026-05-31T17:26:00.000Z');
});

test('normalizeAmazonSellerSyncWindow keeps older before dates unchanged', () => {
  const window = normalizeAmazonSellerSyncWindow({
    createdBefore: '2026-05-30T23:59:59.999Z',
    postedBefore: '2026-05-30T23:59:59.999Z',
  }, new Date('2026-05-31T17:28:00.000Z'));

  assert.equal(window.createdBefore, '2026-05-30T23:59:59.999Z');
  assert.equal(window.postedBefore, '2026-05-30T23:59:59.999Z');
});

test('buildHistoricalBackfillStatus returns not_started without a run', () => {
  const status = buildHistoricalBackfillStatus(null);
  assert.deepEqual(status, {
    status: 'not_started',
    phase: 'orders',
    windowStart: '2023-01-01T00:00:00.000Z',
    windowEnd: null,
    completedWindows: 0,
    errorMessage: null,
  });
});

test('buildHistoricalBackfillStatus maps a partial run cursor', () => {
  const status = buildHistoricalBackfillStatus({
    status: 'partial',
    error_message: 'quota',
    cursor_after: {
      phase: 'finances',
      windowStart: '2023-02-01T00:00:00.000Z',
      windowEnd: '2023-02-08T00:00:00.000Z',
      completedWindows: 4,
    },
  });

  assert.deepEqual(status, {
    status: 'partial',
    phase: 'finances',
    windowStart: '2023-02-01T00:00:00.000Z',
    windowEnd: '2023-02-08T00:00:00.000Z',
    completedWindows: 4,
    errorMessage: 'quota',
  });
});
