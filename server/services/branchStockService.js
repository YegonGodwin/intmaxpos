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
 * Inverse of ensureProductStockInitialized: ensures a ProductBranchStock record
 * exists for EVERY active product of a tenant in ONE specific branch.
 *
 * Used when a new branch is created, so its inventory page immediately lists
 * the full catalog at 0 stock (instead of starting empty until each product
 * happens to be edited).
 *
 * @param {string} branchId - Target branch
 * @param {Object} opts     - { transaction?, tenantId? }
 * @returns {number} number of products registered in the branch
 */
async function initializeBranchProductStocks(branchId, { transaction = null, tenantId = null } = {}) {
  const productWhere = { isActive: true };
  if (tenantId) productWhere.tenantId = tenantId;

  const products = await Product.findAll({
    where: productWhere,
    attributes: ['id'],
    transaction
  });

  for (const product of products) {
    await ProductBranchStock.findOrCreate({
      where: { productId: product.id, branchId },
      defaults: { stockQuantity: 0 },
      transaction
    });
  }

  return products.length;
}

/**
 * Sets ABSOLUTE stock quantities for a product across several branches in one
 * operation — the primitive behind "opening stock distribution" on create/edit.
 *
 * - Duplicate entries for the same branch are summed first.
 * - Missing ProductBranchStock rows are created (quantity starts from 0).
 * - The global Product.stockQuantity is synced exactly ONCE at the end,
 *   regardless of how many branches were touched (cheaper than N adjust calls).
 *
 * NOTE: callers MUST validate that every branchId belongs to the tenant before
 * calling this — this function intentionally trusts its inputs.
 *
 * @param {string} productId
 * @param {Array<{branchId: string, quantity: number}>} allocations
 * @param {Object} opts - { transaction? }
 * @returns {Promise<number>} new global total stock
 */
async function setBranchStocks(productId, allocations, { transaction = null } = {}) {
  // Merge duplicates defensively
  const targets = new Map();
  for (const entry of allocations || []) {
    const qty = Math.max(0, Number.parseInt(entry.quantity, 10) || 0);
    targets.set(entry.branchId, (targets.get(entry.branchId) || 0) + qty);
  }

  for (const [branchId, targetQty] of targets.entries()) {
    const [record] = await ProductBranchStock.findOrCreate({
      where: { productId, branchId },
      defaults: { stockQuantity: 0 },
      transaction
    });

    if (record.stockQuantity !== targetQty) {
      await record.update({ stockQuantity: targetQty }, { transaction });
    }
  }

  return syncGlobalStock(productId, transaction);
}

/**
 * Syncs the global Product.stockQuantity field with the sum of its branch stocks.
 */
async function syncGlobalStock(productId, transaction = null) {
  const stocks = await ProductBranchStock.findAll({
    where: { productId },
    transaction,
    lock: transaction ? transaction.LOCK.UPDATE : undefined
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
    transaction,
    lock: transaction ? transaction.LOCK.UPDATE : undefined
  });

  const newQuantity = stockRecord.stockQuantity + quantityChange;
  if (newQuantity < 0) throw new Error(`Insufficient stock: cannot adjust product ${productId} below zero in this branch`);
  await stockRecord.update({ stockQuantity: newQuantity }, { transaction });

  // Sync global count
  await syncGlobalStock(productId, transaction);

  return newQuantity;
}

module.exports = {
  ensureProductStockInitialized,
  initializeBranchProductStocks,
  setBranchStocks,
  syncGlobalStock,
  adjustBranchStock
};
