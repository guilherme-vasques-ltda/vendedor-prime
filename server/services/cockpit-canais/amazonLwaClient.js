const LWA_TOKEN_URL = 'https://api.amazon.com/auth/o2/token';

async function exchangeRefreshTokenForAccessToken({ clientId, clientSecret, refreshToken, fetchImpl = fetch }) {
  if (!refreshToken) throw new Error('Amazon refresh token ausente');

  const body = new URLSearchParams({
    grant_type: 'refresh_token',
    refresh_token: refreshToken,
    client_id: clientId,
    client_secret: clientSecret,
  });

  const response = await fetchImpl(LWA_TOKEN_URL, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded;charset=UTF-8' },
    body,
  });

  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    const message = data.error_description || data.error || `Amazon LWA token error ${response.status}`;
    throw new Error(message);
  }

  return {
    accessToken: data.access_token,
    tokenType: data.token_type,
    expiresIn: data.expires_in,
  };
}

export { exchangeRefreshTokenForAccessToken };
