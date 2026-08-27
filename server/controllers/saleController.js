const { Sale, SaleItem, Product, User, Customer, StockUnit, Branch, ProductBranchStock, Shift, sequelize } = require('../models');
const { Op } = require('sequelize');
const { adjustBranchStock } = require('../services/branchStockService');

// @desc    Process a new sale
exports.createSale = async (req, res) => {
  const { idempotencyKey } = req.body;

  // 1. Idempotency Check: if request with this key was already processed, return existing sale
  if (idempotencyKey) {
    const existingSale = await Sale.findOne({
      where: {
        idempotencyKey,
        ...(req.tenant?.id ? { tenantId: req.tenant.id } : {})
      },
      include: [
        { model: SaleItem, include: [Product] },
        { model: User, attributes: ['id', 'username'] },
        { model: Customer, attributes: ['id', 'name'], required: false },
        { model: Branch, attributes: ['id', 'name'] }
      ]
    });

    if (existingSale) {
      return res.status(200).json(existingSale);
    }
  }

  const transaction = await sequelize.transaction();
  try {
    const { items, paymentMethod, customerId, amountTendered, notes, branchId, discountType, discountValue, taxRate, taxAmount } = req.body;
    let totalAmount = 0;

    // Non-admins must use their assigned branch only
    if (req.user.role !== 'admin' && !req.user.branchId) {
      await transaction.rollback();
      return res.status(403).json({ message: 'You are not assigned to any branch. Contact an administrator.' });
    }

    // Non-admins cannot override their branch; admins can specify or fall back to first active branch
    let activeBranchId = req.user.role !== 'admin' ? req.user.branchId : (branchId || null);
    if (!activeBranchId) {
      const firstBranch = await Branch.findOne({ where: { status: 'active' }, order: [['code', 'ASC']], transaction });
      if (firstBranch) activeBranchId = firstBranch.id;
    }

    if (!activeBranchId) {
      throw new Error('No operating branch specified or assigned');
    }

    // Check if user has an active open shift in this branch
    const activeShift = await Shift.findOne({
      where: {
        userId: req.user.id,
        branchId: activeBranchId,
        status: 'open',
        ...(req.tenant?.id ? { tenantId: req.tenant.id } : {})
      },
      transaction
    });

    const sale = await Sale.create({
      totalAmount: 0,
      paymentMethod,
      userId: req.user.id,
      customerId: customerId || null,
      amountTendered: amountTendered || null,
      notes,
      discountType: discountType || null,
      discountValue: discountValue || 0,
      discountAmount: 0,
      taxRate: taxRate || 0,
      taxAmount: taxAmount || 0,
      branchId: activeBranchId,
      tenantId: req.tenant?.id || null,
      idempotencyKey: idempotencyKey || null,
      shiftId: activeShift ? activeShift.id : null
    }, { transaction });

    for (const item of items) {
      const product = await Product.findByPk(item.productId, { 
        transaction, 
        lock: transaction.LOCK.UPDATE 
      });
      if (!product) throw new Error(`Product ${item.productId} not found`);

      // Verify branch stock with pessimistic row lock to prevent race condition overselling
      const branchStockRecord = await ProductBranchStock.findOne({
        where: { productId: item.productId, branchId: activeBranchId },
        transaction,
        lock: transaction.LOCK.UPDATE
      });
      const branchStock = branchStockRecord ? branchStockRecord.stockQuantity : 0;

      if (branchStock < item.quantity) {
        throw new Error(`Insufficient stock for ${product.name} in this branch (Available: ${branchStock}, Requested: ${item.quantity})`);
      }

      const unitPrice = (item.customPrice !== undefined && item.customPrice !== null && !isNaN(parseFloat(item.customPrice)))
        ? parseFloat(item.customPrice)
        : parseFloat(product.price);

      const itemTotalPrice = unitPrice * item.quantity;
      totalAmount += parseFloat(itemTotalPrice);

      // Handle StockUnits (Serialized Tracking)
      let unitBarcodes = [];
      if (item.unitBarcode) {
        // Specific unit scanned in this branch
        const unit = await StockUnit.findOne({ 
          where: { barcode: item.unitBarcode, status: 'available', branchId: activeBranchId }, 
          transaction,
          lock: transaction.LOCK.UPDATE 
        });
        if (!unit) throw new Error(`Unit ${item.unitBarcode} is no longer available in this branch`);
        
        await unit.update({ status: 'sold', saleId: sale.id }, { transaction });
        unitBarcodes.push(unit.barcode);
      } else {
        // Generic scan, use FIFO (Oldest first) within this branch
        const units = await StockUnit.findAll({
          where: { productId: product.id, status: 'available', branchId: activeBranchId },
          order: [
            ['expiryDate', 'ASC'], // Expiring soonest
            ['createdAt', 'ASC']   // Older stock first if no expiry
          ],
          limit: item.quantity,
          transaction,
          lock: transaction.LOCK.UPDATE
        });

        for (const unit of units) {
          await unit.update({ status: 'sold', saleId: sale.id }, { transaction });
          unitBarcodes.push(unit.barcode);
        }
      }

      await SaleItem.create({
        saleId: sale.id,
        productId: product.id,
        quantity: item.quantity,
        unitPrice: unitPrice,
        totalPrice: itemTotalPrice,
        unitBarcode: unitBarcodes.join(', ')
      }, { transaction });

      // Adjust the stock specifically in this branch
      await adjustBranchStock(product.id, activeBranchId, -item.quantity, transaction);
    }

    // Compute discount
    let discountAmount = 0;
    const appliedTax = parseFloat(taxAmount) || 0;
    const subtotalWithTax = totalAmount + appliedTax;

    if (discountType === 'percentage' && discountValue > 0) {
      discountAmount = parseFloat(((discountValue / 100) * subtotalWithTax).toFixed(2));
    } else if (discountType === 'fixed' && discountValue > 0) {
      discountAmount = Math.min(parseFloat(discountValue), subtotalWithTax);
    }
    const discountedTotal = Math.max(0, subtotalWithTax - discountAmount);

    const tendered = parseFloat(amountTendered) || 0;
    const change   = Math.max(0, tendered - discountedTotal);
    const paid     = Math.min(tendered, discountedTotal);
    const balance  = Math.max(0, discountedTotal - tendered);

    let status = 'completed';
    if (balance > 0) {
      if (!customerId) throw new Error('Customer is required for credit sales');
      status = paid > 0 ? 'partially_paid' : 'unpaid';
    }

    await sale.update({ 
      totalAmount: discountedTotal,
      discountAmount,
      change,
      paidAmount: paid,
      balanceDue: balance,
      status
    }, { transaction });

    // Update customer stats if linked
    if (customerId) {
      const customer = await Customer.findByPk(customerId, { transaction });
      if (customer) {
        await customer.update({
          totalOrders: customer.totalOrders + 1,
          totalSpent: parseFloat(customer.totalSpent) + discountedTotal
        }, { transaction });
      }
    }

    await transaction.commit();

    const completedSale = await Sale.findByPk(sale.id, {
      include: [
        { model: SaleItem, include: [Product] },
        { model: User, attributes: ['id', 'username'] },
        { model: Customer, attributes: ['id', 'name'], required: false },
        { model: Branch, attributes: ['id', 'name'] }
      ]
    });

    res.status(201).json(completedSale);
  } catch (error) {
    await transaction.rollback();
    res.status(400).json({ message: error.message });
  }
};

// @desc    Get all sales (with pagination)
exports.getSales = async (req, res) => {
  try {
    const { page = 1, limit = 50, status, startDate, endDate, branchId, userId } = req.query;
    const where = {};

    if (status) where.status = status;
    if (userId) where.userId = userId;
    
    // Scope to tenant
    if (req.tenant?.id) where.tenantId = req.tenant.id;

    if (req.user.role !== 'admin') {
      if (!req.user.branchId) {
        return res.status(403).json({ message: 'You are not assigned to any branch. Contact an administrator.' });
      }
      where.branchId = req.user.branchId;
    } else if (branchId) {
      where.branchId = branchId;
    }

    if (startDate && endDate) {
      where.createdAt = { [Op.between]: [new Date(startDate), new Date(endDate)] };
    }

    const offset = (parseInt(page) - 1) * parseInt(limit);
    const { count, rows } = await Sale.findAndCountAll({
      where,
      include: [
        { model: SaleItem, include: [Product] },
        { model: User, attributes: ['id', 'username'] },
        { model: Customer, attributes: ['id', 'name'], required: false },
        { model: Branch, attributes: ['id', 'name'] }
      ],
      order: [['createdAt', 'DESC']],
      limit: parseInt(limit),
      offset
    });

    res.json({ total: count, page: parseInt(page), sales: rows });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

// @desc    Get single sale
exports.getSale = async (req, res) => {
  try {
    const sale = await Sale.findByPk(req.params.id, {
      include: [
        { model: SaleItem, include: [Product] },
        { model: User, attributes: ['id', 'username'] },
        { model: Customer, attributes: ['id', 'name'], required: false },
        { model: Branch, attributes: ['id', 'name'] }
      ]
    });
    if (!sale) return res.status(404).json({ message: 'Sale not found' });
    res.json(sale);
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

// @desc    Refund a sale — restores stock, updates customer stats
exports.refundSale = async (req, res) => {
  const transaction = await sequelize.transaction();
  try {
    const sale = await Sale.findByPk(req.params.id, {
      include: [{ model: SaleItem, include: [Product] }],
      transaction
    });

    if (!sale) return res.status(404).json({ message: 'Sale not found' });
    if (sale.status !== 'completed') {
      return res.status(400).json({ message: `Cannot refund a sale with status '${sale.status}'` });
    }

    // Restore stock for each item in the branch where sale occurred
    for (const item of sale.SaleItems) {
      if (sale.branchId) {
        await adjustBranchStock(item.productId, sale.branchId, item.quantity, transaction);
      } else {
        await item.Product.update({
          stockQuantity: item.Product.stockQuantity + item.quantity
        }, { transaction });
      }
    }

    // Reverse customer stats if linked
    if (sale.customerId) {
      const customer = await Customer.findByPk(sale.customerId, { transaction });
      if (customer) {
        await customer.update({
          totalOrders: Math.max(0, customer.totalOrders - 1),
          totalSpent: Math.max(0, parseFloat(customer.totalSpent) - parseFloat(sale.totalAmount))
        }, { transaction });
      }
    }

    await sale.update({ status: 'refunded' }, { transaction });
    await transaction.commit();

    res.json({ message: 'Sale refunded successfully', sale });
  } catch (error) {
    await transaction.rollback();
    res.status(400).json({ message: error.message });
  }
};

// @desc    Add a payment to an unpaid or partially paid sale
exports.addPayment = async (req, res) => {
  const transaction = await sequelize.transaction();
  try {
    const { amount, paymentMethod } = req.body;
    const sale = await Sale.findByPk(req.params.id, { transaction });

    if (!sale) return res.status(404).json({ message: 'Sale not found' });
    
    const allowedStatuses = ['unpaid', 'partially_paid'];
    if (!allowedStatuses.includes(sale.status)) {
      return res.status(400).json({ message: `Cannot add payment to a sale with status '${sale.status}'` });
    }

    const currentPaid = parseFloat(sale.paidAmount);
    const total = parseFloat(sale.totalAmount);
    const paymentAmount = parseFloat(amount);

    const newPaidAmount = currentPaid + paymentAmount;
    const newBalanceDue = Math.max(0, total - newPaidAmount);
    const newStatus = newBalanceDue <= 0 ? 'completed' : 'partially_paid';

    await sale.update({
      paidAmount: Math.min(newPaidAmount, total),
      balanceDue: newBalanceDue,
      status: newStatus
    }, { transaction });

    await transaction.commit();

    const updatedSale = await Sale.findByPk(sale.id, {
      include: [
        { model: SaleItem, include: [Product] },
        { model: User, attributes: ['id', 'username'] },
        { model: Customer, attributes: ['id', 'name'], required: false },
        { model: Branch, attributes: ['id', 'name'] }
      ]
    });

    res.json({ message: 'Payment recorded successfully', sale: updatedSale });
  } catch (error) {
    await transaction.rollback();
    res.status(400).json({ message: error.message });
  }
};
