const mongoose = require('mongoose');

const logisticsLegSchema = new mongoose.Schema({
  legType: {
    type: String,
    enum: ['first_mile', 'inter_hub_transfer', 'last_mile'],
    required: true,
  },
  fromHubId: { type: mongoose.Schema.Types.ObjectId, ref: 'Hub' },
  toHubId: { type: mongoose.Schema.Types.ObjectId, ref: 'Hub' },

  // Driver / Transporter Details
  driverId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    required: true,
  },
  driverName: { type: String },
  driverPhone: { type: String },
  vehicleNumber: { type: String, required: true }, // e.g. "MH-14-XY-8899"

  // Items handled in this trip
  itemsHandled: [{ type: mongoose.Schema.Types.ObjectId }],

  // Leg Audit & Handover Security
  legStatus: {
    type: String,
    enum: ['assigned', 'picked_up', 'in_transit', 'completed', 'failed'],
    default: 'assigned',
  },
  transferOtp: { type: String }, // Code passed between hub manager & driver
  pickupOtp: { type: String },   // Code given by Sender to Driver upon pickup
  dropOtp: { type: String },     // Code given by Receiver to Driver upon drop
  isPickupVerified: { type: Boolean, default: false },
  isDropVerified: { type: Boolean, default: false },
  pickupVerifiedAt: { type: Date },
  dropVerifiedAt: { type: Date },
  failedOtpAttempts: { type: Number, default: 0 },

  // ⏰ EXACT DATE AND TIME TIMESTAMPS
  dispatchedAt: { type: Date },       // Full ISO Date + Time when driver departed
  completedAt: { type: Date },        // Full ISO Date + Time when driver delivered

  // Driver Compensation & Payment Timestamp
  payoutAmount: { type: Number, required: true },
  payoutStatus: {
    type: String,
    enum: ['pending', 'released', 'failed'],
    default: 'pending',
  },
  payoutReleasedAt: { type: Date },   // Full ISO Date + Time when driver received payment
  payoutTxnId: { type: String },
});

module.exports = logisticsLegSchema;
