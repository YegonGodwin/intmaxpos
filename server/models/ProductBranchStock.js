const { DataTypes } = require('sequelize');
const sequelize = require('../config/database');

const ProductBranchStock = sequelize.define('ProductBranchStock', {
  id: {
    type: DataTypes.UUID,
    defaultValue: DataTypes.UUIDV4,
    primaryKey: true
  },
  productId: {
    type: DataTypes.UUID,
    allowNull: false
  },
  branchId: {
    type: DataTypes.UUID,
    allowNull: false
  },
  stockQuantity: {
    type: DataTypes.INTEGER,
    defaultValue: 0,
    allowNull: false
  }
}, {
  indexes: [
    // Uniqueness — one stock record per product per branch
    { unique: true, fields: ['productId', 'branchId'] },

    // ── Performance indexes ──────────────────────────────────────────────
    // Branch inventory listing: all stock rows for a given branch
    { fields: ['branchId'] },
    // Low-stock alert query: find rows where stockQuantity is low
    // (used in combination with Product.minStockLevel via a subquery join)
    { fields: ['branchId', 'stockQuantity'] }
  ]
});

module.exports = ProductBranchStock;
