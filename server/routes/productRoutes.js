const express = require('express');
const router = express.Router();
const { 
  getProducts, 
  getProduct, 
  createProduct, 
  updateProduct, 
  deleteProduct 
} = require('../controllers/productController');
const { protect, authorize } = require('../middlewares/auth');
const validate = require('../middlewares/validate');
const { productSchemas } = require('../utils/validators');

router.route('/')
  .get(protect, getProducts)
  .post(protect, authorize('admin', 'manager'), validate(productSchemas.create), createProduct);

router.route('/:id')
  .get(protect, getProduct)
  .put(protect, authorize('admin', 'manager'), validate(productSchemas.update), updateProduct)
  .delete(protect, authorize('admin'), deleteProduct);

module.exports = router;
