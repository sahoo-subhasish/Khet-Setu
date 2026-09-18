const express = require('express');
const router = express.Router();
const { protect, requireCompleteProfile } = require('../middleware/authMiddleware');
const {
  getTransporterProfile,
  updateTransporterStatus,
  getActiveTrip,
  getAvailableJobs,
  acceptJob,
  updateTripMilestone,
  verifyTripOtp,
  getTripHistory,
  getTransporterEarnings,
  updateDriverLocation,
  getTransporterNotifications,
  markNotificationRead,
} = require('../controllers/transporterController');

router.route('/profile')
  .get(protect, getTransporterProfile);

router.route('/status')
  .put(protect, updateTransporterStatus);

router.route('/notifications')
  .get(protect, getTransporterNotifications);

router.route('/notifications/:id/read')
  .put(protect, markNotificationRead);

router.route('/location')
  .put(protect, updateDriverLocation);

router.route('/active-trip')
  .get(protect, getActiveTrip);

router.route('/available-jobs')
  .get(protect, getAvailableJobs);

router.route('/claim-job/:id')
  .post(protect, requireCompleteProfile, acceptJob);

router.route('/trip/:legId/milestone')
  .put(protect, updateTripMilestone);

router.route('/trip/:legId/verify-otp')
  .post(protect, verifyTripOtp);

router.route('/verify-otp')
  .post(protect, verifyTripOtp);

router.route('/trips/history')
  .get(protect, getTripHistory);

router.route('/earnings')
  .get(protect, getTransporterEarnings);

module.exports = router;
