const { Branch, User, ProductBranchStock, Product, Sale, sequelize } = require('../models');
const { Op } = require('sequelize');

const normalizePayload = (body) => ({
  name: body.name?.trim(),
  code: body.code?.trim(),
  managerName: body.managerName?.trim() || null,
  phone: body.phone?.trim() || null,
  email: body.email?.trim() || null,
  address: body.address?.trim() || null,
  city: body.city?.trim() || null,
  registerCount: Number(body.registerCount ?? 1),
  status: body.status || 'active',
  notes: body.notes?.trim() || null
});

// @desc  Get all branches
exports.getBranches = async (req, res) => {
  try {
    const { search, status } = req.query;
    const where = {};

    if (req.user.role !== 'admin') {
      if (!req.user.branchId) {
        return res.json([]);
      }
      where.id = req.user.branchId;
    }

    if (status && status !== 'all') where.status = status;
    if (!status) where.status = 'active';

    if (search) {
      where[Op.or] = [
        { name: { [Op.iLike]: `%${search}%` } },
        { code: { [Op.iLike]: `%${search}%` } },
        { city: { [Op.iLike]: `%${search}%` } }
      ];
    }

    const branches = await Branch.findAll({
      where,
      order: [['status', 'ASC'], ['name', 'ASC']]
    });
    res.json(branches);
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

// @desc  Get single branch
exports.getBranch = async (req, res) => {
  try {
    if (req.user.role !== 'admin' && String(req.user.branchId) !== String(req.params.id)) {
      return res.status(403).json({ message: 'Not authorized to access this branch' });
    }
    const branch = await Branch.findByPk(req.params.id);
    if (!branch) return res.status(404).json({ message: 'Branch not found' });
    res.json(branch);
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

// @desc  Create branch
exports.createBranch = async (req, res) => {
  try {
    const payload = normalizePayload(req.body);
    if (!payload.name || !payload.code) {
      return res.status(400).json({ message: 'Branch name and code are required' });
    }

    const branch = await Branch.create(payload);

    // If a manager user was selected, assign them to this branch
    if (req.body.managerId) {
      const manager = await User.findByPk(req.body.managerId);
      if (manager && manager.role === 'manager') {
        await manager.update({ branchId: branch.id });
      }
    }

    res.status(201).json(branch);
  } catch (error) {
    res.status(400).json({ message: error.message });
  }
};

// @desc  Update branch
exports.updateBranch = async (req, res) => {
  try {
    if (req.user.role !== 'admin' && (req.user.role !== 'manager' || String(req.user.branchId) !== String(req.params.id))) {
      return res.status(403).json({ message: 'Not authorized to update this branch' });
    }

    const branch = await Branch.findByPk(req.params.id);
    if (!branch) return res.status(404).json({ message: 'Branch not found' });

    let payload = normalizePayload(req.body);
    if (!payload.name || !payload.code) {
      return res.status(400).json({ message: 'Branch name and code are required' });
    }
    
    // Managers can only update certain fields, prevent them from changing core config
    if (req.user.role === 'manager') {
      payload = {
        phone: payload.phone,
        email: payload.email,
        address: payload.address,
        notes: payload.notes
      };
    }

    await branch.update(payload);

    if (req.user.role === 'admin') {
      // Handle manager reassignment: unassign previous manager, assign new one
      const newManagerId = req.body.managerId || null;
      if (newManagerId) {
        // Unassign any existing manager for this branch
        await User.update({ branchId: null }, {
          where: { branchId: branch.id, role: 'manager' }
        });
        const manager = await User.findByPk(newManagerId);
        if (manager && manager.role === 'manager') {
          await manager.update({ branchId: branch.id });
        }
      }
    }

    res.json(branch);
  } catch (error) {
    res.status(400).json({ message: error.message });
  }
};

// @desc  Deactivate branch
exports.deleteBranch = async (req, res) => {
  try {
    const branch = await Branch.findByPk(req.params.id);
    if (!branch) return res.status(404).json({ message: 'Branch not found' });

    await branch.update({ status: 'inactive' });
    res.json({ message: 'Branch deactivated' });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

// @desc  Toggle branch active/inactive status
exports.toggleBranchStatus = async (req, res) => {
  try {
    const branch = await Branch.findByPk(req.params.id);
    if (!branch) return res.status(404).json({ message: 'Branch not found' });

    const newStatus = branch.status === 'active' ? 'inactive' : 'active';
    await branch.update({ status: newStatus });
    res.json(branch);
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

// @desc  Get staff assigned to a branch
exports.getBranchStaff = async (req, res) => {
  try {
    if (req.user.role !== 'admin' && String(req.user.branchId) !== String(req.params.id)) {
      return res.status(403).json({ message: 'Not authorized to view staff for this branch' });
    }
    const branch = await Branch.findByPk(req.params.id);
    if (!branch) return res.status(404).json({ message: 'Branch not found' });

    const staff = await User.findAll({
      where: { branchId: req.params.id, isActive: true },
      attributes: { exclude: ['password'] },
      order: [['role', 'ASC'], ['username', 'ASC']]
    });
    res.json(staff);
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

// @desc  Assign a user to this branch (updates user.branchId)
exports.assignUserToBranch = async (req, res) => {
  try {
    if (req.user.role !== 'admin' && String(req.user.branchId) !== String(req.params.id)) {
      return res.status(403).json({ message: 'Not authorized to assign staff to this branch' });
    }

    const { userId } = req.body;
    const branch = await Branch.findByPk(req.params.id);
    if (!branch) return res.status(404).json({ message: 'Branch not found' });

    const user = await User.findByPk(userId);
    if (!user) return res.status(404).json({ message: 'User not found' });

    await user.update({ branchId: req.params.id });

    const updated = await User.findByPk(userId, { attributes: { exclude: ['password'] } });
    res.json(updated);
  } catch (error) {
    res.status(400).json({ message: error.message });
  }
};

// @desc  Unassign a user from this branch (clears user.branchId)
exports.unassignUserFromBranch = async (req, res) => {
  try {
    if (req.user.role !== 'admin' && String(req.user.branchId) !== String(req.params.id)) {
      return res.status(403).json({ message: 'Not authorized to unassign staff from this branch' });
    }

    const user = await User.findByPk(req.params.userId);
    if (!user) return res.status(404).json({ message: 'User not found' });
    if (String(user.branchId) !== String(req.params.id)) {
      return res.status(400).json({ message: 'User is not assigned to this branch' });
    }

    await user.update({ branchId: null });
    const updated = await User.findByPk(req.params.userId, { attributes: { exclude: ['password'] } });
    res.json(updated);
  } catch (error) {
    res.status(400).json({ message: error.message });
  }
};

// @desc  Get inventory + sales snapshot for a branch
exports.getBranchStats = async (req, res) => {
  try {
    if (req.user.role !== 'admin' && String(req.user.branchId) !== String(req.params.id)) {
      return res.status(403).json({ message: 'Not authorized to view stats for this branch' });
    }
    const branch = await Branch.findByPk(req.params.id);
    if (!branch) return res.status(404).json({ message: 'Branch not found' });

    // Inventory snapshot
    const stockRecords = await ProductBranchStock.findAll({
      where: { branchId: req.params.id },
      include: [{ model: Product, where: { isActive: true }, attributes: ['price', 'minStockLevel'] }]
    });

    const totalSkus       = stockRecords.length;
    const inventoryValue  = stockRecords.reduce((sum, r) => sum + (r.stockQuantity * parseFloat(r.Product.price)), 0);
    const lowStockCount   = stockRecords.filter(r => r.stockQuantity > 0 && r.stockQuantity <= r.Product.minStockLevel).length;
    const outOfStockCount = stockRecords.filter(r => r.stockQuantity === 0).length;

    // Sales snapshot — today and this month
    const now       = new Date();
    const todayStart = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    const monthStart = new Date(now.getFullYear(), now.getMonth(), 1);

    const [todaySales, monthSales] = await Promise.all([
      Sale.findAll({
        where: { branchId: req.params.id, status: 'completed', createdAt: { [Op.gte]: todayStart } },
        attributes: [[sequelize.fn('SUM', sequelize.col('totalAmount')), 'revenue'], [sequelize.fn('COUNT', sequelize.col('id')), 'count']],
        raw: true
      }),
      Sale.findAll({
        where: { branchId: req.params.id, status: 'completed', createdAt: { [Op.gte]: monthStart } },
        attributes: [[sequelize.fn('SUM', sequelize.col('totalAmount')), 'revenue'], [sequelize.fn('COUNT', sequelize.col('id')), 'count']],
        raw: true
      })
    ]);

    res.json({
      inventory: { totalSkus, inventoryValue, lowStockCount, outOfStockCount },
      sales: {
        todayRevenue:  parseFloat(todaySales[0]?.revenue  ?? 0),
        todayOrders:   parseInt(todaySales[0]?.count      ?? 0),
        monthRevenue:  parseFloat(monthSales[0]?.revenue  ?? 0),
        monthOrders:   parseInt(monthSales[0]?.count      ?? 0),
      }
    });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};
