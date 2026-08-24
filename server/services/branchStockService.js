const { ProductBranchStock, Product, Branch } = require('../models');

/**
 * Ensures that a ProductBranchStock record exists for a product in all active branches.
 * Accepts an optional tenantId so branch lookups stay tenant-scoped.
 */
async function ensureProductStockInitialized(productId, { transaction = null, tenantId = null } = {}) {
  const where = { status: 'active' };
  if (tenantId) where.tenantId = tenantId;

  const branches = await Branch.findAll({ where, transaction });

  for (const branch of branches) {
    await ProductBranchStock.findOrCreate({
      where: { productId, branchId: branch.id },
      defaults: { stockQuantity: 0 },
      transaction
    });
  }
}

/**
 * Syncs the global Product.stockQuantity field with the sum of its branch stocks.
 */
async function syncGlobalStock(productId, transaction = null) {
  const stocks = await ProductBranchStock.findAll({
    where: { productId },
    transaction
  });

  const totalStock = stocks.reduce((sum, item) => sum + item.stockQuantity, 0);

  await Product.update(
    { stockQuantity: totalStock },
    { where: { id: productId }, transaction }
  );

  return totalStock;
}

/**
 * Adjusts stock level of a product in a specific branch and syncs global stock.
 * Only creates a record for the target branch — does NOT pre-initialize all branches.
 */
async function adjustBranchStock(productId, branchId, quantityChange, transaction = null) {
  const [stockRecord] = await ProductBranchStock.findOrCreate({
    where: { productId, branchId },
    defaults: { stockQuantity: 0 },
    transaction
  });

  const newQuantity = Math.max(0, stockRecord.stockQuantity + quantityChange);
  await stockRecord.update({ stockQuantity: newQuantity }, { transaction });

  // Sync global count
  await syncGlobalStock(productId, transaction);

  return newQuantity;
}

module.exports = {
  ensureProductStockInitialized,
  syncGlobalStock,
  adjustBranchStock
};
