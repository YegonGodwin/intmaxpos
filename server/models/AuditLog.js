const { DataTypes } = require('sequelize');
const sequelize = require('../config/database');

const AuditLog = sequelize.define('AuditLog', {
  id: {
    type: DataTypes.UUID,
    defaultValue: DataTypes.UUIDV4,
    primaryKey: true
  },
  action: {
    type: DataTypes.STRING,
    allowNull: false
  },
  category: {
    type: DataTypes.ENUM('sale', 'inventory', 'cash_drawer', 'auth', 'settings'),
    defaultValue: 'sale'
  },
  severity: {
    type: DataTypes.ENUM('low', 'medium', 'high', 'critical'),
    defaultValue: 'low'
  },
  reason: {
    type: DataTypes.TEXT,
    allowNull: true
  },
  details: {
    type: DataTypes.JSON,
    allowNull: true
  },
  userId: {
    type: DataTypes.UUID,
    allowNull: false
  },
  authorizedById: {
    type: DataTypes.UUID,
    allowNull: true
  },
  branchId: {
    type: DataTypes.UUID,
    allowNull: true
  },
  tenantId: {
    type: DataTypes.UUID,
    allowNull: true
  },
  ipAddress: {
    type: DataTypes.STRING,
    allowNull: true
  }
}, {
  indexes: [
    // Tenant-scoped audit log listing (most frequent query pattern)
    { fields: ['tenantId', 'createdAt'] },
    // Per-user activity timeline
    { fields: ['tenantId', 'userId', 'createdAt'] },
    // Branch-level audit trail
    { fields: ['tenantId', 'branchId', 'createdAt'] },
    // Filter by severity (security reviews)
    { fields: ['tenantId', 'severity'] }
  ]
});

module.exports = AuditLog;
