/**
 * MongoDB Index Definitions for BrandOS.
 *
 * Run manually: node src/config/indexes.js
 * Or include in startup for auto-indexing (enabled by default in Mongoose).
 *
 * Mongoose's `autoIndex` is true in development; set to false in production
 * after indexes are verified. Run this script in production to create indexes.
 */

const mongoose = require('mongoose');
const dotenv = require('dotenv');
dotenv.config();

async function createIndexes() {
  await mongoose.connect(process.env.MONGO_URI, {
    maxPoolSize: 5,
    serverSelectionTimeoutMS: 5000,
  });

  console.log('Connected to MongoDB — creating indexes...\n');

  const db = mongoose.connection.db;

  // ── Users ──────────────────────────────────────────────
  const usersCollection = db.collection('users');
  await usersCollection.createIndex({ email: 1 }, { unique: true });
  await usersCollection.createIndex({ org: 1 });
  await usersCollection.createIndex({ role: 1 });
  console.log('✓ users indexes created');

  // ── Organizations ─────────────────────────────────────
  const orgsCollection = db.collection('organizations');
  await orgsCollection.createIndex({ owner: 1 });
  await orgsCollection.createIndex({ tier: 1 });
  console.log('✓ organizations indexes created');

  // ── BrandKits ─────────────────────────────────────────
  const brandKitsCollection = db.collection('brandkits');
  await brandKitsCollection.createIndex({ org: 1, createdAt: -1 });
  await brandKitsCollection.createIndex({ org: 1, name: 1 });
  console.log('✓ brandkits indexes created');

  // ── Assets ────────────────────────────────────────────
  const assetsCollection = db.collection('assets');
  await assetsCollection.createIndex({ org: 1, type: 1, createdAt: -1 });
  await assetsCollection.createIndex({ org: 1, updatedAt: -1 });
  await assetsCollection.createIndex({ brandKit: 1 });
  await assetsCollection.createIndex({ createdBy: 1 });
  await assetsCollection.createIndex({ org: 1, type: 1, updatedAt: -1 });
  console.log('✓ assets indexes created');

  const inventoryProductsCollection = db.collection('inventoryproducts');
  await inventoryProductsCollection.createIndex({ org: 1, sku: 1 }, { unique: true });
  await inventoryProductsCollection.createIndex({ org: 1, name: 1 });
  console.log('✓ inventory products indexes created');

  const warehousesCollection = db.collection('warehouses');
  await warehousesCollection.createIndex({ org: 1, code: 1 }, { unique: true });
  console.log('✓ warehouses indexes created');

  const movementsCollection = db.collection('inventorymovements');
  await movementsCollection.createIndex({ org: 1, createdAt: -1 });
  await movementsCollection.createIndex({ org: 1, product: 1, warehouse: 1, createdAt: -1 });
  console.log('✓ inventory movements indexes created');

  const partiesCollection = db.collection('parties');
  await partiesCollection.createIndex({ org: 1, name: 1 });
  await partiesCollection.createIndex({ org: 1, type: 1 });
  await partiesCollection.createIndex({ org: 1, gstin: 1 });
  console.log('✓ CRM parties indexes created');

  const ledgerCollection = db.collection('ledgerentries');
  await ledgerCollection.createIndex({ org: 1, party: 1, entryDate: -1 });
  console.log('✓ CRM ledger indexes created');

  const workflowsCollection = db.collection('workflowrules');
  await workflowsCollection.createIndex({ org: 1, status: 1 });
  console.log('✓ workflow rules indexes created');

  const auditCollection = db.collection('auditlogs');
  await auditCollection.createIndex({ org: 1, createdAt: -1 });
  console.log('✓ workflow audit indexes created');

  const invitesCollection = db.collection('organizationinvites');
  await invitesCollection.createIndex({ org: 1, email: 1, acceptedAt: 1 });
  await invitesCollection.createIndex({ expiresAt: 1 }, { expireAfterSeconds: 0 });
  console.log('✓ organization invite indexes created');

  const jobsCollection = db.collection('backgroundjobs');
  await jobsCollection.createIndex({ status: 1, nextRunAt: 1, lockedUntil: 1 });
  await jobsCollection.createIndex({ org: 1, createdAt: -1 });
  console.log('✓ background job indexes created');

  console.log('\n✅ All indexes created successfully');
  await mongoose.disconnect();
  process.exit(0);
}

createIndexes().catch((err) => {
  console.error('Index creation failed:', err);
  process.exit(1);
});
