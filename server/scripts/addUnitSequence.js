/**
 * Migration: add unitSequence column to StockUnits table.
 * Run once: node server/scripts/addUnitSequence.js
 */
require('dotenv').config();
const sequelize = require('../config/database');

(async () => {
  try {
    await sequelize.authenticate();
    const qi = sequelize.getQueryInterface();
    const { DataTypes } = require('sequelize');

    const tableDesc = await qi.describeTable('StockUnits');
    if (tableDesc.unitSequence) {
      console.log('Column unitSequence already exists — skipping.');
    } else {
      await qi.addColumn('StockUnits', 'unitSequence', {
        type: DataTypes.INTEGER,
        allowNull: true,
      });
      console.log('Added unitSequence column to StockUnits.');
    }
  } catch (err) {
    console.error('Migration failed:', err.message);
    process.exit(1);
  } finally {
    await sequelize.close();
  }
})();
