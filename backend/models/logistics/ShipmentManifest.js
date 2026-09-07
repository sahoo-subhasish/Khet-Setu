const mongoose = require('mongoose');

// Sub-schema for individual items/crates loaded into the truck
const manifestItemSchema = new mongoose.Schema({
  orderId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Order',
    required: true,
  },
  orderItemId: {
    type: mongoose.Schema.Types.ObjectId,
    required: true,
  },
  cropName: {
    type: String,
    required: true,
  },
  variety: {
    type: String,
  },
  quantityKg: {
    type: Number,
    required: true,
    min: [0, 'Quantity cannot be negative'],
  },
  numberOfCrates: {
    type: Number,
    default: 1,
  },
  crateBarcodeIds: [{
    type: String, // e.g. ["CRT-HUB01-8891", "CRT-HUB01-8892"]
  }],
});

const shipmentManifestSchema = new mongoose.Schema(
  {
    // Unique Human-Readable Gate Pass Code (e.g. "MNF-2026-9042")
    manifestNumber: {
      type: String,
      required: true,
      unique: true,
    },

    // Manifest Category
    manifestType: {
      type: String,
      enum: ['inbound_farmer_pickup', 'inter_hub_transfer', 'outbound_last_mile'],
      required: true,
    },

    // Hub Route Tracking
    originHubId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Hub',
      required: [true, 'Origin Hub is required'],
    },
    destinationHubId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Hub',
      required: [true, 'Destination Hub is required'],
    },

    // Transporter & Vehicle Information
    driverId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    driverName: { type: String, required: true },
    driverPhone: { type: String, required: true },
    vehicleNumber: { type: String, required: true }, // e.g. "MH-14-XY-8899"
    transporterName: { type: String, default: 'Khet-Setu Logistics' },

    // Loaded Items & Aggregate Cargo Metrics
    manifestItems: [manifestItemSchema],
    totalCargoWeightKg: {
      type: Number,
      required: true,
      default: 0,
    },
    totalCratesCount: {
      type: Number,
      default: 0,
    },

    // Security Gate Control & Handover OTPs
    gatePassOtp: {
      type: String,
      required: true, // Code verified by driver at exit/entry gates
    },
    securitySealNumber: {
      type: String, // Container/Truck tamper seal identifier
      trim: true,
    },
    isSealIntactOnArrival: {
      type: Boolean,
      default: true,
    },

    // Operational Lifecyle Status
    status: {
      type: String,
      enum: [
        'created',                // Loading manifest generated
        'loading_in_progress',    // Crates being loaded onto truck
        'dispatched',             // Truck departed origin hub gate
        'in_transit',             // On the road
        'arrived_at_destination', // Parked at destination hub gate
        'unloaded_and_verified',  // Crates verified into destination inventory
        'discrepancy_flagged',    // Weight loss or missing crates reported
      ],
      default: 'created',
    },

    // Hub Staff Audit Sign-offs
    dispatchedByStaffId: {
      type: String, // Origin Hub Staff ID
    },
    receivedByStaffId: {
      type: String, // Destination Hub Staff ID
    },

    // ISO Timestamps
    dispatchedAt: { type: Date },
    expectedArrivalAt: { type: Date },
    actualArrivedAt: { type: Date },
    unloadedAt: { type: Date },
  },
  {
    timestamps: true,
  }
);

// Pre-save hook: Auto-calculate totals and generate manifestNumber
shipmentManifestSchema.pre('save', function (next) {
  if (this.manifestItems && this.manifestItems.length > 0) {
    this.totalCargoWeightKg = this.manifestItems.reduce(
      (sum, item) => sum + (item.quantityKg || 0),
      0
    );
    this.totalCratesCount = this.manifestItems.reduce(
      (sum, item) => sum + (item.numberOfCrates || 0),
      0
    );
  }

  if (!this.manifestNumber) {
    const randomSuffix = Math.floor(1000 + Math.random() * 9000);
    this.manifestNumber = `MNF-${new Date().getFullYear()}-${randomSuffix}`;
  }

  next();
});

// Indexes for fast hub gate lookups
shipmentManifestSchema.index({ manifestNumber: 1 }, { unique: true });
shipmentManifestSchema.index({ originHubId: 1, status: 1 });
shipmentManifestSchema.index({ destinationHubId: 1, status: 1 });
shipmentManifestSchema.index({ driverId: 1, status: 1 });

module.exports = mongoose.model('ShipmentManifest', shipmentManifestSchema);
