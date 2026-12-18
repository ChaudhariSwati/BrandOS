const Asset = require('../models/Asset');
const Organization = require('../models/Organization');
const InventoryProduct = require('../models/InventoryProduct');
const InventoryMovement = require('../models/InventoryMovement');
const Party = require('../models/Party');
const LedgerEntry = require('../models/LedgerEntry');
const demoStore = require('../utils/demoStore');
const { calculateInvoiceTotals } = require('../utils/gst');

function csvEscape(value) {
  const text = value === null || value === undefined ? '' : String(value);
  return /[",\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
}

function csv(rows) {
  return rows.map((row) => row.map(csvEscape).join(',')).join('\n');
}

async function getReportData(req) {
  if (req.user?.isDemo) {
    const assets = demoStore.getDemoAssets();
    const inventory = demoStore.getDemoInventory(req.orgId);
    const invoices = assets.filter((asset) => asset.type === 'invoice');
    const sales = invoices.map((asset) => {
      const data = asset.data?.invoiceData || {};
      const totals = calculateInvoiceTotals(data);
      return {
        invoiceNumber: data.invoiceNumber || '',
        customerName: data.customerName || '',
        date: asset.createdAt,
        taxable: totals.taxableSubtotal,
        cgst: totals.cgst,
        sgst: totals.sgst,
        igst: totals.igst,
        total: totals.total,
        paid: Number(data.amountPaid) || 0,
      };
    });
    const stockValuation = inventory.products.reduce((sum, product) =>
      sum + Number(product.quantity || 0) * Number(product.costPrice || 0), 0);
    const receivables = sales.map((sale) => ({
      invoiceNumber: sale.invoiceNumber,
      customerName: sale.customerName,
      balance: Math.max(0, sale.total - sale.paid),
    })).filter((row) => row.balance > 0);
    return { sales, stockValuation, receivables };
  }

  const [invoices, products, movements, parties, ledger] = await Promise.all([
    Asset.find({ org: req.orgId, type: 'invoice' }).sort('-createdAt').lean(),
    InventoryProduct.find({ org: req.orgId, active: true }).lean(),
    InventoryMovement.aggregate([
      { $match: { org: req.orgId } },
      { $sort: { createdAt: -1 } },
      { $group: { _id: { product: '$product', warehouse: '$warehouse' }, balanceAfter: { $first: '$balanceAfter' } } },
    ]),
    Party.find({ org: req.orgId }).lean(),
    LedgerEntry.find({ org: req.orgId }).sort('-entryDate').lean(),
  ]);
  const sales = invoices.map((asset) => {
    const data = asset.data?.invoiceData || {};
    const totals = calculateInvoiceTotals(data);
    return {
      invoiceNumber: data.invoiceNumber || '',
      customerName: data.customerName || '',
      date: asset.createdAt,
      taxable: totals.taxableSubtotal,
      cgst: totals.cgst,
      sgst: totals.sgst,
      igst: totals.igst,
      total: totals.total,
      paid: Number(data.amountPaid) || 0,
    };
  });
  const latestStock = new Map();
  movements.forEach((movement) => latestStock.set(String(movement._id.product), (latestStock.get(String(movement._id.product)) || 0) + movement.balanceAfter));
  const stockValuation = products.reduce((sum, product) =>
    sum + (latestStock.get(String(product._id)) || 0) * Number(product.costPrice || 0), 0);
  const receivables = sales.map((sale) => ({
    invoiceNumber: sale.invoiceNumber,
    customerName: sale.customerName,
    balance: Math.max(0, sale.total - sale.paid),
  })).filter((row) => row.balance > 0);
  return { sales, stockValuation, receivables, parties: parties.length, ledgerEntries: ledger.length };
}

async function getReports(req, res, next) {
  try {
    const data = await getReportData(req);
    res.json({
      sales: data.sales,
      gst: data.sales.reduce((sum, sale) => ({
        taxable: sum.taxable + sale.taxable,
        cgst: sum.cgst + sale.cgst,
        sgst: sum.sgst + sale.sgst,
        igst: sum.igst + sale.igst,
      }), { taxable: 0, cgst: 0, sgst: 0, igst: 0 }),
      stockValuation: data.stockValuation,
      receivables: data.receivables,
      receivablesTotal: data.receivables.reduce((sum, row) => sum + row.balance, 0),
    });
  } catch (err) {
    next(err);
  }
}

async function exportReports(req, res, next) {
  try {
    const data = await getReportData(req);
    const report = req.params.report;
    let rows;
    let filename;
    if (report === 'gstr1') {
      rows = [
        ['Invoice number', 'Customer', 'Taxable amount', 'CGST', 'SGST', 'IGST', 'Total'],
        ...data.sales.map((sale) => [sale.invoiceNumber, sale.customerName, sale.taxable, sale.cgst, sale.sgst, sale.igst, sale.total]),
      ];
      filename = 'gstr1-sales.csv';
    } else if (report === 'receivables') {
      rows = [
        ['Invoice number', 'Customer', 'Outstanding'],
        ...data.receivables.map((row) => [row.invoiceNumber, row.customerName, row.balance]),
      ];
      filename = 'receivables.csv';
    } else if (report === 'sales') {
      rows = [
        ['Invoice number', 'Customer', 'Date', 'Taxable amount', 'CGST', 'SGST', 'IGST', 'Total', 'Paid'],
        ...data.sales.map((sale) => [sale.invoiceNumber, sale.customerName, sale.date, sale.taxable, sale.cgst, sale.sgst, sale.igst, sale.total, sale.paid]),
      ];
      filename = 'sales.csv';
    } else if (report === 'stock') {
      rows = [['Stock valuation', data.stockValuation]];
      filename = 'stock-valuation.csv';
    } else {
      return res.status(400).json({ message: 'Choose sales, gstr1, stock, or receivables report.' });
    }
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
    res.send(csv(rows));
  } catch (err) {
    next(err);
  }
}

module.exports = { getReports, exportReports };
