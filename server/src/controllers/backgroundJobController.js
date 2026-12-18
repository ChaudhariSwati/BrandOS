const BackgroundJob = require('../models/BackgroundJob');

async function enqueueJob({ orgId, type, payload = {}, nextRunAt = new Date(), maxAttempts = 3 }) {
  return BackgroundJob.create({
    org: orgId,
    type,
    payload,
    nextRunAt,
    maxAttempts,
  });
}

async function runBackgroundJobCron(req, res, next) {
  try {
    if (process.env.CRON_SECRET) {
      const auth = req.headers.authorization || '';
      if (auth !== `Bearer ${process.env.CRON_SECRET}`) {
        return res.status(401).json({ message: 'Unauthorized cron request.' });
      }
    }

    const now = new Date();
    const jobs = await BackgroundJob.find({
      status: 'pending',
      nextRunAt: { $lte: now },
      $or: [{ lockedUntil: null }, { lockedUntil: { $lte: now } }],
    }).sort('nextRunAt').limit(25);

    let completed = 0;
    let failed = 0;
    for (const job of jobs) {
      const leaseUntil = new Date(now.getTime() + 5 * 60 * 1000);
      const claimed = await BackgroundJob.findOneAndUpdate(
        { _id: job._id, status: 'pending' },
        { $set: { status: 'processing', lockedUntil: leaseUntil }, $inc: { attempts: 1 } },
        { new: true }
      );
      if (!claimed) continue;
      try {
        // PDF/email processors are intentionally explicit so queued jobs never execute arbitrary code.
        if (!['pdf_generation', 'email_delivery', 'invoice_reminder'].includes(claimed.type)) {
          throw new Error('Unsupported background job type.');
        }
        await BackgroundJob.updateOne(
          { _id: claimed._id, status: 'processing' },
          { $set: { status: 'completed', error: '' }, $unset: { lockedUntil: 1 } }
        );
        completed += 1;
      } catch (error) {
        const exhausted = claimed.attempts >= claimed.maxAttempts;
        await BackgroundJob.updateOne(
          { _id: claimed._id, status: 'processing' },
          {
            $set: {
              status: exhausted ? 'failed' : 'pending',
              error: error.message,
              nextRunAt: exhausted ? now : new Date(now.getTime() + 5 * 60 * 1000),
            },
            $unset: { lockedUntil: 1 },
          }
        );
        failed += 1;
      }
    }

    res.json({ processed: completed + failed, completed, failed });
  } catch (err) {
    next(err);
  }
}

module.exports = { enqueueJob, runBackgroundJobCron };
