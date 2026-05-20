const User = require('./User');
const Product = require('./Product');
const Category = require('./Category');
const Sale = require('./Sale');
const SaleItem = require('./SaleItem');

// Product <-> Category (Many-to-One)
Category.hasMany(Product, { foreignKey: 'categoryId' });
Product.belongsTo(Category, { foreignKey: 'categoryId' });

// Sale <-> User (Many-to-One: Cashier)
User.hasMany(Sale, { foreignKey: 'userId' });
Sale.belongsTo(User, { foreignKey: 'userId' });

// Sale <-> SaleItem (One-to-Many)
Sale.hasMany(SaleItem, { foreignKey: 'saleId', onDelete: 'CASCADE' });
SaleItem.belongsTo(Sale, { foreignKey: 'saleId' });

// Product <-> SaleItem (One-to-Many)
Product.hasMany(SaleItem, { foreignKey: 'productId' });
SaleItem.belongsTo(Product, { foreignKey: 'productId' });

const sequelize = require('../config/database');

module.exports = {
  User,
  Product,
  Category,
  Sale,
  SaleItem,
  sequelize
};
