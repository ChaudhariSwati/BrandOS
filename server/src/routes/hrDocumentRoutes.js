const express = require('express');
const router = express.Router();
const { protect, requireWriteRole } = require('../middleware/authMiddleware');
const {
  listTemplates,
  listDocuments,
  createDocument,
  getDocument,
  updateDocument,
  deleteDocument,
  exportDocument,
} = require('../controllers/hrDocumentController');

router.use(protect);

router.get('/templates', listTemplates);
router.get('/', listDocuments);
router.post('/', requireWriteRole, createDocument);
router.get('/:id', getDocument);
router.put('/:id', requireWriteRole, updateDocument);
router.delete('/:id', requireWriteRole, deleteDocument);
router.post('/:id/export', exportDocument);

module.exports = router;
