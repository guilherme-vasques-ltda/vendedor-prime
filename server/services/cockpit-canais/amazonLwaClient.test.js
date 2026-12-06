import test from 'node:test';
import assert from 'node:assert/strict';
import { exchangeRefreshTokenForAccessToken } from './amazonLwaClient.js';

test('exchangeRefreshTokenForAccessToken posts refresh token grant to LWA', async () => {
  let captured;
  const fetchImpl = async (url, options) => {
    captured = { url, options };
    return {
      ok: true,
      json: async () => ({ access_token: 'access-token', token_type: 'bearer', expires_in: 3600 }),
    };
  };

  const result = await exchangeRefreshTokenForAccessToken({
    clientId: 'client-id',
    clientSecret: 'client-secret',
    refreshToken: 'refresh-token',
    fetchImpl,
  });

  assert.equal(captured.url, 'https://api.amazon.com/auth/o2/token');
  assert.equal(captured.options.method, 'POST');
  assert.equal(captured.options.body.get('grant_type'), 'refresh_token');
  assert.equal(captured.options.body.get('client_id'), 'client-id');
  assert.equal(captured.options.body.get('client_secret'), 'client-secret');
  assert.equal(captured.options.body.get('refresh_token'), 'refresh-token');
  assert.deepEqual(result, {
    accessToken: 'access-token',
    tokenType: 'bearer',
    expiresIn: 3600,
  });
});

test('exchangeRefreshTokenForAccessToken surfaces LWA errors without logging secrets', async () => {
  const fetchImpl = async () => ({
    ok: false,
    status: 400,
    json: async () => ({ error: 'invalid_grant', error_description: 'Invalid refresh token' }),
  });

  await assert.rejects(
    () => exchangeRefreshTokenForAccessToken({
      clientId: 'client-id',
      clientSecret: 'client-secret',
      refreshToken: 'refresh-token',
      fetchImpl,
    }),
    /Invalid refresh token/
  );
});
