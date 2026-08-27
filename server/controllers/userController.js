const { User, Branch } = require('../models');
const { Op } = require('sequelize');

// Superadmin accounts are system-level users: they must be invisible and
// immutable to tenant-level admins/managers. Only a superadmin may manage them.
const canAccessUser = (requester, target) =>
  target.role !== 'superadmin' || requester.role === 'superadmin';

// @desc  Get all users (scoped to tenant)
exports.getUsers = async (req, res) => {
  try {
    const tenantId = req.tenant?.id;
    const where = {};
    if (tenantId) where.tenantId = tenantId;
    if (req.user.role === 'manager') {
      where.role = { [Op.in]: ['cashier', 'manager'] };
    } else if (req.user.role !== 'superadmin') {
      // Hide superadmin accounts from tenant admins
      where.role = { [Op.ne]: 'superadmin' };
    }
    const users = await User.findAll({
      where,
      attributes: { exclude: ['password'] },
      include: [{ model: Branch, required: false }],
      order: [['createdAt', 'DESC']]
    });

    const safeUsers = users.map(u => {
      const plain = u.toJSON();
      plain.hasPin = Boolean(plain.pin);
      delete plain.pin;
      return plain;
    });

    res.json(safeUsers);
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

    // Never expose superadmin details to tenant admins (404 avoids leaking existence)
    if (!canAccessUser(req.user, user)) {
      return res.status(404).json({ message: 'User not found' });
    }

    const plain = user.toJSON();
    plain.hasPin = Boolean(plain.pin);
    delete plain.pin;

    res.json(plain);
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

    // Superadmin accounts cannot be modified (deactivated, demoted, renamed, etc.)
    // by tenant-level admins.
    if (!canAccessUser(req.user, user)) {
      return res.status(403).json({ message: 'Superadmin accounts cannot be modified' });
    }

    if (req.user.id === user.id && req.body.isActive === false) {
      return res.status(400).json({ message: 'You cannot deactivate your own account' });
    }

    const { username, email, role, isActive, branchId, pin } = req.body;
    const updateData = {
      username,
      email,
      role,
      isActive,
      branchId: branchId === '' ? null : (branchId || null)
    };

    if (pin !== undefined) {
      updateData.pin = pin ? String(pin).trim() : null;
    }

    await user.update(updateData);

    const updated = await User.findByPk(user.id, {
      attributes: { exclude: ['password'] },
      include: [{ model: Branch, required: false }]
    });

    const plain = updated.toJSON();
    plain.hasPin = Boolean(plain.pin);
    delete plain.pin;

    res.json(plain);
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

    // Prevent tenant admins from taking over a superadmin account
    if (!canAccessUser(req.user, user)) {
      return res.status(403).json({ message: 'Superadmin accounts cannot be modified' });
    }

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

// @desc  Set or reset user override PIN (admin only)
exports.setUserPin = async (req, res) => {
  try {
    const tenantId = req.tenant?.id;
    const where = { id: req.params.id };
    if (tenantId) where.tenantId = tenantId;
    const user = await User.findOne({ where });
    if (!user) return res.status(404).json({ message: 'User not found' });

    if (!canAccessUser(req.user, user)) {
      return res.status(403).json({ message: 'Superadmin accounts cannot be modified' });
    }

    const { pin } = req.body;
    if (pin && (String(pin).length < 4 || String(pin).length > 8)) {
      return res.status(400).json({ message: 'PIN must be between 4 and 8 numeric digits' });
    }

    await user.update({ pin: pin ? String(pin).trim() : null });
    res.json({ message: pin ? 'Manager PIN set successfully' : 'Manager PIN removed successfully' });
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

    // Superadmin accounts cannot be deactivated/deleted by tenant-level admins.
    if (!canAccessUser(req.user, user)) {
      return res.status(403).json({ message: 'Superadmin accounts cannot be deactivated' });
    }

    if (req.user.id === user.id) {
      return res.status(400).json({ message: 'You cannot delete your own account' });
    }

    await user.update({ isActive: false });
    res.json({ message: 'User deactivated' });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};
