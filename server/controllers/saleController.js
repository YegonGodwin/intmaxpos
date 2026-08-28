const { Sale, SaleItem, Product, User, Customer, StockUnit, Branch, ProductBranchStock, Shift, AuditLog, StockMovement, sequelize } = require('../models');
const { Op } = require('sequelize');
const { adjustBranchStock } = require('../services/branchStockService');
const { invalidateCache, cacheKey } = require('../utils/cache');

const tenantScope = (req) => req.tenant?.id ? { tenantId: req.tenant.id } : {};
const audit = (req, transaction, values) => AuditLog.create({
  userId: req.user.id, tenantId: req.tenant?.id || null, ipAddress: req.ip, ...values
}, { transaction });

// @desc    Process a new sale
exports.createSale = async (req, res) => {
  const { idempotencyKey } = req.body;

  // 1. Idempotency Check: if request with this key was already processed, return existing sale
  if (idempotencyKey) {
    const existingSale = await Sale.findOne({
      where: {
        idempotencyKey,
        ...tenantScope(req)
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
      const firstBranch = await Branch.findOne({ where: { status: 'active', ...tenantScope(req) }, order: [['code', 'ASC']], transaction });
      if (firstBranch) activeBranchId = firstBranch.id;
    }

    if (!activeBranchId) {
      throw new Error('No operating branch specified or assigned');
    }
    const operatingBranch = await Branch.findOne({ where: { id: activeBranchId, status: 'active', ...tenantScope(req) }, transaction });
    if (!operatingBranch) throw new Error('The selected branch is not active for this tenant');

    // Check if user has an active open shift in this branch
    const activeShift = await Shift.findOne({
      where: {
        userId: req.user.id,
        branchId: activeBranchId,
        status: 'open',
        ...tenantScope(req)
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

    // ── Batch-fetch all products and branch stock records in 2 queries ──────────
    // This replaces the previous N+1 loop (2 queries per item) with a fixed cost
    // of 2 queries regardless of cart size, then uses in-memory Map lookups.
    const productIds = items.map(i => i.productId);

    const [batchProducts, batchStockRecords] = await Promise.all([
      Product.findAll({
        where: { id: { [Op.in]: productIds }, isActive: true, ...tenantScope(req) },
        transaction,
        lock: transaction.LOCK.UPDATE
      }),
      ProductBranchStock.findAll({
        where: { productId: { [Op.in]: productIds }, branchId: activeBranchId },
        transaction,
        lock: transaction.LOCK.UPDATE
      })
    ]);

    // Index by productId for O(1) lookups during the loop below
    const productMap = new Map(batchProducts.map(p => [String(p.id), p]));
    const stockMap   = new Map(batchStockRecords.map(s => [String(s.productId), s]));

    // Accumulate SaleItems for a single bulkCreate at the end
    const saleItemsPayload  = [];
    // Accumulate StockMovements for a single bulkCreate at the end
    const stockMovementsPayload = [];

    for (const item of items) {
      const product = productMap.get(String(item.productId));
      if (!product) throw new Error(`Product ${item.productId} not found or is inactive`);

      // Verify branch stock from the pre-fetched (locked) record
      const branchStockRecord = stockMap.get(String(item.productId));
      const branchStock = branchStockRecord ? branchStockRecord.stockQuantity : 0;

      if (branchStock < item.quantity) {
        throw new Error(
          `Insufficient stock for ${product.name} in this branch ` +
          `(Available: ${branchStock}, Requested: ${item.quantity})`
        );
      }

      const unitPrice = (item.customPrice !== undefined && item.customPrice !== null && !isNaN(parseFloat(item.customPrice)))
        ? parseFloat(item.customPrice)
        : parseFloat(product.price);

      const itemTotalPrice = unitPrice * item.quantity;
      totalAmount += parseFloat(itemTotalPrice);

      // ── Handle StockUnits (Serialized / Expiry Tracking) ─────────────────
      let unitBarcodes = [];
      if (item.unitBarcode) {
        // Specific unit barcode was scanned — lock and mark sold
        const unit = await StockUnit.findOne({
          where: { barcode: item.unitBarcode, status: 'available', branchId: activeBranchId },
          transaction,
          lock: transaction.LOCK.UPDATE
        });
        if (!unit) throw new Error(`Unit ${item.unitBarcode} is no longer available in this branch`);
        await unit.update({ status: 'sold', saleId: sale.id }, { transaction });
        unitBarcodes.push(unit.barcode);
      } else {
        // Generic scan — FIFO (expiry-soonest, then oldest) within this branch
        const units = await StockUnit.findAll({
          where: { productId: product.id, status: 'available', branchId: activeBranchId },
          order: [['expiryDate', 'ASC'], ['createdAt', 'ASC']],
          limit: item.quantity,
          transaction,
          lock: transaction.LOCK.UPDATE
        });
        for (const unit of units) {
          await unit.update({ status: 'sold', saleId: sale.id }, { transaction });
          unitBarcodes.push(unit.barcode);
        }
      }

      // Decrement the in-memory stock record so subsequent items in the same
      // cart that share a product see the updated balance without re-querying.
      if (branchStockRecord) {
        branchStockRecord.stockQuantity -= item.quantity;
      }

      saleItemsPayload.push({
        saleId:      sale.id,
        productId:   product.id,
        quantity:    item.quantity,
        unitPrice:   unitPrice,
        totalPrice:  itemTotalPrice,
        unitBarcode: unitBarcodes.join(', ')
      });
    }

    // ── Single bulk insert for all SaleItems ─────────────────────────────────
    const createdSaleItems = await SaleItem.bulkCreate(saleItemsPayload, {
      transaction,
      returning: true
    });

    // ── Adjust branch stock and build StockMovement rows ─────────────────────
    // adjustBranchStock does a findOrCreate + update per product — keep sequential
    // so each update is on a locked row within the same transaction.
    for (let i = 0; i < items.length; i++) {
      const item        = items[i];
      const saleItem    = createdSaleItems[i];
      const unitPrice   = saleItemsPayload[i].unitPrice;

      const balanceAfter = await adjustBranchStock(item.productId, activeBranchId, -item.quantity, transaction);

      stockMovementsPayload.push({
        productId:    item.productId,
        branchId:     activeBranchId,
        tenantId:     req.tenant?.id || null,
        userId:       req.user.id,
        quantityDelta: -item.quantity,
        balanceAfter,
        movementType: 'sale',
        sourceId:     sale.id,
        metadata:     { saleItemId: saleItem.id, unitPrice }
      });
    }

    // ── Single bulk insert for all StockMovements ────────────────────────────
    await StockMovement.bulkCreate(stockMovementsPayload, { transaction });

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
      const customer = await Customer.findOne({ where: { id: customerId, ...tenantScope(req) }, transaction });
      if (customer) {
        await customer.update({
          totalOrders: customer.totalOrders + 1,
          totalSpent: parseFloat(customer.totalSpent) + discountedTotal
        }, { transaction });
      }
    }
    await audit(req, transaction, { action: 'sale.completed', category: 'sale', branchId: activeBranchId,
      details: { saleId: sale.id, totalAmount: discountedTotal, paymentMethod, itemCount: items.length } });

    await transaction.commit();

    // ── Invalidate report caches for this tenant ──────────────────────────
    // Report data (sales summary, trends, top products, etc.) is now stale.
    // Fire-and-forget — we don't await so the response is not delayed.
    if (req.tenant?.id) {
      invalidateCache(cacheKey(req.tenant.id, 'reports', '*')).catch(() => {});
    }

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
    if (idempotencyKey && error.name === 'SequelizeUniqueConstraintError') {
      const existingSale = await Sale.findOne({ where: { idempotencyKey, ...tenantScope(req) } });
      if (existingSale) return res.status(200).json(existingSale);
    }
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
    Object.assign(where, tenantScope(req));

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
    const sale = await Sale.findOne({ where: { id: req.params.id, ...tenantScope(req) },
      include: [
        { model: SaleItem, include: [Product] },
        { model: User, attributes: ['id', 'username'] },
        { model: Customer, attributes: ['id', 'name'], required: false },
        { model: Branch, attributes: ['id', 'name'] }
      ]
    });
    if (!sale) return res.status(404).json({ message: 'Sale not found' });
    if (req.user.role !== 'admin' && String(sale.branchId) !== String(req.user.branchId)) return res.status(403).json({ message: 'You can only view sales from your assigned branch' });
    res.json(sale);
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

// @desc    Refund a sale — restores stock, updates customer stats
exports.refundSale = async (req, res) => {
  const transaction = await sequelize.transaction();
  try {
    const sale = await Sale.findOne({ where: { id: req.params.id, ...tenantScope(req) },
      include: [{ model: SaleItem, include: [Product] }],
      transaction, lock: transaction.LOCK.UPDATE
    });

    if (!sale) { await transaction.rollback(); return res.status(404).json({ message: 'Sale not found' }); }
    if (sale.status !== 'completed') {
      await transaction.rollback();
      return res.status(400).json({ message: `Cannot refund a sale with status '${sale.status}'` });
    }
    if (req.user.role !== 'admin' && String(sale.branchId) !== String(req.user.branchId)) {
      await transaction.rollback();
      return res.status(403).json({ message: 'You can only refund sales from your assigned branch' });
    }

    // Restore stock for each item in the branch where sale occurred
    for (const item of sale.SaleItems) {
      if (sale.branchId) {
        const balanceAfter = await adjustBranchStock(item.productId, sale.branchId, item.quantity, transaction);
        await StockMovement.create({
          productId: item.productId, branchId: sale.branchId, tenantId: req.tenant?.id || null, userId: req.user.id,
          quantityDelta: item.quantity, balanceAfter, movementType: 'refund', sourceId: sale.id,
          reason: req.body.reason || null, metadata: { saleItemId: item.id }
        }, { transaction });
        const barcodes = String(item.unitBarcode || '').split(',').map(code => code.trim()).filter(Boolean);
        if (barcodes.length) await StockUnit.update({ status: 'available', saleId: null }, {
          where: { barcode: { [Op.in]: barcodes }, productId: item.productId, branchId: sale.branchId, saleId: sale.id }, transaction
        });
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
    await audit(req, transaction, { action: 'sale.refunded', category: 'sale', severity: 'high', reason: req.body.reason || null,
      branchId: sale.branchId, details: { saleId: sale.id, totalAmount: sale.totalAmount } });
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
    const sale = await Sale.findOne({ where: { id: req.params.id, ...tenantScope(req) }, transaction, lock: transaction.LOCK.UPDATE });

    if (!sale) { await transaction.rollback(); return res.status(404).json({ message: 'Sale not found' }); }
    
    const allowedStatuses = ['unpaid', 'partially_paid'];
    if (!allowedStatuses.includes(sale.status)) {
      await transaction.rollback();
      return res.status(400).json({ message: `Cannot add payment to a sale with status '${sale.status}'` });
    }
    if (req.user.role !== 'admin' && String(sale.branchId) !== String(req.user.branchId)) {
      await transaction.rollback();
      return res.status(403).json({ message: 'You can only record payments for your assigned branch' });
    }

    const currentPaid = parseFloat(sale.paidAmount);
    const total = parseFloat(sale.totalAmount);
    const paymentAmount = parseFloat(amount);
    if (!Number.isFinite(paymentAmount) || paymentAmount <= 0) throw new Error('Payment amount must be greater than zero');

    const newPaidAmount = currentPaid + paymentAmount;
    const newBalanceDue = Math.max(0, total - newPaidAmount);
    const newStatus = newBalanceDue <= 0 ? 'completed' : 'partially_paid';

    await sale.update({
      paidAmount: Math.min(newPaidAmount, total),
      balanceDue: newBalanceDue,
      status: newStatus
    }, { transaction });
    await audit(req, transaction, { action: 'sale.payment_recorded', category: 'sale', branchId: sale.branchId,
      details: { saleId: sale.id, amount: paymentAmount, paymentMethod: paymentMethod || sale.paymentMethod, balanceDue: newBalanceDue } });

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
