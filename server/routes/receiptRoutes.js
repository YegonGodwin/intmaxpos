const express = require('express');
const router = express.Router();
const { generateReceipt } = require('../controllers/receiptController');
const { protect } = require('../middlewares/auth');

// Any authenticated user can generate a receipt for a sale
router.get('/:id', protect, generateReceipt);

module.exports = router;
