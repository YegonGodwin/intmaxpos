const express = require('express');
const router = express.Router();
const { 
  getProducts, getProduct, getProductByBarcode,
  createProduct, updateProduct, deleteProduct, deleteProductsBulk,
  getNextBarcode, generateBulkBarcodes, addStockUnits,
  getPrintBarcodeData
} = require('../controllers/productController');
const { protect, authorize } = require('../middlewares/auth');
const validate = require('../middlewares/validate');
const { productSchemas } = require('../utils/validators');
const { checkProductLimit, checkTrialExpiry } = require('../middlewares/planGuard');

router.route('/')
  .get(protect, getProducts)
  .post(protect, authorize('admin', 'manager'), checkTrialExpiry, checkProductLimit, validate(productSchemas.create), createProduct);

router.post('/bulk-delete', protect, authorize('admin'), deleteProductsBulk);

// Specific barcode utility routes must be defined before dynamic/param routes
router.get('/barcode/next', protect, getNextBarcode);
router.post('/barcode/generate-bulk', protect, authorize('admin', 'manager'), generateBulkBarcodes);
router.post('/add-units', protect, authorize('admin', 'manager'), addStockUnits);

router.get('/barcode/:barcode', protect, getProductByBarcode);

router.route('/:id')
  .get(protect, getProduct)
  .put(protect, authorize('admin', 'manager'), validate(productSchemas.update), updateProduct)
  .delete(protect, authorize('admin'), deleteProduct);

router.post('/:id/print-barcodes', protect, getPrintBarcodeData);

module.exports = router;

