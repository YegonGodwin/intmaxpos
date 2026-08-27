const express = require('express');
const router = express.Router();
const {
  getCurrentShift,
  openShift,
  recordCashMovement,
  getXReport,
  closeShift,
  getShifts,
  getShift
} = require('../controllers/shiftController');
const { protect } = require('../middlewares/auth');

router.get('/current', protect, getCurrentShift);
router.post('/open', protect, openShift);
router.post('/movement', protect, recordCashMovement);
router.post('/close', protect, closeShift);
router.get('/:id/x-report', protect, getXReport);
router.get('/:id', protect, getShift);
router.get('/', protect, getShifts);

module.exports = router;
