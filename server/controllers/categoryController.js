const { Category } = require('../models');

// @desc  Get all categories (tenant-scoped)
exports.getCategories = async (req, res) => {
  try {
    const where = {};
    if (req.tenant?.id) where.tenantId = req.tenant.id;
    const categories = await Category.findAll({ where, order: [['name', 'ASC']] });
    res.json(categories);
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

// @desc  Create category
exports.createCategory = async (req, res) => {
  try {
    const tenantId = req.tenant?.id || null;
    const { name, description } = req.body;

    if (!name || !name.trim()) {
      return res.status(400).json({ message: 'Category name is required' });
    }

    const where = { name: name.trim() };
    if (tenantId) where.tenantId = tenantId;
    const exists = await Category.findOne({ where });
    if (exists) return res.status(400).json({ message: 'Category already exists' });

    const category = await Category.create({ name: name.trim(), description, tenantId });
    res.status(201).json(category);
  } catch (error) {
    console.error('[createCategory] error:', error.name, error.message, error.errors);
    res.status(400).json({ message: error.message });
  }
};

// @desc  Update category
exports.updateCategory = async (req, res) => {
  try {
    const where = { id: req.params.id };
    if (req.tenant?.id) where.tenantId = req.tenant.id;
    const category = await Category.findOne({ where });
    if (!category) return res.status(404).json({ message: 'Category not found' });

    await category.update(req.body);
    res.json(category);
  } catch (error) {
    res.status(400).json({ message: error.message });
  }
};

// @desc  Delete category
exports.deleteCategory = async (req, res) => {
  try {
    const where = { id: req.params.id };
    if (req.tenant?.id) where.tenantId = req.tenant.id;
    const category = await Category.findOne({ where });
    if (!category) return res.status(404).json({ message: 'Category not found' });

    await category.destroy();
    res.json({ message: 'Category removed' });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};
