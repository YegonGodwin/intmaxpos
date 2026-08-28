const { Product, Category, StockUnit, ProductBranchStock, Branch, sequelize } = require('../models');
const { Op } = require('sequelize');
const {
  ensureProductStockInitialized,
  setBranchStocks,
  adjustBranchStock
} = require('../services/branchStockService');
const {
  uploadBase64ToCloudinary,
  deleteImageFromCloudinary,
  extractPublicIdFromUrl,
  isCloudinaryConfigured
} = require('../services/cloudinaryService');

const normalizeBarcode = (barcode, barcodeType = null) => {
  if (barcode === undefined) return undefined;
  if (barcode === null) return null;

  const normalized = barcodeType === 'internal'
    ? String(barcode).trim().replace(/\s+/g, '').toUpperCase()
    : String(barcode).trim().replace(/[\s-]+/g, '');
  return normalized || null;
};

const normalizeProductPayload = (body) => {
  const payload = { ...body };
  if (Object.prototype.hasOwnProperty.call(payload, 'barcode')) {
    payload.barcode = normalizeBarcode(payload.barcode, payload.barcodeType);
    if (!payload.barcode) payload.barcodeType = null;
    if (payload.barcode && !payload.barcodeType) payload.barcodeType = 'manufacturer_gtin';
  }
  return payload;
};

const findBarcodeOwner = async (barcode, excludeId, tenantId = null) => {
  if (!barcode) return null;

  const where = { barcode, ...(tenantId ? { tenantId } : {}) };
  if (excludeId) where.id = { [Op.ne]: excludeId };

  return Product.findOne({ where });
};

/**
 * Resolve the tenant-scoped "first active branch" fallback.
 */
const findDefaultBranch = async (tenantId, transaction = null) =>
  Branch.findOne({
    where: { status: 'active', ...(tenantId ? { tenantId } : {}) },
    order: [['code', 'ASC']],
    transaction
  });

/**
 * Validate + normalize an optional `stockAllocations` payload:
 *   [{ branchId, quantity }] — absolute per-branch quantities.
 *
 * Rules:
 * - Every branchId must be an ACTIVE branch of the current tenant (else 400).
 * - Non-admins may only allocate into their own assigned branch (else 403).
 * - Duplicate entries for the same branch are summed.
 * - Returns [] when no allocations were supplied (legacy single-target flow).
 */
const buildStockAllocations = async (raw, req) => {
  const tenantId = req.tenant?.id || null;

  if (!Array.isArray(raw)) return [];

  // Branches this request may legally allocate into
  const branchWhere = { status: 'active' };
  if (tenantId) branchWhere.tenantId = tenantId;
  const branches = await Branch.findAll({ where: branchWhere });
  const validIds = new Set(branches.map(b => b.id));

  let allowedIds = validIds;
  if (req.user.role !== 'admin') {
    allowedIds = new Set(req.user.branchId ? [String(req.user.branchId)] : []);
  }

  const merged = new Map();
  for (const entry of raw) {
    const branchId = entry?.branchId;
    if (!branchId || !validIds.has(branchId)) {
      const err = new Error('stockAllocations contains a branch that does not exist in this tenant.');
      err.status = 400;
      throw err;
    }
    if (!allowedIds.has(String(branchId))) {
      const err = new Error('You can only allocate stock to your own branch.');
      err.status = 403;
      throw err;
    }

    const qty = Math.max(0, Number.parseInt(entry.quantity, 10) || 0);
    merged.set(branchId, (merged.get(branchId) || 0) + qty);
  }

  return Array.from(merged.entries()).map(([branchId, quantity]) => ({ branchId, quantity }));
};

// @desc    Get all products (with optional search, category filter, pagination, and branch stock filtering)
exports.getProducts = async (req, res) => {
  try {
    const { search, categoryId, branchId, posMode, page = 1, limit = 500 } = req.query;
    const where = { isActive: true };

    if (search) {
      where[Op.or] = [
        { name:    { [Op.iLike]: `%${search}%` } },
        { sku:     { [Op.iLike]: `%${search}%` } },
        { barcode: { [Op.iLike]: `%${search}%` } }
      ];
    }
    if (categoryId) where.categoryId = categoryId;
    if (req.tenant?.id) where.tenantId = req.tenant.id;

    // Non-admins must have a branch assigned; block access if not
    if (req.user.role !== 'admin' && !req.user.branchId) {
      return res.status(403).json({ message: 'You are not assigned to any branch. Contact an administrator.' });
    }

    const activeBranchId = req.user.role !== 'admin' ? req.user.branchId : branchId;

    const include = [Category];
    if (activeBranchId) {
      // In POS mode, only show products with actual stock in this branch.
      // In inventory mode, show all products assigned to this branch (including zero-stock).
      const branchStockWhere = posMode === 'true'
        ? { branchId: activeBranchId, stockQuantity: { [Op.gt]: 0 } }
        : { branchId: activeBranchId };

      include.push({
        model: ProductBranchStock,
        where: branchStockWhere,
        // Inventory mode uses a LEFT JOIN so a product is never hidden from a
        // branch just because its row is missing; it shows as 0 stock instead.
        required: posMode !== 'true'
      });
    }

    const offset = (parseInt(page) - 1) * parseInt(limit);
    const { count, rows } = await Product.findAndCountAll({
      where,
      include,
      order: [['name', 'ASC']],
      limit: parseInt(limit),
      offset,
      distinct: true
    });

    // Network-wide totals (all branches of the tenant) so the UI can display
    // "branch stock vs total network stock" and a 0 at one branch is never
    // mistaken for lost inventory.
    let networkTotals = new Map();
    if (activeBranchId && rows.length > 0) {
      const totalsRows = await ProductBranchStock.findAll({
        where: { productId: { [Op.in]: rows.map(r => r.id) } },
        attributes: [
          'productId',
          [sequelize.fn('SUM', sequelize.col('stockQuantity')), 'total']
        ],
        group: ['productId'],
        raw: true
      });
      networkTotals = new Map(totalsRows.map(t => [t.productId, Number.parseInt(t.total, 10) || 0]));
    }

    const products = rows.map(r => {
      const json = r.toJSON();
      if (activeBranchId) {
        const branchStock = json.ProductBranchStocks?.[0];
        json.stockQuantity = branchStock ? branchStock.stockQuantity : 0;
        json.networkQuantity = networkTotals.get(json.id) ?? json.stockQuantity;
      }
      return json;
    });

    res.json({ total: count, page: parseInt(page), products });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

// @desc    Lookup product by barcode (used by POS scanner)
exports.getProductByBarcode = async (req, res) => {
  try {
    const barcode = normalizeBarcode(req.params.barcode);
    const { branchId } = req.query;

    // Non-admins must have a branch assigned
    if (req.user.role !== 'admin' && !req.user.branchId) {
      return res.status(403).json({ message: 'You are not assigned to any branch. Contact an administrator.' });
    }

    const activeBranchId = req.user.role !== 'admin' ? req.user.branchId : branchId;

    if (!barcode) return res.status(400).json({ message: 'Barcode is required' });

    // 1. Try to find a specific StockUnit in the branch (if branch context exists)
    const whereUnit = { barcode, status: 'available' };
    if (activeBranchId) whereUnit.branchId = activeBranchId;

    const stockUnit = await StockUnit.findOne({
      where: whereUnit,
      include: [{ model: Product, include: [Category] }]
    });

    if (stockUnit) {
      const productJson = stockUnit.Product.toJSON();
      
      // Override stock count to branch stock if branch context exists
      if (activeBranchId) {
        const branchStock = await ProductBranchStock.findOne({ where: { productId: productJson.id, branchId: activeBranchId } });
        productJson.stockQuantity = branchStock ? branchStock.stockQuantity : 0;
      }

      return res.json({
        ...productJson,
        unitInfo: {
          barcode: stockUnit.barcode,
          expiryDate: stockUnit.expiryDate,
          batchNumber: stockUnit.batchNumber
        }
      });
    }

    // 2. Fallback to Product (Global UPC/SKU)
    const product = await Product.findOne({
      where: { barcode, isActive: true },
      include: Category
    });

    if (!product) return res.status(404).json({ message: 'Product not found' });
    
    const productJson = product.toJSON();
    if (activeBranchId) {
      const branchStock = await ProductBranchStock.findOne({ where: { productId: productJson.id, branchId: activeBranchId } });
      productJson.stockQuantity = branchStock ? branchStock.stockQuantity : 0;
      // If we are enforcing branch products, and it's not in this branch, return 404
      if (req.user.role !== 'admin' && !branchStock) {
        return res.status(404).json({ message: 'Product not available in this branch' });
      }
    }

    res.json(productJson);
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

// @desc    Get single product
exports.getProduct = async (req, res) => {
  try {
    const { branchId } = req.query;
    const activeBranchId = req.user.role !== 'admin' ? req.user.branchId : branchId;

    const include = [Category];
    if (activeBranchId) {
      include.push({
        model: ProductBranchStock,
        where: { branchId: activeBranchId },
        required: false // keep product visible; missing row means 0 stock here
      });
    }

    const product = await Product.findByPk(req.params.id, { include });
    if (!product) return res.status(404).json({ message: 'Product not found' });
    
    const json = product.toJSON();
    if (activeBranchId) {
      const branchStock = json.ProductBranchStocks?.[0];
      json.stockQuantity = branchStock ? branchStock.stockQuantity : 0;
    }

    res.json(json);
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

// @desc    Create product
exports.createProduct = async (req, res) => {
  try {
    const payload = normalizeProductPayload(req.body);

    // Non-admins must have a branch assigned
    if (req.user.role !== 'admin' && !req.user.branchId) {
      return res.status(403).json({ message: 'You are not assigned to any branch. Contact an administrator.' });
    }

    const barcodeOwner = await findBarcodeOwner(payload.barcode, undefined, req.tenant?.id || null);
    if (barcodeOwner) {
      return res.status(400).json({ message: 'A product with this barcode already exists' });
    }

    // Optional explicit distribution of the opening stock across branches
    const allocations = await buildStockAllocations(req.body.stockAllocations, req);

    // If a base64 image data-URI is provided, upload & convert to WebP on Cloudinary
    if (payload.image && payload.image.startsWith('data:image/') && isCloudinaryConfigured()) {
      try {
        const uploadResult = await uploadBase64ToCloudinary(payload.image, {
          tenantId: req.tenant?.id || null
        });
        payload.image = uploadResult.secure_url;
      } catch (uploadErr) {
        console.warn('Cloudinary upload during product creation failed, falling back:', uploadErr.message);
      }
    }

    // With explicit allocations the TOTAL opening stock is their sum
    if (allocations.length > 0) {
      payload.stockQuantity = allocations.reduce((sum, a) => sum + a.quantity, 0);
    }

    const product = await Product.create({ ...payload, tenantId: req.tenant?.id || null });

    // Register the product in EVERY tenant branch with zero stock so it shows up
    // in each branch's inventory list immediately (POS still hides out-of-stock items).
    await ensureProductStockInitialized(product.id, { tenantId: req.tenant?.id || null });

    if (allocations.length > 0) {
      // ── Distributed opening stock ──
      // Absolute quantities per branch; global total synced once inside.
      await setBranchStocks(product.id, allocations);
    } else if (payload.stockQuantity > 0) {
      // ── Legacy single-target flow (kept for backward compatibility) ──
      // All opening stock goes to the target branch (non-admins are locked to
      // their own branch; admins can specify a branchId or fall back to first).
      let targetBranchId = req.user.role !== 'admin' ? req.user.branchId : (req.body.branchId || null);
      if (!targetBranchId) {
        const firstBranch = await findDefaultBranch(req.tenant?.id || null);
        if (firstBranch) targetBranchId = firstBranch.id;
      }

      if (targetBranchId) {
        await adjustBranchStock(product.id, targetBranchId, payload.stockQuantity);
      }
    }

    res.status(201).json(product);
  } catch (error) {
    res.status(error.status || 400).json({ message: error.message });
  }
};

// @desc    Update product
exports.updateProduct = async (req, res) => {
  try {
    const product = await Product.findByPk(req.params.id);
    if (!product) return res.status(404).json({ message: 'Product not found' });

    const payload = normalizeProductPayload(req.body);

    const barcodeOwner = await findBarcodeOwner(payload.barcode, product.id, req.tenant?.id || null);
    if (barcodeOwner) {
      return res.status(400).json({ message: 'A product with this barcode already exists' });
    }

    // Optional explicit redistribution of stock across branches.
    // NOTE: quantities are ABSOLUTE — sending this REPLACES the distribution.
    const allocations = await buildStockAllocations(req.body.stockAllocations, req);

    // If an updated base64 image data-URI is provided, upload & convert to WebP on Cloudinary
    if (payload.image && payload.image.startsWith('data:image/') && isCloudinaryConfigured()) {
      try {
        const uploadResult = await uploadBase64ToCloudinary(payload.image, {
          tenantId: req.tenant?.id || null
        });
        
        // Clean up old Cloudinary asset if previously stored on Cloudinary
        if (product.image && product.image !== uploadResult.secure_url) {
          const oldPublicId = extractPublicIdFromUrl(product.image);
          if (oldPublicId) {
            deleteImageFromCloudinary(oldPublicId).catch(() => {});
          }
        }

        payload.image = uploadResult.secure_url;
      } catch (uploadErr) {
        console.warn('Cloudinary upload during product update failed:', uploadErr.message);
      }
    }

    // With explicit allocations the new global total is their sum
    if (allocations.length > 0) {
      payload.stockQuantity = allocations.reduce((sum, a) => sum + a.quantity, 0);
    }

    await product.update(payload);

    // Make sure the product is registered in every active tenant branch before
    // adjusting stock, so it remains visible across branches (heals older
    // unassigned products on edit).
    await ensureProductStockInitialized(product.id, { tenantId: req.tenant?.id || null });

    if (allocations.length > 0) {
      // ── Redistribute: absolute per-branch quantities replace the old layout ──
      await setBranchStocks(product.id, allocations);
    } else if (payload.stockQuantity !== undefined) {
      // ── Legacy single-target flow (kept for backward compatibility) ──
      let targetBranchId = req.user.role !== 'admin' ? req.user.branchId : (req.body.branchId || null);
      if (!targetBranchId) {
        const firstBranch = await findDefaultBranch(req.tenant?.id || null);
        if (firstBranch) targetBranchId = firstBranch.id;
      }

      if (targetBranchId) {
        const record = await ProductBranchStock.findOne({ where: { productId: product.id, branchId: targetBranchId } });
        const currentStock = record ? record.stockQuantity : 0;
        const diff = payload.stockQuantity - currentStock;
        if (diff !== 0) await adjustBranchStock(product.id, targetBranchId, diff);
      }
    }

    res.json(product);
  } catch (error) {
    res.status(error.status || 400).json({ message: error.message });
  }
};

// @desc    Delete product (soft delete)
exports.deleteProduct = async (req, res) => {
  try {
    const product = await Product.findByPk(req.params.id);
    if (!product) return res.status(404).json({ message: 'Product not found' });

    await product.update({ isActive: false });
    res.json({ message: 'Product removed' });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

// @desc    Bulk delete products (soft delete)
exports.deleteProductsBulk = async (req, res) => {
  try {
    const { productIds } = req.body;
    if (!productIds || !Array.isArray(productIds) || productIds.length === 0) {
      return res.status(400).json({ message: 'Product IDs are required' });
    }

    await Product.update(
      { isActive: false },
      { where: { id: { [Op.in]: productIds } } }
    );

    res.json({ message: `Successfully removed ${productIds.length} products` });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

// @desc    Preview the next tenant-namespaced IntMax internal product label
exports.getNextBarcode = async (req, res) => {
  try {
    const { categoryId } = req.query;
    const barcodeService = require('../services/barcodeService');
    const barcode = await barcodeService.getNextBarcodeForCategory(categoryId, req.tenant?.id || null);
    res.json({ barcode });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

// @desc    Bulk generate barcodes
exports.generateBulkBarcodes = async (req, res) => {
  try {
    const { productIds, overwrite } = req.body;
    const barcodeService = require('../services/barcodeService');
    const result = await barcodeService.generateBulkBarcodes(productIds, overwrite, req.tenant?.id || null);
    res.json({ 
      message: `Successfully generated barcodes for ${result.count} products`, 
      count: result.count 
    });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

// @desc    Generate+persist StockUnit records and return their unique barcodes for label printing
// POST /products/:id/print-barcodes  body: { quantity?: number, branchId?: string }
exports.getPrintBarcodeData = async (req, res) => {
  try {
    const product = await Product.findByPk(req.params.id, { include: [Category] });
    if (!product) return res.status(404).json({ message: 'Product not found' });

    const { branchId, quantity } = req.body;
    const barcodeService = require('../services/barcodeService');

    const activeBranchId = req.user.role !== 'admin' ? req.user.branchId : (branchId || null);

    let stockCount = product.stockQuantity;
    if (activeBranchId) {
      const branchStock = await ProductBranchStock.findOne({ where: { productId: product.id, branchId: activeBranchId } });
      stockCount = branchStock ? branchStock.stockQuantity : 0;
    }

    const labelCount = quantity && quantity > 0 ? quantity : (stockCount || 1);

    // Find existing available StockUnit records for this product+branch (with their sequences)
    const existingUnits = await StockUnit.findAll({
      where: {
        productId: product.id,
        status: 'available',
        ...(activeBranchId ? { branchId: activeBranchId } : {}),
      },
      attributes: ['barcode', 'unitSequence'],
      order: [['unitSequence', 'ASC'], ['createdAt', 'ASC']],
      raw: true,
    });

    let units = existingUnits.map(u => ({ barcode: u.barcode, sequence: u.unitSequence }));

    // Generate and persist any missing units inside a transaction to prevent race conditions
    const missing = labelCount - units.length;
    if (missing > 0) {
      const newUnits = await sequelize.transaction(async (t) => {
        const generated = await barcodeService.generateUnitBarcode(product.id, missing, t);
        const created = [];
        for (const { barcode, sequence } of generated) {
          await StockUnit.create({
            productId: product.id,
            barcode,
            unitSequence: sequence,
            status: 'available',
            branchId: activeBranchId || null,
          }, { transaction: t });
          created.push({ barcode, sequence });
        }
        return created;
      });
      units = units.concat(newUnits);
    }

    // Trim to labelCount in case existing units exceed the requested quantity
    units = units.slice(0, labelCount);

    // totalUnits = highest sequence number ever assigned to this product (cumulative)
    const maxSeqRow = await StockUnit.findOne({
      where: { productId: product.id },
      attributes: ['unitSequence'],
      order: [['unitSequence', 'DESC']],
      raw: true,
    });
    const totalUnits = (maxSeqRow && maxSeqRow.unitSequence) ? maxSeqRow.unitSequence : units.length;

    res.json({
      product: {
        id: product.id,
        name: product.name,
        unit: product.unit,
        category: product.Category?.name || null,
      },
      units: units.map(u => ({ barcode: u.barcode, unitNum: u.sequence, totalUnits })),
    });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

// @desc    Add stock units to a product
exports.addStockUnits = async (req, res) => {
  try {
    const { productId, units, branchId } = req.body; // units: Array<{ expiryDate, costPrice, batchNumber }>
    const barcodeService = require('../services/barcodeService');

    let targetBranchId = branchId;
    if (!targetBranchId) {
      const firstBranch = await findDefaultBranch(req.tenant?.id || null);
      if (firstBranch) targetBranchId = firstBranch.id;
    }

    if (!targetBranchId) {
      return res.status(400).json({ message: 'No active branch available to assign stock units' });
    }

    const createdUnits = await sequelize.transaction(async (t) => {
      const generated = await barcodeService.generateUnitBarcode(productId, units.length, t);
      const result = [];
      for (let i = 0; i < units.length; i++) {
        const { barcode, sequence } = generated[i];
        const unit = await StockUnit.create({
          productId,
          barcode,
          unitSequence: sequence,
          expiryDate: units[i].expiryDate,
          costPrice: units[i].costPrice,
          batchNumber: units[i].batchNumber,
          status: 'available',
          branchId: targetBranchId
        }, { transaction: t });
        result.push(unit);
      }
      return result;
    });

    // Update product stock quantity specifically for the branch
    await adjustBranchStock(productId, targetBranchId, units.length);

    res.status(201).json(createdUnits);
  } catch (error) {
    res.status(400).json({ message: error.message });
  }
};
