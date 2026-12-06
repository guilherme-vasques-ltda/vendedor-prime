import test from 'node:test';
import assert from 'node:assert/strict';
import { encryptCredentialPayload, decryptCredentialPayload } from './credentialVault.js';

test('credential vault encrypts and decrypts JSON payloads', () => {
  const secret = 'test-secret-with-enough-length';
  const payload = { refreshToken: 'refresh-token', nested: { provider: 'amazon_seller' } };
  const encrypted = encryptCredentialPayload(payload, secret);

  assert.notEqual(encrypted.ciphertext, JSON.stringify(payload));
  assert.equal(encrypted.algorithm, 'aes-256-gcm');
  assert.deepEqual(decryptCredentialPayload(encrypted, secret), payload);
});

test('credential vault rejects wrong secret', () => {
  const encrypted = encryptCredentialPayload({ token: 'a' }, 'secret-one');

  assert.throws(() => decryptCredentialPayload(encrypted, 'secret-two'));
});
