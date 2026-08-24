require('dotenv').config();

/**
 * Centralised Daraja (Safaricom M-Pesa) configuration.
 *
 * Credentials are read once here and exposed through getters so that secrets
 * never leak into other layers or logs. Configuration problems are reported
 * lazily (on first payment attempt) with actionable messages instead of
 * crashing unrelated features at boot time.
 */

const ENVIRONMENTS = {
  sandbox:    'https://sandbox.safaricom.co.ke',
  production: 'https://api.safaricom.co.ke'
};

const env = (process.env.DARAJA_ENV || 'sandbox').toLowerCase().trim();

const darajaConfig = {
  env,
  baseUrl: ENVIRONMENTS[env] || null,

  consumerKey:    process.env.DARAJA_CONSUMER_KEY   || '',
  consumerSecret: process.env.DARAJA_CONSUMER_SECRET || '',

  // Sandbox default shortcode for STK Push is 174379
  shortcode: (process.env.DARAJA_SHORTCODE || '174379').trim(),
  passkey:   process.env.DARAJA_PASSKEY || '',

  // Public HTTPS base URL Safaricom will call back into, e.g. https://api.example.com
  callbackBaseUrl: (process.env.DARAJA_CALLBACK_BASE_URL || '').trim().replace(/\/+$/, '')
};

/** Returns the list of missing/misconfigured settings ([] when ready to use). */
function missingDarajaSettings() {
  const missing = [];
  if (!darajaConfig.baseUrl) {
    missing.push(`DARAJA_ENV (must be one of: ${Object.keys(ENVIRONMENTS).join(', ')})`);
  }
  if (!darajaConfig.consumerKey)    missing.push('DARAJA_CONSUMER_KEY');
  if (!darajaConfig.consumerSecret) missing.push('DARAJA_CONSUMER_SECRET');
  if (!darajaConfig.shortcode)      missing.push('DARAJA_SHORTCODE');
  if (!darajaConfig.passkey)        missing.push('DARAJA_PASSKEY');
  if (!darajaConfig.callbackBaseUrl.startsWith('https://')) {
    missing.push('DARAJA_CALLBACK_BASE_URL (must be a public https:// URL)');
  }
  return missing;
}

module.exports = { darajaConfig, missingDarajaSettings };
