const mongoose = require('mongoose');

const reviewSchema = new mongoose.Schema(
  {
    orderId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Order',
      required: [true, 'Please provide order ID for the review'],
    },
    cropListingId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'CropListing',
      required: [true, 'Please provide crop listing ID'],
    },
    buyerId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: [true, 'Please provide buyer user ID'],
    },
    sellerId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: [true, 'Please provide seller user ID'],
    },
    rating: {
      type: Number,
      required: [true, 'Please provide a rating between 1 and 5'],
      min: [1, 'Rating must be at least 1 star'],
      max: [5, 'Rating cannot exceed 5 stars'],
    },
    comment: {
      type: String,
      trim: true,
      maxLength: [1000, 'Review comment cannot exceed 1000 characters'],
    },
    qualityAspects: {
      freshness: { type: Number, min: 1, max: 5, default: 5 },
      packaging: { type: Number, min: 1, max: 5, default: 5 },
      deliverySpeed: { type: Number, min: 1, max: 5, default: 5 },
    },
    photoUrls: [
      {
        type: String,
        trim: true,
      },
    ],
  },
  {
    timestamps: true,
  }
);

// Prevent duplicate reviews from the same buyer for the same item order
reviewSchema.index({ orderId: 1, cropListingId: 1, buyerId: 1 }, { unique: true });

module.exports = mongoose.model('Review', reviewSchema);
