const { MpesaTransaction, Sale } = require('../models');
const mpesaPaymentService = require('../services/mpesaPaymentService');
const { normalizeKenyanPhone } = require('../utils/phone');

// ── Helpers ───────────────────────────────────────────────────────────────────

/**
 * Resolves the payable amount for a sale-linked STK push.
 * Defaults to the outstanding balance; rejects fully-paid sales.
 */
function resolveSaleAmount(sale, requestedAmount) {
  const total = parseFloat(sale.totalAmount);
  const paid = parseFloat(sale.paidAmount);
  const balance = Math.max(0, total - paid);

  if (balance <= 0) {
    return { error: 'This sale is already fully paid.' };
  }

  if (requestedAmount === undefined || requestedAmount === null) {
    return { amount: balance };
  }

  const amount = parseFloat(requestedAmount);
  if (!Number.isFinite(amount) || amount <= 0) {
    return { error: 'Amount must be a positive number.' };
  }
  if (amount > balance + 0.001) {
    return { error: `Amount exceeds the outstanding balance of ${balance.toFixed(2)}.` };
  }

  return { amount };
}

/**
 * Tenant isolation for transaction records: superadmins may inspect anything;
 * everyone else only sees rows belonging to their own tenant (mirrors the
 * guard in middlewares/auth.js).
 */
function tenantMismatch(req, record) {
  return Boolean(
    req.tenant &&
    req.user.role !== 'superadmin' &&
    String(record.tenantId) !== String(req.tenant.id)
  );
}

// ── Controllers ───────────────────────────────────────────────────────────────

// @desc    Initiate an STK Push to the customer's phone
// @route   POST /api/payments/stk-push
// @access  Private
exports.initiateStkPush = async (req, res) => {
  try {
    const { saleId, amount: requestedAmount } = req.body;
    const phoneNumber = normalizeKenyanPhone(req.body.phoneNumber);

    if (!phoneNumber) {
      return res.status(400).json({
        message: 'Invalid phone number. Use a Kenyan mobile number e.g. 0712345678 or 254712345678.'
      });
    }

    let sale = null;
    let amount;

    if (saleId) {
      sale = await Sale.findByPk(saleId);
      if (!sale) return res.status(404).json({ message: 'Sale not found' });

      // Users may only charge sales belonging to their tenant
      if (tenantMismatch(req, sale)) {
        return res.status(404).json({ message: 'Sale not found' });
      }

      const resolved = resolveSaleAmount(sale, requestedAmount);
      if (resolved.error) return res.status(400).json({ message: resolved.error });
      amount = resolved.amount;
    } else {
      // Standalone payment (schema already enforces amount presence)
      amount = parseFloat(requestedAmount);
      if (!Number.isFinite(amount) || amount <= 0) {
        return res.status(400).json({ message: 'Amount must be a positive number.' });
      }
    }

    const transaction = await mpesaPaymentService.startStkPush({
      sale,
      amount,
      phoneNumber,
      context: {
        tenantId: req.tenant ? req.tenant.id : null,
        branchId: req.user.branchId || null,
        userId: req.user.id
      }
    });

    res.status(201).json({
      message: 'STK push sent. Ask the customer to enter their M-Pesa PIN.',
      transaction: mpesaPaymentService.toPublicJSON(transaction)
    });
  } catch (error) {
    console.error('initiateStkPush failed:', error.message);
    res.status(error.status || 502).json({ message: error.message || 'Failed to initiate M-Pesa payment.' });
  }
};

// @desc    Receives Safaricom STK Push result / timeout notifications
// @route   POST /api/payments/callback/:reference
// @access  Public (authenticated via the unguessable reference token in the URL)
//
// Safaricom expects an immediate 200 acknowledgement; anything else triggers
// retries from their side. We always acknowledge and never leak internals.
exports.stkCallback = async (req, res) => {
  try {
    await mpesaPaymentService.processStkCallback(req.params.reference, req.body);
  } catch (error) {
    // Log but still acknowledge — Safaricom retries on non-200 and we do not
    // want raw error details exposed on a public endpoint.
    console.error(`M-Pesa callback processing failed (${req.params.reference}):`, error.message);
  }
  res.status(200).json({ ResultCode: 0, ResultDesc: 'Accepted' });
};

// @desc    Poll a transaction's current status (client-side polling loop)
// @route   GET /api/payments/:id
// @access  Private
exports.getTransaction = async (req, res) => {
  try {
    const transaction = await MpesaTransaction.findByPk(req.params.id);

    if (!transaction || tenantMismatch(req, transaction)) {
      return res.status(404).json({ message: 'Transaction not found' });
    }

    res.json(mpesaPaymentService.toPublicJSON(transaction));
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

// @desc    List all M-Pesa attempts for one sale
// @route   GET /api/payments/sale/:saleId
// @access  Private
exports.listSaleTransactions = async (req, res) => {
  try {
    const where = { saleId: req.params.saleId };
    if (req.tenant && req.user.role !== 'superadmin') {
      where.tenantId = req.tenant.id;
    }

    const transactions = await MpesaTransaction.findAll({
      where,
      order: [['createdAt', 'DESC']]
    });

    res.json(transactions.map(mpesaPaymentService.toPublicJSON));
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

// @desc    Reconcile a pending transaction against Daraja (STK Query)
// @route   POST /api/payments/:id/requery
// @access  Private
exports.requeryTransaction = async (req, res) => {
  try {
    const transaction = await MpesaTransaction.findByPk(req.params.id);

    if (!transaction || tenantMismatch(req, transaction)) {
      return res.status(404).json({ message: 'Transaction not found' });
    }

    if (transaction.status !== 'pending') {
      return res.json({
        message: `Transaction already ${transaction.status}.`,
        pending: false,
        transaction: mpesaPaymentService.toPublicJSON(transaction)
      });
    }

    const { transaction: updated, pending } = await mpesaPaymentService.requeryTransaction(transaction);

    res.json({
      message: pending
        ? 'Transaction is still in progress at M-Pesa.'
        : `Reconciliation complete: ${updated.status}.`,
      pending,
      transaction: mpesaPaymentService.toPublicJSON(updated)
    });
  } catch (error) {
    console.error('requeryTransaction failed:', error.message);
    res.status(error.status || 502).json({ message: error.message });
  }
};
