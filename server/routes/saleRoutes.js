const express = require('express');
const router = express.Router();
const { createSale, getSales, getSale } = require('../controllers/saleController');
const { protect, authorize } = require('../middlewares/auth');
const validate = require('../middlewares/validate');
const { saleSchemas } = require('../utils/validators');

router.route('/')
  .get(protect, getSales)
  .post(protect, validate(saleSchemas.create), createSale);

router.route('/:id')
  .get(protect, getSale);

module.exports = router;
