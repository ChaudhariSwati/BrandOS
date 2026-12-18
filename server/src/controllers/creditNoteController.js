const Asset = require('../models/Asset');
const demoStore = require('../utils/demoStore');
const { calculateInvoiceTotals } = require('../utils/gst');
const { allocateCreditNoteNumber } = require('../utils/creditNoteNumber');

const createCreditNote = async (req, res, next) => {
  try {
    const invoice = req.user?.isDemo
      ? demoStore.findDemoAsset(req.params.id)
      : await Asset.findOne({ _id: req.params.id, org: req.orgId, type: 'invoice' });
    if (!invoice || invoice.type !== 'invoice') {
      res.status(404);
      throw new Error('Invoice not found.');
    }

    const reason = typeof req.body?.reason === 'string' ? req.body.reason.trim() : '';
    if (reason.length < 3 || reason.length > 500) {
      res.status(400);
      throw new Error('Enter a credit note reason between 3 and 500 characters.');
    }

    const invoiceData = invoice.data?.invoiceData;
    if (!invoiceData || !Array.isArray(invoiceData.lineItems) || !invoiceData.lineItems.length) {
      res.status(400);
      throw new Error('Invoice details are missing; a credit note cannot be created.');
    }
    const total = calculateInvoiceTotals(invoiceData).total;
    if (!Number.isFinite(total) || total <= 0) {
      res.status(400);
      throw new Error('Invoice total must be positive to create a credit note.');
    }

    if (req.user?.isDemo) {
      const duplicate = demoStore.getDemoAssets().find((asset) =>
        asset.type === 'credit-note' && asset.data?.invoiceData?.originalInvoiceId === invoice._id);
      if (duplicate) {
        res.status(409);
        throw new Error('A full credit note already exists for this invoice.');
      }
    } else {
      const duplicate = await Asset.findOne({
        org: req.orgId,
        type: 'credit-note',
        creditNoteSource: invoice._id,
      }).select('_id');
      if (duplicate) {
        res.status(409);
        throw new Error('A full credit note already exists for this invoice.');
      }
    }

    const creditNoteNumber = await allocateCreditNoteNumber({
      orgId: req.orgId,
      isDemo: !!req.user?.isDemo,
    });
    const sourceInvoiceId = String(invoice._id);
    const creditNoteData = {
      ...invoiceData,
      documentType: 'credit-note',
      creditNoteNumber,
      originalInvoiceId: sourceInvoiceId,
      originalInvoiceNumber: invoiceData.invoiceNumber || '',
      creditNoteReason: reason,
      creditNoteDate: new Date().toISOString().slice(0, 10),
      amountPaid: 0,
      paymentStatus: 'unpaid',
      payments: [],
    };
    const payload = {
      brandKit: invoice.brandKit?._id || invoice.brandKit,
      type: 'credit-note',
      name: `Credit Note ${creditNoteNumber} - ${invoiceData.customerName || 'Customer'}`,
      creditNoteSource: invoice._id,
      data: { invoiceData: creditNoteData },
    };

    let creditNote;
    if (req.user?.isDemo) {
      creditNote = demoStore.createDemoAsset(payload);
    } else {
      try {
        creditNote = await Asset.create({
          ...payload,
          org: req.orgId,
          createdBy: req.user._id,
        });
      } catch (error) {
        if (error.code !== 11000) throw error;
        res.status(409);
        throw new Error('A full credit note already exists for this invoice.');
      }
      const sourceUpdate = await Asset.updateOne(
        { _id: invoice._id, org: req.orgId, type: 'invoice' },
        {
          $set: {
            'data.invoiceData.reversedByCreditNote': creditNoteNumber,
            'data.invoiceData.paymentStatus': 'reversed',
          },
          $unset: { exportUrl: 1 },
        },
      );
      if (!sourceUpdate.matchedCount) {
        await Asset.deleteOne({ _id: creditNote._id, org: req.orgId });
        res.status(409);
        throw new Error('Invoice changed while creating the credit note. Reload and try again.');
      }
    }
    if (req.user?.isDemo) {
      const currentInvoice = demoStore.findDemoAsset(invoice._id);
      if (!currentInvoice) {
        demoStore.deleteDemoAsset(creditNote._id);
        res.status(409);
        throw new Error('Invoice changed while creating the credit note. Reload and try again.');
      }
      demoStore.updateDemoAsset(invoice._id, {
        data: {
          ...currentInvoice.data,
          invoiceData: {
            ...currentInvoice.data.invoiceData,
            reversedByCreditNote: creditNoteNumber,
            paymentStatus: 'reversed',
          },
        },
      });
    }
    res.status(201).json(creditNote);
  } catch (error) {
    next(error);
  }
};

module.exports = { createCreditNote };
