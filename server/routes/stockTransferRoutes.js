const express = require('express');
const router = express.Router();
const {
  getTransfers, getTransfer, createTransfer, updateTransferStatus
} = require('../controllers/stockTransferController');
const { protect, authorize } = require('../middlewares/auth');

router.use(protect);

router.route('/')
  .get(getTransfers)
  .post(createTransfer);

router.route('/:id')
  .get(getTransfer);

router.patch('/:id/status', updateTransferStatus);

module.exports = router;
