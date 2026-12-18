const { randomUUID, timingSafeEqual } = require('crypto');
const Asset = require('../models/Asset');
const RecurringInvoice = require('../models/RecurringInvoice');
const { allocateInvoiceNumber } = require('../utils/invoiceNumber');
const { getNextOccurrence, validateRecurringSchedule } = require('../utils/recurringInvoice');

const CLAIM_LEASE_MS = 5 * 60 * 1000;
const MAX_SCHEDULES_PER_RUN = 50;

function rejectDemo(req, res) {
  if (!req.user?.isDemo) return;
  res.status(403);
  const error = new Error('Recurring invoice automation is not available in demo mode.');
  error.status = 403;
  throw error;
}

async function findOwnedInvoice(req, res) {
  rejectDemo(req, res);
  const invoice = await Asset.findOne({ _id: req.params.id, org: req.orgId, type: 'invoice' });
  if (!invoice) {
    res.status(404);
    throw new Error('Invoice not found.');
  }
  return invoice;
}

const getRecurringSchedule = async (req, res, next) => {
  try {
    await findOwnedInvoice(req, res);
    const schedule = await RecurringInvoice.findOne({
      org: req.orgId,
      sourceInvoice: req.params.id,
    }).lean();
    res.json({
      schedule: schedule ? {
        frequency: schedule.frequency,
        nextRunAt: schedule.nextRunAt.toISOString().slice(0, 10),
        endsAt: schedule.endsAt ? schedule.endsAt.toISOString().slice(0, 10) : '',
        status: schedule.status,
      } : null,
    });
  } catch (error) {
    next(error);
  }
};

const saveRecurringSchedule = async (req, res, next) => {
  try {
    await findOwnedInvoice(req, res);
    const validation = validateRecurringSchedule(req.body);
    if (validation.error) {
      res.status(400);
      throw new Error(validation.error);
    }
    const schedule = await RecurringInvoice.findOneAndUpdate(
      { org: req.orgId, sourceInvoice: req.params.id },
      {
        $set: { ...validation.value, status: 'active' },
        $unset: { claimToken: 1, leaseUntil: 1 },
      },
      { new: true, upsert: true, runValidators: true, setDefaultsOnInsert: true },
    );
    res.json({
      schedule: {
        frequency: schedule.frequency,
        nextRunAt: schedule.nextRunAt.toISOString().slice(0, 10),
        endsAt: schedule.endsAt ? schedule.endsAt.toISOString().slice(0, 10) : '',
        status: schedule.status,
      },
    });
  } catch (error) {
    next(error);
  }
};

const deleteRecurringSchedule = async (req, res, next) => {
  try {
    await findOwnedInvoice(req, res);
    await RecurringInvoice.findOneAndDelete({ org: req.orgId, sourceInvoice: req.params.id });
    res.json({ message: 'Recurring schedule removed.' });
  } catch (error) {
    next(error);
  }
};

async function processDueRecurringInvoices({ now = new Date(), limit = MAX_SCHEDULES_PER_RUN } = {}) {
  const result = { generated: 0, alreadyGenerated: 0, completed: 0, failed: 0 };
  const failedScheduleIds = [];
  for (let index = 0; index < limit; index += 1) {
    const claimToken = randomUUID();
    const schedule = await RecurringInvoice.findOneAndUpdate(
      {
        nextRunAt: { $lte: now },
        ...(failedScheduleIds.length ? { _id: { $nin: failedScheduleIds } } : {}),
        $or: [
          { status: 'active' },
          { status: 'processing', leaseUntil: { $lte: now } },
        ],
      },
      {
        $set: {
          status: 'processing',
          claimToken,
          leaseUntil: new Date(now.getTime() + CLAIM_LEASE_MS),
        },
      },
      { new: true, sort: { nextRunAt: 1 } },
    );
    if (!schedule) break;

    try {
      const sourceInvoice = await Asset.findOne({
        _id: schedule.sourceInvoice,
        org: schedule.org,
        type: 'invoice',
      }).populate('brandKit');
      if (!sourceInvoice) {
        await RecurringInvoice.updateOne(
          { _id: schedule._id, claimToken },
          { $set: { status: 'completed' }, $unset: { claimToken: 1, leaseUntil: 1 } },
        );
        result.completed += 1;
        continue;
      }
      if (sourceInvoice.data?.invoiceData?.reversedByCreditNote) {
        await RecurringInvoice.updateOne(
          { _id: schedule._id, claimToken },
          { $set: { status: 'completed' }, $unset: { claimToken: 1, leaseUntil: 1 } },
        );
        result.completed += 1;
        continue;
      }

      const occurrenceDate = schedule.nextRunAt.toISOString().slice(0, 10);
      const recurrenceKey = `${schedule._id}:${occurrenceDate}`;
      let generated = await Asset.findOne({ org: schedule.org, recurrenceKey });
      let created = false;
      if (!generated) {
        const invoiceNumber = await allocateInvoiceNumber({ orgId: schedule.org });
        const sourceData = sourceInvoice.data || {};
        const sourceInvoiceData = sourceData.invoiceData || {};
        const customer = sourceInvoiceData.customerName || 'Customer';
        try {
          generated = await Asset.create({
            org: schedule.org,
            brandKit: sourceInvoice.brandKit?._id || sourceInvoice.brandKit,
            createdBy: sourceInvoice.createdBy,
            type: 'invoice',
            name: `Invoice ${invoiceNumber} - ${customer}`,
            recurrenceKey,
            data: {
              ...sourceData,
              invoiceData: {
                ...sourceInvoiceData,
                invoiceNumber,
                amountPaid: 0,
                paymentStatus: 'unpaid',
                payments: [],
              },
            },
          });
          created = true;
        } catch (error) {
          if (error.code !== 11000) throw error;
          generated = await Asset.findOne({ org: schedule.org, recurrenceKey });
          if (!generated) throw error;
        }
      }
      if (created) result.generated += 1;
      else if (generated) result.alreadyGenerated += 1;

      const nextRunAt = getNextOccurrence(schedule);
      const completed = schedule.endsAt && nextRunAt > schedule.endsAt;
      await RecurringInvoice.findOneAndUpdate(
        { _id: schedule._id, claimToken },
        {
          $set: {
            nextRunAt,
            lastRunAt: now,
            status: completed ? 'completed' : 'active',
          },
          $unset: { claimToken: 1, leaseUntil: 1 },
        },
      );
      if (completed) result.completed += 1;
    } catch (error) {
      failedScheduleIds.push(schedule._id);
      await RecurringInvoice.updateOne(
        { _id: schedule._id, claimToken },
        { $set: { status: 'active' }, $unset: { claimToken: 1, leaseUntil: 1 } },
      );
      console.error('Recurring invoice generation failed:', schedule._id.toString(), error.message);
      result.failed += 1;
    }
  }
  return result;
}

const runRecurringInvoiceCron = async (req, res, next) => {
  try {
    const secret = process.env.CRON_SECRET;
    if (!secret) {
      res.status(503);
      throw new Error('CRON_SECRET is not configured.');
    }
    const authorization = req.get('authorization') || '';
    const expected = `Bearer ${secret}`;
    const actualBuffer = Buffer.from(authorization);
    const expectedBuffer = Buffer.from(expected);
    if (actualBuffer.length !== expectedBuffer.length || !timingSafeEqual(actualBuffer, expectedBuffer)) {
      res.status(401);
      throw new Error('Unauthorized cron request.');
    }

    if (!process.env.MONGO_URI) {
      res.status(503);
      throw new Error('MONGO_URI is required to process recurring invoices.');
    }
    const mongoose = require('mongoose');
    if (mongoose.connection.readyState !== 1) await require('../config/db')();
    if (mongoose.connection.readyState !== 1) {
      res.status(503);
      throw new Error('MongoDB is unavailable; recurring invoices were not processed.');
    }

    const result = await processDueRecurringInvoices();
    if (result.failed) {
      res.status(500);
      return res.json({ message: 'Some recurring invoices could not be generated.', ...result });
    }
    res.json(result);
  } catch (error) {
    next(error);
  }
};

module.exports = {
  getRecurringSchedule,
  saveRecurringSchedule,
  deleteRecurringSchedule,
  processDueRecurringInvoices,
  runRecurringInvoiceCron,
};
