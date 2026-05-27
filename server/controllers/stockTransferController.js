const { Branch, StockTransfer, StockTransferItem, User, Product, StockUnit, sequelize } = require('../models');
const { Op } = require('sequelize');
const { adjustBranchStock } = require('../services/branchStockService');

// @desc  Get all stock transfers
exports.getTransfers = async (req, res) => {
  try {
    const { status } = req.query;
    const where = {};
    if (status && status !== 'all') where.status = status;

    // Enforce branch filtering for non-admins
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

// @desc  Create stock transfer request
exports.createTransfer = async (req, res) => {
  const transaction = await sequelize.transaction();
  try {
    const { fromBranch, toBranch, items, notes } = req.body;

    if (fromBranch === toBranch) {
      await transaction.rollback();
      return res.status(400).json({ message: 'Source and destination branches cannot be the same' });
    }

    const configuredBranchCount = await Branch.count({ where: { status: 'active' }, transaction });
    if (configuredBranchCount > 0) {
      const branches = await Branch.findAll({
        where: { name: { [Op.in]: [fromBranch, toBranch] }, status: 'active' },
        transaction
      });

      if (branches.length !== 2) {
        await transaction.rollback();
        return res.status(400).json({ message: 'Both source and destination branches must be active branches' });
      }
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
        productName: item.productName,
        sku: item.sku,
        quantity: item.quantity
      }, { transaction });
    }

    await transaction.commit();

    const result = await StockTransfer.findByPk(transfer.id, {
      include: [StockTransferItem]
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
      pending:    ['approved', 'rejected'],
      approved:   ['in-transit', 'rejected'],
      'in-transit': ['completed', 'rejected'],
      completed:  [],
      rejected:   []
    };

    if (!validTransitions[transfer.status].includes(status)) {
      await transaction.rollback();
      return res.status(400).json({
        message: `Cannot transition from '${transfer.status}' to '${status}'`
      });
    }

    // Only admin/manager can approve or reject
    if (['approved', 'rejected'].includes(status)) {
      if (!['admin', 'manager'].includes(req.user.role)) {
        await transaction.rollback();
        return res.status(403).json({ message: 'Only admin or manager can approve/reject transfers' });
      }
    }

    // If transitioning to completed, adjust stock levels!
    if (status === 'completed') {
      const sourceBranch = await Branch.findOne({ where: { name: transfer.fromBranch }, transaction });
      const destBranch = await Branch.findOne({ where: { name: transfer.toBranch }, transaction });

      if (!sourceBranch || !destBranch) {
        await transaction.rollback();
        return res.status(400).json({ message: `Branches '${transfer.fromBranch}' or '${transfer.toBranch}' could not be matched` });
      }

      for (const item of transfer.StockTransferItems) {
        const product = await Product.findOne({ where: { sku: item.sku }, transaction });
        if (product) {
          // Adjust physical counts
          await adjustBranchStock(product.id, sourceBranch.id, -item.quantity, transaction);
          await adjustBranchStock(product.id, destBranch.id, item.quantity, transaction);

          // Move the actual StockUnits (oldest available first)
          const stockUnits = await StockUnit.findAll({
            where: { productId: product.id, branchId: sourceBranch.id, status: 'available' },
            limit: item.quantity,
            order: [['createdAt', 'ASC']],
            transaction
          });

          for (const unit of stockUnits) {
            await unit.update({ branchId: destBranch.id }, { transaction });
          }
        }
      }
    }

    await transfer.update({ status }, { transaction });
    await transaction.commit();

    const updatedResult = await StockTransfer.findByPk(transfer.id, {
      include: [StockTransferItem]
    });
    res.json(updatedResult);
  } catch (error) {
    await transaction.rollback();
    res.status(400).json({ message: error.message });
  }
};
