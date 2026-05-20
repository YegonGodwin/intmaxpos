const express = require('express');
const router = express.Router();
const { 
  getSalesSummary, 
  getTopProducts, 
  getLowStockAlerts, 
  getSalesTrends 
} = require('../controllers/reportController');
const { protect, authorize } = require('../middlewares/auth');

// All reporting routes restricted to admin and manager
router.use(protect);
router.use(authorize('admin', 'manager'));

router.get('/summary', getSalesSummary);
router.get('/top-products', getTopProducts);
router.get('/low-stock', getLowStockAlerts);
router.get('/trends', getSalesTrends);

module.exports = router;
