const express = require('express');
const router = express.Router();
const { protect, requireManageRole } = require('../middleware/authMiddleware');
const { listWorkflows, createWorkflow, updateWorkflow, runWorkflow, approveWorkflow } = require('../controllers/workflowController');

router.use(protect);
router.get('/', listWorkflows);
router.post('/', requireManageRole, createWorkflow);
router.put('/:id', requireManageRole, updateWorkflow);
router.post('/:id/run', requireManageRole, runWorkflow);
router.post('/approvals/:id/approve', requireManageRole, approveWorkflow);

module.exports = router;
