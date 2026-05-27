const { DataTypes } = require('sequelize');
const sequelize = require('../config/database');

const StockTransfer = sequelize.define('StockTransfer', {
  id: {
    type: DataTypes.UUID,
    defaultValue: DataTypes.UUIDV4,
    primaryKey: true
  },
  transferNumber: {
    type: DataTypes.STRING,
    unique: true,
    allowNull: false
  },
  fromBranch: {
    type: DataTypes.STRING,
    allowNull: false
  },
  toBranch: {
    type: DataTypes.STRING,
    allowNull: false
  },
  status: {
    type: DataTypes.ENUM('pending', 'approved', 'in-transit', 'completed', 'rejected'),
    defaultValue: 'pending'
  },
  requestedBy: {
    type: DataTypes.UUID,
    allowNull: true
  },
  notes: {
    type: DataTypes.TEXT
  }
});

module.exports = StockTransfer;
