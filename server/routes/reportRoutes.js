const express = require('express');
const router = express.Router();
const { 
  getSalesSummary, 
  getTopProducts, 
  getLowStockAlerts, 
  getSalesTrends,
  getPaymentMethodBreakdown,
  getCategoryRevenue,
} = require('../controllers/reportController');
const { protect, authorize } = require('../middlewares/auth');

router.use(protect);
router.use(authorize('admin', 'manager'));

router.get('/summary',          getSalesSummary);
router.get('/top-products',     getTopProducts);
router.get('/low-stock',        getLowStockAlerts);
router.get('/trends',           getSalesTrends);
router.get('/payment-methods',  getPaymentMethodBreakdown);
router.get('/category-revenue', getCategoryRevenue);

module.exports = router;
