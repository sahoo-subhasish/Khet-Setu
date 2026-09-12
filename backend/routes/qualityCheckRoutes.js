const express = require('express');
const router = express.Router();
const { protect } = require('../middleware/authMiddleware');
const {
  createQualityCheck,
  getQualityCheckByOrder,
} = require('../controllers/qualityCheckController');

router.route('/')
  .post(protect, createQualityCheck);

router.route('/:orderId')
  .get(protect, getQualityCheckByOrder);

module.exports = router;
