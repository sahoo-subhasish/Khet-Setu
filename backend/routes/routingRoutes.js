const express = require('express');

const router = express.Router();

const {
  optimizePickup,
  optimizeDelivery,
} = require('../controllers/routingController');



router.post(
  '/pickup',
  optimizePickup,
);

router.post(
  '/delivery',
  optimizeDelivery,
);

module.exports = router;