const { Tenant, User, Branch, Sale, Product, sequelize } = require('../models');
const { Op } = require('sequelize');
const jwt = require('jsonwebtoken');
const bcrypt = require('bcryptjs');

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
      // First admin user fields
      adminUsername, adminEmail, adminPassword
    } = req.body;

    if (!subdomain || !name) {
      await transaction.rollback();
      return res.status(400).json({ message: 'subdomain and name are required' });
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
      trialEndsAt:   trialEndsAt   || null,
      notes:         notes         || null,
      isActive:      true
    }, { transaction });

    // Seed first admin user if credentials provided
    let adminUser = null;
    if (adminUsername && adminEmail && adminPassword) {
      const salt  = await bcrypt.genSalt(10);
      const hashed = await bcrypt.hash(adminPassword, salt);

      adminUser = await User.create({
        username: adminUsername.trim(),
        email:    adminEmail.trim().toLowerCase(),
        password: adminPassword,   // model hook will hash
        role:     'admin',
        tenantId: tenant.id,
        isActive: true
      }, { transaction });
    }

    await transaction.commit();

    res.status(201).json({
      tenant,
      adminUser: adminUser
        ? { id: adminUser.id, username: adminUser.username, email: adminUser.email }
        : null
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
