const express = require('express');
const router = express.Router();
const { protect } = require('../middleware/authMiddleware');
const {
  createReview,
  getOrderReview,
  getCropListingReviews,
  getSellerReviews,
  getDriverReviews,
} = require('../controllers/reviewController');

router.route('/')
  .post(protect, createReview);

router.route('/order/:orderId')
  .get(protect, getOrderReview);

router.route('/crop/:cropListingId')
  .get(getCropListingReviews);

router.route('/seller/:sellerId')
  .get(getSellerReviews);

router.route('/driver/:driverId')
  .get(getDriverReviews);

module.exports = router;
