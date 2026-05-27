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
    {
      unique: true,
      fields: ['productId', 'branchId']
    }
  ]
});

module.exports = ProductBranchStock;
