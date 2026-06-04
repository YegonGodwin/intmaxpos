const { DataTypes } = require('sequelize');
const sequelize = require('../config/database');

const StockUnit = sequelize.define('StockUnit', {
  id: {
    type: DataTypes.UUID,
    defaultValue: DataTypes.UUIDV4,
    primaryKey: true
  },
  productId: {
    type: DataTypes.UUID,
    allowNull: false
  },
  barcode: {
    type: DataTypes.STRING,
    unique: true,
    allowNull: false
  },
  batchNumber: {
    type: DataTypes.STRING,
    allowNull: true
  },
  expiryDate: {
    type: DataTypes.DATE,
    allowNull: true
  },
  costPrice: {
    type: DataTypes.DECIMAL(10, 2),
    allowNull: true
  },
  status: {
    type: DataTypes.ENUM('available', 'sold', 'expired', 'returned', 'damaged'),
    defaultValue: 'available'
  },
  saleId: {
    type: DataTypes.UUID,
    allowNull: true
  },
  branchId: {
    type: DataTypes.UUID,
    allowNull: true
  },
  unitSequence: {
    type: DataTypes.INTEGER,
    allowNull: true
  }
});

module.exports = StockUnit;
