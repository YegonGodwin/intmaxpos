const express = require('express');
const router = express.Router();
const {
  verifyOverridePin,
  getAuditLogs,
  getAuditStats
} = require('../controllers/auditController');
const { protect, authorize } = require('../middlewares/auth');

router.use(protect);

// Cashiers or any authenticated user can submit an override PIN to authorize a sensitive action
router.post('/verify-override-pin', verifyOverridePin);

// Only admins and managers can view audit logs and audit statistics
router.get('/', authorize('admin', 'manager', 'superadmin'), getAuditLogs);
router.get('/stats', authorize('admin', 'manager', 'superadmin'), getAuditStats);

module.exports = router;
