const { DataTypes } = require('sequelize');
const sequelize = require('../config/database');

const Category = sequelize.define('Category', {
  id: {
    type: DataTypes.UUID,
    defaultValue: DataTypes.UUIDV4,
    primaryKey: true
  },
  name: {
    type: DataTypes.STRING,
    allowNull: false
    // Removed global unique: true — uniqueness is enforced per-tenant via the index below
  },
  description: {
    type: DataTypes.TEXT
  },
  tenantId: {
    type: DataTypes.UUID,
    allowNull: true
  }
}, {
  indexes: [
    // Category names must be unique within a tenant, but the same name can exist across tenants
    { unique: true, fields: ['name', 'tenantId'] }
  ]
});

module.exports = Category;
