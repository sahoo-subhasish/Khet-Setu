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

  // 📍 Origin Hub (Farmer's local hub for pickup & quality testing)
  originHubId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Hub',
    required: [true, 'Origin Hub ID is required'],
  },
  originHub: {
    type: String,
    default: 'Central Mandi Hub',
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
      'accepted_by_seller',   // ✅ Farmer confirmed stock
      'awaiting_driver_assignment', // 🔍 Dispatcher fixed/ready, awaiting driver claim
      'driver_en_route_to_farm',    // 🚚 Driver claimed job, driving to farm
      'declined_by_seller',   // ❌ Farmer declined
      'dispatched_by_farmer', // 🚚 Farmer dispatched produce
      'collecting_at_farm',
      'origin_hub_received',
      'received_at_origin_hub',
      'quality_approved',
      'loaded_at_origin_hub',       // 📦 Loaded on inter-hub freight truck
      'dest_qc_approved',
      'quality_rejected',
      'in_transit_to_dest_hub',
      'in_transit',
      'arrived_at_dest_hub_gate',    // 🚚 Freight truck arrived at destination hub gate
      'received_at_dest_hub',
      'consolidating_at_dest_hub',
      'ready_for_last_mile',        // 🏭 Multi-seller batch consolidated & ready for buyer delivery
      'out_for_delivery',
      'delivered_to_buyer',
      'delivered',
      'completed',
      'cancelled',
      'disputed',
    ],
    default: 'placed',
  },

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

    // 📍 Destination Hub (Buyer's local Hub - Collects payment & consolidates)
    destinationHubId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Hub',
      required: [true, 'Destination Hub ID is required'],
    },

    // 🏬 EXPLICIT HUBS PARTICIPATION TRACKING
    involvedHubIds: [
      {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'Hub',
      },
    ],
    totalHubsInvolved: {
      type: Number,
      default: 1, // Number of unique hubs participating
    },
    isMultiHubOrder: {
      type: Boolean,
      default: false, // true if totalHubsInvolved > 1
    },
    consolidationStatus: {
      type: String,
      enum: [
        'awaiting_origin_pickups',
        'in_inter_hub_transit',
        'consolidated_at_last_mile',
        'out_for_final_delivery'
      ],
      default: 'awaiting_origin_pickups',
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
      required: true, // Sum of cropSubtotals for accepted items
    },
    originHubsFee: { type: Number, default: 0 },
    destinationHubFee: { type: Number, default: 0 },
    interHubTransportFee: { type: Number, default: 0 },
    finalDeliveryFee: { type: Number, default: 0 },
    platformFee: { type: Number, default: 0 },
    grandTotal: {
      type: Number,
      required: true, // Paid by Buyer to Destination Hub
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
        'seller_accepted',              // ✅ Farmer confirmed stock
        'partially_accepted',           // ⏳ Partial seller acceptance
        'driver_en_route_to_farm',       // 🚚 Driver claimed job, driving to farm
        'dispatched_by_farmer',         // 🚚 Farmer dispatched produce
        'origin_hub_received',
        'received_at_origin_hub',
        'received_at_dest_hub',
        'quality_approved',
        'loaded_at_origin_hub',          // 📦 Loaded on inter-hub freight truck
        'dest_qc_approved',
        'quality_rejected',
        'in_transit',
        'arrived_at_dest_hub_gate',       // 🚚 Freight truck arrived at destination hub gate
        'pending_seller_confirmations', // ⏳ Phase 1: Waiting for farmers to accept/decline
        'order_confirmed',              // ✅ Phase 2: All items confirmed, logistics & financials locked
        'awaiting_driver_assignment',   // 🔍 Dispatcher fixed/ready, awaiting driver claim
        'collecting_at_origin_hubs',    // 🚚 Drivers picking up confirmed crops
        'inter_hub_transit',            // 🚚 Trucks moving crops to Destination Hub
        'consolidating_at_dest_hub',    // 🏭 Packaging confirmed crops together
        'ready_for_last_mile',           // 🏭 Consolidated & ready for last mile delivery
        'out_for_delivery',             // 🛵 Delivering to Buyer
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
    farmPickupOtp: { type: String },         // 1. Farmer -> First-Mile Driver
    originHubDropOtp: { type: String },      // 2. First-Mile Driver -> Origin Hub Manager
    interHubPickupOtp: { type: String },     // 3. Origin Hub Manager -> Inter-Hub Transporter
    destHubDropOtp: { type: String },        // 4. Inter-Hub Transporter -> Dest Hub Manager
    lastMilePickupOtp: { type: String },     // 5. Dest Hub Manager -> Last-Mile Driver
    driverOtpVerified: { type: Boolean, default: false },
    driverPickupOtpVerified: { type: Boolean, default: false },
    driverHubDeliveryOtpVerified: { type: Boolean, default: false },
    driverOtpVerifiedAt: { type: Date },

    // ⏰ Estimated Delivery Date AND Time
    estimatedDeliveryTime: { type: Date, required: true }, // Exact ISO Date + Time
    estimatedDeliveryWindow: {
      minDate: { type: Date },
      maxDate: { type: Date },
      slotLabel: { type: String }, // e.g. "10:00 AM - 02:00 PM"
    },
    deliveredAt: { type: Date }, // Exact delivery timestamp
  },
  {
    timestamps: true,
  }
);

// ==================================================================
// PRE-SAVE HOOK: Auto-calculate Confirmed Hub Sets, Counts & Financial Totals
// ==================================================================
orderSchema.pre('save', function (next) {
  const generateOtp = () => Math.floor(1000 + Math.random() * 9000).toString();

  // Group pickup OTP by seller shipment batch so all items from the same farmer share 1 OTP
  const sellerOtpMap = new Map();
  if (this.items && this.items.length > 0) {
    this.items.forEach((item) => {
      const sKey = (item.sellerId ? item.sellerId.toString() : null) || item.sellerName || 'default_seller';
      if (!sellerOtpMap.has(sKey)) {
        if (item.pickupOtp && item.pickupOtp.toString().trim().length >= 4) {
          sellerOtpMap.set(sKey, item.pickupOtp.toString().trim());
        } else {
          sellerOtpMap.set(sKey, generateOtp());
        }
      }
      item.pickupOtp = sellerOtpMap.get(sKey);
    });
  }

  const firstSellerOtp = sellerOtpMap.size > 0 ? sellerOtpMap.values().next().value : generateOtp();

  if (!this.farmPickupOtp) this.farmPickupOtp = firstSellerOtp;
  if (!this.originHubDropOtp) this.originHubDropOtp = generateOtp();
  if (!this.interHubPickupOtp) this.interHubPickupOtp = generateOtp();
  if (!this.destHubDropOtp) this.destHubDropOtp = generateOtp();
  if (!this.lastMilePickupOtp) this.lastMilePickupOtp = generateOtp();
  if (!this.deliveryOtp) this.deliveryOtp = generateOtp();

    let farmersSum = 0;
    let hubFeeSum = 0;
    let logisticsFeeSum = 0;
    const hubSet = new Set();

    const getHubIdStr = (hubRef) => {
      if (!hubRef) return null;
      if (typeof hubRef === 'object' && hubRef._id) return hubRef._id.toString();
      if (typeof hubRef === 'string') return hubRef;
      return hubRef.toString();
    };

    // 1. Destination Hub
    const destHubStr = getHubIdStr(this.destinationHubId);
    if (destHubStr && mongoose.Types.ObjectId.isValid(destHubStr)) {
      hubSet.add(destHubStr);
    }

    // 2. Iterate items: calculate subtotals & collect Origin Hubs for active/accepted items
    this.items.forEach((item) => {
      item.cropSubtotal = (Number(item.quantity) || 1) * (Number(item.listedPricePerUnit) || 0);
      
      // Exclude declined items from farmers sum and active hubs list
      if (item.itemStatus !== 'declined_by_seller') {
        farmersSum += item.cropSubtotal;
        hubFeeSum += Math.round((Number(item.quantity) || 1) * (item.unit === 'kg' ? 0.35 : 35));
        logisticsFeeSum += Math.round((Number(item.quantity) || 1) * (item.unit === 'kg' ? 0.95 : 95));
        const originHubStr = getHubIdStr(item.originHubId);
        if (originHubStr && mongoose.Types.ObjectId.isValid(originHubStr)) {
          hubSet.add(originHubStr);
        }
      }
    });

    // 3. Set Hub Participation Fields
    this.involvedHubIds = Array.from(hubSet)
      .filter((id) => mongoose.Types.ObjectId.isValid(id))
      .map((id) => new mongoose.Types.ObjectId(id));
    this.totalHubsInvolved = hubSet.size;
    this.isMultiHubOrder = this.totalHubsInvolved > 1;

    // 4. Set Financial Totals
    this.totalFarmersSubtotal = farmersSum;
    this.originHubsFee = hubFeeSum;
    this.interHubTransportFee = logisticsFeeSum;
    this.platformFee = this.items.length > 0 ? 9 : 0;
    const tax = Math.round(farmersSum * 0.025);

    this.grandTotal = farmersSum > 0
      ? (farmersSum + hubFeeSum + logisticsFeeSum + tax + this.platformFee)
      : 0;

  next();
});

// ==================================================================
// INDEXES FOR FAST QUERYING
// ==================================================================
orderSchema.index({ buyerId: 1, createdAt: -1 });
orderSchema.index({ destinationHubId: 1, orderStatus: 1 });
orderSchema.index({ involvedHubIds: 1, orderStatus: 1 });
orderSchema.index({ isMultiHubOrder: 1 });
orderSchema.index({ 'items.originHubId': 1, orderStatus: 1 });
orderSchema.index({ 'items.sellerId': 1, createdAt: -1 });
orderSchema.index({ 'logisticsLegs.driverId': 1 });

module.exports = mongoose.model('Order', orderSchema);
