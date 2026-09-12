const express = require('express');
const router = express.Router();
const { protect } = require('../middleware/authMiddleware');
const {
  getHubInventory,
  addInventoryItem,
  deleteInventoryItem,
} = require('../controllers/inventoryController');

router.route('/')
  .get(protect, getHubInventory)
  .post(protect, addInventoryItem);

router.route('/:id')
  .delete(protect, deleteInventoryItem);

module.exports = router;
