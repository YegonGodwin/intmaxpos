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

// Purchase orders must be registered before '/:id' so Express does not treat
// "purchase-orders" as a supplier id.
router.route('/purchase-orders')
  .get(getPurchaseOrders)
  .post(createPurchaseOrder);

router.patch('/purchase-orders/:id/status', updatePurchaseOrderStatus);

router.route('/:id')
  .get(getSupplier)
  .put(updateSupplier)
  .delete(deleteSupplier);

module.exports = router;
