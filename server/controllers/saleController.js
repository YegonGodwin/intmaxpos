const { Sale, SaleItem, Product, User, sequelize } = require('../models');

// @desc    Process a new sale
exports.createSale = async (req, res) => {
  const transaction = await sequelize.transaction();
  try {
    const { items, paymentMethod } = req.body;
    let totalAmount = 0;

    // 1. Create the Sale record
    const sale = await Sale.create({
      totalAmount: 0, // Placeholder, update later
      paymentMethod,
      userId: req.user.id
    }, { transaction });

    // 2. Process items, update stock, and create sale items
    for (const item of items) {
      const product = await Product.findByPk(item.productId, { transaction });
      
      if (!product) {
        throw new Error(`Product ${item.productId} not found`);
      }

      if (product.stockQuantity < item.quantity) {
        throw new Error(`Insufficient stock for ${product.name}`);
      }

      const itemTotalPrice = product.price * item.quantity;
      totalAmount += parseFloat(itemTotalPrice);

      await SaleItem.create({
        saleId: sale.id,
        productId: product.id,
        quantity: item.quantity,
        unitPrice: product.price,
        totalPrice: itemTotalPrice
      }, { transaction });

      // Update product stock
      await product.update({
        stockQuantity: product.stockQuantity - item.quantity
      }, { transaction });
    }

    // 3. Update final total amount of the sale
    await sale.update({ totalAmount }, { transaction });

    await transaction.commit();
    
    const completedSale = await Sale.findByPk(sale.id, {
      include: [
        { model: SaleItem, include: [Product] },
        { model: User, attributes: ['username'] }
      ]
    });

    res.status(201).json(completedSale);
  } catch (error) {
    await transaction.rollback();
    res.status(400).json({ message: error.message });
  }
};

// @desc    Get all sales
exports.getSales = async (req, res) => {
  try {
    const sales = await Sale.findAll({
      include: [
        { model: SaleItem, include: [Product] },
        { model: User, attributes: ['username'] }
      ],
      order: [['createdAt', 'DESC']]
    });
    res.json(sales);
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
        { model: User, attributes: ['username'] }
      ]
    });
    if (!sale) return res.status(404).json({ message: 'Sale not found' });
    res.json(sale);
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};
