const mongoose = require('mongoose');
const addressSchema = require('../logistics/Address');

const farmerSchema = new mongoose.Schema(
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
    // Standardized address property across all schemas
    address: addressSchema,
    farmSize: {
      type: Number,
      default: 0,
    },
    farmSizeUnit: {
      type: String,
      enum: ['acre', 'hectare'],
      default: 'acre',
    },
    aadhaarNumber: {
      type: String,
      trim: true,
      set: (v) => (typeof v === 'string' && v.trim() ? v.replace(/[\s\-]/g, '') : undefined),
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
    // Seller Overall Rating (Averaged from all rated crop listings)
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
    numReviews: {
      type: Number,
      default: 0,
    },
    totalReviews: {
      type: Number,
      default: 0,
    },
    reviewCount: {
      type: Number,
      default: 0,
    },
  },
  {
    timestamps: true,
  }
);

// 2dsphere index for spatial proximity queries on standardized address location
farmerSchema.index({ 'address.location': '2dsphere' });

module.exports = mongoose.model('Farmer', farmerSchema);
