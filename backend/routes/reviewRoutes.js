const express = require('express');
const router = express.Router();
const { protect } = require('../middleware/authMiddleware');
const { createReview, getOrderReview } = require('../controllers/reviewController');

router.route('/')
  .post(protect, createReview);

router.route('/order/:orderId')
  .get(protect, getOrderReview);

module.exports = router;
