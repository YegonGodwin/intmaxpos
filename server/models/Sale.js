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
    type: DataTypes.ENUM('cash', 'card', 'm-pesa', 'credit', 'other'),
    defaultValue: 'cash'
  },
  status: {
    type: DataTypes.ENUM('completed', 'refunded', 'cancelled', 'partially_paid', 'unpaid'),
    defaultValue: 'completed'
  },
  paidAmount: {
    type: DataTypes.DECIMAL(10, 2),
    defaultValue: 0
  },
  balanceDue: {
    type: DataTypes.DECIMAL(10, 2),
    defaultValue: 0
  },
  dueDate: {
    type: DataTypes.DATE,
    allowNull: true
  },
  amountTendered: {
    type: DataTypes.DECIMAL(10, 2)
  },
  change: {
    type: DataTypes.DECIMAL(10, 2)
  },
  notes: {
    type: DataTypes.TEXT
  },
  branchId: {
    type: DataTypes.UUID,
    allowNull: true
  }
});

module.exports = Sale;
