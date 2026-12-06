const REQUIRED_ENV = [
  'AMAZON_SP_APP_ID',
  'AMAZON_SP_LWA_CLIENT_ID',
  'AMAZON_SP_LWA_CLIENT_SECRET',
  'AMAZON_SP_ENDPOINT',
  'AMAZON_SP_MARKETPLACE_ID',
  'AMAZON_SP_MARKETPLACE_COUNTRY',
];

function readAmazonSpConfig(env = process.env) {
  const missing = REQUIRED_ENV.filter(key => !env[key]);
  if (missing.length > 0) {
    throw new Error(`Amazon SP-API env incompleto: ${missing.join(', ')}`);
  }

  return {
    appId: env.AMAZON_SP_APP_ID,
    clientId: env.AMAZON_SP_LWA_CLIENT_ID,
    clientSecret: env.AMAZON_SP_LWA_CLIENT_SECRET,
    endpoint: env.AMAZON_SP_ENDPOINT,
    marketplaceId: env.AMAZON_SP_MARKETPLACE_ID,
    marketplaceCountry: env.AMAZON_SP_MARKETPLACE_COUNTRY,
  };
}

function redactAmazonSpConfig(config) {
  return {
    ...config,
    clientSecret: config.clientSecret ? '<redacted>' : null,
  };
}

export { readAmazonSpConfig, redactAmazonSpConfig };
