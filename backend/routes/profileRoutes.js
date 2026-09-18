const express = require('express');
const router = express.Router();
const { protect } = require('../middleware/authMiddleware');
const {
  createFarmerProfile,
  createFpoProfile,
  createIndustrialBuyerProfile,
  createIndividualBuyerProfile,
  createDeliveryAgentProfile,
  createHubProfile,
  getMyFullProfile,
  updateUserRole,
  deleteAccount,
} = require('../controllers/profileController');

router.post('/farmer', protect, createFarmerProfile);
router.post('/fpo', protect, createFpoProfile);
router.post('/industrial-buyer', protect, createIndustrialBuyerProfile);
router.post('/individual-buyer', protect, createIndividualBuyerProfile);
router.post('/delivery-agent', protect, createDeliveryAgentProfile);
router.post('/hub', protect, createHubProfile);
router.put('/role', protect, updateUserRole);
router.get('/me', protect, getMyFullProfile);
router.delete('/delete-account', protect, deleteAccount);

module.exports = router;
