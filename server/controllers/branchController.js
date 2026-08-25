const { Branch, User, ProductBranchStock, Product, Sale, sequelize } = require('../models');
const { Op } = require('sequelize');
const { initializeBranchProductStocks } = require('../services/branchStockService');

const normalizePayload = (body) => ({
  name:          body.name?.trim(),
  code:          body.code?.trim(),
  managerName:   body.managerName?.trim()   || null,
  phone:         body.phone?.trim()         || null,
  email:         body.email?.trim()         || null,
  address:       body.address?.trim()       || null,
  city:          body.city?.trim()          || null,
  registerCount: Number(body.registerCount  ?? 1),
  status:        body.status               || 'active',
  notes:         body.notes?.trim()         || null
});

// @desc  Get all branches
exports.getBranches = async (req, res) => {
  try {
    const tenantId = req.tenant?.id;
    const { search, status } = req.query;
    const where = {};

    if (tenantId) where.tenantId = tenantId;

    if (req.user.role !== 'admin') {
      if (!req.user.branchId) return res.json([]);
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
    const tenantId = req.tenant?.id;
    if (req.user.role !== 'admin' && String(req.user.branchId) !== String(req.params.id)) {
      return res.status(403).json({ message: 'Not authorized to access this branch' });
    }
    const where = { id: req.params.id };
    if (tenantId) where.tenantId = tenantId;
    const branch = await Branch.findOne({ where });
    if (!branch) return res.status(404).json({ message: 'Branch not found' });
    res.json(branch);
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

// @desc  Create branch
exports.createBranch = async (req, res) => {
  try {
    const tenantId = req.tenant?.id;
    const payload = { ...normalizePayload(req.body), tenantId };

    if (!payload.name || !payload.code) {
      return res.status(400).json({ message: 'Branch name and code are required' });
    }

    const branch = await Branch.create(payload);

    // Register every active tenant product in this new branch at 0 stock so its
    // inventory page lists the full catalog immediately (mirrors what happens
    // for every branch when a product is created). Best-effort: never fail the
    // branch creation because of backfill issues.
    try {
      await initializeBranchProductStocks(branch.id, { tenantId });
    } catch (backfillErr) {
      console.warn(`New-branch stock backfill failed for ${branch.name}:`, backfillErr.message);
    }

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
    const tenantId = req.tenant?.id;
    if (
      req.user.role !== 'admin' &&
      (req.user.role !== 'manager' || String(req.user.branchId) !== String(req.params.id))
    ) {
      return res.status(403).json({ message: 'Not authorized to update this branch' });
    }

    const where = { id: req.params.id };
    if (tenantId) where.tenantId = tenantId;
    const branch = await Branch.findOne({ where });
    if (!branch) return res.status(404).json({ message: 'Branch not found' });

    let payload = normalizePayload(req.body);
    if (!payload.name || !payload.code) {
      return res.status(400).json({ message: 'Branch name and code are required' });
    }

    if (req.user.role === 'manager') {
      payload = { phone: payload.phone, email: payload.email, address: payload.address, notes: payload.notes };
    }

    await branch.update(payload);

    if (req.user.role === 'admin') {
      const newManagerId = req.body.managerId || null;
      if (newManagerId) {
        await User.update({ branchId: null }, { where: { branchId: branch.id, role: 'manager' } });
        const manager = await User.findByPk(newManagerId);
        if (manager && manager.role === 'manager') await manager.update({ branchId: branch.id });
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
    const tenantId = req.tenant?.id;
    const where = { id: req.params.id };
    if (tenantId) where.tenantId = tenantId;
    const branch = await Branch.findOne({ where });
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
    const tenantId = req.tenant?.id;
    const where = { id: req.params.id };
    if (tenantId) where.tenantId = tenantId;
    const branch = await Branch.findOne({ where });
    if (!branch) return res.status(404).json({ message: 'Branch not found' });
    await branch.update({ status: branch.status === 'active' ? 'inactive' : 'active' });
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
    const where = { branchId: req.params.id, isActive: true };
    if (req.tenant?.id) where.tenantId = req.tenant.id;
    const staff = await User.findAll({
      where,
      attributes: { exclude: ['password'] },
      order: [['role', 'ASC'], ['username', 'ASC']]
    });
    res.json(staff);
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

// @desc  Assign a user to this branch
exports.assignUserToBranch = async (req, res) => {
  try {
    if (req.user.role !== 'admin' && String(req.user.branchId) !== String(req.params.id)) {
      return res.status(403).json({ message: 'Not authorized to assign staff to this branch' });
    }

    const { userId } = req.body;
    const tenantId   = req.tenant?.id;
    const branchWhere = { id: req.params.id };
    if (tenantId) branchWhere.tenantId = tenantId;
    const branch = await Branch.findOne({ where: branchWhere });
    if (!branch) return res.status(404).json({ message: 'Branch not found' });

    const userWhere = { id: userId };
    if (tenantId) userWhere.tenantId = tenantId;
    const user = await User.findOne({ where: userWhere });
    if (!user) return res.status(404).json({ message: 'User not found' });

    await user.update({ branchId: req.params.id });
    const updated = await User.findByPk(userId, { attributes: { exclude: ['password'] } });
    res.json(updated);
  } catch (error) {
    res.status(400).json({ message: error.message });
  }
};

// @desc  Unassign a user from this branch
exports.unassignUserFromBranch = async (req, res) => {
  try {
    if (req.user.role !== 'admin' && String(req.user.branchId) !== String(req.params.id)) {
      return res.status(403).json({ message: 'Not authorized to unassign staff from this branch' });
    }

    const tenantId = req.tenant?.id;
    const userWhere = { id: req.params.userId };
    if (tenantId) userWhere.tenantId = tenantId;
    const user = await User.findOne({ where: userWhere });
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
    const tenantId = req.tenant?.id;
    const where = { id: req.params.id };
    if (tenantId) where.tenantId = tenantId;
    const branch = await Branch.findOne({ where });
    if (!branch) return res.status(404).json({ message: 'Branch not found' });

    const stockRecords = await ProductBranchStock.findAll({
      where: { branchId: req.params.id },
      include: [{ model: Product, where: { isActive: true }, attributes: ['price', 'minStockLevel'] }]
    });

    const totalSkus       = stockRecords.length;
    const inventoryValue  = stockRecords.reduce((sum, r) => sum + (r.stockQuantity * parseFloat(r.Product.price)), 0);
    const lowStockCount   = stockRecords.filter(r => r.stockQuantity > 0 && r.stockQuantity <= r.Product.minStockLevel).length;
    const outOfStockCount = stockRecords.filter(r => r.stockQuantity === 0).length;

    const now        = new Date();
    const todayStart = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    const monthStart = new Date(now.getFullYear(), now.getMonth(), 1);

    const saleWhere = (from) => {
      const w = { branchId: req.params.id, status: 'completed', createdAt: { [Op.gte]: from } };
      if (tenantId) w.tenantId = tenantId;
      return w;
    };

    const [todaySales, monthSales] = await Promise.all([
      Sale.findAll({
        where: saleWhere(todayStart),
        attributes: [
          [sequelize.fn('SUM', sequelize.col('totalAmount')), 'revenue'],
          [sequelize.fn('COUNT', sequelize.col('id')), 'count']
        ],
        raw: true
      }),
      Sale.findAll({
        where: saleWhere(monthStart),
        attributes: [
          [sequelize.fn('SUM', sequelize.col('totalAmount')), 'revenue'],
          [sequelize.fn('COUNT', sequelize.col('id')), 'count']
        ],
        raw: true
      })
    ]);

    res.json({
      inventory: { totalSkus, inventoryValue, lowStockCount, outOfStockCount },
      sales: {
        todayRevenue: parseFloat(todaySales[0]?.revenue ?? 0),
        todayOrders:  parseInt(todaySales[0]?.count    ?? 0),
        monthRevenue: parseFloat(monthSales[0]?.revenue ?? 0),
        monthOrders:  parseInt(monthSales[0]?.count    ?? 0)
      }
    });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};
