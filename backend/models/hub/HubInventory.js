const mongoose = require('mongoose');

const hubInventorySchema = new mongoose.Schema(
  {
    // Unique Batch Tracking Identifier (e.g. "INV-TOM-2026-0042")
    inventoryBatchId: {
      type: String,
      required: true,
      unique: true,
    },

    // Reference Links
    hubId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Hub',
      required: [true, 'Hub ID is required'],
    },
    orderId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Order',
      required: false, // Optional: Can be linked to an order or unassigned stock
    },
    orderItemId: {
      type: mongoose.Schema.Types.ObjectId,
      required: false,
    },
    qualityCheckId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'QualityCheck',
      required: false, // Linked Quality Check report
    },
    sellerId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: [true, 'Seller (Farmer/FPO) ID is required'],
    },

    // Crop Categorization (Used for Level 1 Grouped Cards)
    cropName: {
      type: String, // e.g. "Tomato", "Potato", "Onion"
      required: [true, 'Crop name is required'],
      trim: true,
      lowercase: true, // Standardized for fast aggregation grouping
    },
    variety: {
      type: String, // e.g. "Hybrid Roma", "Desi Local", "Cherry Tomato"
      required: true,
      trim: true,
    },
    cropCategory: {
      type: String,
      enum: ['vegetables', 'fruits', 'grains', 'pulses', 'leafy_vegetables', 'spices'],
      default: 'vegetables',
    },
    cropImage: {
      type: String,
      trim: true,
    },

    // Stock Quantities (Used for Level 2 Detailed Order Cards)
    initialQuantityKg: {
      type: Number,
      required: [true, 'Initial quantity is required'],
      min: [0, 'Quantity cannot be negative'],
    },
    currentQuantityKg: {
      type: Number,
      required: [true, 'Current quantity is required'],
      min: [0, 'Quantity cannot be negative'],
    },
    reservedQuantityKg: {
      type: Number,
      default: 0, // Quantity locked for outgoing dispatch
      min: 0,
    },
    unit: {
      type: String,
      enum: ['kg', 'quintal', 'ton'],
      default: 'kg',
    },

    // Quality Grade Snapshot from Inspection
    assignedGrade: {
      type: String,
      enum: ['Grade_A', 'Grade_B', 'Grade_C', 'Grade A', 'Grade A+', 'Grade B', 'Grade C', 'Rejected', 'Uninspected'],
      default: 'Uninspected',
    },

    // Warehouse Physical Storage Location
    storageType: {
      type: String,
      enum: ['cold_storage', 'dry_warehouse'],
      required: true,
    },
    chamberNumber: {
      type: String, // e.g. "Chamber 2", "Cold Room B"
      required: true,
    },
    rackBinLocation: {
      type: String, // e.g. "Bay 3 - Rack B - Bin 12"
      required: true,
    },
    storageTempCelsius: {
      type: Number, // e.g. 10°C for Tomatoes
    },

    // Batch Status & Expiry Lifecycle
    dispatchedItemIds: [
      {
        type: String,
      },
    ],
    batchStatus: {
      type: String,
      enum: ['in_stock', 'partially_dispatched', 'fully_dispatched', 'spoiled'],
      default: 'in_stock',
    },
    receivedAt: {
      type: Date,
      default: Date.now,
    },
    expiryDate: {
      type: Date, // FEFO sorting (First Expiring, First Out)
    },
  },
  {
    timestamps: true,
  }
);

// Pre-save hook: Auto-generate inventoryBatchId if missing
hubInventorySchema.pre('save', function (next) {
  if (!this.inventoryBatchId) {
    const cropCode = (this.cropName || 'CROP').substring(0, 3).toUpperCase();
    const randomSuffix = Math.floor(1000 + Math.random() * 9000);
    this.inventoryBatchId = `INV-${cropCode}-${new Date().getFullYear()}-${randomSuffix}`;
  }
  next();
});

// Compound Indexes for fast grouped & drill-down queries
hubInventorySchema.index({ hubId: 1, cropName: 1, batchStatus: 1 });
hubInventorySchema.index({ hubId: 1, batchStatus: 1, expiryDate: 1 });

module.exports = mongoose.model('HubInventory', hubInventorySchema);
