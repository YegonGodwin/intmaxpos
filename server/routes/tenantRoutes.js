const express = require('express');
const router  = express.Router();
const {
  getTenants,
  getTenant,
  createTenant,
  updateTenant,
  toggleTenantStatus,
  getOverviewStats
} = require('../controllers/tenantController');
const { protect, authorize } = require('../middlewares/auth');

// All superadmin routes — no tenant context needed
router.use(protect);
router.use(authorize('superadmin'));

router.get('/stats',       getOverviewStats);
router.route('/')
  .get(getTenants)
  .post(createTenant);

router.route('/:id')
  .get(getTenant)
  .put(updateTenant);

router.patch('/:id/toggle-status', toggleTenantStatus);

module.exports = router;
