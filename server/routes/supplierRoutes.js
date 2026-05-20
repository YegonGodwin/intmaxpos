const express = require('express');
const router = express.Router();
const {
  getSuppliers, getSupplier, createSupplier, updateSupplier, deleteSupplier,
  getPurchaseOrders, createPurchaseOrder, updatePurchaseOrderStatus
} = require('../controllers/supplierController');
const { protect, authorize } = require('../middlewares/auth');

router.use(protect);
router.use(authorize('admin', 'manager'));

router.route('/')
  .get(getSuppliers)
  .post(createSupplier);

router.route('/:id')
  .get(getSupplier)
  .put(updateSupplier)
  .delete(deleteSupplier);

// Purchase orders
router.route('/purchase-orders')
  .get(getPurchaseOrders)
  .post(createPurchaseOrder);

router.patch('/purchase-orders/:id/status', updatePurchaseOrderStatus);

module.exports = router;
