const mongoose = require('mongoose');
const addressSchema = require('../logistics/Address');

const hubSchema = new mongoose.Schema(
  {
    hubName: {
      type: String,
      required: [true, 'Please provide hub name'],
      trim: true,
    },
    hubCode: {
      type: String,
      required: [true, 'Please provide unique hub code'],
      unique: true,
      uppercase: true,
      trim: true,
    },
    // Standardized address property across all schemas
    address: addressSchema,
    managerId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: false,
    },
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: false,
    },
    contactPhone: {
      type: String,
      trim: true,
    },
    storageCapacity: {
      coldStorageCapacityKg: { type: Number, default: 0, min: 0 },
      dryStorageCapacityKg: { type: Number, default: 0, min: 0 },
      availableColdStorageKg: { type: Number, default: 0, min: 0 },
      availableDryStorageKg: { type: Number, default: 0, min: 0 },
    },
    facilitiesAvailable: [
      {
        type: String,
        enum: [
          'cold_storage',
          'quality_grading',
          'weighbridge',
          'packaging',
          'moisture_testing',
          'dry_warehouse',
        ],
      },
    ],
    servedPincodes: [
      {
        type: String,
        trim: true,
      },
    ],
    status: {
      type: String,
      enum: ['active', 'maintenance', 'inactive'],
      default: 'active',
    },
    operatingHours: {
      type: String,
      trim: true,
      default: '06:00 AM - 09:00 PM',
    },
    loadingDocksCount: {
      type: Number,
      min: 0,
      default: 4,
    },
    managerEmail: {
      type: String,
      trim: true,
    },
    totalCratesCapacity: {
      type: Number,
      min: 0,
      default: 2500,
    },
    isDemoHub: {
      type: Boolean,
      default: false,
    },
  },
  {
    timestamps: true,
  }
);

// 2dsphere index for spatial proximity queries on hub location
hubSchema.index({ 'address.location': '2dsphere' });

module.exports = mongoose.model('Hub', hubSchema);
