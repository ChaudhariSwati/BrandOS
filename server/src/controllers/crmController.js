const Party = require('../models/Party');
const LedgerEntry = require('../models/LedgerEntry');
const Asset = require('../models/Asset');
const demoStore = require('../utils/demoStore');
const { validatePartyData, validateLedgerEntryData } = require('../utils/crm');

async function listParties(req, res, next) {
  try {
    if (req.user?.isDemo) return res.json(demoStore.getDemoParties());
    const filter = { org: req.orgId };
    if (req.query.type && ['customer', 'vendor', 'both'].includes(req.query.type)) filter.type = req.query.type;
    const page = Math.max(1, Number.parseInt(req.query.page, 10) || 1);
    const limit = Math.min(100, Math.max(1, Number.parseInt(req.query.limit, 10) || 50));
    const [parties, total] = await Promise.all([
      Party.find(filter).sort('name').skip((page - 1) * limit).limit(limit).lean(),
      Party.countDocuments(filter),
    ]);
    res.json({ items: parties, pagination: { page, limit, total, pages: Math.ceil(total / limit) } });
  } catch (err) {
    next(err);
  }
}

async function createParty(req, res, next) {
  try {
    const validated = validatePartyData(req.body);
    if (validated.error) return res.status(400).json({ message: validated.error });
    if (req.user?.isDemo) return res.status(201).json(demoStore.createDemoParty(validated.value));
    const party = await Party.create({ org: req.orgId, ...validated.value });
    res.status(201).json(party);
  } catch (err) {
    next(err);
  }
}

async function updateParty(req, res, next) {
  try {
    const validated = validatePartyData(req.body);
    if (validated.error) return res.status(400).json({ message: validated.error });
    if (req.user?.isDemo) {
      const party = demoStore.updateDemoParty(req.params.id, validated.value);
      if (!party) return res.status(404).json({ message: 'Party not found.' });
      return res.json(party);
    }
    const party = await Party.findOneAndUpdate(
      { _id: req.params.id, org: req.orgId },
      { $set: validated.value },
      { new: true, runValidators: true }
    );
    if (!party) return res.status(404).json({ message: 'Party not found.' });
    res.json(party);
  } catch (err) {
    next(err);
  }
}

async function getParty(req, res, next) {
  try {
    let party;
    let ledger = [];
    let documents = [];
    if (req.user?.isDemo) {
      party = demoStore.findDemoParty(req.params.id);
      ledger = demoStore.getDemoLedger(req.params.id);
      documents = demoStore.getDemoPartyDocuments(req.params.id);
    } else {
      party = await Party.findOne({ _id: req.params.id, org: req.orgId }).lean();
      if (!party) return res.status(404).json({ message: 'Party not found.' });
      [ledger, documents] = await Promise.all([
        LedgerEntry.find({ org: req.orgId, party: party._id }).sort('-entryDate').lean(),
        Asset.find({
          org: req.orgId,
          $or: [
            { 'data.invoiceData.partyId': String(party._id) },
            { 'data.quoteData.partyId': String(party._id) },
            { 'data.purchaseOrder.partyId': String(party._id) },
            { 'data.deliveryChallan.partyId': String(party._id) },
          ],
        }).select('name type updatedAt createdAt data').sort('-updatedAt').lean(),
      ]);
    }
    if (!party) return res.status(404).json({ message: 'Party not found.' });

    const balance = ledger.reduce((sum, entry) => {
      return sum + (entry.direction === 'debit' ? entry.amount : -entry.amount);
    }, 0);
    res.json({ party, ledger, documents, balance: Math.round((balance + Number.EPSILON) * 100) / 100 });
  } catch (err) {
    next(err);
  }
}

async function addLedgerEntry(req, res, next) {
  try {
    const validated = validateLedgerEntryData(req.body);
    if (validated.error) return res.status(400).json({ message: validated.error });
    if (req.user?.isDemo) {
      const party = demoStore.findDemoParty(req.params.id);
      if (!party) return res.status(404).json({ message: 'Party not found.' });
      return res.status(201).json(demoStore.createDemoLedgerEntry(req.params.id, validated.value));
    }
    const party = await Party.exists({ _id: req.params.id, org: req.orgId });
    if (!party) return res.status(404).json({ message: 'Party not found.' });
    const entry = await LedgerEntry.create({
      org: req.orgId,
      party: req.params.id,
      ...validated.value,
      createdBy: req.user._id,
    });
    res.status(201).json(entry);
  } catch (err) {
    next(err);
  }
}

module.exports = { listParties, createParty, updateParty, getParty, addLedgerEntry };
