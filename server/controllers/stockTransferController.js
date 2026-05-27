const { Branch, StockTransfer, StockTransferItem, User, Product, ProductBranchStock, StockUnit, sequelize } = require('../models');
const { Op } = require('sequelize');
const { adjustBranchStock } = require('../services/branchStockService');

// @desc  Get all stock transfers
exports.getTransfers = async (req, res) => {
  try {
    const { status } = req.query;
    const where = {};
    if (status && status !== 'all') where.status = status;

    // Non-admins only see transfers involving their branch
    if (req.user.role !== 'admin' && req.user.Branch) {
      const branchName = req.user.Branch.name;
      where[Op.or] = [
        { fromBranch: branchName },
        { toBranch:   branchName }
      ];
    }

    const transfers = await StockTransfer.findAll({
      where,
      include: [
        { model: StockTransferItem },
        { model: User, as: 'Requester', foreignKey: 'requestedBy', attributes: ['id', 'username'] }
      ],
      order: [['createdAt', 'DESC']]
    });
    res.json(transfers);
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

// @desc  Get single transfer
exports.getTransfer = async (req, res) => {
  try {
    const transfer = await StockTransfer.findByPk(req.params.id, {
      include: [
        { model: StockTransferItem },
        { model: User, as: 'Requester', foreignKey: 'requestedBy', attributes: ['id', 'username'] }
      ]
    });
    if (!transfer) return res.status(404).json({ message: 'Transfer not found' });
    res.json(transfer);
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

// @desc  Get products available in a specific branch (for transfer item picker)
exports.getBranchProducts = async (req, res) => {
  try {
    const { branchId, search } = req.query;
    if (!branchId) return res.status(400).json({ message: 'branchId is required' });

    const productWhere = { isActive: true };
    if (search) {
      productWhere[Op.or] = [
        { name: { [Op.iLike]: `%${search}%` } },
        { sku:  { [Op.iLike]: `%${search}%` } },
      ];
    }

    const records = await ProductBranchStock.findAll({
      where: { branchId, stockQuantity: { [Op.gt]: 0 } },
      include: [{ model: Product, where: productWhere, attributes: ['id', 'name', 'sku', 'unit'] }],
      order: [[Product, 'name', 'ASC']]
    });

    const products = records.map(r => ({
      id:            r.Product.id,
      name:          r.Product.name,
      sku:           r.Product.sku,
      unit:          r.Product.unit,
      stockQuantity: r.stockQuantity,
    }));

    res.json(products);
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

// @desc  Create stock transfer request
exports.createTransfer = async (req, res) => {
  const transaction = await sequelize.transaction();
  try {
    const { fromBranch, toBranch, items, notes } = req.body;

    if (fromBranch === toBranch) {
      await transaction.rollback();
      return res.status(400).json({ message: 'Source and destination branches cannot be the same' });
    }

    // Resolve branch records
    const [sourceBranch, destBranch] = await Promise.all([
      Branch.findOne({ where: { name: fromBranch, status: 'active' }, transaction }),
      Branch.findOne({ where: { name: toBranch,   status: 'active' }, transaction }),
    ]);

    if (!sourceBranch || !destBranch) {
      await transaction.rollback();
      return res.status(400).json({ message: 'Both source and destination branches must be active branches' });
    }

    // Non-admins can only transfer FROM their own branch
    if (req.user.role !== 'admin' && req.user.branchId !== sourceBranch.id) {
      await transaction.rollback();
      return res.status(403).json({ message: 'You can only initiate transfers from your assigned branch' });
    }

    // Validate stock availability for each item in the source branch
    const stockErrors = [];
    for (const item of items) {
      const product = await Product.findOne({ where: { sku: item.sku, isActive: true }, transaction });
      if (!product) {
        stockErrors.push(`Product with SKU "${item.sku}" not found`);
        continue;
      }
      const branchStock = await ProductBranchStock.findOne({
        where: { productId: product.id, branchId: sourceBranch.id },
        transaction
      });
      const available = branchStock ? branchStock.stockQuantity : 0;
      if (available < item.quantity) {
        stockErrors.push(`"${product.name}": requested ${item.quantity}, only ${available} available in ${fromBranch}`);
      }
    }

    if (stockErrors.length > 0) {
      await transaction.rollback();
      return res.status(400).json({ message: 'Insufficient stock', errors: stockErrors });
    }

    const count = await StockTransfer.count({ transaction });
    const transferNumber = `TRF-${String(count + 1).padStart(4, '0')}`;

    const transfer = await StockTransfer.create({
      transferNumber,
      fromBranch,
      toBranch,
      status: 'pending',
      requestedBy: req.user.id,
      notes
    }, { transaction });

    for (const item of items) {
      await StockTransferItem.create({
        stockTransferId: transfer.id,
        productName:     item.productName,
        sku:             item.sku,
        quantity:        item.quantity
      }, { transaction });
    }

    await transaction.commit();

    const result = await StockTransfer.findByPk(transfer.id, {
      include: [
        { model: StockTransferItem },
        { model: User, as: 'Requester', foreignKey: 'requestedBy', attributes: ['id', 'username'] }
      ]
    });
    res.status(201).json(result);
  } catch (error) {
    await transaction.rollback();
    res.status(400).json({ message: error.message });
  }
};

// @desc  Update transfer status (approve / reject / mark in-transit / complete)
exports.updateTransferStatus = async (req, res) => {
  const transaction = await sequelize.transaction();
  try {
    const transfer = await StockTransfer.findByPk(req.params.id, {
      include: [StockTransferItem],
      transaction
    });
    if (!transfer) {
      await transaction.rollback();
      return res.status(404).json({ message: 'Transfer not found' });
    }

    const { status } = req.body;
    const validTransitions = {
      pending:      ['approved', 'rejected'],
      approved:     ['in-transit', 'rejected'],
      'in-transit': ['completed', 'rejected'],
      completed:    [],
      rejected:     []
    };

    if (!validTransitions[transfer.status]?.includes(status)) {
      await transaction.rollback();
      return res.status(400).json({
        message: `Cannot transition from '${transfer.status}' to '${status}'`
      });
    }

    // Only admin/manager can approve or reject
    if (['approved', 'rejected'].includes(status) && !['admin', 'manager'].includes(req.user.role)) {
      await transaction.rollback();
      return res.status(403).json({ message: 'Only admin or manager can approve or reject transfers' });
    }

    // On completion: deduct source, credit destination, move StockUnits
    if (status === 'completed') {
      const sourceBranch = await Branch.findOne({ where: { name: transfer.fromBranch }, transaction });
      const destBranch   = await Branch.findOne({ where: { name: transfer.toBranch   }, transaction });

      if (!sourceBranch || !destBranch) {
        await transaction.rollback();
        return res.status(400).json({ message: `Branch '${transfer.fromBranch}' or '${transfer.toBranch}' not found` });
      }

      for (const item of transfer.StockTransferItems) {
        const product = await Product.findOne({ where: { sku: item.sku }, transaction });
        if (!product) continue; // already validated on create; skip gracefully

        await adjustBranchStock(product.id, sourceBranch.id, -item.quantity, transaction);
        await adjustBranchStock(product.id, destBranch.id,    item.quantity, transaction);

        // Move physical StockUnits (oldest first)
        const units = await StockUnit.findAll({
          where: { productId: product.id, branchId: sourceBranch.id, status: 'available' },
          limit: item.quantity,
          order: [['createdAt', 'ASC']],
          transaction
        });
        for (const unit of units) {
          await unit.update({ branchId: destBranch.id }, { transaction });
        }
      }
    }

    await transfer.update({ status }, { transaction });
    await transaction.commit();

    const updated = await StockTransfer.findByPk(transfer.id, {
      include: [
        { model: StockTransferItem },
        { model: User, as: 'Requester', foreignKey: 'requestedBy', attributes: ['id', 'username'] }
      ]
    });
    res.json(updated);
  } catch (error) {
    await transaction.rollback();
    res.status(400).json({ message: error.message });
  }
};
