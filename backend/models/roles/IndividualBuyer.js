const mongoose = require('mongoose');
const addressSchema = require('../logistics/Address');

const individualBuyerSchema = new mongoose.Schema(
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
    deliveryInstructions: {
      type: String,
      trim: true,
    },
  },
  {
    timestamps: true,
  }
);

// 2dsphere index for spatial proximity queries on standardized address location
individualBuyerSchema.index({ 'address.location': '2dsphere' });

module.exports = mongoose.model('IndividualBuyer', individualBuyerSchema);
