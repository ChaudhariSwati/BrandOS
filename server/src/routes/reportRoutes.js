const express = require('express');
const router = express.Router();
const { protect } = require('../middleware/authMiddleware');
const { getReports, exportReports } = require('../controllers/reportController');

router.use(protect);
router.get('/', getReports);
router.get('/:report/export', exportReports);

module.exports = router;
