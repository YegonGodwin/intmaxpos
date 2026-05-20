const express = require('express');
const router = express.Router();
const { register, login, getMe } = require('../controllers/authController');
const { protect, authorize } = require('../middlewares/auth');
const validate = require('../middlewares/validate');
const { authSchemas } = require('../utils/validators');

router.post('/register', protect, authorize('admin'), validate(authSchemas.register), register);
router.post('/login', validate(authSchemas.login), login);
router.get('/me', protect, getMe);

module.exports = router;
