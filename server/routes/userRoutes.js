const express = require('express');
const router = express.Router();
const {
  getUsers, getUser, updateUser, resetPassword, deleteUser
} = require('../controllers/userController');
const { protect, authorize } = require('../middlewares/auth');

router.use(protect);

router.route('/')
  .get(authorize('admin', 'manager'), getUsers);

router.use(authorize('admin'));

router.route('/:id')
  .get(getUser)
  .put(updateUser)
  .delete(deleteUser);

router.post('/:id/reset-password', resetPassword);

module.exports = router;
