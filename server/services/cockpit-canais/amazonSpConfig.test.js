import test from 'node:test';
import assert from 'node:assert/strict';
import { readAmazonSpConfig, redactAmazonSpConfig } from './amazonSpConfig.js';

test('readAmazonSpConfig returns complete config when env is present', () => {
  const env = {
    AMAZON_SP_APP_ID: 'app-id',
    AMAZON_SP_LWA_CLIENT_ID: 'client-id',
    AMAZON_SP_LWA_CLIENT_SECRET: 'client-secret',
    AMAZON_SP_ENDPOINT: 'https://sellingpartnerapi-na.amazon.com',
    AMAZON_SP_MARKETPLACE_ID: 'A2Q3Y263D00KWC',
    AMAZON_SP_MARKETPLACE_COUNTRY: 'BR',
  };

  assert.deepEqual(readAmazonSpConfig(env), {
    appId: 'app-id',
    clientId: 'client-id',
    clientSecret: 'client-secret',
    endpoint: 'https://sellingpartnerapi-na.amazon.com',
    marketplaceId: 'A2Q3Y263D00KWC',
    marketplaceCountry: 'BR',
  });
});

test('readAmazonSpConfig lists missing variables', () => {
  assert.throws(() => readAmazonSpConfig({}), /AMAZON_SP_APP_ID/);
});

test('redactAmazonSpConfig hides secrets', () => {
  const redacted = redactAmazonSpConfig({
    appId: 'app-id',
    clientId: 'client-id',
    clientSecret: 'client-secret',
    endpoint: 'https://example.test',
    marketplaceId: 'marketplace',
    marketplaceCountry: 'BR',
  });

  assert.equal(redacted.clientSecret, '<redacted>');
  assert.equal(redacted.clientId, 'client-id');
});
