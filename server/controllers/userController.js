const { User, Branch } = require('../models');
const { Op } = require('sequelize');

// @desc  Get all users (scoped to tenant)
exports.getUsers = async (req, res) => {
  try {
    const tenantId = req.tenant?.id;
    const where = {};
    if (tenantId) where.tenantId = tenantId;
    if (req.user.role === 'manager') {
      where.role = { [Op.in]: ['cashier', 'manager'] };
    }
    const users = await User.findAll({
      where,
      attributes: { exclude: ['password'] },
      include: [{ model: Branch, required: false }],
      order: [['createdAt', 'DESC']]
    });
    res.json(users);
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

// @desc  Get single user
exports.getUser = async (req, res) => {
  try {
    const tenantId = req.tenant?.id;
    const where = { id: req.params.id };
    if (tenantId) where.tenantId = tenantId;
    const user = await User.findOne({
      where,
      attributes: { exclude: ['password'] },
      include: [{ model: Branch, required: false }]
    });
    if (!user) return res.status(404).json({ message: 'User not found' });
    res.json(user);
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

// @desc  Update user
exports.updateUser = async (req, res) => {
  try {
    const tenantId = req.tenant?.id;
    const where = { id: req.params.id };
    if (tenantId) where.tenantId = tenantId;
    const user = await User.findOne({ where });
    if (!user) return res.status(404).json({ message: 'User not found' });

    if (req.user.id === user.id && req.body.isActive === false) {
      return res.status(400).json({ message: 'You cannot deactivate your own account' });
    }

    const { username, email, role, isActive, branchId } = req.body;
    await user.update({
      username,
      email,
      role,
      isActive,
      branchId: branchId === '' ? null : (branchId || null)
    });

    const updated = await User.findByPk(user.id, {
      attributes: { exclude: ['password'] },
      include: [{ model: Branch, required: false }]
    });
    res.json(updated);
  } catch (error) {
    res.status(400).json({ message: error.message });
  }
};

// @desc  Reset user password (admin only)
exports.resetPassword = async (req, res) => {
  try {
    const tenantId = req.tenant?.id;
    const where = { id: req.params.id };
    if (tenantId) where.tenantId = tenantId;
    const user = await User.findOne({ where });
    if (!user) return res.status(404).json({ message: 'User not found' });

    const { password } = req.body;
    if (!password || password.length < 6) {
      return res.status(400).json({ message: 'Password must be at least 6 characters' });
    }

    await user.update({ password });
    res.json({ message: 'Password reset successfully' });
  } catch (error) {
    res.status(400).json({ message: error.message });
  }
};

// @desc  Delete user (soft delete)
exports.deleteUser = async (req, res) => {
  try {
    const tenantId = req.tenant?.id;
    const where = { id: req.params.id };
    if (tenantId) where.tenantId = tenantId;
    const user = await User.findOne({ where });
    if (!user) return res.status(404).json({ message: 'User not found' });

    if (req.user.id === user.id) {
      return res.status(400).json({ message: 'You cannot delete your own account' });
    }

    await user.update({ isActive: false });
    res.json({ message: 'User deactivated' });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};
