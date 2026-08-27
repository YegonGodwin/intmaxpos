const { Shift, CashMovement, Sale, SaleItem, User, Branch, sequelize } = require('../models');
const { Op } = require('sequelize');

/**
 * Calculates current real-time sales and movement metrics for a shift.
 */
async function computeShiftStats(shiftId, transaction = null) {
  const sales = await Sale.findAll({
    where: { 
      shiftId,
      status: { [Op.ne]: 'cancelled' }
    },
    transaction
  });

  let cashSalesAmount = 0;
  let cardSalesAmount = 0;
  let mpesaSalesAmount = 0;
  let creditSalesAmount = 0;
  let otherSalesAmount = 0;
  let totalSalesAmount = 0;
  let totalRefundsAmount = 0;
  let totalDiscountAmount = 0;
  let totalTaxAmount = 0;

  for (const s of sales) {
    const total = parseFloat(s.totalAmount) || 0;
    const paid = parseFloat(s.paidAmount) || total;
    const discount = parseFloat(s.discountAmount) || 0;
    const tax = parseFloat(s.taxAmount) || 0;

    totalDiscountAmount += discount;
    totalTaxAmount += tax;

    if (s.status === 'refunded') {
      totalRefundsAmount += total;
      continue;
    }

    totalSalesAmount += total;

    switch (s.paymentMethod) {
      case 'cash':
        cashSalesAmount += paid;
        break;
      case 'card':
        cardSalesAmount += paid;
        break;
      case 'm-pesa':
        mpesaSalesAmount += paid;
        break;
      case 'credit':
        creditSalesAmount += paid;
        break;
      default:
        otherSalesAmount += paid;
        break;
    }
  }

  const movements = await CashMovement.findAll({
    where: { shiftId },
    transaction
  });

  let paidInAmount = 0;
  let paidOutAmount = 0;

  for (const m of movements) {
    const amt = parseFloat(m.amount) || 0;
    if (m.type === 'cash_in') {
      paidInAmount += amt;
    } else if (m.type === 'cash_out') {
      paidOutAmount += amt;
    }
  }

  return {
    salesCount: sales.length,
    cashSalesAmount: parseFloat(cashSalesAmount.toFixed(2)),
    cardSalesAmount: parseFloat(cardSalesAmount.toFixed(2)),
    mpesaSalesAmount: parseFloat(mpesaSalesAmount.toFixed(2)),
    creditSalesAmount: parseFloat(creditSalesAmount.toFixed(2)),
    otherSalesAmount: parseFloat(otherSalesAmount.toFixed(2)),
    totalSalesAmount: parseFloat(totalSalesAmount.toFixed(2)),
    totalRefundsAmount: parseFloat(totalRefundsAmount.toFixed(2)),
    totalDiscountAmount: parseFloat(totalDiscountAmount.toFixed(2)),
    totalTaxAmount: parseFloat(totalTaxAmount.toFixed(2)),
    paidInAmount: parseFloat(paidInAmount.toFixed(2)),
    paidOutAmount: parseFloat(paidOutAmount.toFixed(2)),
    movements
  };
}

// @desc    Get currently active shift for the user
// @route   GET /api/shifts/current
exports.getCurrentShift = async (req, res) => {
  try {
    const branchId = req.user.role === 'admin' ? (req.query.branchId || req.user.branchId) : req.user.branchId;

    const where = {
      userId: req.user.id,
      status: 'open'
    };
    if (branchId) where.branchId = branchId;
    if (req.tenant?.id) where.tenantId = req.tenant.id;

    const shift = await Shift.findOne({
      where,
      include: [
        { model: Branch, attributes: ['id', 'name', 'code'] },
        { model: User, attributes: ['id', 'username', 'role'] }
      ]
    });

    if (!shift) {
      return res.json({ active: false, shift: null });
    }

    const stats = await computeShiftStats(shift.id);
    const openingFloat = parseFloat(shift.openingFloat) || 0;
    const expectedCash = parseFloat((openingFloat + stats.cashSalesAmount + stats.paidInAmount - stats.paidOutAmount).toFixed(2));

    res.json({
      active: true,
      shift,
      xReport: {
        shiftId: shift.id,
        shiftNumber: shift.shiftNumber,
        openedAt: shift.openedAt,
        openedBy: shift.User?.username,
        branchName: shift.Branch?.name,
        openingFloat,
        ...stats,
        expectedCash
      }
    });
  } catch (error) {
    console.error('getCurrentShift error:', error);
    res.status(500).json({ message: error.message || 'Failed to fetch current shift' });
  }
};

// @desc    Open a new register shift
// @route   POST /api/shifts/open
exports.openShift = async (req, res) => {
  const transaction = await sequelize.transaction();
  try {
    const { openingFloat = 0, notes, branchId } = req.body;

    const targetBranchId = req.user.role === 'admin' ? (branchId || req.user.branchId) : req.user.branchId;
    if (!targetBranchId) {
      await transaction.rollback();
      return res.status(400).json({ message: 'A branch must be selected to open a shift' });
    }

    // Check if user already has an active open shift
    const existingOpen = await Shift.findOne({
      where: {
        userId: req.user.id,
        branchId: targetBranchId,
        status: 'open',
        ...(req.tenant?.id ? { tenantId: req.tenant.id } : {})
      },
      transaction
    });

    if (existingOpen) {
      await transaction.rollback();
      return res.status(400).json({ 
        message: `You already have an active open shift (${existingOpen.shiftNumber}). Please close it first.`,
        shift: existingOpen
      });
    }

    const shiftCount = await Shift.count({
      where: req.tenant?.id ? { tenantId: req.tenant.id } : {},
      transaction
    });

    const dateStr = new Date().toISOString().slice(0, 10).replace(/-/g, '');
    const shiftNumber = `SHF-${dateStr}-${String(shiftCount + 1).padStart(4, '0')}`;

    const shift = await Shift.create({
      shiftNumber,
      status: 'open',
      openedAt: new Date(),
      openingFloat: parseFloat(openingFloat) || 0,
      expectedCash: parseFloat(openingFloat) || 0,
      notes: notes || null,
      branchId: targetBranchId,
      userId: req.user.id,
      tenantId: req.tenant?.id || null
    }, { transaction });

    await transaction.commit();

    const result = await Shift.findByPk(shift.id, {
      include: [
        { model: Branch, attributes: ['id', 'name', 'code'] },
        { model: User, attributes: ['id', 'username', 'role'] }
      ]
    });

    res.status(201).json(result);
  } catch (error) {
    await transaction.rollback();
    console.error('openShift error:', error);
    res.status(500).json({ message: error.message || 'Failed to open shift' });
  }
};

// @desc    Record Cash In / Cash Out (Petty Cash, Cash Drop)
// @route   POST /api/shifts/movement
exports.recordCashMovement = async (req, res) => {
  const transaction = await sequelize.transaction();
  try {
    const { type, amount, reason, shiftId } = req.body;

    if (!['cash_in', 'cash_out'].includes(type)) {
      await transaction.rollback();
      return res.status(400).json({ message: 'Movement type must be cash_in or cash_out' });
    }

    const parsedAmount = parseFloat(amount);
    if (isNaN(parsedAmount) || parsedAmount <= 0) {
      await transaction.rollback();
      return res.status(400).json({ message: 'Amount must be greater than 0' });
    }

    if (!reason || !reason.trim()) {
      await transaction.rollback();
      return res.status(400).json({ message: 'Reason for cash movement is required' });
    }

    let targetShiftId = shiftId;
    if (!targetShiftId) {
      const activeShift = await Shift.findOne({
        where: {
          userId: req.user.id,
          status: 'open',
          ...(req.tenant?.id ? { tenantId: req.tenant.id } : {})
        },
        transaction
      });
      if (!activeShift) {
        await transaction.rollback();
        return res.status(400).json({ message: 'No active open shift found to record cash movement' });
      }
      targetShiftId = activeShift.id;
    }

    const movement = await CashMovement.create({
      type,
      amount: parsedAmount,
      reason: reason.trim(),
      shiftId: targetShiftId,
      userId: req.user.id,
      tenantId: req.tenant?.id || null
    }, { transaction });

    await transaction.commit();

    const stats = await computeShiftStats(targetShiftId);

    res.status(201).json({
      movement,
      stats
    });
  } catch (error) {
    await transaction.rollback();
    console.error('recordCashMovement error:', error);
    res.status(500).json({ message: error.message || 'Failed to record cash movement' });
  }
};

// @desc    Get X-Report (Mid-shift reading without closing)
// @route   GET /api/shifts/:id/x-report
exports.getXReport = async (req, res) => {
  try {
    const shift = await Shift.findByPk(req.params.id, {
      include: [
        { model: Branch, attributes: ['id', 'name', 'code', 'phone', 'address'] },
        { model: User, attributes: ['id', 'username', 'role'] }
      ]
    });

    if (!shift) {
      return res.status(404).json({ message: 'Shift not found' });
    }

    const stats = await computeShiftStats(shift.id);
    const openingFloat = parseFloat(shift.openingFloat) || 0;
    const expectedCash = parseFloat((openingFloat + stats.cashSalesAmount + stats.paidInAmount - stats.paidOutAmount).toFixed(2));

    res.json({
      reportType: 'X-Report (Interim Reading)',
      shiftId: shift.id,
      shiftNumber: shift.shiftNumber,
      status: shift.status,
      openedAt: shift.openedAt,
      openedBy: shift.User?.username,
      branch: shift.Branch,
      openingFloat,
      ...stats,
      expectedCash
    });
  } catch (error) {
    console.error('getXReport error:', error);
    res.status(500).json({ message: error.message || 'Failed to generate X-Report' });
  }
};

// @desc    Close shift & generate Z-Report
// @route   POST /api/shifts/close
exports.closeShift = async (req, res) => {
  const transaction = await sequelize.transaction();
  try {
    const { actualCash, notes, shiftId } = req.body;

    const parsedActualCash = parseFloat(actualCash);
    if (isNaN(parsedActualCash) || parsedActualCash < 0) {
      await transaction.rollback();
      return res.status(400).json({ message: 'Counted physical cash amount is required' });
    }

    let targetShift;
    if (shiftId) {
      targetShift = await Shift.findByPk(shiftId, { transaction, lock: transaction.LOCK.UPDATE });
    } else {
      targetShift = await Shift.findOne({
        where: {
          userId: req.user.id,
          status: 'open',
          ...(req.tenant?.id ? { tenantId: req.tenant.id } : {})
        },
        transaction,
        lock: transaction.LOCK.UPDATE
      });
    }

    if (!targetShift || targetShift.status !== 'open') {
      await transaction.rollback();
      return res.status(400).json({ message: 'No open shift found to close' });
    }

    const stats = await computeShiftStats(targetShift.id, transaction);
    const openingFloat = parseFloat(targetShift.openingFloat) || 0;
    const expectedCash = parseFloat((openingFloat + stats.cashSalesAmount + stats.paidInAmount - stats.paidOutAmount).toFixed(2));
    const cashDifference = parseFloat((parsedActualCash - expectedCash).toFixed(2));

    await targetShift.update({
      status: 'closed',
      closedAt: new Date(),
      cashSalesAmount: stats.cashSalesAmount,
      cardSalesAmount: stats.cardSalesAmount,
      mpesaSalesAmount: stats.mpesaSalesAmount,
      creditSalesAmount: stats.creditSalesAmount,
      otherSalesAmount: stats.otherSalesAmount,
      totalSalesCount: stats.salesCount,
      totalRefundsAmount: stats.totalRefundsAmount,
      paidInAmount: stats.paidInAmount,
      paidOutAmount: stats.paidOutAmount,
      expectedCash,
      actualCash: parsedActualCash,
      cashDifference,
      notes: notes || targetShift.notes
    }, { transaction });

    await transaction.commit();

    const closedShift = await Shift.findByPk(targetShift.id, {
      include: [
        { model: Branch, attributes: ['id', 'name', 'code', 'phone', 'address'] },
        { model: User, attributes: ['id', 'username', 'role'] }
      ]
    });

    res.json({
      reportType: 'Z-Report (End of Day / Shift Settlement)',
      shift: closedShift,
      zReport: {
        shiftId: closedShift.id,
        shiftNumber: closedShift.shiftNumber,
        status: 'closed',
        openedAt: closedShift.openedAt,
        closedAt: closedShift.closedAt,
        cashier: closedShift.User?.username,
        branch: closedShift.Branch,
        openingFloat,
        ...stats,
        expectedCash,
        actualCash: parsedActualCash,
        cashDifference,
        discrepancyStatus: cashDifference === 0 ? 'Exact Match' : cashDifference > 0 ? `Over by ${cashDifference}` : `Short by ${Math.abs(cashDifference)}`
      }
    });
  } catch (error) {
    await transaction.rollback();
    console.error('closeShift error:', error);
    res.status(500).json({ message: error.message || 'Failed to close shift' });
  }
};

// @desc    List shifts history with filters
// @route   GET /api/shifts
exports.getShifts = async (req, res) => {
  try {
    const { branchId, userId, status, startDate, endDate, page = 1, limit = 20 } = req.query;

    const where = {};
    if (req.tenant?.id) where.tenantId = req.tenant.id;

    if (req.user.role === 'cashier') {
      where.userId = req.user.id;
    } else if (userId) {
      where.userId = userId;
    }

    if (branchId) where.branchId = branchId;
    if (status) where.status = status;

    if (startDate || endDate) {
      where.openedAt = {};
      if (startDate) where.openedAt[Op.gte] = new Date(startDate);
      if (endDate) where.openedAt[Op.lte] = new Date(endDate);
    }

    const offset = (page - 1) * limit;

    const { count, rows } = await Shift.findAndCountAll({
      where,
      include: [
        { model: Branch, attributes: ['id', 'name', 'code'] },
        { model: User, attributes: ['id', 'username', 'role'] }
      ],
      order: [['openedAt', 'DESC']],
      limit: parseInt(limit),
      offset: parseInt(offset)
    });

    res.json({
      shifts: rows,
      total: count,
      page: parseInt(page),
      totalPages: Math.ceil(count / limit)
    });
  } catch (error) {
    console.error('getShifts error:', error);
    res.status(500).json({ message: error.message || 'Failed to fetch shifts' });
  }
};

// @desc    Get single shift full details with sales and movements
// @route   GET /api/shifts/:id
exports.getShift = async (req, res) => {
  try {
    const shift = await Shift.findByPk(req.params.id, {
      include: [
        { model: Branch, attributes: ['id', 'name', 'code', 'phone', 'address'] },
        { model: User, attributes: ['id', 'username', 'role'] },
        { 
          model: CashMovement, 
          include: [{ model: User, attributes: ['id', 'username'] }] 
        },
        { 
          model: Sale,
          include: [
            { model: SaleItem },
            { model: User, attributes: ['id', 'username'] }
          ]
        }
      ]
    });

    if (!shift) {
      return res.status(404).json({ message: 'Shift not found' });
    }

    const stats = await computeShiftStats(shift.id);

    res.json({
      shift,
      stats
    });
  } catch (error) {
    console.error('getShift error:', error);
    res.status(500).json({ message: error.message || 'Failed to fetch shift details' });
  }
};
