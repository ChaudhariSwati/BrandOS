const express = require('express');
const router = express.Router();
const { protect, requireWriteRole } = require('../middleware/authMiddleware');
const { listParties, createParty, updateParty, getParty, addLedgerEntry } = require('../controllers/crmController');

router.use(protect);
router.get('/parties', listParties);
router.post('/parties', requireWriteRole, createParty);
router.get('/parties/:id', getParty);
router.put('/parties/:id', requireWriteRole, updateParty);
router.post('/parties/:id/ledger', requireWriteRole, addLedgerEntry);

module.exports = router;
