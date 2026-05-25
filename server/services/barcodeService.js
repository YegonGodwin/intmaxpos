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
 * Generates a unique barcode for a specific stock unit.
 * Format: [ProductBarcode/SKU]-U[Serial]
 */
const generateUnitBarcode = async (productId, count = 1) => {
  const { StockUnit } = require('../models');
  const product = await Product.findByPk(productId);
  if (!product) throw new Error('Product not found');

  const baseBarcode = product.barcode || product.sku;
  
  // Find current max serial for this product's units
  const existingUnits = await StockUnit.findAll({
    where: {
      productId,
      barcode: { [Op.like]: `${baseBarcode}-U%` }
    },
    attributes: ['barcode'],
    raw: true
  });

  let maxSerial = 0;
  const prefix = `${baseBarcode}-U`;
  for (const unit of existingUnits) {
    const serialStr = unit.barcode.replace(prefix, '');
    if (/^\d+$/.test(serialStr)) {
      const serial = parseInt(serialStr, 10);
      if (serial > maxSerial) maxSerial = serial;
    }
  }

  const generatedBarcodes = [];
  for (let i = 1; i <= count; i++) {
    const nextSerial = maxSerial + i;
    generatedBarcodes.push(`${prefix}${String(nextSerial).padStart(3, '0')}`);
  }

  return count === 1 ? generatedBarcodes[0] : generatedBarcodes;
};

module.exports = {
  generateCategoryPrefix,
  getNextBarcodeForCategory,
  generateBulkBarcodes,
  generateUnitBarcode
};
