const User                = require('./User');
const Product             = require('./Product');
const Category            = require('./Category');
const Sale                = require('./Sale');
const SaleItem            = require('./SaleItem');
const Customer            = require('./Customer');
const Supplier            = require('./Supplier');
const Branch              = require('./Branch');
const PurchaseOrder       = require('./PurchaseOrder');
const PurchaseOrderItem   = require('./PurchaseOrderItem');
const StockTransfer       = require('./StockTransfer');
const StockTransferItem   = require('./StockTransferItem');
const StockUnit           = require('./StockUnit');
const ProductBranchStock  = require('./ProductBranchStock');
const Notification        = require('./Notification');
const Tenant              = require('./Tenant');
const MpesaTransaction    = require('./MpesaTransaction');
const Shift               = require('./Shift');
const CashMovement        = require('./CashMovement');
const AuditLog            = require('./AuditLog');
const StockMovement       = require('./StockMovement');

// ── Tenant → everything ───────────────────────────────────────────────────────
Tenant.hasMany(User,          { foreignKey: 'tenantId', onDelete: 'CASCADE' });
Tenant.hasMany(Shift,         { foreignKey: 'tenantId', onDelete: 'CASCADE' });
Shift.belongsTo(Tenant,       { foreignKey: 'tenantId' });

Tenant.hasMany(CashMovement,  { foreignKey: 'tenantId', onDelete: 'CASCADE' });
CashMovement.belongsTo(Tenant,{ foreignKey: 'tenantId' });

Tenant.hasMany(AuditLog,      { foreignKey: 'tenantId', onDelete: 'CASCADE' });
AuditLog.belongsTo(Tenant,    { foreignKey: 'tenantId' });
Tenant.hasMany(StockMovement, { foreignKey: 'tenantId', onDelete: 'CASCADE' });
StockMovement.belongsTo(Tenant, { foreignKey: 'tenantId' });
User.belongsTo(Tenant,        { foreignKey: 'tenantId' });

Tenant.hasMany(Branch,        { foreignKey: 'tenantId', onDelete: 'CASCADE' });
Branch.belongsTo(Tenant,      { foreignKey: 'tenantId' });

Tenant.hasMany(Product,       { foreignKey: 'tenantId', onDelete: 'CASCADE' });
Product.belongsTo(Tenant,     { foreignKey: 'tenantId' });

Tenant.hasMany(Category,      { foreignKey: 'tenantId', onDelete: 'CASCADE' });
Category.belongsTo(Tenant,    { foreignKey: 'tenantId' });

Tenant.hasMany(Customer,      { foreignKey: 'tenantId', onDelete: 'CASCADE' });
Customer.belongsTo(Tenant,    { foreignKey: 'tenantId' });

Tenant.hasMany(Supplier,      { foreignKey: 'tenantId', onDelete: 'CASCADE' });
Supplier.belongsTo(Tenant,    { foreignKey: 'tenantId' });

Tenant.hasMany(Sale,          { foreignKey: 'tenantId', onDelete: 'CASCADE' });
Sale.belongsTo(Tenant,        { foreignKey: 'tenantId' });

Tenant.hasMany(PurchaseOrder, { foreignKey: 'tenantId', onDelete: 'CASCADE' });
PurchaseOrder.belongsTo(Tenant, { foreignKey: 'tenantId' });

Tenant.hasMany(StockTransfer, { foreignKey: 'tenantId', onDelete: 'CASCADE' });
StockTransfer.belongsTo(Tenant, { foreignKey: 'tenantId' });

Tenant.hasMany(Notification,  { foreignKey: 'tenantId', onDelete: 'CASCADE' });
Notification.belongsTo(Tenant, { foreignKey: 'tenantId' });

// ── Tenant → M-Pesa transactions ─────────────────────────────────────────────
Tenant.hasMany(MpesaTransaction, { foreignKey: 'tenantId', onDelete: 'CASCADE' });
MpesaTransaction.belongsTo(Tenant, { foreignKey: 'tenantId' });

// ── Product <-> Category (Many-to-One) ────────────────────────────────────────
Category.hasMany(Product, { foreignKey: 'categoryId' });
Product.belongsTo(Category, { foreignKey: 'categoryId' });

// ── Product <-> StockUnit (One-to-Many) ───────────────────────────────────────
Product.hasMany(StockUnit, { foreignKey: 'productId' });
StockUnit.belongsTo(Product, { foreignKey: 'productId' });

// ── Sale <-> StockUnit (One-to-Many) ─────────────────────────────────────────
Sale.hasMany(StockUnit, { foreignKey: 'saleId' });
StockUnit.belongsTo(Sale, { foreignKey: 'saleId' });

// ── Sale <-> User (cashier) ───────────────────────────────────────────────────
User.hasMany(Sale, { foreignKey: 'userId' });
Sale.belongsTo(User, { foreignKey: 'userId' });

// ── Sale <-> Customer (optional) ─────────────────────────────────────────────
Customer.hasMany(Sale, { foreignKey: 'customerId' });
Sale.belongsTo(Customer, { foreignKey: 'customerId', allowNull: true });

// ── Sale <-> SaleItem ─────────────────────────────────────────────────────────
Sale.hasMany(SaleItem, { foreignKey: 'saleId', onDelete: 'CASCADE' });
SaleItem.belongsTo(Sale, { foreignKey: 'saleId' });

// ── Product <-> SaleItem ──────────────────────────────────────────────────────
Product.hasMany(SaleItem, { foreignKey: 'productId' });
SaleItem.belongsTo(Product, { foreignKey: 'productId' });

// ── Sale <-> M-Pesa transactions (payment attempts per sale) ─────────────────
Sale.hasMany(MpesaTransaction, { foreignKey: 'saleId', onDelete: 'SET NULL' });
MpesaTransaction.belongsTo(Sale, { foreignKey: 'saleId' });

// ── Supplier <-> PurchaseOrder ────────────────────────────────────────────────
Supplier.hasMany(PurchaseOrder, { foreignKey: 'supplierId' });
PurchaseOrder.belongsTo(Supplier, { foreignKey: 'supplierId' });

// ── PurchaseOrder <-> PurchaseOrderItem ───────────────────────────────────────
PurchaseOrder.hasMany(PurchaseOrderItem, { foreignKey: 'purchaseOrderId', onDelete: 'CASCADE' });
PurchaseOrderItem.belongsTo(PurchaseOrder, { foreignKey: 'purchaseOrderId' });

// ── User <-> PurchaseOrder (created by) ──────────────────────────────────────
User.hasMany(PurchaseOrder, { foreignKey: 'userId' });
PurchaseOrder.belongsTo(User, { foreignKey: 'userId' });

// ── StockTransfer <-> StockTransferItem ───────────────────────────────────────
StockTransfer.hasMany(StockTransferItem, { foreignKey: 'stockTransferId', onDelete: 'CASCADE' });
StockTransferItem.belongsTo(StockTransfer, { foreignKey: 'stockTransferId' });

// ── User <-> StockTransfer ────────────────────────────────────────────────────
User.hasMany(StockTransfer, { foreignKey: 'requestedBy', as: 'RequestedTransfers' });
StockTransfer.belongsTo(User, { foreignKey: 'requestedBy', as: 'Requester' });
StockTransfer.belongsTo(User, { foreignKey: 'approvedBy',  as: 'Approver'  });
StockTransfer.belongsTo(User, { foreignKey: 'completedBy', as: 'Completer' });
StockTransfer.belongsTo(User, { foreignKey: 'rejectedBy',  as: 'Rejecter'  });

// ── Branch-specific associations ──────────────────────────────────────────────
Branch.hasMany(ProductBranchStock, { foreignKey: 'branchId', onDelete: 'CASCADE' });
ProductBranchStock.belongsTo(Branch, { foreignKey: 'branchId' });

Product.hasMany(ProductBranchStock, { foreignKey: 'productId', onDelete: 'CASCADE' });
ProductBranchStock.belongsTo(Product, { foreignKey: 'productId' });
Product.hasMany(StockMovement, { foreignKey: 'productId', onDelete: 'CASCADE' });
StockMovement.belongsTo(Product, { foreignKey: 'productId' });
Branch.hasMany(StockMovement, { foreignKey: 'branchId', onDelete: 'CASCADE' });
StockMovement.belongsTo(Branch, { foreignKey: 'branchId' });
User.hasMany(StockMovement, { foreignKey: 'userId', onDelete: 'SET NULL' });
StockMovement.belongsTo(User, { foreignKey: 'userId' });

Branch.hasMany(User,      { foreignKey: 'branchId', allowNull: true });
User.belongsTo(Branch,    { foreignKey: 'branchId', allowNull: true });

Branch.hasMany(StockUnit, { foreignKey: 'branchId', allowNull: true });
StockUnit.belongsTo(Branch, { foreignKey: 'branchId', allowNull: true });

Branch.hasMany(Sale,      { foreignKey: 'branchId', allowNull: true });
Sale.belongsTo(Branch,    { foreignKey: 'branchId', allowNull: true });

Branch.hasMany(MpesaTransaction, { foreignKey: 'branchId', allowNull: true });
MpesaTransaction.belongsTo(Branch, { foreignKey: 'branchId', allowNull: true });

// ── Notification <-> User ─────────────────────────────────────────────────────
User.hasMany(Notification,   { foreignKey: 'userId',   onDelete: 'CASCADE' });
Notification.belongsTo(User, { foreignKey: 'userId' });

// ── Notification <-> Branch ───────────────────────────────────────────────────
// ── Shift & CashMovement Associations ──────────────────────────────────────────
Branch.hasMany(Shift,        { foreignKey: 'branchId', onDelete: 'CASCADE' });
Shift.belongsTo(Branch,      { foreignKey: 'branchId' });

User.hasMany(Shift,          { foreignKey: 'userId',   onDelete: 'CASCADE' });
Shift.belongsTo(User,        { foreignKey: 'userId' });

Shift.hasMany(Sale,          { foreignKey: 'shiftId' });
Sale.belongsTo(Shift,        { foreignKey: 'shiftId' });

Shift.hasMany(CashMovement,  { foreignKey: 'shiftId',  onDelete: 'CASCADE' });
CashMovement.belongsTo(Shift,{ foreignKey: 'shiftId' });

User.hasMany(CashMovement,   { foreignKey: 'userId',   onDelete: 'CASCADE' });
CashMovement.belongsTo(User, { foreignKey: 'userId' });

// ── AuditLog Associations ─────────────────────────────────────────────────────
Branch.hasMany(AuditLog,     { foreignKey: 'branchId', onDelete: 'CASCADE' });
AuditLog.belongsTo(Branch,   { foreignKey: 'branchId' });

User.hasMany(AuditLog,       { foreignKey: 'userId',         as: 'UserLogs',       onDelete: 'CASCADE' });
AuditLog.belongsTo(User,     { foreignKey: 'userId',         as: 'Performer' });

User.hasMany(AuditLog,       { foreignKey: 'authorizedById', as: 'AuthorizedLogs', onDelete: 'SET NULL' });
AuditLog.belongsTo(User,     { foreignKey: 'authorizedById', as: 'Authorizer' });

const sequelize = require('../config/database');

module.exports = {
  User,
  Product,
  Category,
  Sale,
  SaleItem,
  Customer,
  Supplier,
  Branch,
  PurchaseOrder,
  PurchaseOrderItem,
  StockTransfer,
  StockTransferItem,
  StockUnit,
  ProductBranchStock,
  Notification,
  Tenant,
  MpesaTransaction,
  Shift,
  CashMovement,
  AuditLog,
  StockMovement,
  sequelize
};
