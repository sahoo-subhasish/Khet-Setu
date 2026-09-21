const mongoose = require('mongoose');
const addressSchema = require('../logistics/Address');
const logisticsLegSchema = require('../logistics/LogisticsLeg');

// ==================================================================
// SUB-SCHEMA 1: Individual Crop Item (Multi-Listing + Origin Hub + Seller Acceptance)
// ==================================================================
const orderItemSchema = new mongoose.Schema({
  cropListingId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'CropListing',
    required: [true, 'Crop Listing ID is required'],
  },
  sellerId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    required: [true, 'Seller (Farmer/FPO) ID is required'],
  },
  sellerRole: {
    type: String,
    enum: ['farmer', 'fpo'],
    required: true,
  },
  sellerName: {
    type: String,
    default: 'Farmer Owner',
  },

  // Produce Snapshot
  cropName: { type: String, required: true },
  variety: { type: String },
  coverImage: { type: String, trim: true },
  quantity: {
    type: Number,
    required: true,
    min: [1, 'Quantity must be at least 1'],
  },
  unit: {
    type: String,
    enum: ['kg', 'quintal', 'ton'],
    default: 'quintal',
  },

  // Listed Price & 100% Farmer Subtotal Allocation
  listedPricePerUnit: {
    type: Number,
    required: [true, 'Listed price per unit is required'],
  },
  cropSubtotal: {
    type: Number,
    required: true, // quantity * listedPricePerUnit
  },

  // Item Acceptance & Fulfillment Status
  itemStatus: {
    type: String,
    enum: [
      'placed',
      'accepted_by_seller',
      'declined_by_seller',
      'awaiting_driver_assignment',
      'driver_en_route_to_farm',
      'collecting_at_farm',
      'dispatched_by_farmer',
      'origin_hub_received',
      'received_at_origin_hub',
      'received_at_dest_hub',
      'received_at_hub',
      'quality_approved',
      'quality_rejected',
      'dest_qc_approved',
      'in_transit_to_dest_hub',
      'inter_hub_transit',
      'arrived_at_dest_hub_gate',
      'ready_for_last_mile',
      'out_for_delivery',
      'delivered_to_buyer',
      'delivered',
      'completed',
      'cancelled',
      'disputed',
    ],
    default: 'placed',
  },

  // Origin Hub & Farmer Pickup Location
  originHubId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Hub',
  },
  farmerAddress: { type: String },

  // Rejection & Expiry Details (if declined by farmer or 24h limit expired)
  declineReason: { type: String },
  declinedAt: { type: Date },
  sellerConfirmationDeadline: {
    type: Date,
    default: () => new Date(Date.now() + 24 * 60 * 60 * 1000), // 24 Hours time limit for farmer confirmation
  },

  // Farmer Payout Track
  sellerPayoutStatus: {
    type: String,
    enum: ['pending', 'escrow_locked', 'released', 'refunded'],
    default: 'pending',
  },
  sellerPayoutTxnId: { type: String },
  sellerPayoutAt: { type: Date },

  // Per-Seller / Per-Item Pickup Security Pass OTP & Verification
  pickupOtp: { type: String },
  driverOtpVerified: { type: Boolean, default: false },
  driverPickupOtpVerified: { type: Boolean, default: false },
  driverHubDeliveryOtpVerified: { type: Boolean, default: false },
  originHubDeliveryOtpVerified: { type: Boolean, default: false },
  driverOtpVerifiedAt: { type: Date },

  // Idempotency Flag to prevent duplicate stock restoration
  isStockRestored: { type: Boolean, default: false },

  // Per-Item Assigned Delivery Agent / Driver (Prevents top-level overwrite on multi-seller orders)
  assignedDriver: {
    agentId: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
    agentName: { type: String },
    agentPhone: { type: String },
    vehicleNumber: { type: String },
    assignedAt: { type: Date }
  },
});



// ==================================================================
// MAIN SCHEMA: Master Order Collection
// ==================================================================
const orderSchema = new mongoose.Schema(
  {
    orderId: {
      type: String,
      required: true,
      unique: true, // e.g. "ORD-2026-9042"
    },

    // Buyer Information
    buyerId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: [true, 'Buyer ID is required'],
    },
    buyerRole: {
      type: String,
      enum: ['individual_buyer', 'industrial_buyer'],
      required: true,
    },

    // 📍 Destination Hub (Buyer's assigned Hub - Distance based resolution)
    destinationHubId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Hub',
      required: [true, 'Destination Hub ID is required'],
    },
    distanceToHub: {
      type: Number, // Haversine distance in km from buyer address to assigned hub
      default: 0,
    },

    lastMileDeliveryAgent: {
      agentId: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
      agentName: { type: String },
      agentPhone: { type: String },
      vehicleNumber: { type: String },
      assignedAt: { type: Date }
    },

    // MULTI-CROP LISTINGS ARRAY
    items: {
      type: [orderItemSchema],
      validate: [
        function (val) {
          return val.length > 0;
        },
        'An order must contain at least one crop listing item',
      ],
    },

    // MULTI-LEG LOGISTICS & DRIVERS ARRAY (Generated during Phase 2)
    logisticsLegs: [logisticsLegSchema],

    // FINANCIAL BREAKDOWN (INR ₹)
    totalFarmersSubtotal: {
      type: Number,
      required: true, // Sum of cropSubtotals for accepted items (100% Farmer Crop Fee)
    },
    hubManagementFee: { type: Number, default: 0 }, // Additional ₹30 fee if order subtotal < ₹500
    destinationHubFee: { type: Number, default: 0 }, // Quality Inspection & Hub Fee (+ hubManagementFee)
    finalDeliveryFee: { type: Number, default: 0 }, // Distance-based delivery price
    firstMileDeliveryShare: { type: Number, default: 0 }, // Transporter 1st mile share
    lastMileDeliveryShare: { type: Number, default: 0 }, // Transporter last mile share
    platformFee: { type: Number, default: 0 },
    grandTotal: {
      type: Number,
      required: true, // Paid by Buyer to Destination Hub
    },

    // EXACT STATUS TIMESTAMPS FOR TRACKING ACROSS ALL ROLES
    statusTimestamps: {
      placedAt: { type: Date, default: Date.now },
      sellerAcceptedAt: { type: Date },
      dispatchedByFarmerAt: { type: Date },
      originHubReceivedAt: { type: Date },
      qualityApprovedAt: { type: Date },
      interHubDispatchedAt: { type: Date },
      destHubReceivedAt: { type: Date },
      outForDeliveryAt: { type: Date },
      deliveredAt: { type: Date },
    },

    // HUB ESCROW & PAYMENT
    paymentStatus: {
      type: String,
      enum: [
        'pending',
        'escrowed_at_dest_hub',
        'disbursed_to_all',
        'farmer_payout_released',
        'partially_refunded',
        'refund_pending',
        'refunded',
        'released',
        'failed',
      ],
      default: 'pending',
    },
    paymentMethod: {
      type: String,
      enum: ['upi', 'escrow_upi', 'upi_escrow', 'escrow_wallet', 'net_banking', 'netbanking', 'corporate_neft', 'bank_transfer', 'escrow', 'cash_on_delivery', 'cod'],
      default: 'escrow_upi',
    },
    transactionId: { type: String },
    paidAt: { type: Date },
    farmerPayoutReleasedAt: { type: Date },
    escrowReleasedAt: { type: Date },

    // TWO-PHASE COMMITMENT ORDER LIFECYCLE STATUS
    orderStatus: {
      type: String,
      enum: [
        'placed',
        'pending_seller_confirmations',
        'seller_accepted',
        'partially_accepted',
        'order_confirmed',
        'awaiting_driver_assignment',
        'driver_en_route_to_farm',
        'collecting_at_farm',
        'dispatched_by_farmer',
        'origin_hub_received',
        'received_at_hub',
        'received_at_dest_hub',
        'quality_approved',
        'quality_rejected',
        'in_transit',
        'inter_hub_transit',
        'arrived_at_dest_hub_gate',
        'consolidating_at_dest_hub',
        'dest_qc_approved',
        'ready_for_last_mile',
        'out_for_delivery',
        'delivered',
        'completed',
        'cancelled',
        'disputed',
      ],
      default: 'placed',
    },

    // Cancellation Tracking & Partial Refund Calculations
    cancelledBy: {
      type: String,
      enum: ['buyer', 'seller', 'system'],
    },
    cancellationReason: {
      type: String,
    },
    refundPercentage: {
      type: Number,
      default: 100,
    },
    refundAmount: {
      type: Number,
      default: 0,
    },
    cancellationFee: {
      type: Number,
      default: 0,
    },

    // LOGISTICS, ADDRESS & EXACT DATE-TIME WINDOW
    deliveryLocation: addressSchema,
    
    // 🔑 MULTI-LEG HANDOVER SECURITY OTPS & VERIFICATION
    farmPickupOtp: { type: String },
    hubDropOtp: { type: String },
    destHubDropOtp: { type: String },
    lastMilePickupOtp: { type: String },
    deliveryOtp: { type: String },
    driverOtpVerified: { type: Boolean, default: false },
    driverPickupOtpVerified: { type: Boolean, default: false },
    driverHubDeliveryOtpVerified: { type: Boolean, default: false },
    lastMilePickupOtpVerified: { type: Boolean, default: false },
    driverOtpVerifiedAt: { type: Date },

    // ⏰ Estimated Delivery Date AND Time
    estimatedDeliveryTime: { type: Date, required: true }, // Exact ISO Date + Time
    estimatedDeliveryWindow: {
      minDate: { type: Date },
      maxDate: { type: Date },
      slotLabel: { type: String }, // e.g. "10:00 AM - 02:00 PM"
    },
    deliveredAt: { type: Date }, // Exact delivery timestamp

    // ⭐️ BUYER WRITTEN REVIEWS & RATINGS PERSISTENCE
    hasReviewed: { type: Boolean, default: false },
    userRating: { type: Number },
    userReview: { type: String },
    driverRating: { type: Number },
    driverComment: { type: String },
    itemReviewsData: { type: mongoose.Schema.Types.Mixed },
  },
  {
    timestamps: true,
  }
);

// ==================================================================
// PRE-SAVE HOOK: Auto-calculate Confirmed Hub Sets, Counts & Financial Totals
// ==================================================================
orderSchema.pre('save', function (next) {
  const { generateRandomDigitOtp } = require('../../utils/otpGenerator');

  // Group pickup OTP by seller shipment batch so all items from the same farmer share 1 OTP
  const sellerOtpMap = new Map();
  if (this.items && this.items.length > 0) {
    this.items.forEach((item) => {
      const sKey = (item.sellerId ? item.sellerId.toString() : null) || item.sellerName || 'default_seller';
      if (!sellerOtpMap.has(sKey)) {
        if (item.pickupOtp && item.pickupOtp.toString().trim().length >= 4) {
          sellerOtpMap.set(sKey, item.pickupOtp.toString().trim());
        } else {
          sellerOtpMap.set(sKey, generateRandomDigitOtp(4));
        }
      }
      item.pickupOtp = sellerOtpMap.get(sKey);
    });
  }

  const firstSellerOtp = sellerOtpMap.size > 0 ? sellerOtpMap.values().next().value : generateRandomDigitOtp(4);

  if (!this.farmPickupOtp) this.farmPickupOtp = firstSellerOtp;
  if (!this.hubDropOtp) this.hubDropOtp = generateRandomDigitOtp(6);
  if (!this.destHubDropOtp) this.destHubDropOtp = generateRandomDigitOtp(6);
  if (!this.lastMilePickupOtp) this.lastMilePickupOtp = generateRandomDigitOtp(6);
  if (!this.deliveryOtp) this.deliveryOtp = generateRandomDigitOtp(6);

  let farmersSum = 0;
  let baseHubFeeSum = 0;
  let logisticsFeeSum = 0;

  // Iterate items: calculate subtotals for active/accepted items
  this.items.forEach((item) => {
    item.cropSubtotal = (Number(item.quantity) || 1) * (Number(item.listedPricePerUnit) || 0);
    
    // Exclude declined items from totals
    if (item.itemStatus !== 'declined_by_seller') {
      farmersSum += item.cropSubtotal;
      baseHubFeeSum += Math.round((Number(item.quantity) || 1) * (item.unit === 'kg' ? 0.35 : 35));
      logisticsFeeSum += Math.round((Number(item.quantity) || 1) * (item.unit === 'kg' ? 0.95 : 95));
    }
  });

  // Small order rule: orders with crop subtotal < ₹500 get an additional ₹30 Hub Management Fee
  const hubMgmtFee = (farmersSum > 0 && farmersSum < 500) ? 30 : 0;
  this.hubManagementFee = hubMgmtFee;

  // Hub Quality Inspection & Hub Fee (+ hubMgmtFee)
  this.destinationHubFee = baseHubFeeSum + hubMgmtFee;

  // Distance-based delivery price calculation
  const distKm = Number(this.distanceToHub) || 12.5;
  const distanceBasedDeliveryFee = Math.max(150, Math.round(distKm * 15));
  this.finalDeliveryFee = Math.max(distanceBasedDeliveryFee, logisticsFeeSum, 150);

  // Transporter 1st mile (40%) & last mile (60%) delivery fee shares
  this.firstMileDeliveryShare = Math.round(this.finalDeliveryFee * 0.4);
  this.lastMileDeliveryShare = this.finalDeliveryFee - this.firstMileDeliveryShare;

  this.platformFee = this.items.length > 0 ? 9 : 0;
  const tax = Math.round(farmersSum * 0.025);

  this.grandTotal = farmersSum > 0
    ? (farmersSum + this.destinationHubFee + this.finalDeliveryFee + tax + this.platformFee)
    : 0;

  if (!this.statusTimestamps) {
    this.statusTimestamps = { placedAt: this.createdAt || new Date() };
  } else if (!this.statusTimestamps.placedAt) {
    this.statusTimestamps.placedAt = this.createdAt || new Date();
  }

  next();
});

// ==================================================================
// INDEXES FOR FAST QUERYING
// ==================================================================
orderSchema.index({ buyerId: 1, createdAt: -1 });
orderSchema.index({ destinationHubId: 1, orderStatus: 1 });
orderSchema.index({ 'items.sellerId': 1, createdAt: -1 });
orderSchema.index({ 'logisticsLegs.driverId': 1 });

module.exports = mongoose.model('Order', orderSchema);
