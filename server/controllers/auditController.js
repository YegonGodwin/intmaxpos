const { AuditLog, User, Branch } = require('../models');
const { Op } = require('sequelize');

// @desc    Verify Manager Override PIN and automatically create an AuditLog entry
// @route   POST /api/audit-logs/verify-override-pin
exports.verifyOverridePin = async (req, res) => {
  try {
    const { pin, action, category = 'sale', severity = 'medium', reason, details = {}, branchId } = req.body;

    if (!pin || String(pin).trim() === '') {
      return res.status(400).json({ message: 'Manager PIN is required' });
    }

    if (!action) {
      return res.status(400).json({ message: 'Action name is required' });
    }

    if (!reason || String(reason).trim() === '') {
      return res.status(400).json({ message: 'Reason for override authorization is required' });
    }

    // Find all active managers, admins, and superadmins in this tenant
    const where = {
      isActive: true,
      role: { [Op.in]: ['superadmin', 'admin', 'manager'] },
      pin: { [Op.ne]: null }
    };

    // If request has a tenant context, scope to tenant (superadmins can also match)
    if (req.tenant?.id) {
      where[Op.or] = [
        { tenantId: req.tenant.id },
        { role: 'superadmin' }
      ];
    }

    const potentialManagers = await User.findAll({ where });

    let authorizingUser = null;
    const cleanPin = String(pin).trim();

    for (const manager of potentialManagers) {
      const isMatch = await manager.comparePin(cleanPin);
      if (isMatch) {
        authorizingUser = manager;
        break;
      }
    }

    if (!authorizingUser) {
      return res.status(401).json({ message: 'Invalid Manager Override PIN. Authorization failed.' });
    }

    // Determine target branch
    const targetBranchId = branchId || req.user.branchId || authorizingUser.branchId || null;

    // Create AuditLog entry
    const auditLog = await AuditLog.create({
      action: action.toUpperCase(),
      category,
      severity,
      reason: String(reason).trim(),
      details: typeof details === 'object' ? details : { raw: details },
      userId: req.user.id,
      authorizedById: authorizingUser.id,
      branchId: targetBranchId,
      tenantId: req.tenant?.id || null,
      ipAddress: req.ip || req.headers['x-forwarded-for'] || null
    });

    const fullLog = await AuditLog.findByPk(auditLog.id, {
      include: [
        { model: User, as: 'Performer', attributes: ['id', 'username', 'role', 'email'] },
        { model: User, as: 'Authorizer', attributes: ['id', 'username', 'role', 'email'] },
        { model: Branch, attributes: ['id', 'name', 'code'] }
      ]
    });

    res.status(200).json({
      success: true,
      message: `Action '${action}' authorized by ${authorizingUser.username} (${authorizingUser.role})`,
      authorizer: {
        id: authorizingUser.id,
        username: authorizingUser.username,
        role: authorizingUser.role,
        email: authorizingUser.email
      },
      auditLog: fullLog
    });
  } catch (error) {
    console.error('verifyOverridePin error:', error);
    res.status(500).json({ message: error.message || 'Failed to verify manager PIN' });
  }
};

// @desc    Get all audit logs with pagination and filters
// @route   GET /api/audit-logs
exports.getAuditLogs = async (req, res) => {
  try {
    const {
      page = 1,
      limit = 50,
      action,
      category,
      severity,
      branchId,
      userId,
      authorizedById,
      startDate,
      endDate,
      search
    } = req.query;

    const where = {};

    if (req.tenant?.id) {
      where.tenantId = req.tenant.id;
    }

    if (action && action !== 'ALL') {
      where.action = action;
    }

    if (category && category !== 'ALL') {
      where.category = category;
    }

    if (severity && severity !== 'ALL') {
      where.severity = severity;
    }

    if (branchId && branchId !== 'ALL') {
      where.branchId = branchId;
    }

    if (userId) {
      where.userId = userId;
    }

    if (authorizedById) {
      where.authorizedById = authorizedById;
    }

    if (startDate || endDate) {
      where.createdAt = {};
      if (startDate) where.createdAt[Op.gte] = new Date(startDate);
      if (endDate) {
        const end = new Date(endDate);
        end.setHours(23, 59, 59, 999);
        where.createdAt[Op.lte] = end;
      }
    }

    if (search && search.trim()) {
      where[Op.or] = [
        { action: { [Op.iLike]: `%${search.trim()}%` } },
        { reason: { [Op.iLike]: `%${search.trim()}%` } }
      ];
    }

    const offset = (parseInt(page, 10) - 1) * parseInt(limit, 10);

    const { count, rows } = await AuditLog.findAndCountAll({
      where,
      include: [
        { model: User, as: 'Performer', attributes: ['id', 'username', 'role', 'email'] },
        { model: User, as: 'Authorizer', attributes: ['id', 'username', 'role', 'email'] },
        { model: Branch, attributes: ['id', 'name', 'code'] }
      ],
      order: [['createdAt', 'DESC']],
      limit: parseInt(limit, 10),
      offset: parseInt(offset, 10)
    });

    res.json({
      total: count,
      page: parseInt(page, 10),
      totalPages: Math.ceil(count / parseInt(limit, 10)),
      logs: rows
    });
  } catch (error) {
    console.error('getAuditLogs error:', error);
    res.status(500).json({ message: error.message || 'Failed to fetch audit logs' });
  }
};

// @desc    Get summary statistics of sensitive actions
// @route   GET /api/audit-logs/stats
exports.getAuditStats = async (req, res) => {
  try {
    const { branchId, startDate, endDate } = req.query;
    const where = {};

    if (req.tenant?.id) where.tenantId = req.tenant.id;
    if (branchId && branchId !== 'ALL') where.branchId = branchId;

    if (startDate || endDate) {
      where.createdAt = {};
      if (startDate) where.createdAt[Op.gte] = new Date(startDate);
      if (endDate) {
        const end = new Date(endDate);
        end.setHours(23, 59, 59, 999);
        where.createdAt[Op.lte] = end;
      }
    }

    const totalLogs = await AuditLog.count({ where });

    const voidsCount = await AuditLog.count({
      where: { ...where, action: { [Op.in]: ['ITEM_VOID', 'CART_CLEAR'] } }
    });

    const discountsCount = await AuditLog.count({
      where: { ...where, action: { [Op.in]: ['MANUAL_DISCOUNT', 'LINE_DISCOUNT', 'DISCOUNT_OVERRIDE'] } }
    });

    const priceOverridesCount = await AuditLog.count({
      where: { ...where, action: 'PRICE_OVERRIDE' }
    });

    const drawerOpensCount = await AuditLog.count({
      where: { ...where, action: 'NO_SALE_DRAWER_OPEN' }
    });

    res.json({
      totalLogs,
      voidsCount,
      discountsCount,
      priceOverridesCount,
      drawerOpensCount
    });
  } catch (error) {
    console.error('getAuditStats error:', error);
    res.status(500).json({ message: error.message || 'Failed to fetch audit stats' });
  }
};
