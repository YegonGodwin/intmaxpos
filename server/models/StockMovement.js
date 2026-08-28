const { DataTypes } = require('sequelize');
const sequelize = require('../config/database');

// Immutable ledger; ProductBranchStock remains the fast current-balance projection.
const StockMovement = sequelize.define('StockMovement', {
  id: { type: DataTypes.UUID, defaultValue: DataTypes.UUIDV4, primaryKey: true },
  productId: { type: DataTypes.UUID, allowNull: false },
  branchId: { type: DataTypes.UUID, allowNull: false },
  tenantId: { type: DataTypes.UUID, allowNull: true },
  userId: { type: DataTypes.UUID, allowNull: true },
  quantityDelta: { type: DataTypes.INTEGER, allowNull: false },
  balanceAfter: { type: DataTypes.INTEGER, allowNull: false },
  movementType: { type: DataTypes.ENUM('sale', 'refund', 'adjustment', 'transfer_out', 'transfer_in', 'opening_stock'), allowNull: false },
  sourceId: { type: DataTypes.UUID, allowNull: true },
  reason: { type: DataTypes.TEXT, allowNull: true },
  metadata: { type: DataTypes.JSON, allowNull: true }
}, {
  indexes: [
    { fields: ['tenantId', 'branchId', 'productId', 'createdAt'] },
    { fields: ['sourceId', 'movementType'] }
  ],
  hooks: {
    beforeUpdate: () => { throw new Error('Stock movements are immutable'); },
    beforeDestroy: () => { throw new Error('Stock movements are immutable'); }
  }
});

module.exports = StockMovement;
