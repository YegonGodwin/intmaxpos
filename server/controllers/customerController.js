const { Customer } = require('../models');
const { Op } = require('sequelize');

// @desc  Get all customers
exports.getCustomers = async (req, res) => {
  try {
    const { search, page = 1, limit = 50 } = req.query;
    const where = { isActive: true };

    if (search) {
      where[Op.or] = [
        { name:  { [Op.iLike]: `%${search}%` } },
        { email: { [Op.iLike]: `%${search}%` } },
        { phone: { [Op.iLike]: `%${search}%` } }
      ];
    }

    const offset = (parseInt(page) - 1) * parseInt(limit);
    const { count, rows } = await Customer.findAndCountAll({
      where,
      order: [['createdAt', 'DESC']],
      limit: parseInt(limit),
      offset
    });

    res.json({ total: count, page: parseInt(page), customers: rows });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

// @desc  Get single customer
exports.getCustomer = async (req, res) => {
  try {
    const customer = await Customer.findByPk(req.params.id);
    if (!customer || !customer.isActive) {
      return res.status(404).json({ message: 'Customer not found' });
    }
    res.json(customer);
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

// @desc  Create customer
exports.createCustomer = async (req, res) => {
  try {
    const { name, email, phone } = req.body;

    if (email) {
      const exists = await Customer.findOne({ where: { email } });
      if (exists) return res.status(400).json({ message: 'Email already in use' });
    }

    const customer = await Customer.create({ name, email, phone });
    res.status(201).json(customer);
  } catch (error) {
    res.status(400).json({ message: error.message });
  }
};

// @desc  Update customer
exports.updateCustomer = async (req, res) => {
  try {
    const customer = await Customer.findByPk(req.params.id);
    if (!customer || !customer.isActive) {
      return res.status(404).json({ message: 'Customer not found' });
    }

    const { name, email, phone } = req.body;

    if (email && email !== customer.email) {
      const exists = await Customer.findOne({ where: { email } });
      if (exists) return res.status(400).json({ message: 'Email already in use' });
    }

    await customer.update({ name, email, phone });
    res.json(customer);
  } catch (error) {
    res.status(400).json({ message: error.message });
  }
};

// @desc  Soft-delete customer
exports.deleteCustomer = async (req, res) => {
  try {
    const customer = await Customer.findByPk(req.params.id);
    if (!customer) return res.status(404).json({ message: 'Customer not found' });

    await customer.update({ isActive: false });
    res.json({ message: 'Customer removed' });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};
