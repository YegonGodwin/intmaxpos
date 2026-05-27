/**
 * One-time cleanup script: removes ProductBranchStock records where stockQuantity = 0.
 *
 * Background: previously, product creation pre-initialized a zero-stock record for every
 * active branch. This caused products to appear in branches they were never assigned to.
 * After this fix, only branches with actual stock have a record.
 *
 * Run once: node server/scripts/cleanOrphanBranchStock.js
 */

require('dotenv').config({ path: require('path').join(__dirname, '../.env') });
const { ProductBranchStock } = require('../models');

async function run() {
  const deleted = await ProductBranchStock.destroy({
    where: { stockQuantity: 0 }
  });
  console.log(`Removed ${deleted} orphan zero-stock branch records.`);
  process.exit(0);
}

run().catch(err => {
  console.error(err);
  process.exit(1);
});
