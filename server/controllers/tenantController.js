const { Tenant, User, Branch, Sale, Product, sequelize } = require('../models');
const { Op } = require('sequelize');
const { invalidateTenantCache } = require('../utils/tenantCache');

// ─── List all tenants ─────────────────────────────────────────────────────────
exports.getTenants = async (req, res) => {
  try {
    const { search, plan, isActive } = req.query;
    const where = {};

    if (search) {
      where[Op.or] = [
        { name:      { [Op.iLike]: `%${search}%` } },
        { subdomain: { [Op.iLike]: `%${search}%` } },
        { email:     { [Op.iLike]: `%${search}%` } }
      ];
    }
    if (plan)     where.plan     = plan;
    if (isActive !== undefined) where.isActive = isActive === 'true';

    const tenants = await Tenant.findAll({
      where,
      order: [['createdAt', 'DESC']]
    });

    // Attach lightweight stats to each tenant
    const result = await Promise.all(
      tenants.map(async (t) => {
        const [userCount, branchCount] = await Promise.all([
          User.count({ where: { tenantId: t.id } }),
          Branch.count({ where: { tenantId: t.id } })
        ]);
        return { ...t.toJSON(), _stats: { userCount, branchCount } };
      })
    );

    res.json(result);
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
};

// ─── Get single tenant ────────────────────────────────────────────────────────
exports.getTenant = async (req, res) => {
  try {
    const tenant = await Tenant.findByPk(req.params.id);
    if (!tenant) return res.status(404).json({ message: 'Tenant not found' });

    const [userCount, branchCount, productCount] = await Promise.all([
      User.count({ where: { tenantId: tenant.id } }),
      Branch.count({ where: { tenantId: tenant.id } }),
      Product.count({ where: { tenantId: tenant.id } })
    ]);

    res.json({ ...tenant.toJSON(), _stats: { userCount, branchCount, productCount } });
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
};

// ─── Create tenant + seed first admin user ────────────────────────────────────
exports.createTenant = async (req, res) => {
  const transaction = await sequelize.transaction();
  try {
    const {
      subdomain, name, businessName,
      currency, currencySymbol, vatRate, vatEnabled,
      primaryColor, logoUrl,
      receiptHeader, receiptFooter,
      phone, email, address, taxPin,
      plan, trialEndsAt, notes,
      // First admin user and the tenant's operational starting point
      adminUsername, adminEmail, adminPassword,
      firstBranchName, firstBranchCode
    } = req.body;

    if (!subdomain || !name || !adminUsername || !adminEmail || !adminPassword || !firstBranchName || !firstBranchCode) {
      await transaction.rollback();
      return res.status(400).json({ message: 'Business, owner account, and first branch details are required' });
    }
    if (String(adminPassword).length < 8) {
      await transaction.rollback();
      return res.status(400).json({ message: 'The owner password must be at least 8 characters' });
    }

    // Check subdomain uniqueness
    const exists = await Tenant.findOne({ where: { subdomain }, transaction });
    if (exists) {
      await transaction.rollback();
      return res.status(400).json({ message: `Subdomain "${subdomain}" is already taken` });
    }

    const tenant = await Tenant.create({
      subdomain,
      name,
      businessName:  businessName  || name,
      currency:      currency      || 'KES',
      currencySymbol:currencySymbol|| 'Ksh',
      vatRate:       vatRate       !== undefined ? vatRate : 0.16,
      vatEnabled:    vatEnabled    !== undefined ? vatEnabled : true,
      primaryColor:  primaryColor  || '#f26722',
      logoUrl:       logoUrl       || null,
      receiptHeader: receiptHeader || name,
      receiptFooter: receiptFooter || 'Thank you for your business!',
      phone:         phone         || null,
      email:         email         || null,
      address:       address       || null,
      taxPin:        taxPin        || null,
      plan:          plan          || 'trial',
      trialEndsAt:   trialEndsAt   || (plan === 'trial' || !plan ? new Date(Date.now() + 14 * 24 * 60 * 60 * 1000) : null),
      notes:         notes         || null,
      isActive:      true
    }, { transaction });

    const firstBranch = await Branch.create({
      name: firstBranchName.trim(),
      code: firstBranchCode.trim(),
      status: 'active',
      tenantId: tenant.id
    }, { transaction });

    // The model hook hashes the password before it is persisted.
    const adminUser = await User.create({
      username: adminUsername.trim(),
      email:    adminEmail.trim().toLowerCase(),
      password: adminPassword,
      role:     'admin',
      tenantId: tenant.id,
      branchId: firstBranch.id,
      isActive: true
    }, { transaction });

    await transaction.commit();

    res.status(201).json({
      tenant,
      adminUser: { id: adminUser.id, username: adminUser.username, email: adminUser.email },
      firstBranch: { id: firstBranch.id, name: firstBranch.name, code: firstBranch.code }
    });
  } catch (err) {
    await transaction.rollback();
    res.status(400).json({ message: err.message });
  }
};

// ─── Update tenant ────────────────────────────────────────────────────────────
exports.updateTenant = async (req, res) => {
  try {
    const tenant = await Tenant.findByPk(req.params.id);
    if (!tenant) return res.status(404).json({ message: 'Tenant not found' });

    const allowed = [
      'name', 'businessName', 'logoUrl', 'primaryColor',
      'currency', 'currencySymbol', 'vatRate', 'vatEnabled',
      'receiptHeader', 'receiptFooter',
      'phone', 'email', 'address', 'taxPin',
      'plan', 'trialEndsAt', 'notes', 'isActive'
    ];

    // Never allow changing the subdomain after creation
    const updates = {};
    for (const key of allowed) {
      if (Object.prototype.hasOwnProperty.call(req.body, key)) {
        updates[key] = req.body[key];
      }
    }

    await tenant.update(updates);
    // Evict from LRU cache so the next request picks up fresh data
    invalidateTenantCache(tenant.subdomain);
    res.json(tenant);
  } catch (err) {
    res.status(400).json({ message: err.message });
  }
};

// ─── Toggle tenant active status ──────────────────────────────────────────────
exports.toggleTenantStatus = async (req, res) => {
  try {
    const tenant = await Tenant.findByPk(req.params.id);
    if (!tenant) return res.status(404).json({ message: 'Tenant not found' });

    await tenant.update({ isActive: !tenant.isActive });
    // Evict from LRU cache immediately — a deactivated tenant must not
    // continue to pass the cache check for up to 5 min
    invalidateTenantCache(tenant.subdomain);
    res.json({ message: `Tenant ${tenant.isActive ? 'activated' : 'deactivated'}`, tenant });
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
};

// ─── Cross-tenant overview stats (superadmin dashboard) ──────────────────────
exports.getOverviewStats = async (req, res) => {
  try {
    const [totalTenants, activeTenants, totalUsers, totalSales] = await Promise.all([
      Tenant.count(),
      Tenant.count({ where: { isActive: true } }),
      User.count(),
      Sale.count()
    ]);

    // Revenue per tenant (last 30 days)
    const thirtyDaysAgo = new Date();
    thirtyDaysAgo.setDate(thirtyDaysAgo.getDate() - 30);

    const revenueByTenant = await Sale.findAll({
      where: {
        status: 'completed',
        createdAt: { [Op.gte]: thirtyDaysAgo }
      },
      attributes: [
        'tenantId',
        [sequelize.fn('SUM', sequelize.col('totalAmount')), 'revenue'],
        [sequelize.fn('COUNT', sequelize.col('id')), 'saleCount']
      ],
      group: ['tenantId'],
      raw: true
    });

    res.json({
      totalTenants,
      activeTenants,
      totalUsers,
      totalSales,
      revenueByTenant
    });
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
};
