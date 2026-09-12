const mongoose = require('mongoose');
const addressSchema = require('../logistics/Address');

// Master System Category Rules (System-Driven Perishability & Radius Capped at 500km)
const CATEGORY_RULES = {
  leafy_vegetables: { perishability: 'high', maxRadiusKm: 50 },
  dairy_poultry: { perishability: 'high', maxRadiusKm: 50 },
  flowers: { perishability: 'high', maxRadiusKm: 50 },
  vegetables: { perishability: 'high', maxRadiusKm: 75 },
  fruits: { perishability: 'high', maxRadiusKm: 100 },
  oilseeds: { perishability: 'medium', maxRadiusKm: 250 },
  roots_tubers: { perishability: 'medium', maxRadiusKm: 350 },
  grains: { perishability: 'low', maxRadiusKm: 500 },
  pulses: { perishability: 'low', maxRadiusKm: 500 },
  spices: { perishability: 'low', maxRadiusKm: 500 },
  cash_crops: { perishability: 'low', maxRadiusKm: 500 },
};

const cropListingSchema = new mongoose.Schema(
  {
    // Seller Information
    sellerId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: [true, 'Seller ID is required'],
    },
    sellerRole: {
      type: String,
      enum: ['farmer', 'fpo'],
      required: [true, 'Seller role is required'],
    },
    assignedHub: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Hub',
      required: false,
    },

    // Crop Categorization
    cropName: {
      type: String,
      required: [true, 'Crop name is required'],
      trim: true,
    },
    cropCategory: {
      type: String,
      enum: [
        'leafy_vegetables',
        'dairy_poultry',
        'flowers',
        'vegetables',
        'fruits',
        'oilseeds',
        'roots_tubers',
        'grains',
        'pulses',
        'spices',
        'cash_crops',
      ],
      required: [true, 'Crop category is required'],
    },
    variety: {
      type: String,
      trim: true,
    },
    isOrganic: {
      type: Boolean,
      default: false,
    },

    // Location (Standardized Address & GeoJSON coordinates)
    location: addressSchema,

    // System-Determined Perishability & Radius
    perishabilityLevel: {
      type: String,
      enum: ['high', 'medium', 'low'],
    },
    maxDeliveryRadiusKm: {
      type: Number,
      max: 500,
    },

    // Quantity & Stock
    totalQuantity: {
      type: Number,
      required: [true, 'Total quantity is required'],
      min: [1, 'Quantity must be at least 1'],
    },
    availableQuantity: {
      type: Number,
      required: true,
      min: [0, 'Available quantity cannot be negative'],
    },
    unit: {
      type: String,
      enum: ['kg', 'quintal'],
      default: 'quintal',
    },
    minOrderQuantity: {
      type: Number,
      default: 1,
    },

    // Pricing & Bidding
    pricePerUnit: {
      type: Number,
      required: [true, 'Price per unit is required'],
      min: [0, 'Price cannot be negative'],
    },
    isPriceNegotiable: {
      type: Boolean,
      default: true,
    },

    // Packing & Availability Schedules
    packingType: {
      type: String,
      default: 'Gunny Bag',
    },
    availableFrom: {
      type: Date,
    },
    availableTo: {
      type: Date,
    },

    // Harvest & Quality Details
    harvestDate: {
      type: Date,
    },
    moisturePercentage: {
      type: Number,
    },
    certificate: {
      type: String,
      trim: true,
    },
    certificateFileName: {
      type: String,
      trim: true,
    },

    // Media
    images: [
      {
        type: String,
        trim: true,
      },
    ],

    // Listing Status for Dealers
    status: {
      type: String,
      enum: ['active', 'partially_sold', 'sold_out', 'delisted', 'paused_role_change'],
      default: 'active',
    },
    viewCount: {
      type: Number,
      default: 0,
    },
  },
  {
    timestamps: true,
  }
);

// Mongoose Pre-Save Hook: Automatically set perishabilityLevel, maxDeliveryRadiusKm, and inherit seller's assignedHub & location if missing
cropListingSchema.pre('save', async function (next) {
  const rule = CATEGORY_RULES[this.cropCategory] || { perishability: 'low', maxRadiusKm: 500 };
  
  this.perishabilityLevel = rule.perishability;
  // Ensure maximum radius never exceeds 500 km
  this.maxDeliveryRadiusKm = Math.min(rule.maxRadiusKm, 500);

  // Default availableQuantity to totalQuantity if not set
  if (this.isNew && (this.availableQuantity === undefined || this.availableQuantity === null)) {
    this.availableQuantity = this.totalQuantity;
  }

  // Auto-inherit assignedHub and location from the seller's profile (Farmer or FPO) if not explicitly provided
  if ((!this.assignedHub || !this.location) && this.sellerId && this.sellerRole) {
    try {
      const Farmer = mongoose.model('Farmer');
      const Fpo = mongoose.model('Fpo');

      let sellerProfile = null;
      if (this.sellerRole === 'farmer') {
        sellerProfile = await Farmer.findOne({ userId: this.sellerId });
      } else if (this.sellerRole === 'fpo') {
        sellerProfile = await Fpo.findOne({ userId: this.sellerId });
      }

      if (sellerProfile) {
        if (!this.assignedHub && sellerProfile.assignedHub) {
          this.assignedHub = sellerProfile.assignedHub;
        }
        if (!this.location && sellerProfile.address) {
          this.location = sellerProfile.address;
        }
      }

      if (!this.assignedHub) {
        const { assignNearestHub } = require('../../utils/hubAssigner');
        const resolvedHub = await assignNearestHub(
          this.location?.location || sellerProfile?.address?.location,
          this.location || sellerProfile?.address
        );
        if (resolvedHub) {
          this.assignedHub = resolvedHub._id;
        }
      }
    } catch (err) {
      console.warn('⚠️ Warning resolving seller assignedHub/location:', err.message);
    }
  }

  next();
});

// 2dsphere index for spatial distance queries on crop location
cropListingSchema.index({ 'location.location': '2dsphere' });
// Index for fast searching by crop name, category, status, and perishability
cropListingSchema.index({ cropName: 'text', cropCategory: 1, status: 1, perishabilityLevel: 1 });

module.exports = mongoose.model('CropListing', cropListingSchema);
