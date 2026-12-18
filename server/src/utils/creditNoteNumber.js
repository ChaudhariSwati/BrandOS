const CreditNoteSequence = require('../models/CreditNoteSequence');
const demoStore = require('./demoStore');
const { getFinancialYearStart } = require('./invoiceNumber');

function formatCreditNoteNumber(year, sequence) {
  const financialYearEnd = String((year + 1) % 100).padStart(2, '0');
  return `CN-${year}-${financialYearEnd}-${String(sequence).padStart(5, '0')}`;
}

async function allocateCreditNoteNumber({ orgId, isDemo = false, now = new Date() }) {
  const year = getFinancialYearStart(now);
  if (isDemo) return demoStore.nextDemoCreditNoteNumber(year);
  if (!orgId) throw new Error('Organization is required to allocate a credit note number.');

  const filter = { org: orgId, year };
  let counter;
  try {
    counter = await CreditNoteSequence.findOneAndUpdate(
      filter,
      { $inc: { sequence: 1 } },
      { new: true, upsert: true, setDefaultsOnInsert: true }
    ).lean();
  } catch (error) {
    if (error.code !== 11000) throw error;
    counter = await CreditNoteSequence.findOneAndUpdate(
      filter,
      { $inc: { sequence: 1 } },
      { new: true }
    ).lean();
  }
  if (!counter) throw new Error('Could not allocate a credit note number.');
  return formatCreditNoteNumber(year, counter.sequence);
}

module.exports = { formatCreditNoteNumber, allocateCreditNoteNumber };
