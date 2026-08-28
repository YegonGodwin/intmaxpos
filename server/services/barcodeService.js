const { Product, Category, Tenant } = require('../models');
const { Op } = require('sequelize');

/**
 * Produces a readable, tenant-owned label namespace. These codes are internal
 * identifiers, never GS1 GTINs, and must not be used as external retail codes.
 */
const generateInternalPrefix = (subdomain) => {
  const tenantCode = String(subdomain || 'STORE').replace(/[^A-Za-z0-9]/g, '').toUpperCase().slice(0, 8) || 'STORE';
  return `IMX-${tenantCode}-`;
};

/**
 * Gets the next tenant-specific IntMax internal label, e.g. IMX-ESNA-00001.
 */
const getNextBarcodeForCategory = async (_categoryId, tenantId = null) => {
  const tenant = tenantId ? await Tenant.findByPk(tenantId, { attributes: ['subdomain'] }) : null;
  const prefix = generateInternalPrefix(tenant?.subdomain);

  const products = await Product.findAll({
    where: {
      barcode: {
        [Op.like]: `${prefix}%`
      },
      isActive: true,
      ...(tenantId ? { tenantId } : {})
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
const generateBulkBarcodes = async (productIds = null, overwrite = false, tenantId = null) => {
  const where = { isActive: true, ...(tenantId ? { tenantId } : {}) };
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

  const tenant = tenantId ? await Tenant.findByPk(tenantId, { attributes: ['subdomain'] }) : null;
  const prefix = generateInternalPrefix(tenant?.subdomain);
  const updatedProducts = [];
    
  const existing = await Product.findAll({
      where: {
        barcode: {
          [Op.like]: `${prefix}%`
        },
        isActive: true,
        ...(tenantId ? { tenantId } : {})
      },
      attributes: ['barcode'],
      raw: true
    });

  let maxSerial = 0;
  const prefixLen = prefix.length;
  for (const p of existing) {
    if (!p.barcode) continue;
    const serialStr = p.barcode.slice(prefixLen);
    if (/^\d+$/.test(serialStr)) maxSerial = Math.max(maxSerial, parseInt(serialStr, 10));
  }

  let currentSerial = maxSerial;
  for (const product of products) {
    currentSerial += 1;
    const newBarcode = `${prefix}${String(currentSerial).padStart(5, '0')}`;
    await product.update({ barcode: newBarcode, barcodeType: 'internal' });
    updatedProducts.push(product);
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
  generateInternalPrefix,
  namePrefix,
  getNextBarcodeForCategory,
  generateBulkBarcodes,
  generateUnitBarcode
};
