const Asset = require('../models/Asset');
const BrandKit = require('../models/BrandKit');
const Organization = require('../models/Organization');
const demoStore = require('../utils/demoStore');
const { validateQuotationData, quotationToInvoiceData } = require('../utils/quotation');
const { validateInvoiceTaxData, calculateInvoiceTotals } = require('../utils/gst');
const { allocateInvoiceNumber } = require('../utils/invoiceNumber');
const { buildInvoicePaymentReminder } = require('../utils/invoiceReminder');
const { validateDeliveryChallanData } = require('../utils/deliveryChallan');
const { validatePurchaseOrderData } = require('../utils/purchaseOrder');
const InventoryProduct = require('../models/InventoryProduct');
const Warehouse = require('../models/Warehouse');
const InventoryMovement = require('../models/InventoryMovement');
const { sendEmail, isSmtpConfigured } = require('../utils/email');
const { randomUUID } = require('crypto');

const paymentMethods = new Set(['cash', 'bank_transfer', 'upi', 'cheque', 'other']);

function getPaymentStatus(amountPaid, total) {
  if (amountPaid <= 0) return 'unpaid';
  return amountPaid >= total ? 'paid' : 'partial';
}

function normalizeLetterheadData(data) {
  if (!data || typeof data !== 'object') return null;

  const header = typeof data.header === 'string' ? data.header.trim() : '';
  const body = typeof data.body === 'string' ? data.body.trim() : '';
  const footer = typeof data.footer === 'string' ? data.footer.trim() : '';

  const companyName = typeof data.companyName === 'string' ? data.companyName.trim() : (header.split('\n')[0] || '');
  const addressLine = typeof data.addressLine === 'string' ? data.addressLine.trim() : (header.split('\n').slice(1).join('\n') || body || '');
  const contactInfo = typeof data.contactInfo === 'string' ? data.contactInfo.trim() : (body || footer || '');
  const footerNote = typeof data.footerNote === 'string' ? data.footerNote.trim() : (footer || '');

  if (!companyName || !addressLine || !contactInfo || !footerNote) {
    return null;
  }

  return {
    companyName,
    addressLine,
    contactInfo,
    footerNote,
  };
}

// GET /api/assets
const listAssets = async (req, res, next) => {
  try {
    const filter = { org: req.orgId };
    if (req.query.type) filter.type = req.query.type;
    const page = Math.max(1, Number.parseInt(req.query.page, 10) || 1);
    const limit = Math.min(100, Math.max(1, Number.parseInt(req.query.limit, 10) || 50));
    const [assets, total] = await Promise.all([
      Asset.find(filter)
      .populate('brandKit', 'name colors fonts logoUrl')
      .populate('createdBy', 'name')
      .sort('-updatedAt')
      .skip((page - 1) * limit)
      .limit(limit),
      Asset.countDocuments(filter),
    ]);
    res.setHeader('Cache-Control', 'private, no-store');
    res.json({
      items: assets,
      pagination: { page, limit, total, pages: Math.ceil(total / limit) },
    });
  } catch (err) {
    next(err);
  }
};

// POST /api/assets
const createAsset = async (req, res, next) => {
  try {
    const { brandKit, type, name, data } = req.body;
    if (!brandKit || !type) {
      res.status(400);
      throw new Error('brandKit and type are required');
    }
    const validTypes = ['card', 'letterhead', 'invoice', 'quotation', 'delivery-challan', 'purchase-order'];
    if (!validTypes.includes(type)) {
      res.status(400);
      throw new Error(`type must be one of: ${validTypes.join(', ')}`);
    }
    if (type === 'letterhead') {
      const normalized = normalizeLetterheadData(data);
      if (!normalized) {
        res.status(400);
        throw new Error('letterhead data must include companyName, addressLine, contactInfo, and footerNote');
      }
      req.body.data = normalized;
    }
    let assetData = data || {};
    if (type === 'invoice' && assetData.invoiceData !== undefined) {
      const validated = validateInvoiceTaxData(assetData.invoiceData);
      if (validated.error) {
        res.status(400);
        throw new Error(validated.error);
      }
      assetData = { ...assetData, invoiceData: validated.value };
    }
    let assetName = name;
    if (type === 'quotation') {
      const validated = validateQuotationData(assetData.quoteData);
      if (validated.error) {
        res.status(400);
        throw new Error(validated.error);
      }
      assetData = { quoteData: validated.value };
    }
    if (type === 'delivery-challan') {
      const validated = validateDeliveryChallanData(assetData.deliveryChallan);
      if (validated.error) {
        res.status(400);
        throw new Error(validated.error);
      }
      assetData = { deliveryChallan: validated.value };
    }
    if (type === 'purchase-order') {
      const validated = validatePurchaseOrderData(assetData.purchaseOrder);
      if (validated.error) {
        res.status(400);
        throw new Error(validated.error);
      }
      assetData = { purchaseOrder: validated.value };
    }
    // Verify brand kit belongs to org
    const kit = await BrandKit.findOne({ _id: brandKit, org: req.orgId });
    if (!kit) {
      res.status(404);
      throw new Error('Brand kit not found in your organization');
    }
    if (type === 'invoice') {
      const invoiceNumber = await allocateInvoiceNumber({ orgId: req.orgId, isDemo: req.user?.isDemo });
      const invoiceData = {
        ...(assetData.invoiceData || {}),
        invoiceNumber,
        amountPaid: 0,
        paymentStatus: 'unpaid',
        payments: [],
      };
      assetData = {
        ...assetData,
        invoiceData,
      };
      if (!assetName || assetName === 'Untitled Invoice') assetName = `Invoice ${invoiceNumber}`;
    }
    const asset = await Asset.create({
      org: req.orgId,
      brandKit: kit._id,
      type,
      name: assetName || undefined,
      data: assetData,
      createdBy: req.user._id,
    });
    res.status(201).json(asset);
  } catch (err) {
    next(err);
  }
};

// GET /api/assets/:id
const getAsset = async (req, res, next) => {
  try {
    const asset = await Asset.findOne({ _id: req.params.id, org: req.orgId })
      .populate('brandKit', 'name colors fonts logoUrl')
      .populate('createdBy', 'name email');
    if (!asset) {
      res.status(404);
      throw new Error('Asset not found');
    }
    res.json(asset);
  } catch (err) {
    next(err);
  }
};

// PUT /api/assets/:id
const updateAsset = async (req, res, next) => {
  try {
    const { name, data } = req.body;
    const asset = await Asset.findOne({ _id: req.params.id, org: req.orgId });
    if (!asset) {
      res.status(404);
      throw new Error('Asset not found');
    }
    if (asset.type === 'credit-note' && (name !== undefined || data !== undefined)) {
      res.status(409);
      throw new Error('Credit notes are immutable.');
    }
    if (asset.type === 'invoice' && await Asset.exists({
      org: req.orgId,
      type: 'credit-note',
      creditNoteSource: asset._id,
    })) {
      res.status(409);
      throw new Error('An invoice with a credit note cannot be edited.');
    }
    if (name !== undefined) asset.name = name;
    if (asset.type === 'letterhead' && data !== undefined) {
      const normalized = normalizeLetterheadData(data);
      if (!normalized) {
        res.status(400);
        throw new Error('letterhead data must include companyName, addressLine, contactInfo, and footerNote');
      }
      asset.data = normalized;
    } else if (asset.type === 'quotation' && data !== undefined) {
      if (asset.data?.quoteData?.convertedTo) {
        res.status(409);
        throw new Error('A converted quotation cannot be edited.');
      }
      const validated = validateQuotationData(data.quoteData);
      if (validated.error) {
        res.status(400);
        throw new Error(validated.error);
      }
      asset.data = { quoteData: validated.value };
    } else if (asset.type === 'delivery-challan' && data !== undefined) {
      const validated = validateDeliveryChallanData(data.deliveryChallan);
      if (validated.error) {
        res.status(400);
        throw new Error(validated.error);
      }
      asset.data = { deliveryChallan: validated.value };
    } else if (asset.type === 'purchase-order' && data !== undefined) {
      const validated = validatePurchaseOrderData(data.purchaseOrder);
      if (validated.error) {
        res.status(400);
        throw new Error(validated.error);
      }
      asset.data = { purchaseOrder: validated.value };
    } else if (asset.type === 'sales-order' && data !== undefined) {
      res.status(400);
      throw new Error('Sales order details cannot be edited after conversion.');
    } else if (asset.type === 'invoice' && data !== undefined && data.invoiceData !== undefined) {
      const validated = validateInvoiceTaxData(data.invoiceData);
      if (validated.error) {
        res.status(400);
        throw new Error(validated.error);
      }
      const invoiceData = { ...validated.value };
      if (asset.data?.invoiceData?.invoiceNumber) {
        invoiceData.invoiceNumber = asset.data.invoiceData.invoiceNumber;
      } else {
        delete invoiceData.invoiceNumber;
      }
      const amountPaid = Number(asset.data?.invoiceData?.amountPaid) || 0;
      const invoiceTotal = calculateInvoiceTotals(invoiceData).total;
      if (amountPaid > invoiceTotal) {
        res.status(400);
        throw new Error('Invoice total cannot be lower than payments already recorded.');
      }
      invoiceData.amountPaid = amountPaid;
      invoiceData.payments = Array.isArray(asset.data?.invoiceData?.payments)
        ? asset.data.invoiceData.payments
        : [];
      invoiceData.paymentStatus = getPaymentStatus(amountPaid, invoiceTotal);
      asset.data = { ...data, invoiceData };
      const updated = await Asset.findOneAndUpdate(
        { _id: asset._id, org: req.orgId, updatedAt: asset.updatedAt },
        { $set: { name: asset.name, data: asset.data }, $unset: { exportUrl: 1 } },
        { new: true }
      );
      if (!updated) {
        res.status(409);
        throw new Error('Invoice changed while saving. Reload and try again.');
      }
      return res.json(updated);
    } else if (data !== undefined) {
      asset.data = data;
    }
    await asset.save();
    res.json(asset);
  } catch (err) {
    next(err);
  }
};

// DELETE /api/assets/:id
const deleteAsset = async (req, res, next) => {
  try {
    const asset = await Asset.findOne({ _id: req.params.id, org: req.orgId });
    if (!asset) {
      res.status(404);
      throw new Error('Asset not found');
    }
    if (asset.type === 'credit-note') {
      res.status(409);
      throw new Error('Credit notes are immutable and cannot be deleted.');
    }
    if (asset.type === 'invoice' && await Asset.exists({
      org: req.orgId,
      type: 'credit-note',
      creditNoteSource: asset._id,
    })) {
      res.status(409);
      throw new Error('An invoice with a credit note cannot be deleted.');
    }
    await Asset.deleteOne({ _id: asset._id, org: req.orgId });
    res.json({ message: 'Asset deleted' });
  } catch (err) {
    next(err);
  }
};

async function findSalesAsset(req, assetId, type) {
  if (req.user?.isDemo) {
    const asset = demoStore.findDemoAsset(assetId);
    return asset?.type === type ? asset : null;
  }
  return Asset.findOne({ _id: assetId, org: req.orgId, type });
}

const convertQuoteToOrder = async (req, res, next) => {
  try {
    const quote = await findSalesAsset(req, req.params.id, 'quotation');
    if (!quote) {
      res.status(404);
      throw new Error('Quotation not found.');
    }
    const quoteData = quote.data?.quoteData;
    if (quoteData?.convertedTo) {
      res.status(409);
      throw new Error('This quotation has already been converted.');
    }
    if (!quoteData) {
      res.status(400);
      throw new Error('Quotation details are missing.');
    }
    if (quoteData?.status !== 'accepted') {
      res.status(400);
      throw new Error('Mark the quotation as accepted before converting it.');
    }

    const orderData = { ...quoteData, status: 'open', sourceAsset: quote._id };
    const orderPayload = {
      brandKit: quote.brandKit?._id || quote.brandKit,
      type: 'sales-order',
      name: `Sales Order - ${quoteData.customerName}`,
      data: { quoteData: orderData },
    };
    const order = req.user?.isDemo
      ? demoStore.createDemoAsset(orderPayload)
      : await Asset.create({ ...orderPayload, org: req.orgId, createdBy: req.user._id });

    quote.data = {
      ...quote.data,
      quoteData: { ...quoteData, status: 'converted', convertedTo: order._id },
    };
    if (req.user?.isDemo) demoStore.updateDemoAsset(quote._id, { data: quote.data });
    else await quote.save();
    res.status(201).json(order);
  } catch (err) {
    next(err);
  }
};

const convertOrderToInvoice = async (req, res, next) => {
  try {
    const order = await findSalesAsset(req, req.params.id, 'sales-order');
    if (!order) {
      res.status(404);
      throw new Error('Sales order not found.');
    }
    const quoteData = order.data?.quoteData;
    if (!quoteData) {
      res.status(400);
      throw new Error('Sales order details are missing.');
    }
    if (quoteData?.convertedToInvoice) {
      res.status(409);
      throw new Error('This sales order has already been converted to an invoice.');
    }
    const invoiceNumber = await allocateInvoiceNumber({ orgId: req.orgId, isDemo: req.user?.isDemo });
    const baseInvoiceData = quotationToInvoiceData(quoteData);
    const seller = req.user?.isDemo
      ? demoStore.getDemoOrg()
      : await Organization.findById(req.orgId).select('name sellerStateCode sellerGstin sellerUpiId').lean();
    const invoicePayload = {
      brandKit: order.brandKit?._id || order.brandKit,
      type: 'invoice',
      name: `Invoice ${invoiceNumber} - ${quoteData.customerName}`,
      data: {
        invoiceData: {
          ...baseInvoiceData,
          invoiceNumber,
          supplierName: seller?.name || '',
          supplierStateCode: seller?.sellerStateCode || '',
          supplierGstin: seller?.sellerGstin || '',
          sellerUpiId: seller?.sellerUpiId || '',
          amountPaid: 0,
          paymentStatus: 'unpaid',
          payments: [],
        },
      },
    };
    const invoice = req.user?.isDemo
      ? demoStore.createDemoAsset(invoicePayload)
      : await Asset.create({ ...invoicePayload, org: req.orgId, createdBy: req.user._id });

    order.data = { ...order.data, quoteData: { ...quoteData, convertedToInvoice: invoice._id } };
    if (req.user?.isDemo) demoStore.updateDemoAsset(order._id, { data: order.data });
    else await order.save();
    res.status(201).json(invoice);
  } catch (err) {
    next(err);
  }
};

const recordInvoicePayment = async (req, res, next) => {
  try {
    const amount = Number(req.body?.amount);
    const roundedAmount = Math.round((amount + Number.EPSILON) * 100) / 100;
    const method = req.body?.method;
    const paidAt = req.body?.paidAt;
    const reference = typeof req.body?.reference === 'string' ? req.body.reference.trim() : '';

    if (!Number.isFinite(amount) || !Number.isFinite(roundedAmount) || roundedAmount <= 0) {
      res.status(400);
      throw new Error('Payment amount must be greater than zero.');
    }
    if (!paymentMethods.has(method)) {
      res.status(400);
      throw new Error('Choose a valid payment method.');
    }
    const paidDate = typeof paidAt === 'string' ? new Date(`${paidAt}T00:00:00.000Z`) : null;
    if (typeof paidAt !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(paidAt)
      || Number.isNaN(paidDate?.getTime())
      || paidDate.toISOString().slice(0, 10) !== paidAt) {
      res.status(400);
      throw new Error('Enter a valid payment date.');
    }
    if (reference.length > 120) {
      res.status(400);
      throw new Error('Payment reference must be 120 characters or fewer.');
    }

    const invoice = req.user?.isDemo
      ? demoStore.findDemoAsset(req.params.id)
      : await Asset.findOne({ _id: req.params.id, org: req.orgId, type: 'invoice' });
    if (!invoice || invoice.type !== 'invoice') {
      res.status(404);
      throw new Error('Invoice not found.');
    }
    const hasCreditNote = req.user?.isDemo
      ? Boolean(invoice.data?.invoiceData?.reversedByCreditNote)
      : await Asset.exists({ org: req.orgId, type: 'credit-note', creditNoteSource: invoice._id });
    if (hasCreditNote) {
      res.status(409);
      throw new Error('A credit note has reversed this invoice; no further payments can be recorded.');
    }

    const invoiceData = invoice.data?.invoiceData || {};
    const totals = calculateInvoiceTotals(invoiceData);
    const amountPaid = Number(invoiceData.amountPaid) || 0;
    const balance = Math.round((totals.total - amountPaid + Number.EPSILON) * 100) / 100;
    if (roundedAmount > balance) {
      res.status(400);
      throw new Error(`Payment exceeds the outstanding balance of ₹${balance.toFixed(2)}.`);
    }

    const newAmountPaid = Math.round((amountPaid + roundedAmount + Number.EPSILON) * 100) / 100;
    const payment = {
      id: randomUUID(),
      amount: roundedAmount,
      method,
      paidAt: new Date(`${paidAt}T00:00:00.000Z`).toISOString(),
      reference,
      createdBy: req.user?._id,
    };
    const nextInvoiceData = {
      ...invoiceData,
      amountPaid: newAmountPaid,
      paymentStatus: getPaymentStatus(newAmountPaid, totals.total),
      payments: [...(Array.isArray(invoiceData.payments) ? invoiceData.payments : []), payment],
    };
    const nextData = { ...invoice.data, invoiceData: nextInvoiceData };

    let updated;
    if (req.user?.isDemo) {
      demoStore.updateDemoAsset(invoice._id, { data: nextData });
      updated = demoStore.findDemoAsset(invoice._id);
    } else {
      updated = await Asset.findOneAndUpdate(
        { _id: invoice._id, org: req.orgId, type: 'invoice', updatedAt: invoice.updatedAt },
        { $set: { data: nextData }, $unset: { exportUrl: 1 } },
        { new: true }
      );
      if (!updated) {
        res.status(409);
        throw new Error('Invoice changed while recording the payment. Reload and try again.');
      }
    }
    res.status(201).json(updated);
  } catch (err) {
    next(err);
  }
};

const sendInvoicePaymentReminder = async (req, res, next) => {
  try {
    const invoice = req.user?.isDemo
      ? demoStore.findDemoAsset(req.params.id)
      : await Asset.findOne({ _id: req.params.id, org: req.orgId, type: 'invoice' });
    if (!invoice || invoice.type !== 'invoice') {
      res.status(404);
      throw new Error('Invoice not found.');
    }
    const hasCreditNote = req.user?.isDemo
      ? Boolean(invoice.data?.invoiceData?.reversedByCreditNote)
      : await Asset.exists({ org: req.orgId, type: 'credit-note', creditNoteSource: invoice._id });
    if (hasCreditNote) {
      res.status(409);
      throw new Error('A credit note has reversed this invoice; a payment reminder cannot be sent.');
    }

    const seller = req.user?.isDemo
      ? demoStore.getDemoOrg()
      : await Organization.findById(req.orgId).select('name').lean();
    const reminder = buildInvoicePaymentReminder(invoice.data?.invoiceData || {}, seller?.name);
    if (reminder.error) {
      res.status(reminder.status);
      throw new Error(reminder.error);
    }

    const hasSmtp = isSmtpConfigured();
    if (!hasSmtp && process.env.NODE_ENV === 'production') {
      res.status(503);
      throw new Error('Email delivery is not configured. Set SMTP_HOST, SMTP_USER, and SMTP_PASS to send reminders.');
    }

    await sendEmail(reminder.value);
    res.json({
      message: hasSmtp
        ? `Payment reminder emailed to ${reminder.value.to}.`
        : 'Payment reminder added to the development email inbox.',
    });
  } catch (err) {
    next(err);
  }
};

const updateSalesOrderStatus = async (req, res, next) => {
  try {
    const order = req.user?.isDemo
      ? demoStore.findDemoAsset(req.params.id)
      : await Asset.findOne({ _id: req.params.id, org: req.orgId, type: 'sales-order' });
    if (!order || order.type !== 'sales-order') return res.status(404).json({ message: 'Sales order not found.' });

    const allowed = new Set(['Quoted', 'Confirmed', 'Packed', 'Dispatched', 'Delivered']);
    const status = typeof req.body?.status === 'string' ? req.body.status : '';
    if (!allowed.has(status)) return res.status(400).json({ message: 'Choose a valid sales order status.' });
    const trackingNumber = typeof req.body?.trackingNumber === 'string' ? req.body.trackingNumber.trim().slice(0, 80) : '';
    const carrier = typeof req.body?.carrier === 'string' ? req.body.carrier.trim().slice(0, 160) : '';
    const ewayBill = typeof req.body?.ewayBill === 'string' ? req.body.ewayBill.trim().slice(0, 30) : '';

    const quoteData = order.data?.quoteData || {};
    const previousStatus = quoteData.pipelineStatus || 'Quoted';
    const nextData = {
      ...order.data,
      quoteData: {
        ...quoteData,
        pipelineStatus: status,
        trackingNumber,
        carrier,
        ewayBill,
        statusTimeline: [
          ...(Array.isArray(quoteData.statusTimeline) ? quoteData.statusTimeline : []),
          ...(previousStatus === status ? [] : [{ status, at: new Date().toISOString() }]),
        ],
      },
    };

    if (status === 'Dispatched' && previousStatus !== 'Dispatched') {
      if (req.user?.isDemo) {
        for (const item of quoteData.lineItems || []) {
          if (!item.sku) continue;
          const inventory = demoStore.getDemoInventory(req.orgId);
          const product = inventory.products.find((candidate) => candidate.sku === item.sku);
          const warehouse = inventory.warehouses[0];
          if (product && warehouse) {
            demoStore.recordDemoInventoryMovement(product._id, warehouse._id, {
              type: 'out',
              quantity: Number(item.quantity) || 0,
              reason: `Dispatched sales order ${order.name || ''}`,
              referenceType: 'sales-order',
              referenceId: String(order._id),
            });
          }
        }
      } else {
        const warehouse = await Warehouse.findOne({ org: req.orgId, active: true }).sort('createdAt');
        if (warehouse) {
          for (const item of quoteData.lineItems || []) {
            if (!item.sku) continue;
            const product = await InventoryProduct.findOne({ org: req.orgId, sku: item.sku, active: true });
            if (!product) continue;
            const previous = await InventoryMovement.findOne({
              org: req.orgId,
              product: product._id,
              warehouse: warehouse._id,
            }).sort('-createdAt');
            const quantity = Number(item.quantity) || 0;
            const balanceAfter = (previous?.balanceAfter || 0) - quantity;
            if (balanceAfter < 0) continue;
            await InventoryMovement.create({
              org: req.orgId,
              product: product._id,
              warehouse: warehouse._id,
              type: 'out',
              quantity,
              reason: `Dispatched sales order ${order.name || ''}`,
              referenceType: 'sales-order',
              referenceId: String(order._id),
              balanceAfter,
              createdBy: req.user._id,
            });
          }
        }
      }
    }

    if (req.user?.isDemo) {
      demoStore.updateDemoAsset(order._id, { data: nextData });
      return res.json(demoStore.findDemoAsset(order._id));
    }
    const updated = await Asset.findOneAndUpdate(
      { _id: order._id, org: req.orgId, type: 'sales-order' },
      { $set: { data: nextData }, $unset: { exportUrl: 1 } },
      { new: true }
    );
    res.json(updated);
  } catch (err) {
    next(err);
  }
};

module.exports = {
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
};
