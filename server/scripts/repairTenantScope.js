/**
 * One-off repair script: assign orphaned (tenantId IS NULL) records to a tenant
 * and backfill their ProductBranchStock rows so every product appears in every
 * branch inventory of that tenant.
 *
 * Background: branches/products created before multi-tenancy existed (or via
 * the seeder) have tenantId = NULL. Tenant-scoped queries can never see them,
 * and ensureProductStockInitialized() skips them — so products added to one
 * branch never propagate to the rest.
 *
 * Usage (from the server/ directory):
 *   node scripts/repairTenantScope.js <tenantSubdomainOrId> [--dry]
 *
 * Examples:
 *   node scripts/repairTenantScope.js esna --dry   # preview counts only
 *   node scripts/repairTenantScope.js esna         # apply + backfill stock rows
 *
 * The script is idempotent — running it twice changes nothing the second time.
 */

const { Tenant, Branch, User, Product, Category, Customer, Supplier } = require('../models');
const { Op } = require('sequelize');
const { ensureProductStockInitialized } = require('../services/branchStockService');
require('dotenv').config();

async function main() {
  const [targetArg, ...rest] = process.argv.slice(2);
  const dryRun = rest.includes('--dry');

  if (!targetArg) {
    console.error('Usage: node scripts/repairTenantScope.js <tenantSubdomainOrId> [--dry]');
    process.exit(1);
  }

  // Accept either a tenant UUID or a subdomain for convenience
  const isUuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(targetArg);
  const tenant = await Tenant.findOne({
    where: isUuid ? { id: targetArg } : { subdomain: targetArg.toLowerCase() }
  });

  if (!tenant) {
    console.error(`Tenant "${targetArg}" not found.`);
    process.exit(1);
  }

  console.log(`Repairing orphaned records → tenant ${tenant.name} (${tenant.id})${dryRun ? ' [DRY RUN]' : ''}\n`);

  const stamp = async (Model, label) => {
    const [count] = await Model.update(
      { tenantId: tenant.id },
      { where: { tenantId: null }, silent: true }
    );
    console.log(`  ${label.padEnd(10)} ${count} record(s) stamped`);
    return count;
  };

  if (!dryRun) {
    await stamp(Branch, 'Branches');
    await stamp(User, 'Users');
    await stamp(Product, 'Products');
    await stamp(Category, 'Categories');
    await stamp(Customer, 'Customers');
    await stamp(Supplier, 'Suppliers');

    // Backfill ProductBranchStock rows: every active product of this tenant
    // gets a 0-stock row in every active branch of this tenant.
    const products = await Product.findAll({ where: { isActive: true, tenantId: tenant.id }, attributes: ['id'] });
    let linked = 0;
    for (const product of products) {
      await ensureProductStockInitialized(product.id, { tenantId: tenant.id });
      linked += 1;
    }
    console.log(`\n  Stock rows backfilled for ${linked} product(s) across all active branches.`);
    console.log('\nDone. Restart the server and verify the tenant inventory pages.');
  } else {
    for (const [Model, label] of [[Branch, 'Branches'], [User, 'Users'], [Product, 'Products'], [Category, 'Categories'], [Customer, 'Customers'], [Supplier, 'Suppliers']]) {
      const count = await Model.count({ where: { tenantId: null } });
      console.log(`  ${label.padEnd(10)} ${count} orphaned record(s) would be stamped`);
    }
    console.log('\nDry run only — re-run without --dry to apply.');
  }

  process.exit(0);
}

main().catch(err => {
  console.error('Repair failed:', err);
  process.exit(1);
});
