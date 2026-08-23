const { User, Product, Category, Branch, ProductBranchStock, StockUnit, sequelize } = require('./models');

const seedDatabase = async () => {
  try {
    await sequelize.sync({ force: true }); // Careful: this drops tables
    console.log('Database synced (force: true)');

    // 1. Create Branches
    const branches = await Branch.bulkCreate([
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
      }
    ], { returning: true });
    console.log('Branches seeded');

    const mainWarehouse = branches.find(b => b.code === 'WH-001');
    const cdbBranch = branches.find(b => b.code === 'BR-001');
    const westlandsBranch = branches.find(b => b.code === 'BR-002');

    // 2. Create Default Users with Branch Assignments
    await User.bulkCreate([
      {
        username: 'superadmin',
        email: 'superadmin@intmax.com',
        password: 'superadminpassword123',
        role: 'superadmin',
        branchId: null,
        tenantId: null
      },
      {
        username: 'admin',
        email: 'admin@intmax.com',
        password: 'adminpassword123',
        role: 'admin',
        branchId: null // Global admin
      },
      {
        username: 'manager',
        email: 'manager@intmax.com',
        password: 'managerpassword123',
        role: 'manager',
        branchId: cdbBranch.id // Nairobi CBD
      },
      {
        username: 'cashier',
        email: 'cashier@intmax.com',
        password: 'cashierpassword123',
        role: 'cashier',
        branchId: westlandsBranch.id // Westlands
      }
    ], { individualHooks: true });
    console.log('Users seeded (Superadmin, Admin, Manager, Cashier)');

    // 3. Create Categories
    const categoriesData = [
      { name: 'Electronics', description: 'Gadgets, devices, and accessories' },
      { name: 'Beverages', description: 'Soft drinks, water, and juices' },
      { name: 'Food & Groceries', description: 'Essential food items and household groceries' },
      { name: 'Clothing & Apparel', description: 'Men, women, and kids clothing' },
      { name: 'Health & Beauty', description: 'Skincare, medicine, and personal care' },
      { name: 'Household Goods', description: 'Cleaning supplies and home essentials' },
      { name: 'Office Supplies', description: 'Stationery, paper, and office equipment' },
      { name: 'Toys & Hobbies', description: 'Games, toys, and hobby materials' },
      { name: 'Automotive', description: 'Car parts, accessories, and maintenance' },
      { name: 'Pet Supplies', description: 'Pet food, toys, and care items' },
      { name: 'Home & Garden', description: 'Hardware, tools, and gardening supplies' },
      { name: 'Sports & Outdoors', description: 'Sporting goods and outdoor gear' }
    ];

    const categories = await Category.bulkCreate(categoriesData, { returning: true });
    console.log('Categories seeded');

    // Create a map for easy lookup
    const catMap = {};
    categories.forEach(c => { catMap[c.name] = c.id; });

    // 4. Create Products (setting barcodes explicitly to match SKUs for easy barcode checkout simulation)
    const productsData = [
      // Electronics
      { name: 'Smartphone X', sku: 'ELEC001', barcode: 'ELEC001', price: 599.99, costPrice: 450.00, stockQuantity: 50, categoryId: catMap['Electronics'] },
      { name: 'Laptop Pro 15', sku: 'ELEC002', barcode: 'ELEC002', price: 1299.99, costPrice: 950.00, stockQuantity: 20, categoryId: catMap['Electronics'] },
      
      // Beverages
      { name: 'Cola 500ml', sku: 'BEV001', barcode: 'BEV001', price: 1.50, costPrice: 0.80, stockQuantity: 200, categoryId: catMap['Beverages'] },
      { name: 'Mineral Water 1L', sku: 'BEV002', barcode: 'BEV002', price: 0.80, costPrice: 0.30, stockQuantity: 500, categoryId: catMap['Beverages'] },

      // Food & Groceries
      { name: 'Basmati Rice 5kg', sku: 'FOOD001', barcode: 'FOOD001', price: 12.50, costPrice: 9.00, stockQuantity: 100, categoryId: catMap['Food & Groceries'] },
      { name: 'Cooking Oil 2L', sku: 'FOOD002', barcode: 'FOOD002', price: 6.50, costPrice: 4.80, stockQuantity: 150, categoryId: catMap['Food & Groceries'] },

      // Clothing
      { name: 'Cotton T-Shirt (M)', sku: 'CLOT001', barcode: 'CLOT001', price: 15.00, costPrice: 7.00, stockQuantity: 80, categoryId: catMap['Clothing & Apparel'] },
      { name: 'Denim Jeans (32)', sku: 'CLOT002', barcode: 'CLOT002', price: 45.00, costPrice: 22.00, stockQuantity: 60, categoryId: catMap['Clothing & Apparel'] },

      // Health & Beauty
      { name: 'Hand Sanitizer 500ml', sku: 'HB001', barcode: 'HB001', price: 5.99, costPrice: 2.50, stockQuantity: 300, categoryId: catMap['Health & Beauty'] },
      { name: 'Multivitamin 60ct', sku: 'HB002', barcode: 'HB002', price: 18.50, costPrice: 10.00, stockQuantity: 100, categoryId: catMap['Health & Beauty'] },

      // Office Supplies
      { name: 'A4 Paper Ream', sku: 'OFF001', barcode: 'OFF001', price: 6.00, costPrice: 4.00, stockQuantity: 200, categoryId: catMap['Office Supplies'] },
      { name: 'Blue Pen (Box of 10)', sku: 'OFF002', barcode: 'OFF002', price: 3.50, costPrice: 1.50, stockQuantity: 150, categoryId: catMap['Office Supplies'] }
    ];

    const products = await Product.bulkCreate(productsData, { returning: true });
    console.log('Products seeded');

    // 5. Seed ProductBranchStock and StockUnits
    const branchStockRecords = [];
    const stockUnitRecords = [];

    const now = new Date();
    const oneYearFromNow = new Date(now.getFullYear() + 1, now.getMonth(), now.getDate());

    for (const product of products) {
      const totalQty = product.stockQuantity;
      
      const mainQty = Math.floor(totalQty * 0.6);
      const br1Qty = Math.floor(totalQty * 0.2);
      const br2Qty = totalQty - mainQty - br1Qty;

      // Add ProductBranchStock records
      branchStockRecords.push(
        { productId: product.id, branchId: mainWarehouse.id, stockQuantity: mainQty },
        { productId: product.id, branchId: cdbBranch.id, stockQuantity: br1Qty },
        { productId: product.id, branchId: westlandsBranch.id, stockQuantity: br2Qty }
      );

      // Generate serialized StockUnits for this product distributed to match the branch stocks
      const distribution = [
        { branchId: mainWarehouse.id, qty: mainQty },
        { branchId: cdbBranch.id, qty: br1Qty },
        { branchId: westlandsBranch.id, qty: br2Qty }
      ];

      let unitCounter = 1;
      for (const dist of distribution) {
        for (let i = 0; i < dist.qty; i++) {
          const barcodeSuffix = String(unitCounter).padStart(4, '0');
          stockUnitRecords.push({
            productId: product.id,
            barcode: `${product.barcode}-U${barcodeSuffix}`,
            batchNumber: `BAT-${product.sku}-01`,
            expiryDate: oneYearFromNow,
            costPrice: product.costPrice,
            status: 'available',
            branchId: dist.branchId
          });
          unitCounter++;
        }
      }
    }

    await ProductBranchStock.bulkCreate(branchStockRecords);
    console.log('Product branch stock records seeded');

    await StockUnit.bulkCreate(stockUnitRecords);
    console.log('Stock units seeded');

    console.log('Seeding completed successfully');
    process.exit(0);
  } catch (error) {
    console.error('Seeding failed:', error);
    process.exit(1);
  }
};

seedDatabase();
