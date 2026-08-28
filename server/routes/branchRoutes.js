const express = require('express');
const router = express.Router();
const {
  getBranches, getBranch, createBranch, updateBranch, deleteBranch,
  toggleBranchStatus, getBranchStaff, assignUserToBranch,
  unassignUserFromBranch, getBranchStats
} = require('../controllers/branchController');
const { protect, authorize } = require('../middlewares/auth');
const { checkBranchLimit, checkTrialExpiry } = require('../middlewares/planGuard');

router.use(protect);
router.use(checkTrialExpiry);

router.route('/')
  .get(authorize('admin', 'manager', 'cashier'), getBranches)
  .post(authorize('admin'), checkBranchLimit, createBranch);

router.route('/:id')
  .get(authorize('admin', 'manager', 'cashier'), getBranch)
  .put(authorize('admin', 'manager'), updateBranch)
  .delete(authorize('admin'), deleteBranch);

router.patch('/:id/toggle-status', authorize('admin'), toggleBranchStatus);
router.get('/:id/stats',           authorize('admin', 'manager', 'cashier'), getBranchStats);
router.get('/:id/staff',           authorize('admin', 'manager', 'cashier'), getBranchStaff);
router.post('/:id/staff',          authorize('admin', 'manager'), assignUserToBranch);
router.delete('/:id/staff/:userId',authorize('admin', 'manager'), unassignUserFromBranch);

module.exports = router;
