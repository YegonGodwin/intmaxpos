const express = require('express');
const router = express.Router();
const {
  getBranches, getBranch, createBranch, updateBranch, deleteBranch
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

module.exports = router;
