const { Product, Category, StockUnit, ProductBranchStock, Branch } = require('../models');
const { Op } = require('sequelize');
const { ensureProductStockInitialized, syncGlobalStock, adjustBranchStock } = require('../services/branchStockService');

const normalizeBarcode = (barcode) => {
  if (barcode === undefined) return undefined;
  if (barcode === null) return null;

  const normalized = String(barcode).trim().replace(/[\s-]+/g, '');
  return normalized || null;
};

const normalizeProductPayload = (body) => {
  const payload = { ...body };
  if (Object.prototype.hasOwnProperty.call(payload, 'barcode')) {
    payload.barcode = normalizeBarcode(payload.barcode);
  }
  return payload;
};

const findBarcodeOwner = async (barcode, excludeId) => {
  if (!barcode) return null;

  const where = { barcode };
  if (excludeId) where.id = { [Op.ne]: excludeId };

  return Product.findOne({ where });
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
        required: true
      });
    }

    const offset = (parseInt(page) - 1) * parseInt(limit);
    const { count, rows } = await Product.findAndCountAll({
      where,
      include,
      order: [['name', 'ASC']],
      limit: parseInt(limit),
      offset
    });

    const products = rows.map(r => {
      const json = r.toJSON();
      if (activeBranchId) {
        const branchStock = json.ProductBranchStocks?.[0];
        json.stockQuantity = branchStock ? branchStock.stockQuantity : 0;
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
      // If we are enforcing branch products, and it's not in this branch, return 404
      if (req.user.role !== 'admin' && !branchStock) {
        return res.status(404).json({ message: 'Product not available in this branch' });
      }
      productJson.stockQuantity = branchStock ? branchStock.stockQuantity : 0;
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
        required: req.user.role !== 'admin' // Force required if not admin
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

    const barcodeOwner = await findBarcodeOwner(payload.barcode);
    if (barcodeOwner) {
      return res.status(400).json({ message: 'A product with this barcode already exists' });
    }

    const product = await Product.create(payload);

    // Only create a branch stock record if there is actual stock to assign.
    // Non-admins are locked to their own branch; admins can specify a branchId.
    if (payload.stockQuantity > 0) {
      let targetBranchId = req.user.role !== 'admin' ? req.user.branchId : (req.body.branchId || null);
      if (!targetBranchId) {
        const firstBranch = await Branch.findOne({ where: { status: 'active' }, order: [['code', 'ASC']] });
        if (firstBranch) targetBranchId = firstBranch.id;
      }

      if (targetBranchId) {
        await adjustBranchStock(product.id, targetBranchId, payload.stockQuantity);
      }
    }
    // If stockQuantity is 0, no ProductBranchStock record is created — the product
    // will not appear in any branch's product list until stock is assigned via transfer.

    res.status(201).json(product);
  } catch (error) {
    res.status(400).json({ message: error.message });
  }
};

// @desc    Update product
exports.updateProduct = async (req, res) => {
  try {
    const product = await Product.findByPk(req.params.id);
    if (!product) return res.status(404).json({ message: 'Product not found' });

    const payload = normalizeProductPayload(req.body);

    const barcodeOwner = await findBarcodeOwner(payload.barcode, product.id);
    if (barcodeOwner) {
      return res.status(400).json({ message: 'A product with this barcode already exists' });
    }

    await product.update(payload);

    // If stock quantity was manually changed, adjust the stock in the specific branch.
    // Non-admins are locked to their own branch.
    if (payload.stockQuantity !== undefined) {
      let targetBranchId = req.user.role !== 'admin' ? req.user.branchId : (req.body.branchId || null);
      if (!targetBranchId) {
        const firstBranch = await Branch.findOne({ where: { status: 'active' }, order: [['code', 'ASC']] });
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
    res.status(400).json({ message: error.message });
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

// @desc    Get next sequential barcode for category
exports.getNextBarcode = async (req, res) => {
  try {
    const { categoryId } = req.query;
    const barcodeService = require('../services/barcodeService');
    const barcode = await barcodeService.getNextBarcodeForCategory(categoryId);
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
    const result = await barcodeService.generateBulkBarcodes(productIds, overwrite);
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

    // Find existing available StockUnit barcodes for this product+branch
    const existingUnits = await StockUnit.findAll({
      where: {
        productId: product.id,
        status: 'available',
        ...(activeBranchId ? { branchId: activeBranchId } : {}),
      },
      attributes: ['barcode'],
      order: [['createdAt', 'ASC']],
      raw: true,
    });

    let unitBarcodes = existingUnits.map(u => u.barcode);

    // Generate and persist any missing units
    const missing = labelCount - unitBarcodes.length;
    if (missing > 0) {
      const newBarcodes = await barcodeService.generateUnitBarcode(product.id, missing);
      const barcodeArray = Array.isArray(newBarcodes) ? newBarcodes : [newBarcodes];

      for (const barcode of barcodeArray) {
        await StockUnit.create({
          productId: product.id,
          barcode,
          status: 'available',
          branchId: activeBranchId || null,
        });
        unitBarcodes.push(barcode);
      }
    }

    // Trim to labelCount in case existing units exceed the requested quantity
    unitBarcodes = unitBarcodes.slice(0, labelCount);

    res.json({
      product: {
        id: product.id,
        name: product.name,
        unit: product.unit,
        category: product.Category?.name || null,
      },
      unitBarcodes,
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
      const firstBranch = await Branch.findOne({ where: { status: 'active' }, order: [['code', 'ASC']] });
      if (firstBranch) targetBranchId = firstBranch.id;
    }

    if (!targetBranchId) {
      return res.status(400).json({ message: 'No active branch available to assign stock units' });
    }

    const createdUnits = [];
    const barcodes = await barcodeService.generateUnitBarcode(productId, units.length);

    for (let i = 0; i < units.length; i++) {
      const unit = await StockUnit.create({
        productId,
        barcode: Array.isArray(barcodes) ? barcodes[i] : barcodes,
        expiryDate: units[i].expiryDate,
        costPrice: units[i].costPrice,
        batchNumber: units[i].batchNumber,
        status: 'available',
        branchId: targetBranchId
      });
      createdUnits.push(unit);
    }

    // Update product stock quantity specifically for the branch
    await adjustBranchStock(productId, targetBranchId, units.length);

    res.status(201).json(createdUnits);
  } catch (error) {
    res.status(400).json({ message: error.message });
  }
};
