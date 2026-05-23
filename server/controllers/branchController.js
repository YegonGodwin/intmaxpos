const { Branch } = require('../models');
const { Op } = require('sequelize');

const normalizePayload = (body) => ({
  name: body.name?.trim(),
  code: body.code?.trim(),
  managerName: body.managerName?.trim() || null,
  phone: body.phone?.trim() || null,
  email: body.email?.trim() || null,
  address: body.address?.trim() || null,
  city: body.city?.trim() || null,
  registerCount: Number(body.registerCount ?? 1),
  status: body.status || 'active',
  notes: body.notes?.trim() || null
});

// @desc  Get all branches
exports.getBranches = async (req, res) => {
  try {
    const { search, status } = req.query;
    const where = {};

    if (status && status !== 'all') where.status = status;
    if (!status) where.status = 'active';

    if (search) {
      where[Op.or] = [
        { name: { [Op.iLike]: `%${search}%` } },
        { code: { [Op.iLike]: `%${search}%` } },
        { city: { [Op.iLike]: `%${search}%` } }
      ];
    }

    const branches = await Branch.findAll({
      where,
      order: [['status', 'ASC'], ['name', 'ASC']]
    });
    res.json(branches);
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

// @desc  Get single branch
exports.getBranch = async (req, res) => {
  try {
    const branch = await Branch.findByPk(req.params.id);
    if (!branch) return res.status(404).json({ message: 'Branch not found' });
    res.json(branch);
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

// @desc  Create branch
exports.createBranch = async (req, res) => {
  try {
    const payload = normalizePayload(req.body);
    if (!payload.name || !payload.code) {
      return res.status(400).json({ message: 'Branch name and code are required' });
    }

    const branch = await Branch.create(payload);
    res.status(201).json(branch);
  } catch (error) {
    res.status(400).json({ message: error.message });
  }
};

// @desc  Update branch
exports.updateBranch = async (req, res) => {
  try {
    const branch = await Branch.findByPk(req.params.id);
    if (!branch) return res.status(404).json({ message: 'Branch not found' });

    const payload = normalizePayload(req.body);
    if (!payload.name || !payload.code) {
      return res.status(400).json({ message: 'Branch name and code are required' });
    }

    await branch.update(payload);
    res.json(branch);
  } catch (error) {
    res.status(400).json({ message: error.message });
  }
};

// @desc  Deactivate branch
exports.deleteBranch = async (req, res) => {
  try {
    const branch = await Branch.findByPk(req.params.id);
    if (!branch) return res.status(404).json({ message: 'Branch not found' });

    await branch.update({ status: 'inactive' });
    res.json({ message: 'Branch deactivated' });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};
