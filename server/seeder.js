const { User, Product, Category, sequelize } = require('./models');

const seedDatabase = async () => {
  try {
    await sequelize.sync({ force: true }); // Careful: this drops tables
    console.log('Database synced (force: true)');

    // 1. Create Default Admin
    await User.create({
      username: 'admin',
      email: 'admin@intmax.com',
      password: 'adminpassword123',
      role: 'admin'
    });
    console.log('Admin user seeded');

    // 2. Create Categories
    const electronics = await Category.create({ name: 'Electronics', description: 'Gadgets and devices' });
    const beverages = await Category.create({ name: 'Beverages', description: 'Drinks and sodas' });
    console.log('Categories seeded');

    // 3. Create Products
    await Product.create({
      name: 'Smartphone X',
      sku: 'ELEC001',
      price: 599.99,
      costPrice: 450.00,
      stockQuantity: 50,
      categoryId: electronics.id
    });

    await Product.create({
      name: 'Cola 500ml',
      sku: 'BEV001',
      price: 1.50,
      costPrice: 0.80,
      stockQuantity: 200,
      categoryId: beverages.id
    });
    console.log('Products seeded');

    console.log('Seeding completed successfully');
    process.exit(0);
  } catch (error) {
    console.error('Seeding failed:', error);
    process.exit(1);
  }
};

seedDatabase();
