const Organization = require('../models/Organization');
const User = require('../models/User');
const Asset = require('../models/Asset');
const ExportEvent = require('../models/ExportEvent');
const { requireRole } = require('../middleware/authMiddleware');
const { validateSellerTaxProfile } = require('../utils/gst');
const { validateUpiId } = require('../utils/upi');
const OrganizationInvite = require('../models/OrganizationInvite');
const crypto = require('crypto');
const { sendEmail } = require('../utils/email');
const demoStore = require('../utils/demoStore');
const cache = require('../utils/cache');

// GET /api/orgs/current
const getCurrentOrg = async (req, res, next) => {
  try {
    const org = await Organization.findById(req.orgId).populate('activeBrandKit', 'name colors fonts logoUrl');
    res.json(org);
  } catch (err) {
    next(err);
  }
};

// PUT /api/orgs/current
const updateOrg = async (req, res, next) => {
  try {
    const { name, tier, sellerStateCode, sellerGstin, sellerUpiId } = req.body;
    const org = await Organization.findById(req.orgId);
    if (!org) {
      res.status(404);
      throw new Error('Organization not found');
    }
    if (name) org.name = name;
    if (tier) org.tier = tier;
    if (sellerStateCode !== undefined || sellerGstin !== undefined) {
      const profile = validateSellerTaxProfile({
        stateCode: sellerStateCode !== undefined ? sellerStateCode : org.sellerStateCode,
        gstin: sellerGstin !== undefined ? sellerGstin : org.sellerGstin,
      });
      if (profile.error) {
        res.status(400);
        throw new Error(profile.error);
      }
      org.sellerStateCode = profile.value.stateCode;
      org.sellerGstin = profile.value.gstin;
    }
    if (sellerUpiId !== undefined) {
      const upi = validateUpiId(sellerUpiId);
      if (upi.error) {
        res.status(400);
        throw new Error(upi.error);
      }
      org.sellerUpiId = upi.value;
    }
    await org.save();
    res.json(org);
  } catch (err) {
    next(err);
  }
};

// GET /api/orgs/members
const getMembers = async (req, res, next) => {
  try {
    const members = await User.find({ org: req.orgId }).select('name email role createdAt');
    res.json(members);
  } catch (err) {
    next(err);
  }
};

// POST /api/orgs/invites
const inviteMember = async (req, res, next) => {
  try {
    if (req.user?.isDemo) {
      const demoMembers = demoStore.getDemoMembers();
      if (demoMembers.length >= 3) {
        res.status(403);
        throw new Error('Free plan includes up to 3 team seats. Upgrade to Pro for more members.');
      }
      const member = demoStore.addDemoMember({
        name: typeof req.body?.name === 'string' ? req.body.name : 'Invited User',
        email: req.body?.email,
        role: req.body?.role,
      });
      return res.status(201).json({ invite: { email: member.email, role: member.role, status: 'demo' }, member });
    }
    const email = typeof req.body?.email === 'string' ? req.body.email.trim().toLowerCase() : '';
    const role = req.body?.role;
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 254) {
      res.status(400);
      throw new Error('Enter a valid email address.');
    }
    if (!['admin', 'member', 'viewer'].includes(role)) {
      res.status(400);
      throw new Error('Invite role must be admin, member, or viewer.');
    }
    const existing = await User.findOne({ email });
    if (existing?.org?.toString() === req.orgId) {
      res.status(409);
      throw new Error('This user is already a member of the organization.');
    }
    const organization = await Organization.findById(req.orgId).select('tier').lean();
    if (organization?.tier !== 'pro') {
      const memberCount = await User.countDocuments({ org: req.orgId });
      const pendingCount = await OrganizationInvite.countDocuments({
        org: req.orgId,
        acceptedAt: null,
        expiresAt: { $gt: new Date() },
      });
      if (memberCount + pendingCount >= 3) {
        res.status(403);
        throw new Error('Free plan includes up to 3 team seats. Upgrade to Pro for more members.');
      }
    }
    await OrganizationInvite.updateMany(
      { org: req.orgId, email, acceptedAt: null },
      { $set: { acceptedAt: new Date() } }
    );
    const rawToken = crypto.randomBytes(32).toString('hex');
    const tokenHash = crypto.createHash('sha256').update(rawToken).digest('hex');
    const invite = await OrganizationInvite.create({
      org: req.orgId,
      email,
      role,
      tokenHash,
      invitedBy: req.user._id,
      expiresAt: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000),
    });
    const baseUrl = process.env.CLIENT_URL || 'http://localhost:5173';
    const inviteUrl = `${baseUrl}/org-invite/${rawToken}`;
    await sendEmail({
      to: email,
      subject: 'You have been invited to BrandOS',
      text: `Accept your BrandOS organization invite:\n\n${inviteUrl}\n\nThis invite expires in 7 days.`,
      html: `<p>You have been invited to join a BrandOS organization as ${role}.</p><p><a href="${inviteUrl}">Accept invite</a></p><p>This invite expires in 7 days.</p>`,
    });
    res.status(201).json({
      _id: invite._id,
      email: invite.email,
      role: invite.role,
      expiresAt: invite.expiresAt,
      status: 'pending',
    });
  } catch (err) {
    next(err);
  }
};

const getInvites = async (req, res, next) => {
  try {
    if (req.user?.isDemo) return res.json([]);
    const invites = await OrganizationInvite.find({
      org: req.orgId,
      acceptedAt: null,
      expiresAt: { $gt: new Date() },
    }).sort('-createdAt').select('email role expiresAt createdAt').lean();
    res.json(invites);
  } catch (err) {
    next(err);
  }
};

const revokeInvite = async (req, res, next) => {
  try {
    if (req.user?.isDemo) return res.json({ message: 'Invite revoked.' });
    const deleted = await OrganizationInvite.findOneAndDelete({ _id: req.params.id, org: req.orgId, acceptedAt: null });
    if (!deleted) return res.status(404).json({ message: 'Pending invite not found.' });
    res.json({ message: 'Invite revoked.' });
  } catch (err) {
    next(err);
  }
};

const acceptInvite = async (req, res, next) => {
  try {
    const tokenHash = crypto.createHash('sha256').update(req.params.token).digest('hex');
    const invite = await OrganizationInvite.findOne({
      tokenHash,
      acceptedAt: null,
      expiresAt: { $gt: new Date() },
    }).select('+tokenHash');
    if (!invite) return res.status(404).json({ message: 'Invite is invalid or has expired.' });
    if (req.user.email.toLowerCase() !== invite.email) {
      return res.status(403).json({ message: 'Sign in with the invited email address to accept this invite.' });
    }
    const user = await User.findById(req.user._id);
    if (!user) return res.status(404).json({ message: 'User not found.' });
    if (user.org && user.org.toString() !== invite.org.toString()) {
      return res.status(409).json({ message: 'You already belong to another organization.' });
    }
    user.org = invite.org;
    user.role = invite.role;
    await user.save();
    invite.acceptedAt = new Date();
    await invite.save();
    await cache.del(cache.key('user', user._id.toString()));
    res.json({ message: 'Organization invite accepted.', org: invite.org, role: invite.role });
  } catch (err) {
    next(err);
  }
};

const updateMemberRole = async (req, res, next) => {
  try {
    if (req.user?.isDemo) return res.status(200).json({ message: 'Demo role updated.' });
    const role = req.body?.role;
    if (!['admin', 'member', 'viewer'].includes(role)) {
      res.status(400);
      throw new Error('Role must be admin, member, or viewer.');
    }
    const member = await User.findOne({ _id: req.params.id, org: req.orgId });
    if (!member) return res.status(404).json({ message: 'Member not found.' });
    if (member.role === 'owner') return res.status(409).json({ message: 'The organization owner role cannot be changed.' });
    member.role = role;
    await member.save();
    await cache.del(cache.key('user', member._id.toString()));
    res.json({ _id: member._id, name: member.name, email: member.email, role: member.role });
  } catch (err) {
    next(err);
  }
};

// GET /api/orgs/stats — simple usage stats for dashboard
const getStats = async (req, res, next) => {
  try {
    const totalAssets = await Asset.countDocuments({ org: req.orgId });
    const assetTypes = await Asset.aggregate([
      { $match: { org: require('mongoose').Types.ObjectId.createFromHexString(req.orgId) } },
      { $group: { _id: '$type', count: { $sum: 1 } } },
    ]);
    const memberCount = await User.countDocuments({ org: req.orgId });
    const now = new Date();
    const currentMonth = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1));
    const chartStart = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - 5, 1));
    const [exportsThisMonth, exportBuckets, recentExports] = await Promise.all([
      ExportEvent.countDocuments({ org: req.orgId, createdAt: { $gte: currentMonth } }),
      ExportEvent.aggregate([
        { $match: { org: require('mongoose').Types.ObjectId.createFromHexString(req.orgId), createdAt: { $gte: chartStart } } },
        { $group: { _id: { $dateToString: { format: '%Y-%m', date: '$createdAt' } }, count: { $sum: 1 } } },
        { $sort: { _id: 1 } },
      ]),
      ExportEvent.find({ org: req.orgId })
        .sort('-createdAt')
        .limit(8)
        .populate('asset', 'name type')
        .populate('user', 'name'),
    ]);
    const exportCounts = new Map(exportBuckets.map((bucket) => [bucket._id, bucket.count]));
    const exportsOverTime = Array.from({ length: 6 }, (_, index) => {
      const month = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - 5 + index, 1)).toISOString().slice(0, 7);
      return { month, count: exportCounts.get(month) || 0 };
    });

    res.json({
      totalAssets,
      memberCount,
      exportsThisMonth,
      assetTypes,
      exportsOverTime,
      recentExports,
    });
  } catch (err) {
    next(err);
  }
};

module.exports = {
  getCurrentOrg,
  updateOrg,
  getMembers,
  inviteMember,
  acceptInvite,
  revokeInvite,
  getInvites,
  updateMemberRole,
  getStats,
};
