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
  discountType: {
    type: DataTypes.ENUM('percentage', 'fixed'),
    allowNull: true
  },
  discountValue: {
    type: DataTypes.DECIMAL(10, 2),
    allowNull: true,
    defaultValue: 0
  },
  discountAmount: {
    type: DataTypes.DECIMAL(10, 2),
    allowNull: true,
    defaultValue: 0
  },
  taxRate: {
    type: DataTypes.DECIMAL(5, 4),
    allowNull: true,
    defaultValue: 0
  },
  taxAmount: {
    type: DataTypes.DECIMAL(10, 2),
    allowNull: true,
    defaultValue: 0
  },
  notes: {
    type: DataTypes.TEXT
  },
  branchId: {
    type: DataTypes.UUID,
    allowNull: true
  },
  tenantId: {
    type: DataTypes.UUID,
    allowNull: true
  },
  idempotencyKey: {
    type: DataTypes.STRING,
    allowNull: true
  },
  shiftId: {
    type: DataTypes.UUID,
    allowNull: true
  }
}, {
  indexes: [
    // Idempotency — enforced uniqueness per tenant
    { unique: true, fields: ['tenantId', 'idempotencyKey'] },

    // ── Performance indexes ──────────────────────────────────────────────
    // Core report queries: tenant + branch + time range (already in place)
    { fields: ['tenantId', 'branchId', 'createdAt'] },
    // Status-filtered report queries (e.g. completed sales only)
    { fields: ['tenantId', 'status', 'createdAt'] },
    // Per-cashier sales listing
    { fields: ['tenantId', 'userId', 'createdAt'] },
    // Shift reconciliation
    { fields: ['shiftId'] }
  ]
});

module.exports = Sale;
