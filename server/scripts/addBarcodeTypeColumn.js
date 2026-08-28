/**
 * Adds Product.barcodeType to existing production databases.
 * Safe to run repeatedly: it only adds the column when it is missing.
 *
 * Usage: node scripts/addBarcodeTypeColumn.js
 */
require('dotenv').config();
const { DataTypes } = require('sequelize');
const sequelize = require('../config/database');

async function run() {
  const queryInterface = sequelize.getQueryInterface();
  const columns = await queryInterface.describeTable('Products');
  if (!columns.barcodeType) {
    await queryInterface.addColumn('Products', 'barcodeType', {
      type: DataTypes.STRING(32),
      allowNull: true,
    });
    console.log('Added Products.barcodeType.');
  } else {
    console.log('Products.barcodeType already exists.');
  }
  await sequelize.close();
}

run().catch(async (error) => {
  console.error('Migration failed:', error.message);
  await sequelize.close();
  process.exitCode = 1;
});
