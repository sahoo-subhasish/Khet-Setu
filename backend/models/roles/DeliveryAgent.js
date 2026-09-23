const mongoose = require('mongoose');
const addressSchema = require('../logistics/Address');

const deliveryAgentSchema = new mongoose.Schema(
  {
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: [true, 'Please provide user ID'],
      unique: true,
    },
    fullName: {
      type: String,
      trim: true,
    },
    drivingLicenseNumber: {
      type: String,
      required: [true, 'Please provide driving license number'],
      trim: true,
    },
    aadhaarNumber: {
      type: String,
      trim: true,
      set: (v) => (typeof v === 'string' && v.trim() ? v.replace(/[\s\-]/g, '') : undefined),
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
      default: 'available',
    },
    // Real-time location of the delivery agent
    currentLocation: {
      type: {
        type: String,
        enum: ['Point'],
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
    // Transporter / Driver Rating
    averageRating: {
      type: Number,
      default: 0,
      min: 0,
      max: 5,
    },
    rating: {
      type: Number,
      default: 0,
    },
    totalRatings: {
      type: Number,
      default: 0,
    },
    numReviews: {
      type: Number,
      default: 0,
    },
  },
  {
    timestamps: true,
  }
);

// Sanitizer hook: If coordinates are not a valid 2-element numeric array [long, lat], remove currentLocation to prevent 2dsphere index errors
deliveryAgentSchema.pre('validate', function (next) {
  if (this.currentLocation) {
    const coords = this.currentLocation.coordinates;
    if (Array.isArray(coords) && coords.length === 2) {
      const lng = Number(coords[0]);
      const lat = Number(coords[1]);

      if (!isNaN(lng) && !isNaN(lat) && lng >= -180 && lng <= 180 && lat >= -90 && lat <= 90) {
        this.currentLocation.coordinates = [lng, lat];
        this.currentLocation.type = 'Point';
      } else {
        this.currentLocation = undefined;
      }
    } else {
      this.currentLocation = undefined;
    }
  }
  next();
});

// 2dsphere index for real-time driver tracking and proximity searches
deliveryAgentSchema.index({ currentLocation: '2dsphere' });
deliveryAgentSchema.index({ 'address.location': '2dsphere' });

module.exports = mongoose.model('DeliveryAgent', deliveryAgentSchema);
