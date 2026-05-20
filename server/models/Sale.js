const { DataTypes } = require('sequelize');
const sequelize = require('../config/database');

const Sale = sequelize.define('Sale', {
  id: {
    type: DataTypes.UUID,
    defaultValue: DataTypes.UUIDV4,
    primaryKey: true
  },
  totalAmount: {
    type: DataTypes.DECIMAL(10, 2),
    allowNull: false
  },
  paymentMethod: {
    type: DataTypes.ENUM('cash', 'card', 'm-pesa', 'other'),
    defaultValue: 'cash'
  },
  status: {
    type: DataTypes.ENUM('completed', 'refunded', 'cancelled'),
    defaultValue: 'completed'
  },
  amountTendered: {
    type: DataTypes.DECIMAL(10, 2)
  },
  change: {
    type: DataTypes.DECIMAL(10, 2)
  },
  notes: {
    type: DataTypes.TEXT
  }
});

module.exports = Sale;
