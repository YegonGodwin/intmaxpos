const express = require('express');
const router = express.Router();
const {
  getBranches, getBranch, createBranch, updateBranch, deleteBranch,
  toggleBranchStatus, getBranchStaff, assignUserToBranch,
  unassignUserFromBranch, getBranchStats
} = require('../controllers/branchController');
const { protect, authorize } = require('../middlewares/auth');

router.use(protect);

router.route('/')
  .get(authorize('admin', 'manager'), getBranches)
  .post(authorize('admin'), createBranch);

router.route('/:id')
  .get(authorize('admin', 'manager'), getBranch)
  .put(authorize('admin'), updateBranch)
  .delete(authorize('admin'), deleteBranch);

router.patch('/:id/toggle-status', authorize('admin'), toggleBranchStatus);
router.get('/:id/stats',           authorize('admin'), getBranchStats);
router.get('/:id/staff',           authorize('admin'), getBranchStaff);
router.post('/:id/staff',          authorize('admin'), assignUserToBranch);
router.delete('/:id/staff/:userId',authorize('admin'), unassignUserFromBranch);

module.exports = router;
