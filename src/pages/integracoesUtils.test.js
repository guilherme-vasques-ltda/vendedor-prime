import test from 'node:test';
import assert from 'node:assert/strict';
import {
  getIntegrationProviderStatus,
  maskIdentifier,
} from './integracoesUtils.js';

test('getIntegrationProviderStatus separates config readiness from connected accounts', () => {
  assert.deepEqual(getIntegrationProviderStatus({ ready: false, accountCount: 0 }), {
    label: 'Config pendente',
    tone: 'warning',
  });
  assert.deepEqual(getIntegrationProviderStatus({ ready: true, accountCount: 0 }), {
    label: 'Pronto para vincular',
    tone: 'info',
  });
  assert.deepEqual(getIntegrationProviderStatus({ ready: true, accountCount: 2 }), {
    label: '2 contas vinculadas',
    tone: 'success',
  });
});

test('maskIdentifier keeps integration ids inspectable without exposing full values', () => {
  assert.equal(maskIdentifier('provider-client-abcdef123456'), 'provide...123456');
  assert.equal(maskIdentifier('short'), 'short');
  assert.equal(maskIdentifier(null), '-');
});
