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
    const { search, categoryId, branchId, page = 1, limit = 500 } = req.query;
    const where = { isActive: true };

    if (search) {
      where[Op.or] = [
        { name:    { [Op.iLike]: `%${search}%` } },
        { sku:     { [Op.iLike]: `%${search}%` } },
        { barcode: { [Op.iLike]: `%${search}%` } }
      ];
    }
    if (categoryId) where.categoryId = categoryId;

    const include = [Category];
    if (branchId) {
      include.push({
        model: ProductBranchStock,
        where: { branchId },
        required: false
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
      if (branchId) {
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

    if (!barcode) return res.status(400).json({ message: 'Barcode is required' });

    // 1. Try to find a specific StockUnit in the branch (if branchId passed)
    const whereUnit = { barcode, status: 'available' };
    if (branchId) whereUnit.branchId = branchId;

    const stockUnit = await StockUnit.findOne({
      where: whereUnit,
      include: [{ model: Product, include: [Category] }]
    });

    if (stockUnit) {
      const productJson = stockUnit.Product.toJSON();
      
      // Override stock count to branch stock if branchId is specified
      if (branchId) {
        const branchStock = await ProductBranchStock.findOne({ where: { productId: productJson.id, branchId } });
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
    if (branchId) {
      const branchStock = await ProductBranchStock.findOne({ where: { productId: productJson.id, branchId } });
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
    const include = [Category];
    if (branchId) {
      include.push({
        model: ProductBranchStock,
        where: { branchId },
        required: false
      });
    }

    const product = await Product.findByPk(req.params.id, { include });
    if (!product) return res.status(404).json({ message: 'Product not found' });
    
    const json = product.toJSON();
    if (branchId) {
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
    const { branchId } = req.body;

    const barcodeOwner = await findBarcodeOwner(payload.barcode);
    if (barcodeOwner) {
      return res.status(400).json({ message: 'A product with this barcode already exists' });
    }

    const product = await Product.create(payload);

    // Initialize branch stocks
    await ensureProductStockInitialized(product.id);

    // Assign initial stock to selected branch or the first active branch
    if (payload.stockQuantity > 0) {
      let targetBranchId = branchId;
      if (!targetBranchId) {
        const firstBranch = await Branch.findOne({ where: { status: 'active' }, order: [['code', 'ASC']] });
        if (firstBranch) targetBranchId = firstBranch.id;
      }

      if (targetBranchId) {
        await adjustBranchStock(product.id, targetBranchId, payload.stockQuantity);
      }
    }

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
    const { branchId } = req.body;

    const barcodeOwner = await findBarcodeOwner(payload.barcode, product.id);
    if (barcodeOwner) {
      return res.status(400).json({ message: 'A product with this barcode already exists' });
    }

    await product.update(payload);

    // If stock quantity was manually changed, adjust the stock in the specific branch
    if (payload.stockQuantity !== undefined) {
      let targetBranchId = branchId;
      if (!targetBranchId) {
        const firstBranch = await Branch.findOne({ where: { status: 'active' }, order: [['code', 'ASC']] });
        if (firstBranch) targetBranchId = firstBranch.id;
      }

      if (targetBranchId) {
        const record = await ProductBranchStock.findOne({ where: { productId: product.id, branchId: targetBranchId } });
        const currentStock = record ? record.stockQuantity : 0;
        const diff = payload.stockQuantity - currentStock;
        await adjustBranchStock(product.id, targetBranchId, diff);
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
