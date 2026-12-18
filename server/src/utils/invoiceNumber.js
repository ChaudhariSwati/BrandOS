const InvoiceSequence = require('../models/InvoiceSequence');
const demoStore = require('./demoStore');

function formatInvoiceNumber(year, sequence) {
  const financialYearEnd = String((year + 1) % 100).padStart(2, '0');
  return `INV-${year}-${financialYearEnd}-${String(sequence).padStart(5, '0')}`;
}

function getFinancialYearStart(date) {
  const currentYear = date.getUTCFullYear();
  return date.getUTCMonth() >= 3 ? currentYear : currentYear - 1;
}

async function allocateInvoiceNumber({ orgId, isDemo = false, now = new Date() }) {
  const year = getFinancialYearStart(now);
  if (isDemo) return demoStore.nextDemoInvoiceNumber(year);
  if (!orgId) throw new Error('Organization is required to allocate an invoice number.');

  const filter = { org: orgId, year };
  let counter;
  try {
    counter = await InvoiceSequence.findOneAndUpdate(
      filter,
      { $inc: { sequence: 1 } },
      { new: true, upsert: true, setDefaultsOnInsert: true }
    ).lean();
  } catch (error) {
    if (error.code !== 11000) throw error;
    counter = await InvoiceSequence.findOneAndUpdate(
      filter,
      { $inc: { sequence: 1 } },
      { new: true }
    ).lean();
  }
  if (!counter) throw new Error('Could not allocate an invoice number.');
  return formatInvoiceNumber(year, counter.sequence);
}

module.exports = { formatInvoiceNumber, getFinancialYearStart, allocateInvoiceNumber };
