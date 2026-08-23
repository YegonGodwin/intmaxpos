const { Branch, StockTransfer, StockTransferItem, User, Product, ProductBranchStock, StockUnit, sequelize } = require('../models');
const { Op } = require('sequelize');
const { adjustBranchStock } = require('../services/branchStockService');

const USER_INCLUDES = [
  { model: User, as: 'Requester',  foreignKey: 'requestedBy', attributes: ['id', 'username'] },
  { model: User, as: 'Approver',   foreignKey: 'approvedBy',  attributes: ['id', 'username'] },
  { model: User, as: 'Completer',  foreignKey: 'completedBy', attributes: ['id', 'username'] },
  { model: User, as: 'Rejecter',   foreignKey: 'rejectedBy',  attributes: ['id', 'username'] },
];

// @desc  Get all stock transfers
exports.getTransfers = async (req, res) => {
  try {
    const { status } = req.query;
    const where = {};
    if (status && status !== 'all') where.status = status;
    if (req.tenant?.id) where.tenantId = req.tenant.id;

    if (req.user.role !== 'admin' && req.user.Branch) {
      const branchName = req.user.Branch.name;
      where[Op.or] = [{ fromBranch: branchName }, { toBranch: branchName }];
    }

    const transfers = await StockTransfer.findAll({
      where,
      include: [{ model: StockTransferItem }, ...USER_INCLUDES],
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
      include: [{ model: StockTransferItem }, ...USER_INCLUDES]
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

    if (branchId === 'all') {
      const products = await Product.findAll({
        where: productWhere,
        attributes: ['id', 'name', 'sku', 'unit'],
        order: [['name', 'ASC']],
        limit: 20
      });
      // stockQuantity: null represents unlimited/infinite stock for request transfers where no source branch is selected yet
      return res.json(products.map(p => ({ id: p.id, name: p.name, sku: p.sku, unit: p.unit, stockQuantity: null })));
    }

    const records = await ProductBranchStock.findAll({
      where: { branchId, stockQuantity: { [Op.gt]: 0 } },
      include: [{ model: Product, where: productWhere, attributes: ['id', 'name', 'sku', 'unit'] }],
      order: [[Product, 'name', 'ASC']],
      limit: 20
    });

    res.json(records.map(r => ({
      id: r.Product.id, name: r.Product.name, sku: r.Product.sku,
      unit: r.Product.unit, stockQuantity: r.stockQuantity ?? 0,
    })));
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

// @desc  Create stock transfer request
exports.createTransfer = async (req, res) => {
  const transaction = await sequelize.transaction();
  try {
    const { fromBranch, toBranch, items, notes } = req.body;

    if (fromBranch && fromBranch === toBranch) {
      await transaction.rollback();
      return res.status(400).json({ message: 'Source and destination branches cannot be the same' });
    }

    const [sourceBranch, destBranch] = await Promise.all([
      fromBranch ? Branch.findOne({ where: { name: fromBranch, status: 'active' }, transaction }) : Promise.resolve(null),
      Branch.findOne({ where: { name: toBranch, status: 'active' }, transaction }),
    ]);

    if (!destBranch || (fromBranch && !sourceBranch)) {
      await transaction.rollback();
      return res.status(400).json({ message: 'Invalid active branch selected' });
    }

    if (req.user.role !== 'admin' && (sourceBranch && req.user.branchId !== sourceBranch.id) && req.user.branchId !== destBranch.id) {
      await transaction.rollback();
      return res.status(403).json({ message: 'You can only initiate transfers involving your assigned branch' });
    }

    const stockErrors = [];
    for (const item of items) {
      const product = await Product.findOne({ where: { sku: item.sku, isActive: true }, transaction });
      if (!product) { stockErrors.push(`Product with SKU "${item.sku}" not found`); continue; }
      if (sourceBranch) {
        const branchStock = await ProductBranchStock.findOne({ where: { productId: product.id, branchId: sourceBranch.id }, transaction });
        const available = branchStock ? branchStock.stockQuantity : 0;
        if (available < item.quantity) {
          stockErrors.push(`"${product.name}": requested ${item.quantity}, only ${available} available in ${fromBranch}`);
        }
      }
    }

    if (stockErrors.length > 0) {
      await transaction.rollback();
      return res.status(400).json({ message: 'Insufficient stock', errors: stockErrors });
    }

    const count = await StockTransfer.count({ transaction });
    const transferNumber = `TRF-${String(count + 1).padStart(4, '0')}`;

    const transfer = await StockTransfer.create({
      transferNumber, fromBranch: fromBranch || '', toBranch,
      status: 'pending', requestedBy: req.user.id, notes,
      tenantId: req.tenant?.id || null
    }, { transaction });

    for (const item of items) {
      await StockTransferItem.create({
        stockTransferId: transfer.id, productName: item.productName, sku: item.sku, quantity: item.quantity
      }, { transaction });
    }

    await transaction.commit();

    const result = await StockTransfer.findByPk(transfer.id, {
      include: [{ model: StockTransferItem }, ...USER_INCLUDES]
    });
    res.status(201).json(result);
  } catch (error) {
    await transaction.rollback();
    res.status(400).json({ message: error.message });
  }
};

// @desc  Update transfer status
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

    const { status, rejectionReason } = req.body;
    const validTransitions = {
      pending:      ['approved', 'rejected', 'cancelled'],
      approved:     ['in-transit', 'rejected'],
      'in-transit': ['completed', 'rejected'],
      completed:    [],
      rejected:     [],
      cancelled:    []
    };

    if (!validTransitions[transfer.status]?.includes(status)) {
      await transaction.rollback();
      return res.status(400).json({ message: `Cannot transition from '${transfer.status}' to '${status}'` });
    }

    // Role-based action guards
    if (['approved', 'rejected'].includes(status) && req.user.role !== 'admin') {
      await transaction.rollback();
      return res.status(403).json({ message: 'Only admin can approve or reject transfers' });
    }

    // Requester or admin can cancel a pending transfer
    if (status === 'cancelled') {
      const isRequester = transfer.requestedBy === req.user.id;
      if (!isRequester && req.user.role !== 'admin') {
        await transaction.rollback();
        return res.status(403).json({ message: 'Only the requester or admin can cancel a transfer' });
      }
    }

    if (status === 'completed' && req.user.role === 'manager' && req.user.Branch?.name !== transfer.toBranch) {
      await transaction.rollback();
      return res.status(403).json({ message: 'Only admin or destination branch manager can mark transfer as completed' });
    }

    let updatedFromBranch = transfer.fromBranch;
    const now = new Date();
    const updates = { status };

    if (status === 'approved') {
      const fromBranchInput = req.body.fromBranch;
      if (!transfer.fromBranch && !fromBranchInput) {
        await transaction.rollback();
        return res.status(400).json({ message: 'Source branch must be assigned before approval' });
      }
      if (!transfer.fromBranch && fromBranchInput) updatedFromBranch = fromBranchInput;

      const sourceBranch = await Branch.findOne({ where: { name: updatedFromBranch, status: 'active' }, transaction });
      if (!sourceBranch) {
        await transaction.rollback();
        return res.status(400).json({ message: 'Invalid or inactive source branch' });
      }

      const stockErrors = [];
      for (const item of transfer.StockTransferItems) {
        const product = await Product.findOne({ where: { sku: item.sku, isActive: true }, transaction });
        if (!product) { stockErrors.push(`Product with SKU "${item.sku}" not found`); continue; }
        const branchStock = await ProductBranchStock.findOne({ where: { productId: product.id, branchId: sourceBranch.id }, transaction });
        const available = branchStock ? branchStock.stockQuantity : 0;
        if (available < item.quantity) {
          stockErrors.push(`"${product.name}": requested ${item.quantity}, only ${available} available in ${updatedFromBranch}`);
        }
      }
      if (stockErrors.length > 0) {
        await transaction.rollback();
        return res.status(400).json({ message: 'Insufficient stock in assigned source branch', errors: stockErrors });
      }

      updates.approvedBy = req.user.id;
      updates.approvedAt = now;
      updates.fromBranch = updatedFromBranch;
    }

    if (status === 'in-transit') {
      updates.dispatchedAt = now;
    }

    if (status === 'completed') {
      const sourceBranch = await Branch.findOne({ where: { name: transfer.fromBranch }, transaction });
      const destBranch   = await Branch.findOne({ where: { name: transfer.toBranch   }, transaction });

      if (!sourceBranch || !destBranch) {
        await transaction.rollback();
        return res.status(400).json({ message: `Branch '${transfer.fromBranch}' or '${transfer.toBranch}' not found` });
      }

      for (const item of transfer.StockTransferItems) {
        const product = await Product.findOne({ where: { sku: item.sku }, transaction });
        if (!product) continue;
        await adjustBranchStock(product.id, sourceBranch.id, -item.quantity, transaction);
        await adjustBranchStock(product.id, destBranch.id,    item.quantity, transaction);
        const units = await StockUnit.findAll({
          where: { productId: product.id, branchId: sourceBranch.id, status: 'available' },
          limit: item.quantity, order: [['createdAt', 'ASC']], transaction
        });
        for (const unit of units) await unit.update({ branchId: destBranch.id }, { transaction });
      }

      updates.completedBy = req.user.id;
      updates.completedAt = now;
    }

    if (status === 'rejected') {
      updates.rejectedBy = req.user.id;
      updates.rejectedAt = now;
      if (rejectionReason) updates.rejectionReason = rejectionReason;
    }

    await transfer.update(updates, { transaction });
    await transaction.commit();

    const updated = await StockTransfer.findByPk(transfer.id, {
      include: [{ model: StockTransferItem }, ...USER_INCLUDES]
    });
    res.json(updated);
  } catch (error) {
    await transaction.rollback();
    res.status(400).json({ message: error.message });
  }
};
