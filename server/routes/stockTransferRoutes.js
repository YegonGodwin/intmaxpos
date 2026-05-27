const express = require('express');
const router = express.Router();
const {
  getTransfers, getTransfer, createTransfer, updateTransferStatus, getBranchProducts
} = require('../controllers/stockTransferController');
const { protect, authorize } = require('../middlewares/auth');

router.use(protect);

router.route('/')
  .get(getTransfers)
  .post(createTransfer);

// Product picker: returns products with stock > 0 for a given branchId
router.get('/branch-products', getBranchProducts);

router.route('/:id')
  .get(getTransfer);

router.patch('/:id/status', updateTransferStatus);

module.exports = router;
