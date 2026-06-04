const { Product, Category } = require('../models');
const { Op } = require('sequelize');

/**
 * Generates a 3-letter prefix from a category name.
 * Fallback to 'GEN' if no category name is provided.
 */
const generateCategoryPrefix = (categoryName) => {
  if (!categoryName) return 'GEN';
  const sanitized = categoryName.replace(/[^A-Za-z0-9]/g, '').toUpperCase();
  const prefix = sanitized.slice(0, 3);
  return prefix.padEnd(3, 'X');
};

/**
 * Gets the next sequential barcode for a specific category ID.
 */
const getNextBarcodeForCategory = async (categoryId) => {
  let categoryName = null;
  if (categoryId) {
    const category = await Category.findByPk(categoryId);
    if (category) {
      categoryName = category.name;
    }
  }

  const prefix = generateCategoryPrefix(categoryName);

  const products = await Product.findAll({
    where: {
      barcode: {
        [Op.like]: `${prefix}%`
      },
      isActive: true
    },
    attributes: ['barcode'],
    raw: true
  });

  let maxSerial = 0;
  const prefixLen = prefix.length;
  for (const p of products) {
    if (!p.barcode) continue;
    const serialStr = p.barcode.slice(prefixLen);
    if (/^\d+$/.test(serialStr)) {
      const serial = parseInt(serialStr, 10);
      if (serial > maxSerial) {
        maxSerial = serial;
      }
    }
  }

  const nextSerial = maxSerial + 1;
  return `${prefix}${String(nextSerial).padStart(5, '0')}`;
};

/**
 * Bulk generates barcodes for products.
 * If productIds is provided, only processes those products.
 * If overwrite is false, only generates for products missing barcodes.
 */
const generateBulkBarcodes = async (productIds = null, overwrite = false) => {
  const where = { isActive: true };
  if (productIds && Array.isArray(productIds)) {
    where.id = { [Op.in]: productIds };
  }
  if (!overwrite) {
    where.barcode = { [Op.or]: [null, ''] };
  }

  const products = await Product.findAll({
    where,
    include: Category
  });

  if (products.length === 0) {
    return { count: 0, products: [] };
  }

  // Group products by category prefix
  const groups = {};
  for (const product of products) {
    const categoryName = product.Category ? product.Category.name : null;
    const prefix = generateCategoryPrefix(categoryName);
    if (!groups[prefix]) {
      groups[prefix] = [];
    }
    groups[prefix].push(product);
  }

  const updatedProducts = [];

  // For each prefix, find current max serial and generate sequentially
  for (const prefix of Object.keys(groups)) {
    const groupProducts = groups[prefix];
    
    // Find current max serial in DB for this prefix
    const existing = await Product.findAll({
      where: {
        barcode: {
          [Op.like]: `${prefix}%`
        },
        isActive: true
      },
      attributes: ['barcode'],
      raw: true
    });

    let maxSerial = 0;
    const prefixLen = prefix.length;
    for (const p of existing) {
      if (!p.barcode) continue;
      const serialStr = p.barcode.slice(prefixLen);
      if (/^\d+$/.test(serialStr)) {
        const serial = parseInt(serialStr, 10);
        if (serial > maxSerial) {
          maxSerial = serial;
        }
      }
    }

    // Assign barcodes sequentially to avoid conflicts within this batch
    let currentSerial = maxSerial;
    for (const product of groupProducts) {
      currentSerial += 1;
      const newBarcode = `${prefix}${String(currentSerial).padStart(5, '0')}`;
      
      await product.update({ barcode: newBarcode });
      updatedProducts.push(product);
    }
  }

  return {
    count: updatedProducts.length,
    products: updatedProducts
  };
};

/**
 * Derives a 2-letter prefix from a product name.
 * Multi-word: initials of first two words (e.g. "Fresh Milk" → "FM").
 * Single word: first two letters (e.g. "Bread" → "BR").
 */
const namePrefix = (name) => {
  const words = name.trim().toUpperCase().replace(/[^A-Z0-9 ]/g, '').split(/\s+/).filter(Boolean);
  if (words.length >= 2) return (words[0][0] + words[1][0]);
  return words[0].slice(0, 2).padEnd(2, 'X');
};

/**
 * Generates unique unit barcodes using a name-derived 2-letter prefix + 4-digit serial.
 * Format: FM-0001, FM-0002, … (continuing from the highest existing serial for that prefix)
 * Serials are global per prefix across all StockUnits to avoid collisions.
 *
 * Returns an array of { barcode, sequence } where sequence is the cumulative
 * unit number for this product (e.g. 11, 12, 13 on a restock after 10 units).
 *
 * Must be called inside a transaction (t) so the locked reads prevent races.
 */
const generateUnitBarcode = async (productId, count = 1, t) => {
  const { StockUnit } = require('../models');
  const product = await Product.findByPk(productId, { transaction: t });
  if (!product) throw new Error('Product not found');

  const prefix = namePrefix(product.name);
  const likePrefix = `${prefix}-`;

  // Locked read: highest barcode serial for this prefix (uniqueness across products)
  const existingByPrefix = await StockUnit.findAll({
    where: { barcode: { [Op.like]: `${likePrefix}%` } },
    attributes: ['barcode'],
    lock: t ? t.LOCK.UPDATE : undefined,
    transaction: t,
    raw: true,
  });

  let maxSerial = 0;
  for (const unit of existingByPrefix) {
    const serialStr = unit.barcode.slice(likePrefix.length);
    if (/^\d+$/.test(serialStr)) {
      const serial = parseInt(serialStr, 10);
      if (serial > maxSerial) maxSerial = serial;
    }
  }

  // Locked read: highest unitSequence for THIS product (cumulative labelling)
  const lastUnit = await StockUnit.findOne({
    where: { productId },
    attributes: ['unitSequence'],
    order: [['unitSequence', 'DESC']],
    lock: t ? t.LOCK.UPDATE : undefined,
    transaction: t,
    raw: true,
  });
  const maxSequence = (lastUnit && lastUnit.unitSequence) ? lastUnit.unitSequence : 0;

  const generated = [];
  for (let i = 1; i <= count; i++) {
    generated.push({
      barcode: `${likePrefix}${String(maxSerial + i).padStart(4, '0')}`,
      sequence: maxSequence + i,
    });
  }

  return generated;
};

module.exports = {
  generateCategoryPrefix,
  namePrefix,
  getNextBarcodeForCategory,
  generateBulkBarcodes,
  generateUnitBarcode
};
