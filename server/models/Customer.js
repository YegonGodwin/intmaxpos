const { DataTypes } = require('sequelize');
const sequelize = require('../config/database');

const Customer = sequelize.define('Customer', {
  id: {
    type: DataTypes.UUID,
    defaultValue: DataTypes.UUIDV4,
    primaryKey: true
  },
  name: {
    type: DataTypes.STRING,
    allowNull: false
  },
  email: {
    type: DataTypes.STRING,
    // unique: true removed — uniqueness enforced per-tenant via index below
    validate: { isEmail: true }
  },
  phone: {
    type: DataTypes.STRING
  },
  totalOrders: {
    type: DataTypes.INTEGER,
    defaultValue: 0
  },
  totalSpent: {
    type: DataTypes.DECIMAL(12, 2),
    defaultValue: 0
  },
  isActive: {
    type: DataTypes.BOOLEAN,
    defaultValue: true
  },
  tenantId: {
    type: DataTypes.UUID,
    allowNull: true
  }
}, {
  indexes: [
    { unique: true, fields: ['email', 'tenantId'], where: { email: { [require('sequelize').Op.ne]: null } } }
  ]
});

module.exports = Customer;
