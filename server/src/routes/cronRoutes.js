const express = require('express');
const { runRecurringInvoiceCron } = require('../controllers/recurringInvoiceController');
const { runBackgroundJobCron } = require('../controllers/backgroundJobController');

const router = express.Router();

router.get('/recurring-invoices', runRecurringInvoiceCron);
router.get('/background-jobs', runBackgroundJobCron);

module.exports = router;
