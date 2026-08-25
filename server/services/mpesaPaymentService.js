const crypto = require('crypto');
const { MpesaTransaction, Sale, sequelize } = require('../models');
const darajaClient = require('./darajaClient');
const { darajaConfig } = require('../config/daraja');

/**
 * Business logic for M-Pesa STK Push payments:
 *  - transaction lifecycle (pending → success | failed | timeout | cancelled)
 *  - idempotent callback processing
 *  - settling linked Sales using the same rules as saleController.addPayment
 */

// ── Result-code mapping ───────────────────────────────────────────────────────
const RESULT_CODE_STATUS = {
  0:    'success',
  1032: 'cancelled', // Request cancelled by user
  1037: 'timeout'    // DS timeout — user could not be reached
};

function mapResultCode(resultCode) {
  if (resultCode === undefined || resultCode === null) return 'failed';
  return RESULT_CODE_STATUS[Number(resultCode)] || 'failed';
}

/** Flattens CallbackMetadata.Item[] into a plain object keyed by Name. */
function extractCallbackMetadata(stkCallback) {
  const items = stkCallback?.CallbackMetadata?.Item;
  if (!Array.isArray(items)) return {};
  const meta = {};
  for (const item of items) {
    if (item && item.Name && Object.prototype.hasOwnProperty.call(item, 'Value')) {
      meta[item.Name] = item.Value;
    }
  }
  return meta;
}

/** Tolerant parser for both the result callback and the timeout notification. */
function parseCallbackBody(body) {
  const cb =
    body?.Body?.stkCallback ||
    body?.body?.stkCallback ||
    body?.body?.StkCallback ||
    null;

  if (cb && cb.ResultCode !== undefined) {
    return {
      kind: 'result',
      checkoutRequestId: cb.CheckoutRequestID || null,
      merchantRequestId: cb.MerchantRequestID || null,
      resultCode: Number(cb.ResultCode),
      resultDesc: String(cb.ResultDesc || '').slice(0, 255),
      metadata: extractCallbackMetadata(cb)
    };
  }

  // Timeout notifications use a different envelope; treat anything else as timeout.
  return {
    kind: 'timeout',
    checkoutRequestId:
      body?.CheckoutRequestID || body?.checkoutRequestID ||
      body?.Body?.CheckoutRequestID || null,
    resultCode: 1037,
    resultDesc: 'Payment request timed out before completion.',
    metadata: {}
  };
}

// ── Sale settlement ───────────────────────────────────────────────────────────
/**
 * Applies a successful payment to its linked Sale.
 * Mirrors saleController.addPayment semantics so cash / m-pesa flows stay
 * consistent. No-op for standalone payments (no saleId).
 */
async function settleSaleFromTransaction(transaction, paidAmount, dbTransaction) {
  if (!transaction.saleId) return null;

  const sale = await Sale.findByPk(transaction.saleId, { transaction: dbTransaction });
  if (!sale) return null;

  // Only credit sales that can still receive money
  if (!['unpaid', 'partially_paid'].includes(sale.status)) return sale;

  const total = parseFloat(sale.totalAmount);
  const newPaid = parseFloat(sale.paidAmount) + parseFloat(paidAmount);
  const balanceDue = Math.max(0, total - newPaid);

  await sale.update({
    paidAmount: Math.min(newPaid, total),
    balanceDue,
    status: balanceDue <= 0 ? 'completed' : 'partially_paid',
    paymentMethod: 'm-pesa'
  }, { transaction: dbTransaction });

  return sale;
}

// ── Public API ────────────────────────────────────────────────────────────────

/**
 * Coerces a Daraja error code to an integer, or null when absent.
 * Guarded against Number(null) === 0, which would collide with Daraja's
 * "success" result code.
 */
function toIntOrNull(value) {
  if (value === undefined || value === null) return null;
  const n = Number(value);
  return Number.isFinite(n) ? n : null;
}

/**
 * Creates a pending transaction row and fires the STK Push at Safaricom.
 *
 * @param {object} params
 * @param {Sale|null} params.sale           Linked sale (optional)
 * @param {number}    params.amount
 * @param {string}    params.phoneNumber    Normalised MSISDN 254XXXXXXXXX
 * @param {object}    [params.context]      { tenantId, branchId, userId }
 * @returns {Promise<MpesaTransaction>} the updated transaction row
 */
async function startStkPush({ sale = null, amount, phoneNumber, context = {} }) {
  // Secret capability token embedded in the callback URL path
  const reference = crypto.randomBytes(24).toString('hex');

  const transaction = await MpesaTransaction.create({
    saleId: sale ? sale.id : null,
    tenantId: context.tenantId ?? (sale ? sale.tenantId : null),
    branchId: context.branchId ?? (sale ? sale.branchId : null),
    userId: context.userId ?? null,
    phoneNumber,
    amount,
    reference,
    status: 'pending'
  });

  const callbackUrl =
    `${darajaConfig.callbackBaseUrl}/api/payments/callback/${reference}`;

  try {
    const response = await darajaClient.initiateStkPush({
      phoneNumber,
      amount,
      accountReference: sale ? sale.id : reference,
      description: 'POS Payment',
      callbackUrl
    });

    // Daraja reports business-level rejections (invalid MSISDN for the
    // shortcode, unregistered caller, wrong passkey…) with HTTP 200 but
    // ResponseCode !== '0'. No prompt ever reaches the phone in that case,
    // so fail fast here instead of leaving the row pending forever while
    // the cashier waits on a prompt that will never arrive.
    const responseCode = String(response.ResponseCode ?? response.responseCode ?? '0');
    if (responseCode !== '0') {
      const reason = String(
        response.errorMessage ||
        response.CustomerMessage ||
        response.ResponseDescription ||
        'M-Pesa rejected the push request.'
      ).slice(0, 255);

      await transaction.update({
        status: 'failed',
        merchantRequestId: response.MerchantRequestID || null,
        checkoutRequestId: response.CheckoutRequestID || null,
        resultCode: toIntOrNull(response.ErrorCode),
        resultDesc: reason
      });

      const err = new Error(reason);
      err.status = 502;
      throw err;
    }

    await transaction.update({
      merchantRequestId: response.MerchantRequestID || null,
      checkoutRequestId: response.CheckoutRequestID || null,
      resultDesc: response.CustomerMessage || response.ResponseDescription || null
    });

    return transaction;
  } catch (error) {
    // Persist the failure so the audit trail is complete even when Daraja is
    // down — but skip when the ResponseCode guard above already finalised it.
    if (transaction.status === 'pending') {
      await transaction.update({
        status: 'failed',
        resultDesc: String(error.message || 'STK push failed').slice(0, 255)
      });
    }
    throw error;
  }
}

/**
 * Processes an inbound Safaricom callback (or timeout notification).
 *
 * Guarantees:
 *  - idempotent: duplicate callbacks cannot double-settle a sale
 *  - atomic:     transaction update + sale settlement share one DB transaction
 *
 * @returns {Promise<{found: boolean, alreadyProcessed?: boolean, status?: string}>}
 */
async function processStkCallback(reference, rawBody) {
  return sequelize.transaction(async (dbTx) => {
    // Row-level lock prevents two concurrent callbacks racing each other
    const txn = await MpesaTransaction.findOne({
      where: { reference },
      transaction: dbTx,
      lock: dbTx.LOCK.UPDATE
    });

    if (!txn) return { found: false };
    if (txn.status !== 'pending') return { found: true, alreadyProcessed: true, status: txn.status };

    const parsed = parseCallbackBody(rawBody);
    const status = mapResultCode(parsed.resultCode);
    const meta = parsed.metadata || {};
    const now = new Date();

    await txn.update({
      status,
      resultCode: parsed.resultCode,
      resultDesc: parsed.resultDesc,
      merchantRequestId: txn.merchantRequestId || parsed.merchantRequestId,
      checkoutRequestId: txn.checkoutRequestId || parsed.checkoutRequestId,
      mpesaReceiptNumber: meta.MpesaReceiptNumber ? String(meta.MpesaReceiptNumber) : txn.mpesaReceiptNumber,
      transactionDate: meta.TransactionDate ? String(meta.TransactionDate) : txn.transactionDate,
      amount: meta.Amount !== undefined ? meta.Amount : txn.amount,
      callbackPayload: rawBody ?? null,
      completedAt: now
    }, { transaction: dbTx });

    if (status === 'success') {
      await settleSaleFromTransaction(txn, txn.amount, dbTx);
    }

    return { found: true, status };
  });
}

/**
 * Reconciles a stuck pending transaction via the Daraja STK Query API.
 *
 * Note: the query endpoint reveals the outcome (ResultCode) but NOT the receipt
 * number — that only arrives via callback. Receipts stay empty for transactions
 * reconciled purely through requery.
 */
async function requeryTransaction(transaction) {
  if (!transaction.checkoutRequestId) {
    const err = new Error('This transaction was never accepted by M-Pesa; nothing to requery.');
    err.status = 400;
    throw err;
  }

  const response = await darajaClient.stkPushQuery({
    checkoutRequestId: transaction.checkoutRequestId
  });

  // While the customer has not finished entering their PIN the API returns an
  // error-style payload without ResultCode → leave as pending.
  if (response.ResultCode === undefined) {
    return { transaction, pending: true, raw: response };
  }

  const status = mapResultCode(response.ResultCode);

  if (transaction.status !== 'pending' || status !== 'success') {
    if (transaction.status === 'pending') {
      await transaction.update({
        status,
        resultCode: Number(response.ResultCode),
        resultDesc: String(response.ResultDesc || '').slice(0, 255),
        completedAt: new Date()
      });
    }
    return { transaction, pending: false };
  }

  // Success arrived but the callback was lost — settle from stored data.
  return sequelize.transaction(async (dbTx) => {
    const locked = await MpesaTransaction.findByPk(transaction.id, {
      transaction: dbTx,
      lock: dbTx.LOCK.UPDATE
    });
    if (locked.status === 'pending') {
      await locked.update({
        status: 'success',
        resultCode: Number(response.ResultCode),
        resultDesc: String(response.ResultDesc || '').slice(0, 255),
        completedAt: new Date()
      }, { transaction: dbTx });
      await settleSaleFromTransaction(locked, locked.amount, dbTx);
    }
    return { transaction: locked, pending: false };
  });
}

/** Whitelisted fields exposed to clients. */
function toPublicJSON(transaction) {
  return {
    id: transaction.id,
    saleId: transaction.saleId,
    phoneNumber: transaction.phoneNumber,
    amount: transaction.amount,
    status: transaction.status,
    merchantRequestId: transaction.merchantRequestId,
    checkoutRequestId: transaction.checkoutRequestId,
    mpesaReceiptNumber: transaction.mpesaReceiptNumber,
    resultDesc: transaction.resultDesc,
    transactionDate: transaction.transactionDate,
    initiatedAt: transaction.initiatedAt,
    completedAt: transaction.completedAt
  };
}

module.exports = {
  startStkPush,
  processStkCallback,
  requeryTransaction,
  toPublicJSON,
  mapResultCode
};
