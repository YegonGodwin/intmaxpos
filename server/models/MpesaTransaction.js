const { DataTypes } = require('sequelize');
const sequelize = require('../config/database');

/**
 * Audit trail for every M-Pesa STK Push attempt.
 *
 * One row per initiated push. The unguessable `reference` token doubles as the
 * secret capability embedded in the Safaricom callback URL, which is how we
 * authenticate inbound callbacks (Safaricom cannot hold our JWTs).
 *
 * `callbackPayload` keeps the verbatim Safaricom response for dispute
 * resolution and reconciliation.
 */
const MpesaTransaction = sequelize.define('MpesaTransaction', {
  id: {
    type: DataTypes.UUID,
    defaultValue: DataTypes.UUIDV4,
    primaryKey: true
  },
  saleId: {
    type: DataTypes.UUID,
    allowNull: true
  },
  tenantId: {
    type: DataTypes.UUID,
    allowNull: true
  },
  branchId: {
    type: DataTypes.UUID,
    allowNull: true
  },
  userId: {
    type: DataTypes.UUID,
    allowNull: true
  },
  phoneNumber: {
    type: DataTypes.STRING(20),
    allowNull: false
  },
  amount: {
    type: DataTypes.DECIMAL(10, 2),
    allowNull: false
  },
  merchantRequestId: {
    type: DataTypes.STRING(100)
  },
  checkoutRequestId: {
    type: DataTypes.STRING(100),
    unique: true
  },
  // Secret token used in the public callback URL: /api/payments/callback/:reference
  reference: {
    type: DataTypes.STRING(64),
    unique: true
  },
  status: {
    type: DataTypes.ENUM('pending', 'success', 'failed', 'timeout', 'cancelled'),
    defaultValue: 'pending'
  },
  resultCode: {
    type: DataTypes.INTEGER,
    allowNull: true
  },
  resultDesc: {
    type: DataTypes.STRING(255)
  },
  mpesaReceiptNumber: {
    type: DataTypes.STRING(50)
  },
  // Daraja reports dates as strings: YYYYMMDDHHmmss
  transactionDate: {
    type: DataTypes.STRING(20)
  },
  callbackPayload: {
    type: DataTypes.JSONB,
    allowNull: true
  },
  initiatedAt: {
    type: DataTypes.DATE,
    defaultValue: DataTypes.NOW
  },
  completedAt: {
    type: DataTypes.DATE
  }
}, {
  indexes: [
    { fields: ['saleId'] },
    { fields: ['status'] },
    { fields: ['tenantId'] }
  ]
});

module.exports = MpesaTransaction;
