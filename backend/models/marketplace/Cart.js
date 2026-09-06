const mongoose = require('mongoose');

const cartItemSchema = new mongoose.Schema({
  cropListingId: {
    type: String,
    required: [true, 'Crop Listing ID is required']
  },
  sellerId: {
    type: mongoose.Schema.Types.Mixed,
    required: false
  },
  sellerRole: {
    type: String,
    enum: ['farmer', 'fpo'],
    required: [true, 'Seller role is required']
  },
  originHubId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Hub'
  },

  // Produce Snapshot (for fast rendering without excessive populates)
  cropName: {
    type: String,
    required: [true, 'Crop name is required'],
    trim: true
  },
  variety: {
    type: String,
    trim: true
  },
  coverImage: {
    type: String,
    trim: true
  },
  packingType: {
    type: String,
    default: 'Gunny Bag'
  },
  isOrganic: {
    type: Boolean,
    default: false
  },

  // Quantity & Pricing
  quantity: {
    type: Number,
    required: [true, 'Quantity is required'],
    min: [1, 'Quantity must be at least 1']
  },
  unit: {
    type: String,
    enum: ['kg', 'quintal'],
    default: 'quintal'
  },
  pricePerUnit: {
    type: Number,
    required: [true, 'Price per unit is required'],
    min: [0, 'Price cannot be negative']
  },
  itemSubtotal: {
    type: Number,
    required: true
  },

  // MOQ & Stock Snapshot for real-time validation
  minOrderQuantity: {
    type: Number,
    default: 1
  },
  availableQuantitySnapshot: {
    type: Number
  }
});

const cartSchema = new mongoose.Schema(
  {
    buyerId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: [true, 'Buyer ID is required'],
      unique: true // One active cart per buyer/dealer
    },
    items: [cartItemSchema],

    // Financial Breakdown
    totalFarmersSubtotal: {
      type: Number,
      default: 0
    },
    estimatedLogisticsFee: {
      type: Number,
      default: 0
    },
    platformFee: {
      type: Number,
      default: 0
    },
    grandTotal: {
      type: Number,
      default: 0
    },

    // Cart Expiry (TTL Index: Purges abandoned carts after 30 days)
    expiresAt: {
      type: Date,
      default: () => new Date(Date.now() + 30 * 24 * 60 * 60 * 1000)
    }
  },
  {
    timestamps: true
  }
);

// Pre-save hook: Automatically calculate item subtotals and grand totals
cartSchema.pre('save', function (next) {
  if (this.items && this.items.length > 0) {
    let subtotal = 0;
    this.items.forEach((item) => {
      item.itemSubtotal = item.quantity * item.pricePerUnit;
      subtotal += item.itemSubtotal;
    });
    this.totalFarmersSubtotal = subtotal;
    this.grandTotal =
      this.totalFarmersSubtotal +
      (this.estimatedLogisticsFee || 0) +
      (this.platformFee || 0);
  } else {
    this.totalFarmersSubtotal = 0;
    this.grandTotal = 0;
  }
  next();
});

// Indexes for fast lookup & TTL cleanup
cartSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 }); // MongoDB TTL auto-purge

module.exports = mongoose.model('Cart', cartSchema);
