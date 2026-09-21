const mongoose = require('mongoose');
const addressSchema = require('../logistics/Address');

const fpoSchema = new mongoose.Schema(
  {
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: [true, 'Please provide user ID'],
      unique: true,
    },
    fpoName: {
      type: String,
      required: [true, 'Please provide FPO organization name'],
      trim: true,
    },
    registrationNumber: {
      type: String,
      required: [true, 'Please provide FPO registration number'],
      unique: true,
      trim: true,
    },
    // Standardized address property across all schemas
    address: addressSchema,
    totalFarmersCount: {
      type: Number,
      default: 0,
      min: [0, 'Total farmers count cannot be negative'],
    },
    contactPerson: {
      name: {
        type: String,
        required: [true, 'Please provide contact person name'],
        trim: true,
      },
      designation: {
        type: String,
        trim: true,
      },
      phone: {
        type: String,
        trim: true,
      },
      aadhaarNumber: {
        type: String,
        trim: true,
        set: (v) => (typeof v === 'string' && v.trim() ? v.replace(/[\s\-]/g, '') : undefined),
        match: [/^[0-9]{12}$/, 'Please provide a valid 12-digit Aadhaar number'],
      },
    },
    aadhaarNumber: {
      type: String,
      trim: true,
      set: (v) => (typeof v === 'string' && v.trim() ? v.replace(/[\s\-]/g, '') : undefined),
      match: [/^[0-9]{12}$/, 'Please provide a valid 12-digit Aadhaar number'],
    },
    gstin: {
      type: String,
      trim: true,
      set: (v) => (typeof v === 'string' && v.trim() ? v.replace(/[\s\-]/g, '').toUpperCase() : undefined),
      match: [/^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z]{1}[1-9A-Z]{1}Z[0-9A-Z]{1}$/, 'Please provide a valid 15-character GSTIN number'],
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
    // FPO Seller Overall Rating (Averaged from all rated crop listings)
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
fpoSchema.index({ 'address.location': '2dsphere' });

module.exports = mongoose.model('Fpo', fpoSchema);
