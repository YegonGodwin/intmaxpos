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
  barcodeType: {
    type: DataTypes.STRING(32),
    allowNull: true,
    validate: { isIn: [['manufacturer_gtin', 'internal']] },
    comment: 'Manufacturer GTIN/EAN/UPC or an IntMax tenant-internal label'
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
    // Uniqueness constraints — per-tenant SKU and barcode
    { unique: true, fields: ['sku',     'tenantId'] },
    { unique: true, fields: ['barcode', 'tenantId'], where: { barcode: { [require('sequelize').Op.ne]: null } } },

    // ── Performance indexes ──────────────────────────────────────────────
    // Catalog listing: list all active products for a tenant (extremely frequent)
    { fields: ['tenantId', 'isActive'] },
    // Category filter on catalog page
    { fields: ['tenantId', 'categoryId'] },
    // Barcode scanner lookup (exact match, cross-tenant)
    { fields: ['barcode'] },
    // SKU lookup (search / import deduplication)
    { fields: ['sku'] }
  ]
});

module.exports = Product;
