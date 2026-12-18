const express = require('express');
const router = express.Router();
const { protect, requireWriteRole } = require('../middleware/authMiddleware');
const {
  listAssets,
  createAsset,
  getAsset,
  updateAsset,
  deleteAsset,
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

router.use(protect);

router.get('/', listAssets);
router.post('/', requireWriteRole, createAsset);
router.get('/:id', getAsset);
router.get('/:id/recurrence', getRecurringSchedule);
router.put('/:id', requireWriteRole, updateAsset);
router.put('/:id/recurrence', saveRecurringSchedule);
router.delete('/:id', requireWriteRole, deleteAsset);
router.delete('/:id/recurrence', deleteRecurringSchedule);
router.post('/:id/convert-to-order', convertQuoteToOrder);
router.post('/:id/convert-to-invoice', convertOrderToInvoice);
router.post('/:id/payments', recordInvoicePayment);
router.post('/:id/payment-reminder', sendInvoicePaymentReminder);
router.post('/:id/credit-notes', createCreditNote);
router.post('/:id/status', requireWriteRole, updateSalesOrderStatus);

module.exports = router;
