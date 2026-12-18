const express = require('express');
const router = express.Router();
const { z } = require('zod');
const { validateBody } = require('../middleware/validationMiddleware');
const { protect, requireManageRole } = require('../middleware/authMiddleware');
const {
  getCurrentOrg,
  updateOrg,
  getMembers,
  inviteMember,
  acceptInvite,
  revokeInvite,
  getInvites,
  updateMemberRole,
  getStats,
} = require('../controllers/orgController');

router.use(protect);

router.get('/current', getCurrentOrg);
router.put('/current', requireManageRole, updateOrg);
router.get('/members', getMembers);
router.post('/invites', requireManageRole, validateBody(z.object({
  email: z.string().email().max(254).transform((value) => value.trim().toLowerCase()),
  role: z.enum(['admin', 'member', 'viewer']),
})), inviteMember);
router.get('/invites', requireManageRole, getInvites);
router.delete('/invites/:id', requireManageRole, revokeInvite);
router.post('/invites/:token/accept', acceptInvite);
router.put('/members/:id/role', requireManageRole, updateMemberRole);
router.get('/stats', getStats);

module.exports = router;
