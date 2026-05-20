const { Sale, SaleItem, Product, Category, sequelize } = require('../models');
const { Op } = require('sequelize');

// @desc    Get sales summary (total sales, count) for a date range
exports.getSalesSummary = async (req, res) => {
  try {
    const { startDate, endDate } = req.query;
    
    const where = {};
    if (startDate && endDate) {
      where.createdAt = {
        [Op.between]: [new Date(startDate), new Date(endDate)]
      };
    }

    const summary = await Sale.findAll({
      where,
      attributes: [
        [sequelize.fn('SUM', sequelize.col('totalAmount')), 'totalRevenue'],
        [sequelize.fn('COUNT', sequelize.col('id')), 'totalSalesCount']
      ],
      raw: true
    });

    res.json(summary[0]);
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

// @desc    Get top selling products
exports.getTopProducts = async (req, res) => {
  try {
    const limit = parseInt(req.query.limit) || 5;

    const topProducts = await SaleItem.findAll({
      attributes: [
        'productId',
        [sequelize.fn('SUM', sequelize.col('quantity')), 'totalSold'],
        [sequelize.fn('SUM', sequelize.col('totalPrice')), 'totalRevenue']
      ],
      include: [{ model: Product, attributes: ['name', 'sku'] }],
      group: ['productId', 'Product.id'],
      order: [[sequelize.literal('totalSold'), 'DESC']],
      limit
    });

    res.json(topProducts);
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

// @desc    Get low stock alerts
exports.getLowStockAlerts = async (req, res) => {
  try {
    const products = await Product.findAll({
      where: {
        stockQuantity: {
          [Op.lte]: sequelize.col('minStockLevel')
        }
      },
      include: [Category]
    });

    res.json(products);
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

// @desc    Get sales trends (revenue per day)
exports.getSalesTrends = async (req, res) => {
  try {
    const days = parseInt(req.query.days) || 7;
    const dateLimit = new Date();
    dateLimit.setDate(dateLimit.getDate() - days);

    const trends = await Sale.findAll({
      where: {
        createdAt: {
          [Op.gte]: dateLimit
        }
      },
      attributes: [
        [sequelize.fn('DATE', sequelize.col('createdAt')), 'date'],
        [sequelize.fn('SUM', sequelize.col('totalAmount')), 'dailyRevenue']
      ],
      group: [sequelize.fn('DATE', sequelize.col('createdAt'))],
      order: [[sequelize.fn('DATE', sequelize.col('createdAt')), 'ASC']],
      raw: true
    });

    res.json(trends);
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};
