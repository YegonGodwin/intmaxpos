const crypto = require('crypto');
const { darajaConfig, missingDarajaSettings } = require('../config/daraja');

/**
 * Pure transport layer for the Safaricom Daraja API.
 * Knows nothing about the database or Express — callers pass plain values and
 * receive parsed JSON responses.
 *
 * Uses Node's built-in fetch (Node >= 18) to avoid extra dependencies.
 */

// ── Tuning ────────────────────────────────────────────────────────────────────
const HTTP_TIMEOUT_MS   = 30_000;
const TOKEN_REFRESH_MARGIN_MS = 60_000; // refresh before actual expiry
const ACCOUNT_REFERENCE_MAX   = 12;     // Daraja: AccountReference ≤ 12 chars
const TRANSACTION_DESC_MAX    = 13;     // Daraja: TransactionDesc ≤ 13 chars

// OAuth token cache (Daraja tokens are valid ~1 hour)
let tokenCache = { token: null, expiresAt: 0 };

/** Throws a descriptive 503 error when required settings are absent. */
function assertConfigured() {
  const missing = missingDarajaSettings();
  if (missing.length > 0) {
    const err = new Error(
      `M-Pesa is not configured on this server. Missing environment variables: ${missing.join(', ')}`
    );
    err.status = 503;
    throw err;
  }
}

/** fetch() wrapper with timeout + JSON parsing + normalised errors. */
async function darajaFetch(url, options = {}) {
  let response;
  try {
    response = await fetch(url, { ...options, signal: AbortSignal.timeout(HTTP_TIMEOUT_MS) });
  } catch (networkErr) {
    // Never include credentials in error output
    const err = new Error('Could not reach the M-Pesa gateway. Check network connectivity.');
    err.status = 504;
    err.cause = networkErr.message;
    throw err;
  }

  const text = await response.text();
  let body;
  try {
    body = text ? JSON.parse(text) : {};
  } catch {
    body = { raw: text };
  }

  if (!response.ok) {
    const err = new Error(
      body.errorMessage || body.ResponseDescription || `M-Pesa request failed with HTTP ${response.status}`
    );
    err.status = 502;
    err.details = body;
    throw err;
  }

  return body;
}

/** yyyyMMddHHmmss in machine-local time, as required by Daraja. */
function generateTimestamp(date = new Date()) {
  const p = (n) => String(n).padStart(2, '0');
  return (
    `${date.getFullYear()}${p(date.getMonth() + 1)}${p(date.getDate())}` +
    `${p(date.getHours())}${p(date.getMinutes())}${p(date.getSeconds())}`
  );
}

/** base64(shortcode + passkey + timestamp) — per STK Push spec. */
function generatePassword(timestamp) {
  return Buffer.from(`${darajaConfig.shortcode}${darajaConfig.passkey}${timestamp}`).toString('base64');
}

/** Cached OAuth access token. */
async function getAccessToken() {
  if (tokenCache.token && Date.now() < tokenCache.expiresAt) {
    return tokenCache.token;
  }

  assertConfigured();
  const basicAuth = Buffer.from(
    `${darajaConfig.consumerKey}:${darajaConfig.consumerSecret}`
  ).toString('base64');

  const body = await darajaFetch(
    `${darajaConfig.baseUrl}/oauth/v1/generate?grant_type=client_credentials`,
    { method: 'GET', headers: { Authorization: `Basic ${basicAuth}` } }
  );

  const ttlMs = Math.max(60_000, Number(body.expires_in ?? 3599) * 1000 - TOKEN_REFRESH_MARGIN_MS);
  tokenCache = { token: body.access_token, expiresAt: Date.now() + ttlMs };
  return tokenCache.token;
}

/**
 * Initiates an STK Push (M-Pesa Express / Lipa na M-Pesa Online).
 *
 * @param {object} params
 * @param {string} params.phoneNumber       MSISDN in 254XXXXXXXXX format
 * @param {number} params.amount            whole shillings
 * @param {string} params.accountReference  ≤ 12 alphanumeric chars (e.g. short sale ref)
 * @param {string} params.description       payment description
 * @param {string} params.callbackUrl       fully qualified public callback URL
 * @returns {object} raw Daraja response (MerchantRequestID, CheckoutRequestID, …)
 */
async function initiateStkPush({ phoneNumber, amount, accountReference, description, callbackUrl }) {
  assertConfigured();

  const timestamp = generateTimestamp();
  const payload = {
    BusinessShortCode: darajaConfig.shortcode,
    Password: generatePassword(timestamp),
    Timestamp: timestamp,
    TransactionType: 'CustomerPayBillOnline',
    Amount: Math.round(Number(amount)),
    PartyA: phoneNumber,
    PartyB: darajaConfig.shortcode,
    PhoneNumber: phoneNumber,
    CallBackURL: callbackUrl,
    AccountReference: String(accountReference)
      .replace(/[^a-zA-Z0-9]/g, '')
      .slice(0, ACCOUNT_REFERENCE_MAX) || 'PAYMENT',
    TransactionDesc: String(description).slice(0, TRANSACTION_DESC_MAX)
  };

  const token = await getAccessToken();
  return darajaFetch(`${darajaConfig.baseUrl}/mpesa/stkpush/v1/processrequest`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
    body: JSON.stringify(payload)
  });
}

/**
 * Queries the outcome of a previous STK Push by CheckoutRequestID.
 * Used to reconcile transactions whose callback never arrived.
 *
 * @returns {object} raw response containing ResultCode/ResultDesc when final,
 *                   or an errorCode-style payload when still in progress.
 */
async function stkPushQuery({ checkoutRequestId }) {
  assertConfigured();

  const timestamp = generateTimestamp();
  const token = await getAccessToken();
  return darajaFetch(`${darajaConfig.baseUrl}/mpesa/stkpushquery/v1/query`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({
      BusinessShortCode: darajaConfig.shortcode,
      Password: generatePassword(timestamp),
      Timestamp: timestamp,
      CheckoutRequestID: checkoutRequestId
    })
  });
}

module.exports = {
  generateTimestamp,
  getAccessToken,
  initiateStkPush,
  stkPushQuery
};
