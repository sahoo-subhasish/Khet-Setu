const express = require('express');
const router = express.Router();
const { protect, requireCompleteProfile } = require('../middleware/authMiddleware');
const {
  createOrder,
  getMyOrders,
  cancelOrder,
  getSellerOrders,
  acceptOrder,
  declineOrder,
  updateOrderStatus,
  deleteOrder,
  getHubOrders,
  assignLogisticsLeg,
  verifyOrderOtp,
  getOrderOtp,
  verifyLegOtp,
  disburseEscrow,
  assignDeliveryAgent,
  getNearestHubForBuyer,
  retryDriverSearch,
} = require('../controllers/orderController');

router.route('/')
  .post(protect, requireCompleteProfile, createOrder)
  .get(protect, getMyOrders);

router.route('/nearest-hub')
  .get(protect, getNearestHubForBuyer);

router.route('/resolve-hub')
  .post(protect, getNearestHubForBuyer);

router.route('/seller')
  .get(protect, getSellerOrders);

router.route('/hub')
  .get(protect, getHubOrders);

router.route('/:id')
  .delete(protect, deleteOrder);

router.route('/:id/cancel')
  .put(protect, cancelOrder);

router.route('/:id/accept')
  .put(protect, requireCompleteProfile, acceptOrder);

router.route('/:id/decline')
  .put(protect, declineOrder);

router.route('/:id/status')
  .put(protect, updateOrderStatus);

router.route('/:id/logistics-leg')
  .put(protect, assignLogisticsLeg);

router.route('/:id/verify-otp')
  .post(protect, verifyOrderOtp);

router.route('/:id/verify-leg-otp')
  .post(protect, verifyLegOtp);

router.route('/:id/disburse-escrow')
  .post(protect, disburseEscrow);

router.route('/:id/assign-delivery-agent')
  .put(protect, assignDeliveryAgent);

router.route('/:id/retry-driver')
  .put(protect, retryDriverSearch);

router.route('/:id/otp')
  .get(protect, getOrderOtp);

module.exports = router;
