const { DataTypes } = require('sequelize');
const sequelize = require('../config/database');

const Tenant = sequelize.define('Tenant', {
  id: {
    type: DataTypes.UUID,
    defaultValue: DataTypes.UUIDV4,
    primaryKey: true
  },
  // URL subdomain: "esna" → esna.intmax.com
  subdomain: {
    type: DataTypes.STRING,
    allowNull: false,
    // unique: true removed — the indexes block below already enforces this; having both causes alter: true to stack constraints
    validate: {
      is: /^[a-z0-9-]+$/i,
      notEmpty: true
    },
    set(value) {
      this.setDataValue('subdomain', String(value).trim().toLowerCase());
    }
  },
  name: {
    type: DataTypes.STRING,
    allowNull: false
  },
  // ── Branding ─────────────────────────────────────────────────────────────
  logoUrl: {
    type: DataTypes.TEXT,
    allowNull: true
  },
  primaryColor: {
    type: DataTypes.STRING(7),   // hex e.g. "#f26722"
    defaultValue: '#f26722'
  },
  // ── Business Identity ────────────────────────────────────────────────────
  businessName: {
    type: DataTypes.STRING,
    allowNull: true
  },
  address: {
    type: DataTypes.TEXT,
    allowNull: true
  },
  phone: {
    type: DataTypes.STRING,
    allowNull: true
  },
  email: {
    type: DataTypes.STRING,
    allowNull: true,
    validate: { isEmail: true }
  },
  taxPin: {
    type: DataTypes.STRING,
    allowNull: true
  },
  // ── Financial Config ─────────────────────────────────────────────────────
  currency: {
    type: DataTypes.STRING(3),
    defaultValue: 'KES'
  },
  currencySymbol: {
    type: DataTypes.STRING(5),
    defaultValue: 'Ksh'
  },
  vatRate: {
    type: DataTypes.DECIMAL(5, 4),   // e.g. 0.1600 = 16%
    defaultValue: 0.16
  },
  vatEnabled: {
    type: DataTypes.BOOLEAN,
    defaultValue: true
  },
  // ── Receipt Config ───────────────────────────────────────────────────────
  receiptHeader: {
    type: DataTypes.STRING,
    allowNull: true
  },
  receiptFooter: {
    type: DataTypes.STRING,
    allowNull: true,
    defaultValue: 'Thank you for your business!'
  },
  // ── Plan / Status ────────────────────────────────────────────────────────
  plan: {
    type: DataTypes.ENUM('trial', 'starter', 'professional', 'enterprise'),
    defaultValue: 'trial'
  },
  isActive: {
    type: DataTypes.BOOLEAN,
    defaultValue: true
  },
  // Trial / billing metadata
  trialEndsAt: {
    type: DataTypes.DATE,
    allowNull: true
  },
  notes: {
    type: DataTypes.TEXT,
    allowNull: true
  }
}, {
  indexes: [
    { unique: true, fields: ['subdomain'] }
  ]
});

module.exports = Tenant;
