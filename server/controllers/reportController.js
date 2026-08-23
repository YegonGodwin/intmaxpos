const { Sale, SaleItem, Product, Category, sequelize } = require('../models');
const { Op } = require('sequelize');

// @desc    Get sales summary (total sales, count) for a date range
exports.getSalesSummary = async (req, res) => {
  try {
    const { startDate, endDate, branchId } = req.query;
    
    const where = { status: 'completed' };
    if (startDate && endDate) {
      where.createdAt = {
        [Op.between]: [new Date(startDate), new Date(new Date(endDate).setHours(23, 59, 59, 999))]
      };
    }

    if (req.tenant?.id) where.tenantId = req.tenant.id;

    if (req.user.role !== 'admin') {
      if (!req.user.branchId) {
        return res.status(403).json({ message: 'You are not assigned to any branch. Contact an administrator.' });
      }
      where.branchId = req.user.branchId;
    } else if (branchId) {
      where.branchId = branchId;
    }

    const [summary, itemsResult] = await Promise.all([
      Sale.findAll({
        where,
        attributes: [
          [sequelize.fn('SUM', sequelize.col('totalAmount')), 'totalRevenue'],
          [sequelize.fn('COUNT', sequelize.col('Sale.id')), 'totalSalesCount'],
          [sequelize.fn('SUM', sequelize.col('discountAmount')), 'totalDiscount'],
        ],
        raw: true,
      }),
      SaleItem.findAll({
        attributes: [[sequelize.fn('SUM', sequelize.col('SaleItem.quantity')), 'itemsSold']],
        include: [{ model: Sale, attributes: [], where, required: true }],
        raw: true,
      }),
    ]);

    const totalRevenue    = Number(summary[0]?.totalRevenue   ?? 0);
    const totalSalesCount = Number(summary[0]?.totalSalesCount ?? 0);
    const totalDiscount   = Number(summary[0]?.totalDiscount  ?? 0);
    const itemsSold       = Number(itemsResult[0]?.itemsSold  ?? 0);
    const avgOrderValue   = totalSalesCount > 0 ? totalRevenue / totalSalesCount : 0;

    res.json({ totalRevenue, totalSalesCount, totalDiscount, itemsSold, avgOrderValue });
  } catch (error) {
    console.error('getSalesSummary Error:', error);
    res.status(500).json({ message: error.message });
  }
};

// @desc    Get top selling products
exports.getTopProducts = async (req, res) => {
  try {
    const limit = parseInt(req.query.limit) || 5;
    const { branchId } = req.query;

    const where = {};
    if (req.user.role !== 'admin') {
      if (!req.user.branchId) {
        return res.status(403).json({ message: 'You are not assigned to any branch. Contact an administrator.' });
      }
      where.branchId = req.user.branchId;
    } else if (branchId) {
      where.branchId = branchId;
    }

    const topProducts = await SaleItem.findAll({
      attributes: [
        'productId',
        [sequelize.fn('SUM', sequelize.col('SaleItem.quantity')), 'totalSold'],
        [sequelize.fn('SUM', sequelize.col('SaleItem.totalPrice')), 'totalRevenue']
      ],
      include: [
        { model: Product, attributes: ['name', 'sku'] },
        { 
          model: Sale, 
          attributes: [], 
          where,
          required: true 
        }
      ],
      group: ['SaleItem.productId', 'Product.id', 'Product.name', 'Product.sku'],
      order: [[sequelize.literal('"totalSold"'), 'DESC']],
      limit,
      subQuery: false
    });

    res.json(topProducts);
  } catch (error) {
    console.error('getTopProducts Error:', error);
    res.status(500).json({ message: error.message });
  }
};

// @desc    Get low stock alerts
exports.getLowStockAlerts = async (req, res) => {
  try {
    const { branchId } = req.query;

    // Non-admins must have a branch assigned
    if (req.user.role !== 'admin' && !req.user.branchId) {
      return res.status(403).json({ message: 'You are not assigned to any branch. Contact an administrator.' });
    }

    const activeBranchId = req.user.role !== 'admin' ? req.user.branchId : branchId;

    const { ProductBranchStock, Branch } = require('../models');

    const products = await Product.findAll({
      where: {
        isActive: true,
        // If no specific branch, check global stock level
        ...( !activeBranchId && {
          stockQuantity: {
            [Op.lte]: sequelize.col('minStockLevel')
          }
        })
      },
      include: [
        Category,
        ...( activeBranchId ? [{
          model: ProductBranchStock,
          where: { 
            branchId: activeBranchId,
            stockQuantity: { [Op.lte]: sequelize.col('Product.minStockLevel') }
          },
          required: true
        }] : [])
      ]
    });

    res.json(products);
  } catch (error) {
    console.error('getLowStockAlerts Error:', error);
    res.status(500).json({ message: error.message });
  }
};

// @desc    Get revenue breakdown by payment method
exports.getPaymentMethodBreakdown = async (req, res) => {
  try {
    const { startDate, endDate, branchId } = req.query;
    const where = { status: { [Op.in]: ['completed', 'partially_paid'] } };

    if (startDate && endDate) {
      where.createdAt = { [Op.between]: [new Date(startDate), new Date(endDate)] };
    }
    if (req.user.role !== 'admin') {
      if (!req.user.branchId) return res.status(403).json({ message: 'Not assigned to any branch.' });
      where.branchId = req.user.branchId;
    } else if (branchId) {
      where.branchId = branchId;
    }

    const rows = await Sale.findAll({
      where,
      attributes: [
        'paymentMethod',
        [sequelize.fn('COUNT', sequelize.col('id')), 'count'],
        [sequelize.fn('SUM', sequelize.col('totalAmount')), 'revenue'],
      ],
      group: ['paymentMethod'],
      raw: true,
    });

    res.json(rows);
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

// @desc    Get revenue breakdown by product category
exports.getCategoryRevenue = async (req, res) => {
  try {
    const { startDate, endDate, branchId } = req.query;
    const saleWhere = { status: { [Op.in]: ['completed', 'partially_paid'] } };

    if (startDate && endDate) {
      saleWhere.createdAt = { [Op.between]: [new Date(startDate), new Date(endDate)] };
    }
    if (req.user.role !== 'admin') {
      if (!req.user.branchId) return res.status(403).json({ message: 'Not assigned to any branch.' });
      saleWhere.branchId = req.user.branchId;
    } else if (branchId) {
      saleWhere.branchId = branchId;
    }

    const rows = await SaleItem.findAll({
      attributes: [
        [sequelize.fn('SUM', sequelize.col('SaleItem.totalPrice')), 'revenue'],
        [sequelize.fn('SUM', sequelize.col('SaleItem.quantity')), 'unitsSold'],
      ],
      include: [
        { model: Sale, attributes: [], where: saleWhere, required: true },
        { model: Product, attributes: [], include: [{ model: Category, attributes: ['name'] }] },
      ],
      group: ['Product->Category.id', 'Product->Category.name'],
      raw: true,
      nest: true,
    });

    res.json(rows.map(r => ({
      category: r['Product.Category.name'] || r.Product?.Category?.name || 'Uncategorized',
      revenue: r.revenue,
      unitsSold: r.unitsSold,
    })));
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

exports.getSalesTrends = async (req, res) => {
  try {
    const days = parseInt(req.query.days) || 7;
    const { branchId } = req.query;
    const dateLimit = new Date();
    dateLimit.setDate(dateLimit.getDate() - days);

    const where = {
      createdAt: {
        [Op.gte]: dateLimit
      }
    };

    if (req.user.role !== 'admin') {
      if (!req.user.branchId) {
        return res.status(403).json({ message: 'You are not assigned to any branch. Contact an administrator.' });
      }
      where.branchId = req.user.branchId;
    } else if (branchId) {
      where.branchId = branchId;
    }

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

    res.json(trends);
  } catch (error) {
    console.error('getSalesTrends Error:', error);
    res.status(500).json({ message: error.message });
  }
};
