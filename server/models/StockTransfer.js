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
    // unique: true removed — uniqueness enforced per-tenant via index below
    allowNull: false
  },
  fromBranch: {
    type: DataTypes.STRING,
    allowNull: true
  },
  toBranch: {
    type: DataTypes.STRING,
    allowNull: false
  },
  status: {
    type: DataTypes.ENUM('pending', 'approved', 'in-transit', 'completed', 'rejected', 'cancelled'),
    defaultValue: 'pending'
  },
  requestedBy: {
    type: DataTypes.UUID,
    allowNull: true
  },
  approvedBy: {
    type: DataTypes.UUID,
    allowNull: true
  },
  completedBy: {
    type: DataTypes.UUID,
    allowNull: true
  },
  rejectedBy: {
    type: DataTypes.UUID,
    allowNull: true
  },
  approvedAt: {
    type: DataTypes.DATE,
    allowNull: true
  },
  dispatchedAt: {
    type: DataTypes.DATE,
    allowNull: true
  },
  completedAt: {
    type: DataTypes.DATE,
    allowNull: true
  },
  rejectedAt: {
    type: DataTypes.DATE,
    allowNull: true
  },
  rejectionReason: {
    type: DataTypes.TEXT,
    allowNull: true
  },
  notes: {
    type: DataTypes.TEXT
  },
  tenantId: {
    type: DataTypes.UUID,
    allowNull: true
  }
}, {
  indexes: [
    { unique: true, fields: ['transferNumber', 'tenantId'] }
  ]
});

module.exports = StockTransfer;
