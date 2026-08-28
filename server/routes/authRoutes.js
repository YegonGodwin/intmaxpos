const express  = require('express');
const router   = express.Router();
const { login, register, getMe, updateMyPin, getTenantConfig, updateTenantConfig } = require('../controllers/authController');
const { protect, authorize } = require('../middlewares/auth');
const { authLimiter } = require('../middlewares/rateLimit');

// Public — auth limiter applied for brute-force protection
router.post('/login',    authLimiter, login);
router.post('/register', authLimiter, register);

// Public — frontend boots this on every page load to get branding/config
router.get('/tenant-config', getTenantConfig);

// Protected
router.get('/me', protect, getMe);
router.put('/me/pin', protect, updateMyPin);

// Admin-only: update this tenant's config from the Settings page
router.put('/tenant-config', protect, authorize('admin'), updateTenantConfig);

module.exports = router;
