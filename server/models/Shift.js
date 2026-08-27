const { DataTypes } = require('sequelize');
const sequelize = require('../config/database');

const Shift = sequelize.define('Shift', {
  id: {
    type: DataTypes.UUID,
    defaultValue: DataTypes.UUIDV4,
    primaryKey: true
  },
  shiftNumber: {
    type: DataTypes.STRING,
    allowNull: false
  },
  status: {
    type: DataTypes.ENUM('open', 'closed'),
    defaultValue: 'open'
  },
  openedAt: {
    type: DataTypes.DATE,
    allowNull: false,
    defaultValue: DataTypes.NOW
  },
  closedAt: {
    type: DataTypes.DATE,
    allowNull: true
  },
  openingFloat: {
    type: DataTypes.DECIMAL(10, 2),
    allowNull: false,
    defaultValue: 0
  },
  cashSalesAmount: {
    type: DataTypes.DECIMAL(10, 2),
    defaultValue: 0
  },
  cardSalesAmount: {
    type: DataTypes.DECIMAL(10, 2),
    defaultValue: 0
  },
  mpesaSalesAmount: {
    type: DataTypes.DECIMAL(10, 2),
    defaultValue: 0
  },
  creditSalesAmount: {
    type: DataTypes.DECIMAL(10, 2),
    defaultValue: 0
  },
  otherSalesAmount: {
    type: DataTypes.DECIMAL(10, 2),
    defaultValue: 0
  },
  totalSalesCount: {
    type: DataTypes.INTEGER,
    defaultValue: 0
  },
  totalRefundsAmount: {
    type: DataTypes.DECIMAL(10, 2),
    defaultValue: 0
  },
  paidInAmount: {
    type: DataTypes.DECIMAL(10, 2),
    defaultValue: 0
  },
  paidOutAmount: {
    type: DataTypes.DECIMAL(10, 2),
    defaultValue: 0
  },
  expectedCash: {
    type: DataTypes.DECIMAL(10, 2),
    defaultValue: 0
  },
  actualCash: {
    type: DataTypes.DECIMAL(10, 2),
    allowNull: true
  },
  cashDifference: {
    type: DataTypes.DECIMAL(10, 2),
    allowNull: true
  },
  notes: {
    type: DataTypes.TEXT,
    allowNull: true
  },
  branchId: {
    type: DataTypes.UUID,
    allowNull: false
  },
  userId: {
    type: DataTypes.UUID,
    allowNull: false
  },
  tenantId: {
    type: DataTypes.UUID,
    allowNull: true
  }
});

module.exports = Shift;
