const express = require('express');
const router = express.Router();
const { protect } = require('../middleware/authMiddleware');
const {
  convertQuoteToOrder,
  convertOrderToInvoice,
  recordInvoicePayment,
  sendInvoicePaymentReminder,
  updateSalesOrderStatus,
} = require('../controllers/assetController');
const {
  getRecurringSchedule,
  saveRecurringSchedule,
  deleteRecurringSchedule,
} = require('../controllers/recurringInvoiceController');
const { createCreditNote } = require('../controllers/creditNoteController');
const {
  listInventory,
  createWarehouse,
  createProduct,
  updateProduct,
  recordMovement,
} = require('../controllers/inventoryController');
const {
  listParties,
  createParty,
  updateParty,
  getParty,
  addLedgerEntry,
} = require('../controllers/crmController');
const {
  listWorkflows,
  createWorkflow,
  updateWorkflow,
  runWorkflow,
  approveWorkflow,
} = require('../controllers/workflowController');
const { getReports, exportReports } = require('../controllers/reportController');
const {
  demoLogin,
  getDemoOrg,
  updateDemoOrg,
  getDemoBrandKits,
  createDemoBrandKit,
  getDemoBrandKitById,
  updateDemoBrandKit,
  deleteDemoBrandKit,
  uploadDemoLogo,
  setActiveDemoKit,
  extractDemoColors,
  getDemoAssets,
  getDemoAssetById,
  createDemoAsset,
  updateDemoAsset,
  deleteDemoAsset,
  getDemoStats,
  getDemoMembers,
  addDemoMember,
  generateDemoCard,
  generateDemoCardCopy,
  demoAiHealth,
} = require('../controllers/demoController');

// Demo auth — no rate limit, always works
router.post('/login', demoLogin);

// Demo data endpoints — require a valid demo token
router.get('/org', protect, getDemoOrg);
router.put('/org', protect, updateDemoOrg);

// Brand kits
router.get('/brandkits', protect, getDemoBrandKits);
router.post('/brandkits', protect, createDemoBrandKit);
// Static route must come BEFORE parameterized /:id routes
router.post('/brandkits/extract-colors', protect, extractDemoColors);
router.get('/brandkits/:id', protect, getDemoBrandKitById);
router.put('/brandkits/:id', protect, updateDemoBrandKit);
router.delete('/brandkits/:id', protect, deleteDemoBrandKit);
router.post('/brandkits/:id/logo', protect, uploadDemoLogo);
router.post('/brandkits/:id/set-active', protect, setActiveDemoKit);

// Assets
router.get('/assets', protect, getDemoAssets);
router.post('/assets', protect, createDemoAsset);
router.get('/assets/:id', protect, getDemoAssetById);
router.get('/assets/:id/recurrence', protect, getRecurringSchedule);
router.put('/assets/:id', protect, updateDemoAsset);
router.put('/assets/:id/recurrence', protect, saveRecurringSchedule);
router.delete('/assets/:id', protect, deleteDemoAsset);
router.delete('/assets/:id/recurrence', protect, deleteRecurringSchedule);
router.post('/assets/:id/convert-to-order', protect, convertQuoteToOrder);
router.post('/assets/:id/convert-to-invoice', protect, convertOrderToInvoice);
router.post('/assets/:id/payments', protect, recordInvoicePayment);
router.post('/assets/:id/payment-reminder', protect, sendInvoicePaymentReminder);
router.post('/assets/:id/credit-notes', protect, createCreditNote);
router.post('/assets/:id/status', protect, updateSalesOrderStatus);

// Inventory
router.get('/inventory', protect, listInventory);
router.post('/inventory/warehouses', protect, createWarehouse);
router.post('/inventory/products', protect, createProduct);
router.put('/inventory/products/:id', protect, updateProduct);
router.post('/inventory/products/:productId/warehouses/:warehouseId/movements', protect, recordMovement);

// CRM
router.get('/crm/parties', protect, listParties);
router.post('/crm/parties', protect, createParty);
router.get('/crm/parties/:id', protect, getParty);
router.put('/crm/parties/:id', protect, updateParty);
router.post('/crm/parties/:id/ledger', protect, addLedgerEntry);

// Workflow automation
router.get('/workflows', protect, listWorkflows);
router.post('/workflows', protect, createWorkflow);
router.put('/workflows/:id', protect, updateWorkflow);
router.post('/workflows/:id/run', protect, runWorkflow);
router.post('/workflows/approvals/:id/approve', protect, approveWorkflow);

// Stats & members
router.get('/stats', protect, getDemoStats);
router.get('/members', protect, getDemoMembers);
router.post('/members', protect, addDemoMember);
router.get('/reports', protect, getReports);
router.get('/reports/:report/export', protect, exportReports);
router.put('/members/:id/role', protect, (req, res) => res.json({ _id: req.params.id, role: req.body?.role || 'member' }));

// Demo invite compatibility
router.post('/invites', protect, addDemoMember);
router.get('/invites', protect, (req, res) => res.json([]));
router.post('/invites/:token/accept', protect, (req, res) => res.json({ message: 'Organization invite accepted.', role: 'member' }));

// Demo AI generation — mirrors /api/ai/* so the client rewrite works in demo mode
router.get('/ai/health', protect, demoAiHealth);
router.post('/ai/generate-card', protect, generateDemoCard);
router.post('/ai/generate-card-copy', protect, generateDemoCardCopy);

module.exports = router;

