const { DataTypes } = require('sequelize');
const sequelize = require('../config/database');

const Product = sequelize.define('Product', {
  id: {
    type: DataTypes.UUID,
    defaultValue: DataTypes.UUIDV4,
    primaryKey: true
  },
  name: {
    type: DataTypes.STRING,
    allowNull: false
  },
  sku: {
    type: DataTypes.STRING,
    // unique: true removed — uniqueness enforced per-tenant via index below
    allowNull: false
  },
  barcode: {
    type: DataTypes.STRING
    // unique: true removed — uniqueness enforced per-tenant via index below
  },
  price: {
    type: DataTypes.DECIMAL(10, 2),
    allowNull: false
  },
  costPrice: {
    type: DataTypes.DECIMAL(10, 2)
  },
  stockQuantity: {
    type: DataTypes.INTEGER,
    defaultValue: 0
  },
  minStockLevel: {
    type: DataTypes.INTEGER,
    defaultValue: 5
  },
  unit: {
    type: DataTypes.STRING,
    defaultValue: 'pcs'
  },
  description: {
    type: DataTypes.TEXT
  },
  image: {
    type: DataTypes.TEXT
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
    { unique: true, fields: ['sku',     'tenantId'] },
    { unique: true, fields: ['barcode', 'tenantId'], where: { barcode: { [require('sequelize').Op.ne]: null } } }
  ]
});

module.exports = Product;
