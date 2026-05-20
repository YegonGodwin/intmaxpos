const express = require('express');
const router = express.Router();
const {
  getCategories, createCategory, updateCategory, deleteCategory
} = require('../controllers/categoryController');
const { protect, authorize } = require('../middlewares/auth');

router.use(protect);

router.route('/')
  .get(getCategories)
  .post(authorize('admin', 'manager'), createCategory);

router.route('/:id')
  .put(authorize('admin', 'manager'), updateCategory)
  .delete(authorize('admin'), deleteCategory);

module.exports = router;
