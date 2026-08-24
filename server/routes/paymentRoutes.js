const express = require('express');
const router = express.Router();
const {
  initiateStkPush,
  stkCallback,
  getTransaction,
  listSaleTransactions,
  requeryTransaction
} = require('../controllers/paymentController');
const { protect } = require('../middlewares/auth');
const validate = require('../middlewares/validate');
const { paymentSchemas } = require('../utils/validators');

// ── Authenticated staff endpoints ─────────────────────────────────────────────
router.post('/stk-push', protect, validate(paymentSchemas.stkPush), initiateStkPush);
router.get('/sale/:saleId', protect, listSaleTransactions);
router.get('/:id', protect, getTransaction);
router.post('/:id/requery', protect, requeryTransaction);

// ── Public callback ────────────────────────────────────────────────────────────
// Called by Safaricom servers, which cannot hold our JWTs. Authentication is
// achieved through the unguessable per-transaction reference token embedded in
// the URL path; idempotency is enforced inside the service layer.
router.post('/callback/:reference', stkCallback);

module.exports = router;
