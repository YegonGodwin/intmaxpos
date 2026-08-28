/**
 * reportController.js
 *
 * All report endpoints use Redis caching (via utils/cache.js) with a 2-minute
 * TTL. The cache is invalidated whenever a new sale is committed in
 * saleController.createSale, so reports never serve data more than 2 min stale
 * even if the invalidation call is missed.
 *
 * Cache falls back transparently to direct DB queries when Redis is unavailable.
 */

const { Sale, SaleItem, Product, Category, sequelize } = require('../models');
const { Op } = require('sequelize');
const { getCache, setCache, cacheKey } = require('../utils/cache');

// Default TTL for report cache entries (seconds)
const REPORT_CACHE_TTL = parseInt(process.env.REPORT_CACHE_TTL || '120', 10);

// ── Helpers ───────────────────────────────────────────────────────────────────

/**
 * Build the base Sale WHERE clause shared across all report endpoints.
 * Handles tenant scoping and non-admin branch restriction.
 * Returns null and sends a 403 response if the user is not allowed.
 */
function buildSaleWhere(req, res, extra = {}) {
  const where = { ...extra };

  if (req.tenant?.id) where.tenantId = req.tenant.id;

  if (req.user.role !== 'admin') {
    if (!req.user.branchId) {
      res.status(403).json({ message: 'You are not assigned to any branch. Contact an administrator.' });
      return null;
    }
    where.branchId = req.user.branchId;
  } else if (req.query.branchId) {
    where.branchId = req.query.branchId;
  }

  return where;
}

// ── Endpoints ─────────────────────────────────────────────────────────────────

// @desc    Sales summary — total revenue, count, discount, items sold, avg order
exports.getSalesSummary = async (req, res) => {
  try {
    const { startDate, endDate, branchId } = req.query;

    const baseWhere = buildSaleWhere(req, res, { status: 'completed' });
    if (!baseWhere) return; // 403 already sent

    if (startDate && endDate) {
      baseWhere.createdAt = {
        [Op.between]: [
          new Date(startDate),
          new Date(new Date(endDate).setHours(23, 59, 59, 999))
        ]
      };
    }

    // Cache key encodes all parameters that affect the result
    const key = cacheKey(
      req.tenant?.id || 'root',
      'reports', 'summary',
      startDate || 'all', endDate || 'all',
      req.user.role !== 'admin' ? req.user.branchId : (branchId || 'all')
    );

    const cached = await getCache(key);
    if (cached) return res.json(cached);

    const [summary, itemsResult] = await Promise.all([
      Sale.findAll({
        where: baseWhere,
        attributes: [
          [sequelize.fn('SUM', sequelize.col('totalAmount')),   'totalRevenue'],
          [sequelize.fn('COUNT', sequelize.col('Sale.id')),     'totalSalesCount'],
          [sequelize.fn('SUM', sequelize.col('discountAmount')),'totalDiscount']
        ],
        raw: true
      }),
      SaleItem.findAll({
        attributes: [[sequelize.fn('SUM', sequelize.col('SaleItem.quantity')), 'itemsSold']],
        include: [{ model: Sale, attributes: [], where: baseWhere, required: true }],
        raw: true
      })
    ]);

    const totalRevenue    = Number(summary[0]?.totalRevenue    ?? 0);
    const totalSalesCount = Number(summary[0]?.totalSalesCount ?? 0);
    const totalDiscount   = Number(summary[0]?.totalDiscount   ?? 0);
    const itemsSold       = Number(itemsResult[0]?.itemsSold   ?? 0);
    const avgOrderValue   = totalSalesCount > 0 ? totalRevenue / totalSalesCount : 0;

    const result = { totalRevenue, totalSalesCount, totalDiscount, itemsSold, avgOrderValue };

    await setCache(key, result, REPORT_CACHE_TTL);
    res.json(result);
  } catch (error) {
    console.error('getSalesSummary Error:', error);
    res.status(500).json({ message: error.message });
  }
};

// @desc    Top selling products by quantity and revenue
exports.getTopProducts = async (req, res) => {
  try {
    const { limit: qLimit, branchId } = req.query;
    const limit = parseInt(qLimit) || 5;

    const saleWhere = buildSaleWhere(req, res);
    if (!saleWhere) return;

    const key = cacheKey(
      req.tenant?.id || 'root',
      'reports', 'top-products',
      limit,
      req.user.role !== 'admin' ? req.user.branchId : (branchId || 'all')
    );

    const cached = await getCache(key);
    if (cached) return res.json(cached);

    const topProducts = await SaleItem.findAll({
      attributes: [
        'productId',
        [sequelize.fn('SUM', sequelize.col('SaleItem.quantity')),   'totalSold'],
        [sequelize.fn('SUM', sequelize.col('SaleItem.totalPrice')), 'totalRevenue']
      ],
      include: [
        { model: Product, attributes: ['name', 'sku'] },
        { model: Sale, attributes: [], where: saleWhere, required: true }
      ],
      group:    ['SaleItem.productId', 'Product.id', 'Product.name', 'Product.sku'],
      order:    [[sequelize.literal('"totalSold"'), 'DESC']],
      limit,
      subQuery: false
    });

    await setCache(key, topProducts, REPORT_CACHE_TTL);
    res.json(topProducts);
  } catch (error) {
    console.error('getTopProducts Error:', error);
    res.status(500).json({ message: error.message });
  }
};

// @desc    Low stock alerts — products at or below their minStockLevel
exports.getLowStockAlerts = async (req, res) => {
  try {
    const { branchId } = req.query;

    if (req.user.role !== 'admin' && !req.user.branchId) {
      return res.status(403).json({ message: 'You are not assigned to any branch. Contact an administrator.' });
    }

    const activeBranchId = req.user.role !== 'admin' ? req.user.branchId : branchId;

    const key = cacheKey(
      req.tenant?.id || 'root',
      'reports', 'low-stock',
      activeBranchId || 'global'
    );

    const cached = await getCache(key);
    if (cached) return res.json(cached);

    const { ProductBranchStock, Branch } = require('../models');

    const products = await Product.findAll({
      where: {
        isActive: true,
        ...(req.tenant?.id ? { tenantId: req.tenant.id } : {}),
        ...(!activeBranchId && {
          stockQuantity: { [Op.lte]: sequelize.col('minStockLevel') }
        })
      },
      include: [
        Category,
        ...(activeBranchId ? [{
          model: ProductBranchStock,
          where: {
            branchId: activeBranchId,
            stockQuantity: { [Op.lte]: sequelize.col('Product.minStockLevel') }
          },
          required: true
        }] : [])
      ]
    });

    // Low-stock TTL is shorter — stock changes frequently
    await setCache(key, products, 60);
    res.json(products);
  } catch (error) {
    console.error('getLowStockAlerts Error:', error);
    res.status(500).json({ message: error.message });
  }
};

// @desc    Revenue breakdown by payment method
exports.getPaymentMethodBreakdown = async (req, res) => {
  try {
    const { startDate, endDate, branchId } = req.query;

    const where = buildSaleWhere(req, res, {
      status: { [Op.in]: ['completed', 'partially_paid'] }
    });
    if (!where) return;

    if (startDate && endDate) {
      where.createdAt = { [Op.between]: [new Date(startDate), new Date(endDate)] };
    }

    const key = cacheKey(
      req.tenant?.id || 'root',
      'reports', 'payment-breakdown',
      startDate || 'all', endDate || 'all',
      req.user.role !== 'admin' ? req.user.branchId : (branchId || 'all')
    );

    const cached = await getCache(key);
    if (cached) return res.json(cached);

    const rows = await Sale.findAll({
      where,
      attributes: [
        'paymentMethod',
        [sequelize.fn('COUNT', sequelize.col('id')), 'count'],
        [sequelize.fn('SUM',   sequelize.col('totalAmount')), 'revenue']
      ],
      group: ['paymentMethod'],
      raw: true
    });

    await setCache(key, rows, REPORT_CACHE_TTL);
    res.json(rows);
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

// @desc    Revenue breakdown by product category
exports.getCategoryRevenue = async (req, res) => {
  try {
    const { startDate, endDate, branchId } = req.query;

    const saleWhere = buildSaleWhere(req, res, {
      status: { [Op.in]: ['completed', 'partially_paid'] }
    });
    if (!saleWhere) return;

    if (startDate && endDate) {
      saleWhere.createdAt = { [Op.between]: [new Date(startDate), new Date(endDate)] };
    }

    const key = cacheKey(
      req.tenant?.id || 'root',
      'reports', 'category-revenue',
      startDate || 'all', endDate || 'all',
      req.user.role !== 'admin' ? req.user.branchId : (branchId || 'all')
    );

    const cached = await getCache(key);
    if (cached) return res.json(cached);

    const rows = await SaleItem.findAll({
      attributes: [
        [sequelize.fn('SUM', sequelize.col('SaleItem.totalPrice')), 'revenue'],
        [sequelize.fn('SUM', sequelize.col('SaleItem.quantity')),   'unitsSold']
      ],
      include: [
        { model: Sale, attributes: [], where: saleWhere, required: true },
        { model: Product, attributes: [], include: [{ model: Category, attributes: ['name'] }] }
      ],
      group: ['Product->Category.id', 'Product->Category.name'],
      raw:   true,
      nest:  true
    });

    const result = rows.map(r => ({
      category: r['Product.Category.name'] || r.Product?.Category?.name || 'Uncategorized',
      revenue:  r.revenue,
      unitsSold: r.unitsSold
    }));

    await setCache(key, result, REPORT_CACHE_TTL);
    res.json(result);
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

// @desc    Daily sales trend for the last N days
exports.getSalesTrends = async (req, res) => {
  try {
    const { days: qDays, branchId } = req.query;
    const days = parseInt(qDays) || 7;

    const dateLimit = new Date();
    dateLimit.setDate(dateLimit.getDate() - days);

    const where = buildSaleWhere(req, res, {
      createdAt: { [Op.gte]: dateLimit }
    });
    if (!where) return;

    const key = cacheKey(
      req.tenant?.id || 'root',
      'reports', 'trends',
      days,
      req.user.role !== 'admin' ? req.user.branchId : (branchId || 'all')
    );

    const cached = await getCache(key);
    if (cached) return res.json(cached);

    const trends = await Sale.findAll({
      where,
      attributes: [
        [sequelize.fn('date_trunc', 'day', sequelize.col('createdAt')), 'date'],
        [sequelize.fn('SUM', sequelize.col('totalAmount')), 'dailyRevenue']
      ],
      group: [sequelize.fn('date_trunc', 'day', sequelize.col('createdAt'))],
      order: [[sequelize.fn('date_trunc', 'day', sequelize.col('createdAt')), 'ASC']],
      raw: true
    });

    await setCache(key, trends, REPORT_CACHE_TTL);
    res.json(trends);
  } catch (error) {
    console.error('getSalesTrends Error:', error);
    res.status(500).json({ message: error.message });
  }
};
