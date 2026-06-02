/**
 * One-time migration: adds taxRate and taxAmount columns to the Sales table.
 * Run with: node server/scripts/addVatColumns.js
 */
require('dotenv').config({ path: require('path').join(__dirname, '../.env') });
const sequelize = require('../config/database');

(async () => {
  try {
    await sequelize.authenticate();
    const qi = sequelize.getQueryInterface();

    const tableDesc = await qi.describeTable('Sales');

    if (!tableDesc.taxRate) {
      await qi.addColumn('Sales', 'taxRate', {
        type: require('sequelize').DataTypes.DECIMAL(5, 4),
        allowNull: true,
        defaultValue: 0,
      });
      console.log('Added column: taxRate');
    } else {
      console.log('Column taxRate already exists, skipping.');
    }

    if (!tableDesc.taxAmount) {
      await qi.addColumn('Sales', 'taxAmount', {
        type: require('sequelize').DataTypes.DECIMAL(10, 2),
        allowNull: true,
        defaultValue: 0,
      });
      console.log('Added column: taxAmount');
    } else {
      console.log('Column taxAmount already exists, skipping.');
    }

    console.log('Migration complete.');
    process.exit(0);
  } catch (err) {
    console.error('Migration failed:', err.message);
    process.exit(1);
  }
})();
