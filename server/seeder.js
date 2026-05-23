const { User, Product, Category, Branch, sequelize } = require('./models');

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

    await Branch.bulkCreate([
      {
        name: 'Main Warehouse',
        code: 'WH-001',
        city: 'Nairobi',
        managerName: 'Operations Manager',
        phone: '+254 700 000 001',
        address: 'Industrial Area, Nairobi'
      },
      {
        name: 'Branch 01 - Nairobi CBD',
        code: 'BR-001',
        city: 'Nairobi',
        managerName: 'CBD Store Manager',
        phone: '+254 700 000 002',
        address: 'Kenyatta Avenue, CBD, Nairobi'
      },
      {
        name: 'Branch 02 - Westlands',
        code: 'BR-002',
        city: 'Nairobi',
        managerName: 'Westlands Store Manager',
        phone: '+254 700 000 003',
        address: 'Westlands, Nairobi'
      },
      {
        name: 'Branch 03 - Mombasa Road',
        code: 'BR-003',
        city: 'Nairobi',
        managerName: 'Mombasa Road Store Manager',
        phone: '+254 700 000 004',
        address: 'Mombasa Road, Nairobi'
      }
    ]);
    console.log('Branches seeded');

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
