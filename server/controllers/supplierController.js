const { Supplier, PurchaseOrder, PurchaseOrderItem, User, sequelize } = require('../models');
const { Op } = require('sequelize');

// @desc  Get all suppliers
exports.getSuppliers = async (req, res) => {
  try {
    const { search } = req.query;
    const where = { isActive: true };

    if (search) {
      where[Op.or] = [
        { name:     { [Op.iLike]: `%${search}%` } },
        { category: { [Op.iLike]: `%${search}%` } }
      ];
    }

    const suppliers = await Supplier.findAll({ where, order: [['name', 'ASC']] });
    res.json(suppliers);
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

// @desc  Get single supplier
exports.getSupplier = async (req, res) => {
  try {
    const supplier = await Supplier.findByPk(req.params.id, {
      include: [{
        model: PurchaseOrder,
        include: [PurchaseOrderItem],
        order: [['createdAt', 'DESC']]
      }]
    });
    if (!supplier || !supplier.isActive) {
      return res.status(404).json({ message: 'Supplier not found' });
    }
    res.json(supplier);
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

// @desc  Create supplier
exports.createSupplier = async (req, res) => {
  try {
    const supplier = await Supplier.create(req.body);
    res.status(201).json(supplier);
  } catch (error) {
    res.status(400).json({ message: error.message });
  }
};

// @desc  Update supplier
exports.updateSupplier = async (req, res) => {
  try {
    const supplier = await Supplier.findByPk(req.params.id);
    if (!supplier || !supplier.isActive) {
      return res.status(404).json({ message: 'Supplier not found' });
    }
    await supplier.update(req.body);
    res.json(supplier);
  } catch (error) {
    res.status(400).json({ message: error.message });
  }
};

// @desc  Soft-delete supplier
exports.deleteSupplier = async (req, res) => {
  try {
    const supplier = await Supplier.findByPk(req.params.id);
    if (!supplier) return res.status(404).json({ message: 'Supplier not found' });

    await supplier.update({ isActive: false });
    res.json({ message: 'Supplier removed' });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

// ── Purchase Orders ──────────────────────────────────────────────────────────

// @desc  Get all POs (optionally filtered by supplier)
exports.getPurchaseOrders = async (req, res) => {
  try {
    const where = {};
    if (req.query.supplierId) where.supplierId = req.query.supplierId;

    const orders = await PurchaseOrder.findAll({
      where,
      include: [
        { model: PurchaseOrderItem },
        { model: Supplier, attributes: ['id', 'name'] }
      ],
      order: [['createdAt', 'DESC']]
    });
    res.json(orders);
  } catch (error) {
    console.error('getPurchaseOrders Error:', error);
    res.status(500).json({ message: error.message || 'Error fetching purchase orders' });
  }
};

// @desc  Create purchase order
exports.createPurchaseOrder = async (req, res) => {
  const transaction = await sequelize.transaction();
  try {
    const { supplierId, items, expectedAt, notes } = req.body;

    const supplier = await Supplier.findByPk(supplierId, { transaction });
    if (!supplier) throw new Error('Supplier not found');

    // Generate PO number
    const count = await PurchaseOrder.count({ transaction });
    const poNumber = `PO-${String(count + 1).padStart(4, '0')}`;

    let totalAmount = 0;
    const po = await PurchaseOrder.create({
      poNumber,
      supplierId,
      userId: req.user.id,
      status: 'draft',
      totalAmount: 0,
      expectedAt,
      notes
    }, { transaction });

    for (const item of items) {
      const totalCost = item.quantity * item.unitCost;
      totalAmount += totalCost;
      await PurchaseOrderItem.create({
        purchaseOrderId: po.id,
        productName: item.productName,
        sku: item.sku,
        quantity: item.quantity,
        unitCost: item.unitCost,
        totalCost
      }, { transaction });
    }

    await po.update({ totalAmount }, { transaction });

    // Update supplier outstanding balance and order count
    await supplier.update({
      outstandingBalance: parseFloat(supplier.outstandingBalance) + totalAmount,
      totalOrders: supplier.totalOrders + 1
    }, { transaction });

    await transaction.commit();

    const result = await PurchaseOrder.findByPk(po.id, {
      include: [PurchaseOrderItem, { model: Supplier, attributes: ['id', 'name'] }]
    });
    res.status(201).json(result);
  } catch (error) {
    await transaction.rollback();
    res.status(400).json({ message: error.message });
  }
};

// @desc  Update PO status
exports.updatePurchaseOrderStatus = async (req, res) => {
  try {
    const po = await PurchaseOrder.findByPk(req.params.id, {
      include: [Supplier]
    });
    if (!po) return res.status(404).json({ message: 'Purchase order not found' });

    const { status } = req.body;
    const validTransitions = {
      draft:    ['sent', 'cancelled'],
      sent:     ['partial', 'received', 'cancelled'],
      partial:  ['received', 'cancelled'],
      received: [],
      cancelled: []
    };

    if (!validTransitions[po.status].includes(status)) {
      return res.status(400).json({
        message: `Cannot transition from '${po.status}' to '${status}'`
      });
    }

    // If received, clear outstanding balance for this PO
    if (status === 'received') {
      await po.Supplier.update({
        outstandingBalance: Math.max(0, parseFloat(po.Supplier.outstandingBalance) - parseFloat(po.totalAmount))
      });
    }

    await po.update({ status });
    res.json(po);
  } catch (error) {
    res.status(400).json({ message: error.message });
  }
};
