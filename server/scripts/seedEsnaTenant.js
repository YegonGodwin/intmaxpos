/**
 * seedEsnaTenant.js
 *
 * One-time migration script:
 *   1. Creates the "esna" tenant if it doesn't exist
 *   2. Backfills tenantId on ALL existing rows (users, branches, products, etc.)
 *   3. Outputs a summary of rows updated
 *
 * Usage:
 *   node server/scripts/seedEsnaTenant.js
 *
 * Run ONCE after deploying the multi-tenancy changes. Safe to run multiple times
 * — it skips rows that already have tenantId set.
 */

require('dotenv').config({ path: require('path').resolve(__dirname, '../.env') });
const { sequelize, Tenant, User, Branch, Product, Category,
        Customer, Supplier, Sale, PurchaseOrder,
        StockTransfer, Notification } = require('../models');

async function run() {
  try {
    await sequelize.authenticate();
    console.log('✅  Database connected\n');

    // ── Sync schema (adds the new tenantId columns) ────────────────────────
    await sequelize.sync({ alter: true });
    console.log('✅  Schema synced (tenantId columns added)\n');

    // ── 1. Create Esna tenant ──────────────────────────────────────────────
    const [tenant, created] = await Tenant.findOrCreate({
      where:    { subdomain: 'esna' },
      defaults: {
        subdomain:     'esna',
        name:          'Esna',
        businessName:  'ESNA LIMITED',
        currency:      'KES',
        currencySymbol:'Ksh',
        vatRate:       0.16,
        vatEnabled:    true,
        primaryColor:  '#f26722',
        receiptHeader: 'ESNA LIMITED',
        receiptFooter: 'Asante kwa ununuzi wako!',
        phone:         '+254 700 000 000',
        email:         'info@esnalimited.com',
        address:       'Kenyatta Avenue, CBD, Nairobi, Kenya',
        plan:          'professional',
        isActive:      true
      }
    });

    if (created) {
      console.log(`✅  Created tenant: esna  (id: ${tenant.id})`);
    } else {
      console.log(`ℹ️   Tenant "esna" already exists  (id: ${tenant.id})`);
    }

    const tid = tenant.id;

    // ── 2. Backfill each table ─────────────────────────────────────────────
    const tables = [
      { model: User,          label: 'Users'          },
      { model: Branch,        label: 'Branches'       },
      { model: Product,       label: 'Products'       },
      { model: Category,      label: 'Categories'     },
      { model: Customer,      label: 'Customers'      },
      { model: Supplier,      label: 'Suppliers'      },
      { model: Sale,          label: 'Sales'          },
      { model: PurchaseOrder, label: 'PurchaseOrders' },
      { model: StockTransfer, label: 'StockTransfers' },
      { model: Notification,  label: 'Notifications'  },
    ];

    for (const { model, label } of tables) {
      const [rowsAffected] = await model.update(
        { tenantId: tid },
        { where: { tenantId: null } }
      );
      console.log(`   ${label.padEnd(20)} → ${rowsAffected} rows backfilled`);
    }

    console.log('\n✅  Migration complete!\n');
    console.log('Next steps:');
    console.log(`  • Access the app at http://esna.localhost:5173  (add "127.0.0.1 esna.localhost" to /etc/hosts)`);
    console.log(`  • Or pass header: X-Tenant-Subdomain: esna  for API testing`);
    console.log(`  • Create the "kellymart" tenant via the Super-Admin panel\n`);
  } catch (err) {
    console.error('❌  Migration failed:', err);
    process.exit(1);
  } finally {
    await sequelize.close();
  }
}

run();
