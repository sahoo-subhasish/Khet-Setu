const express = require('express');
const router = express.Router();
const { protect, requireCompleteProfile } = require('../middleware/authMiddleware');
const {
  createCropListing,
  getMyCropListings,
  getFarmerProfileStats,
  getAllCropListings,
  getCropListingById,
  updateCropListing,
  deleteCropListing,
} = require('../controllers/cropController');

// Public endpoints
router.get('/', getAllCropListings);
router.get('/stats', protect, getFarmerProfileStats);
router.get('/my', protect, getMyCropListings);
router.get('/:id', getCropListingById);

// Protected endpoints (Farmer/FPO ownership)
router.post('/', protect, requireCompleteProfile, createCropListing);
router.put('/:id', protect, updateCropListing);
router.delete('/:id', protect, deleteCropListing);

module.exports = router;
