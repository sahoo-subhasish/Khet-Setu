const mongoose = require('mongoose');
const addressSchema = require('../logistics/Address');

const industrialBuyerSchema = new mongoose.Schema(
  {
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: [true, 'Please provide user ID'],
      unique: true,
    },
    companyName: {
      type: String,
      required: [true, 'Please provide company name'],
      trim: true,
    },
    registrationNumber: {
      type: String,
      trim: true,
    },
    gstin: {
      type: String,
      required: [true, 'Please provide GSTIN number'],
      trim: true,
      set: (v) => (typeof v === 'string' && v.trim() ? v.replace(/[\s\-]/g, '').toUpperCase() : undefined),
      match: [/^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z]{1}[1-9A-Z]{1}Z[0-9A-Z]{1}$/, 'Please provide a valid 15-character GSTIN number'],
    },
    businessType: {
      type: String,
      enum: [
        'food_processing',
        'textile_mill',
        'exporter',
        'wholesaler',
        'feed_manufacturer',
        'other',
      ],
      default: 'food_processing',
    },
    // Standardized address property across all schemas
    address: addressSchema,
    monthlyRequirementQuintals: {
      type: Number,
      min: [0, 'Monthly requirement cannot be negative'],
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

// 2dsphere index for spatial proximity queries on standardized address location
industrialBuyerSchema.index({ 'address.location': '2dsphere' });

module.exports = mongoose.model('IndustrialBuyer', industrialBuyerSchema);
