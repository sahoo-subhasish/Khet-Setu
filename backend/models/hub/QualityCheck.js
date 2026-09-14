const mongoose = require('mongoose');

const qualityCheckSchema = new mongoose.Schema(
  {
    // Custom Unique Inspection Identifier
    qualityCheckId: {
      type: String,
      required: true,
      unique: true, // e.g. "QC-2026-9482"
      default: () => `QC-${new Date().getFullYear()}-${Math.floor(1000 + Math.random() * 9000)}`,
    },

    // Reference Links
    orderId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Order',
      required: [true, 'Order ID is required'],
    },
    orderItemId: {
      type: mongoose.Schema.Types.ObjectId,
      required: [true, 'Order Item ID is required'],
    },
    cropListingId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'CropListing',
      required: [true, 'Crop Listing ID is required'],
    },
    hubId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Hub',
      required: [true, 'Hub ID is required'],
    },
    inspectorId: {
      type: String,
      trim: true,
    },
    inspectorName: {
      type: String,
      trim: true,
      default: 'Hub Staff / Inspector',
    },
    sellerId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: [true, 'Seller (Farmer/FPO) ID is required'],
    },

    // Crop Details
    cropName: {
      type: String,
      required: [true, 'Crop name is required'],
      trim: true,
    },
    variety: {
      type: String,
      trim: true,
    },

    // Weight & Quantity Verification
    declaredQuantity: {
      type: Number,
      required: [true, 'Declared quantity is required'],
      min: [0, 'Declared quantity cannot be negative'],
    },
    receivedQuantity: {
      type: Number,
      required: [true, 'Received weighbridge quantity is required'],
      min: [0, 'Received quantity cannot be negative'],
    },
    acceptedQuantity: {
      type: Number,
      required: [true, 'Accepted quantity is required'],
      min: [0, 'Accepted quantity cannot be negative'],
    },
    rejectedQuantity: {
      type: Number,
      default: 0,
      min: [0, 'Rejected quantity cannot be negative'],
    },
    unit: {
      type: String,
      enum: ['kg', 'quintal', 'ton'],
      default: 'quintal',
    },

    // Physical & Quality Grade Parameters
    assignedGrade: {
      type: String,
      enum: ['Grade_A', 'Grade_B', 'Grade_C', 'Rejected'],
      required: [true, 'Quality Grade assignment is required'],
    },
    moisturePercentage: {
      type: Number,
      min: [0, 'Moisture percentage cannot be negative'],
      max: [100, 'Moisture percentage cannot exceed 100%'],
    },
    foreignMatterPercentage: {
      type: Number,
      default: 0,
      min: 0,
      max: 100,
    },
    damagedKernelsPercentage: {
      type: Number,
      default: 0,
      min: 0,
      max: 100,
    },
    isOrganicVerified: {
      type: Boolean,
      default: false,
    },

    // Inspection Status & Remarks
    overallStatus: {
      type: String,
      enum: ['passed', 'passed_with_grade_downgrade', 'failed', 'pending_reinspection'],
      default: 'passed',
    },
    rejectionReason: {
      type: String,
      trim: true,
    },
    inspectorNotes: {
      type: String,
      trim: true,
    },

    // Media & Visual Evidence
    inspectionPhotos: [
      {
        type: String,
        trim: true,
      },
    ],
    labReportUrl: {
      type: String,
      trim: true,
    },

    // QC Return Handover OTP & SLA Metrics
    qcReturnOtp: { type: String },
    qcTurnaroundMinutes: { type: Number },

    inspectedAt: {
      type: Date,
      default: Date.now,
    },
  },
  {
    timestamps: true,
  }
);

// Pre-save hook to calculate rejected quantity & auto-generate QC ID if missing
qualityCheckSchema.pre('save', function (next) {
  if (this.receivedQuantity !== undefined && this.acceptedQuantity !== undefined) {
    this.rejectedQuantity = Math.max(0, this.receivedQuantity - this.acceptedQuantity);
  }

  if (!this.qualityCheckId) {
    const randomSuffix = Math.floor(1000 + Math.random() * 9000);
    this.qualityCheckId = `QC-${new Date().getFullYear()}-${randomSuffix}`;
  }

  next();
});

// Indexes for fast querying
qualityCheckSchema.index({ orderId: 1, hubId: 1 });
qualityCheckSchema.index({ hubId: 1, overallStatus: 1 });
qualityCheckSchema.index({ inspectorId: 1, createdAt: -1 });

module.exports = mongoose.model('QualityCheck', qualityCheckSchema);
