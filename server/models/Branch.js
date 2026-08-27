const { DataTypes } = require('sequelize');
const sequelize = require('../config/database');

const Branch = sequelize.define('Branch', {
  id: {
    type: DataTypes.UUID,
    defaultValue: DataTypes.UUIDV4,
    primaryKey: true
  },
  name: {
    type: DataTypes.STRING,
    allowNull: false
  },
  code: {
    type: DataTypes.STRING,
    allowNull: false,
    // Removed global unique: true — uniqueness enforced per-tenant via the index below
    set(value) {
      this.setDataValue('code', String(value).trim().toUpperCase());
    }
  },
  managerName: {
    type: DataTypes.STRING
  },
  phone: {
    type: DataTypes.STRING
  },
  email: {
    type: DataTypes.STRING,
    validate: { isEmail: true }
  },
  address: {
    type: DataTypes.TEXT
  },
  city: {
    type: DataTypes.STRING
  },
  registerCount: {
    type: DataTypes.INTEGER,
    defaultValue: 1,
    validate: { min: 0 }
  },
  status: {
    type: DataTypes.ENUM('active', 'inactive'),
    defaultValue: 'active'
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
    // Branch codes must be unique within a tenant, but the same code can exist across tenants
    { unique: true, fields: ['code', 'tenantId'] }
  ]
});

module.exports = Branch;
