const express = require('express');
const router = express.Router();
const { protect } = require('../middleware/authMiddleware');
const {
  createOrder,
  getMyOrders,
  cancelOrder,
  getSellerOrders,
  acceptOrder,
  declineOrder,
  updateOrderStatus,
  deleteOrder
} = require('../controllers/orderController');

router.route('/')
  .post(protect, createOrder)
  .get(protect, getMyOrders);

router.route('/seller')
  .get(protect, getSellerOrders);

router.route('/:id')
  .delete(protect, deleteOrder);

router.route('/:id/cancel')
  .put(protect, cancelOrder);

router.route('/:id/accept')
  .put(protect, acceptOrder);

router.route('/:id/decline')
  .put(protect, declineOrder);

router.route('/:id/status')
  .put(protect, updateOrderStatus);

module.exports = router;
