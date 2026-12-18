/**
 * In-memory demo data store.
 *
 * Demo mode runs WITHOUT MongoDB (when MONGO_URI is unset or unreachable).
 * This module holds the demo user/org/brand-kits/assets in memory and exposes
 * CRUD helpers so:
 *   - demoController can serve /api/demo/* endpoints
 *   - exportController can render/export demo assets (including assets the
 *     user creates during the demo session)
 *
 * All state is transient — it resets when the server restarts.
 */

const DEMO_USER = {
  _id: '507f1f77bcf86cd799439011',
  name: 'Demo User',
  email: 'demo@brandos.io',
  role: 'owner',
  org: '507f1f77bcf86cd799439012',
};

const DEMO_ORG = {
  _id: '507f1f77bcf86cd799439012',
  name: 'Acme Corp',
  owner: DEMO_USER._id,
  tier: 'pro',
  activeBrandKit: '507f1f77bcf86cd799439013',
  sellerStateCode: '27',
  sellerGstin: '27AAAAA0000A1Z5',
  sellerUpiId: 'acme@okaxis',
};

const DEMO_KIT = {
  _id: '507f1f77bcf86cd799439013',
  org: DEMO_ORG._id,
  name: 'Acme Brand Kit',
  colors: ['#FF4D4D', '#1A1A1A', '#FAFAFA', '#FFD166', '#06D6A0'],
  fonts: { heading: 'Poppins', body: 'Inter' },
  logoUrl: 'https://placehold.co/200x80/FF4D4D/FFFFFF?text=ACME',
  version: 3,
  createdBy: DEMO_USER._id,
  createdAt: new Date(Date.now() - 86400000 * 3).toISOString(),
  updatedAt: new Date(Date.now() - 3600000).toISOString(),
};

const DEMO_MEMBERS = [
  { _id: DEMO_USER._id, name: 'Demo User', email: 'demo@brandos.io', role: 'owner', createdAt: new Date(Date.now() - 86400000 * 3).toISOString() },
  { _id: '507f1f77bcf86cd799439017', name: 'Jane Member', email: 'jane@acme.demo', role: 'member', createdAt: new Date(Date.now() - 86400000 * 2).toISOString() },
];

const demoTimestamp = (daysAgo) => new Date(Date.now() - 86400000 * (daysAgo || 0)).toISOString();

// Mutable members array (addDemoMember pushes). Declared above the getters to
// avoid the temporal-dead-zone ReferenceError from getDemoMembers() being
// called before this `let` was initialized.
let demoMembers = DEMO_MEMBERS.slice();

let demoBrandKits = [
  { ...DEMO_KIT },
];

let demoAssets = [
  {
    _id: '507f1f77bcf86cd799439014',
    org: DEMO_ORG._id,
    brandKit: { ...DEMO_KIT },
    type: 'card',
    name: 'Welcome Card',
    data: {
      dimensions: { width: 1200, height: 675 },
      elements: [
        { type: 'rect', left: 0, top: 0, width: 1200, height: 675, fill: '#FF4D4D' },
        { type: 'text', left: 100, top: 200, fontSize: 64, fontFamily: 'Poppins', fill: '#FFFFFF', fontWeight: 800, text: 'Welcome to\nAcme Corp', width: 1000 },
      ],
    },
    exportUrl: '',
    createdBy: { _id: DEMO_USER._id, name: 'Demo User' },
    createdAt: demoTimestamp(3),
    updatedAt: demoTimestamp(1),
  },
  {
    _id: '507f1f77bcf86cd799439015',
    org: DEMO_ORG._id,
    brandKit: { ...DEMO_KIT },
    type: 'invoice',
    name: 'Invoice #001',
    data: {
      invoiceData: {
        gstin: '27AAAAA0000A1Z5',
        supplierGstin: '27AAAAA0000A1Z5',
        supplierName: 'Acme Corp',
        sellerUpiId: 'acme@okaxis',
        supplierStateCode: '27',
        placeOfSupplyCode: '27',
        gstRate: 18,
        hsnCodes: '8471',
        isGstEnabled: true,
        lineItems: [
          { description: 'Website Design', quantity: 1, rate: 25000 },
          { description: 'Logo Design', quantity: 2, rate: 5000 },
        ],
      },
    },
    exportUrl: '',
    createdBy: { _id: DEMO_USER._id, name: 'Demo User' },
    createdAt: demoTimestamp(2),
    updatedAt: demoTimestamp(1),
  },
  {
    _id: '507f1f77bcf86cd799439016',
    org: DEMO_ORG._id,
    brandKit: { ...DEMO_KIT },
    type: 'letterhead',
    name: 'Company Letterhead',
    data: {
      header: 'Acme Corp\n123 Business Street, Mumbai - 400001\n+91 98765 43210',
      body: 'Dear Sir/Madam,\n\nThis is to certify that...\n\nThank you,\nDemo User',
      footer: 'info@acme.demo | www.acme.demo',
    },
    exportUrl: '',
    createdBy: { _id: DEMO_USER._id, name: 'Demo User' },
    createdAt: demoTimestamp(5),
    updatedAt: demoTimestamp(1),
  },
];

let demoHrDocuments = [];
let demoHrDocumentSequence = 0;
let demoAssetSequence = 0;
const demoInvoiceSequences = new Map();
const demoCreditNoteSequences = new Map();
let demoWorkflowSequence = 0;
let demoAuditSequence = 0;
let demoWarehouses = [
  { _id: '507f1f77bcf86cd799439018', org: DEMO_ORG._id, name: 'Main Warehouse', code: 'MAIN', address: 'Mumbai', active: true },
];
let demoInventoryProducts = [
  { _id: '507f1f77bcf86cd799439019', org: DEMO_ORG._id, name: 'Packing Boxes', sku: 'BOX-001', hsnCode: '4819', unit: 'pcs', reorderLevel: 20, costPrice: 8, salePrice: 12, active: true },
];
let demoInventoryBalances = {
  '507f1f77bcf86cd799439019:507f1f77bcf86cd799439018': 50,
};
let demoParties = [
  {
    _id: '507f1f77bcf86cd799439020',
    org: DEMO_ORG._id,
    type: 'customer',
    name: 'Acme Retail',
    email: 'accounts@acmeretail.example',
    phone: '+91 98765 43210',
    gstin: '27AAAAA0000A1Z5',
    billingAddress: 'Mumbai',
    shippingAddress: 'Mumbai',
    notes: 'Key customer',
    active: true,
  },
];
let demoLedgerEntries = [];
let demoWorkflows = [];
let demoWorkflowAudit = [];

// ─── Getters ────────────────────────────────────────────────────────────

function getDemoUser() {
  return { ...DEMO_USER };
}

function getDemoOrg() {
  return { ...DEMO_ORG };
}

function updateDemoOrg(data) {
  if (data && data.name) DEMO_ORG.name = data.name;
  if (data && data.tier) DEMO_ORG.tier = data.tier;
  if (data && data.sellerStateCode !== undefined) DEMO_ORG.sellerStateCode = data.sellerStateCode;
  if (data && data.sellerGstin !== undefined) DEMO_ORG.sellerGstin = data.sellerGstin;
  if (data && data.sellerUpiId !== undefined) DEMO_ORG.sellerUpiId = data.sellerUpiId;
  return getDemoOrg();
}

function nextDemoInvoiceNumber(year) {
  const sequence = (demoInvoiceSequences.get(year) || 0) + 1;
  demoInvoiceSequences.set(year, sequence);
  return `INV-${year}-${String((year + 1) % 100).padStart(2, '0')}-${String(sequence).padStart(5, '0')}`;
}

function nextDemoCreditNoteNumber(year) {
  const sequence = (demoCreditNoteSequences.get(year) || 0) + 1;
  demoCreditNoteSequences.set(year, sequence);
  return `CN-${year}-${String((year + 1) % 100).padStart(2, '0')}-${String(sequence).padStart(5, '0')}`;
}

function getDemoMembers() {
  return demoMembers = demoMembers.map((m) => ({ ...m }));
}

function getDemoBrandKits() {
  return demoBrandKits.map((k) => ({ ...k }));
}

function findDemoBrandKit(id) {
  const kit = demoBrandKits.find((k) => k._id === id);
  return kit ? { ...kit } : null;
}

function getDemoAssets() {
  // Brand kit is embedded in the returned asset (matches what the DB
  // population produces) so client pages can read brandKit.name etc.
  return demoAssets.map((a) => ({
    ...a,
    brandKit: a.brandKit && a.brandKit._id ? { ...a.brandKit } : { ...DEMO_KIT },
  }));
}

function findDemoAsset(id) {
  const asset = demoAssets.find((a) => a._id === id);
  if (!asset) return null;
  return {
    ...asset,
    brandKit: asset.brandKit && asset.brandKit._id ? { ...asset.brandKit } : { ...DEMO_KIT },
  };
}

// ─── Mutations ──────────────────────────────────────────────────────────

function createDemoBrandKit(data) {
  const now = demoTimestamp(0);
  const kit = {
    _id: '507f1f77bcf86cd799439013',
    org: DEMO_ORG._id,
    name: (data && data.name) || 'Untitled Brand Kit',
    colors: (data && data.colors) || [],
    fonts: (data && data.fonts) || { heading: 'Poppins', body: 'Inter' },
    logoUrl: (data && data.logoUrl) || '',
    version: 1,
    createdBy: DEMO_USER._id,
    createdAt: now,
    updatedAt: now,
  };
  // Update the (single) demo kit in place so IDs stay stable.
  demoBrandKits = [kit];
  return { ...kit };
}

function updateDemoBrandKit(id, data) {
  const existing = demoBrandKits.find((k) => k._id === id);
  const kit = {
    _id: id,
    org: DEMO_ORG._id,
    name: (data && data.name) || existing?.name || 'Acme Brand Kit',
    colors: (data && data.colors) || existing?.colors || DEMO_KIT.colors,
    fonts: (data && data.fonts) || existing?.fonts || DEMO_KIT.fonts,
    logoUrl: (data && data.logoUrl) || existing?.logoUrl || DEMO_KIT.logoUrl,
    version: (existing?.version || DEMO_KIT.version) + 1,
    createdBy: DEMO_USER._id,
    createdAt: existing?.createdAt || demoTimestamp(3),
    updatedAt: demoTimestamp(0),
  };
  demoBrandKits = demoBrandKits.map((k) => (k._id === id ? kit : k));
  return { ...kit };
}

function deleteDemoBrandKit(id) {
  demoBrandKits = demoBrandKits.filter((k) => k._id !== id);
  return true;
}

function createDemoAsset(data) {
  const now = demoTimestamp(0);
  const asset = {
    _id: `demo-asset-${Date.now()}-${++demoAssetSequence}`,
    org: DEMO_ORG._id,
    brandKit: { ...DEMO_KIT, _id: (data && data.brandKit) || DEMO_KIT._id },
    type: (data && data.type) || 'card',
    name: (data && data.name) || 'Untitled Asset',
    data: (data && data.data) || {},
    ...(data && data.creditNoteSource ? { creditNoteSource: data.creditNoteSource } : {}),
    exportUrl: '',
    createdBy: { _id: DEMO_USER._id, name: 'Demo User' },
    createdAt: now,
    updatedAt: now,
  };
  demoAssets.push(asset);
  return { ...asset };
}

function updateDemoAsset(id, data) {
  const idx = demoAssets.findIndex((a) => a._id === id);
  if (idx === -1) return null;
  const existing = demoAssets[idx];
  const updated = {
    ...existing,
    name: (data && data.name !== undefined) ? data.name : existing.name,
    type: (data && data.type) || existing.type,
    data: (data && data.data !== undefined) ? data.data : existing.data,
    exportUrl: (data && data.data !== undefined) ? '' : existing.exportUrl,
    updatedAt: demoTimestamp(0),
  };
  // Preserve brandKit if not changing
  if (data && data.brandKit && existing.brandKit && existing.brandKit._id !== data.brandKit) {
    updated.brandKit = { ...DEMO_KIT, _id: data.brandKit };
  }
  demoAssets[idx] = updated;
  return { ...updated };
}

function deleteDemoAsset(id) {
  const idx = demoAssets.findIndex((a) => a._id === id);
  if (idx === -1) return false;
  demoAssets.splice(idx, 1);
  return true;
}

function getDemoHRDocuments(orgId) {
  return demoHrDocuments
    .filter((document) => document.org === orgId)
    .map((document) => ({ ...document, fields: { ...document.fields }, brandKit: { ...document.brandKit } }));
}

function findDemoHRDocument(id, orgId) {
  const document = demoHrDocuments.find((item) => item._id === id && item.org === orgId);
  return document
    ? { ...document, fields: { ...document.fields }, brandKit: { ...document.brandKit } }
    : null;
}

function createDemoHRDocument(data) {
  const now = demoTimestamp(0);
  const document = {
    _id: `demo-hrdoc-${Date.now()}-${++demoHrDocumentSequence}`,
    org: DEMO_ORG._id,
    brandKit: { ...data.brandKit },
    type: data.type,
    title: data.title,
    fields: { ...data.fields },
    body: data.body,
    createdBy: { _id: DEMO_USER._id, name: DEMO_USER.name },
    createdAt: now,
    updatedAt: now,
  };
  demoHrDocuments.push(document);
  return findDemoHRDocument(document._id, DEMO_ORG._id);
}

function updateDemoHRDocument(id, orgId, data) {
  const index = demoHrDocuments.findIndex((document) => document._id === id && document.org === orgId);
  if (index === -1) return null;
  const existing = demoHrDocuments[index];
  demoHrDocuments[index] = {
    ...existing,
    brandKit: data.brandKit ? { ...data.brandKit } : existing.brandKit,
    title: data.title,
    fields: { ...data.fields },
    body: data.body,
    updatedAt: demoTimestamp(0),
  };
  return findDemoHRDocument(id, orgId);
}

function deleteDemoHRDocument(id, orgId) {
  const index = demoHrDocuments.findIndex((document) => document._id === id && document.org === orgId);
  if (index === -1) return false;
  demoHrDocuments.splice(index, 1);
  return true;
}

function setActiveDemoKit(id) {
  DEMO_ORG.activeBrandKit = id;
  return id;
}

function getDemoStats() {
  const totalAssets = demoAssets.length;
  const typeCounts = {};
  demoAssets.forEach((a) => {
    typeCounts[a.type] = (typeCounts[a.type] || 0) + 1;
  });
  return {
    totalAssets,
    memberCount: DEMO_MEMBERS.length,
    exportsThisMonth: 5,
    assetTypes: Object.keys(typeCounts).map((t) => ({ _id: t, count: typeCounts[t] })),
  };
}

// Members array was declared above with the other module state.
function addDemoMember(data) {
  const member = {
    _id: 'demo-member-' + Date.now(),
    name: (data && data.name) || 'New Member',
    email: (data && data.email) || '',
    role: ['admin', 'member', 'viewer'].includes(data?.role) ? data.role : 'member',
    createdAt: demoTimestamp(0),
  };
  demoMembers.push(member);
  return { ...member };
}

function getDemoInventory(orgId) {
  const warehouses = demoWarehouses.filter((warehouse) => warehouse.org === orgId).map((warehouse) => ({ ...warehouse }));
  const products = demoInventoryProducts
    .filter((product) => product.org === orgId)
    .map((product) => {
      const stockByWarehouse = warehouses.map((warehouse) => ({
        warehouseId: warehouse._id,
        quantity: demoInventoryBalances[`${product._id}:${warehouse._id}`] || 0,
      }));
      const quantity = stockByWarehouse.reduce((sum, row) => sum + row.quantity, 0);
      return { ...product, quantity, stockByWarehouse, lowStock: quantity <= product.reorderLevel };
    });
  return { warehouses, products };
}

function createDemoWarehouse(data) {
  if (demoWarehouses.some((warehouse) => warehouse.org === DEMO_ORG._id && warehouse.code === data.code)) {
    const error = new Error('A warehouse with this code already exists.');
    error.code = 11000;
    throw error;
  }
  const warehouse = { _id: `demo-wh-${Date.now()}`, org: DEMO_ORG._id, ...data };
  demoWarehouses.push(warehouse);
  return { ...warehouse };
}

function createDemoInventoryProduct(data) {
  if (demoInventoryProducts.some((product) => product.org === DEMO_ORG._id && product.sku === data.sku)) {
    const error = new Error('A product with this SKU already exists.');
    error.code = 11000;
    throw error;
  }
  const product = { _id: `demo-pr-${Date.now()}`, org: DEMO_ORG._id, ...data };
  demoInventoryProducts.push(product);
  return { ...product };
}

function updateDemoInventoryProduct(id, data) {
  const index = demoInventoryProducts.findIndex((product) => product._id === id && product.org === DEMO_ORG._id);
  if (index === -1) return null;
  if (demoInventoryProducts.some((product, productIndex) => productIndex !== index && product.org === DEMO_ORG._id && product.sku === data.sku)) {
    const error = new Error('A product with this SKU already exists.');
    error.code = 11000;
    throw error;
  }
  demoInventoryProducts[index] = { ...demoInventoryProducts[index], ...data };
  return { ...demoInventoryProducts[index] };
}

function recordDemoInventoryMovement(productId, warehouseId, data) {
  const product = demoInventoryProducts.find((item) => item._id === productId && item.org === DEMO_ORG._id);
  const warehouse = demoWarehouses.find((item) => item._id === warehouseId && item.org === DEMO_ORG._id);
  if (!product || !warehouse) return { error: 'Product or warehouse not found.', status: 404 };
  const key = `${productId}:${warehouseId}`;
  const previousBalance = demoInventoryBalances[key] || 0;
  const balanceAfter = data.type === 'adjustment'
    ? data.quantity
    : previousBalance + (data.type === 'out' ? -data.quantity : data.quantity);
  if (balanceAfter < 0) return { error: 'Stock movement would make warehouse stock negative.', status: 409 };
  demoInventoryBalances[key] = balanceAfter;
  return {
    value: {
      _id: `demo-mv-${Date.now()}`,
      org: DEMO_ORG._id,
      product: productId,
      warehouse: warehouseId,
      ...data,
      balanceAfter,
      createdAt: demoTimestamp(0),
    },
  };
}

function getDemoParties() {
  return demoParties.filter((party) => party.org === DEMO_ORG._id).map((party) => ({ ...party }));
}

function findDemoParty(id) {
  return demoParties.find((party) => party._id === id && party.org === DEMO_ORG._id) || null;
}

function createDemoParty(data) {
  const party = { _id: `demo-party-${Date.now()}`, org: DEMO_ORG._id, ...data };
  demoParties.push(party);
  return { ...party };
}

function updateDemoParty(id, data) {
  const index = demoParties.findIndex((party) => party._id === id && party.org === DEMO_ORG._id);
  if (index === -1) return null;
  demoParties[index] = { ...demoParties[index], ...data };
  return { ...demoParties[index] };
}

function getDemoLedger(partyId) {
  return demoLedgerEntries
    .filter((entry) => entry.party === partyId && entry.org === DEMO_ORG._id)
    .map((entry) => ({ ...entry }))
    .sort((a, b) => new Date(b.entryDate) - new Date(a.entryDate));
}

function createDemoLedgerEntry(partyId, data) {
  const entry = {
    _id: `demo-ledger-${Date.now()}`,
    org: DEMO_ORG._id,
    party: partyId,
    ...data,
  };
  demoLedgerEntries.push(entry);
  return { ...entry };
}

function getDemoPartyDocuments(partyId) {
  return demoAssets.filter((asset) => {
    const invoiceParty = asset.data?.invoiceData?.partyId;
    const quoteParty = asset.data?.quoteData?.partyId;
    const poParty = asset.data?.purchaseOrder?.partyId;
    const challanParty = asset.data?.deliveryChallan?.partyId;
    return [invoiceParty, quoteParty, poParty, challanParty].includes(partyId);
  }).map((asset) => ({ _id: asset._id, name: asset.name, type: asset.type, updatedAt: asset.updatedAt, createdAt: asset.createdAt }));
}

function getDemoWorkflows() {
  return {
    rules: demoWorkflows.map((rule) => ({ ...rule })),
    audit: demoWorkflowAudit.map((entry) => ({ ...entry })).sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt)),
  };
}

function createDemoWorkflow(data) {
  demoWorkflowSequence += 1;
  const rule = {
    _id: `demo-workflow-${Date.now()}-${demoWorkflowSequence}`,
    org: DEMO_ORG._id,
    ...data,
    createdAt: demoTimestamp(0),
    updatedAt: demoTimestamp(0),
  };
  demoWorkflows.push(rule);
  demoAuditSequence += 1;
  demoWorkflowAudit.push({
    _id: `demo-audit-${Date.now()}-${demoAuditSequence}`,
    org: DEMO_ORG._id,
    rule: rule._id,
    action: 'workflow.created',
    subjectType: 'workflow',
    subjectId: rule._id,
    result: 'success',
    message: `Created workflow rule "${rule.name}".`,
    createdAt: demoTimestamp(0),
  });
  return { ...rule };
}

function updateDemoWorkflow(id, data) {
  const index = demoWorkflows.findIndex((rule) => rule._id === id);
  if (index === -1) return null;
  demoWorkflows[index] = { ...demoWorkflows[index], ...data, updatedAt: demoTimestamp(0) };
  demoAuditSequence += 1;
  demoWorkflowAudit.push({
    _id: `demo-audit-${Date.now()}-${demoAuditSequence}`,
    org: DEMO_ORG._id,
    rule: id,
    action: 'workflow.updated',
    subjectType: 'workflow',
    subjectId: id,
    result: 'success',
    message: `Updated workflow rule "${demoWorkflows[index].name}".`,
    createdAt: demoTimestamp(0),
  });
  return { ...demoWorkflows[index] };
}

function runDemoWorkflow(id, subjectId) {
  const rule = demoWorkflows.find((item) => item._id === id);
  if (!rule) return { error: 'Workflow rule not found.', status: 404 };
  if (!rule.enabled || rule.status !== 'active') return { error: 'Workflow rule is paused.', status: 409 };
  const pending = rule.action.requireApproval;
  demoAuditSequence += 1;
  const audit = {
    _id: `demo-audit-${Date.now()}-${demoAuditSequence}`,
    org: DEMO_ORG._id,
    rule: id,
    action: pending ? 'workflow.approval_requested' : 'workflow.executed',
    subjectType: rule.trigger.type,
    subjectId: typeof subjectId === 'string' ? subjectId : '',
    result: pending ? 'pending_approval' : 'success',
    message: pending
      ? `Approval required for ${rule.action.type} from ${rule.trigger.type}.`
      : `Executed ${rule.action.type} from ${rule.trigger.type}.`,
    createdAt: demoTimestamp(0),
  };
  demoWorkflowAudit.push(audit);
  return { pending, ruleId: id, auditId: audit._id, message: audit.message };
}

function approveDemoWorkflow(auditId) {
  const audit = demoWorkflowAudit.find((item) => item._id === auditId);
  if (!audit || audit.result !== 'pending_approval') return { error: 'Pending workflow approval not found.', status: 404 };
  audit.result = 'success';
  audit.action = 'workflow.approved';
  audit.message = 'Pending workflow action approved and executed.';
  return { approved: true, audit: { ...audit } };
}

module.exports = {
  DEMO_USER,
  DEMO_ORG,
  DEMO_KIT,
  getDemoUser,
  getDemoOrg,
  updateDemoOrg,
  nextDemoInvoiceNumber,
  nextDemoCreditNoteNumber,
  getDemoMembers,
  getDemoBrandKits,
  findDemoBrandKit,
  getDemoAssets,
  findDemoAsset,
  getDemoHRDocuments,
  findDemoHRDocument,
  createDemoHRDocument,
  updateDemoHRDocument,
  deleteDemoHRDocument,
  createDemoBrandKit,
  updateDemoBrandKit,
  deleteDemoBrandKit,
  createDemoAsset,
  updateDemoAsset,
  deleteDemoAsset,
  setActiveDemoKit,
  getDemoStats,
  addDemoMember,
  getDemoInventory,
  createDemoWarehouse,
  createDemoInventoryProduct,
  updateDemoInventoryProduct,
  recordDemoInventoryMovement,
  getDemoParties,
  findDemoParty,
  createDemoParty,
  updateDemoParty,
  getDemoLedger,
  createDemoLedgerEntry,
  getDemoPartyDocuments,
  getDemoWorkflows,
  createDemoWorkflow,
  updateDemoWorkflow,
  runDemoWorkflow,
  approveDemoWorkflow,
};

