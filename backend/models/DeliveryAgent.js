const mongoose = require('mongoose');
const addressSchema = require('./Address');

const deliveryAgentSchema = new mongoose.Schema(
  {
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: [true, 'Please provide user ID'],
      unique: true,
    },
    drivingLicenseNumber: {
      type: String,
      required: [true, 'Please provide driving license number'],
      unique: true,
      trim: true,
    },
    aadhaarNumber: {
      type: String,
      required: [true, 'Please provide 12-digit Aadhaar number'],
      trim: true,
      set: (v) => (typeof v === 'string' ? v.replace(/[\s\-]/g, '') : v),
      match: [/^[0-9]{12}$/, 'Please provide a valid 12-digit Aadhaar number'],
    },
    vehicleDetails: {
      vehicleType: {
        type: String,
        enum: [
          'tractor',
          'mini_truck',
          'heavy_truck',
          'pickup_van',
          'two_wheeler',
          'other',
        ],
        default: 'pickup_van',
      },
      vehicleNumber: {
        type: String,
        required: [true, 'Please provide vehicle number'],
        uppercase: true,
        trim: true,
      },
      payloadCapacityKg: {
        type: Number,
        min: [0, 'Payload capacity cannot be negative'],
      },
    },
    // Standardized address property across all schemas
    address: addressSchema,
    currentStatus: {
      type: String,
      enum: ['available', 'on_trip', 'offline'],
      default: 'offline',
    },
    // Real-time location of the delivery agent
    currentLocation: {
      type: {
        type: String,
        enum: ['Point'],
        default: 'Point',
      },
      coordinates: {
        type: [Number], // [longitude, latitude]
      },
    },
    verification: {
      status: {
        type: String,
        enum: ['pending', 'verified', 'rejected'],
        default: 'pending',
      },
      docUrl: { type: String, trim: true },
      docType: { type: String, trim: true },
      verifiedAt: { type: Date },
      verifiedBy: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'User',
      },
      rejectionReason: { type: String, trim: true },
    },
    assignedHub: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Hub',
      required: false,
    },
  },
  {
    timestamps: true,
  }
);

// 2dsphere index for real-time driver tracking and proximity searches
deliveryAgentSchema.index({ currentLocation: '2dsphere' });
deliveryAgentSchema.index({ 'address.location': '2dsphere' });

module.exports = mongoose.model('DeliveryAgent', deliveryAgentSchema);
