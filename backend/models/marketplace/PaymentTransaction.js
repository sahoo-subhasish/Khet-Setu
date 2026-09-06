const mongoose = require('mongoose');

const paymentTransactionSchema = new mongoose.Schema(
  {
    orderId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Order',
      required: [true, 'Please provide order ID'],
    },
    orderItemId: {
      type: String,
      trim: true,
    },
    payerId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: [true, 'Please provide payer user ID'],
    },
    payeeId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: [true, 'Please provide payee user ID'],
    },
    amount: {
      type: Number,
      required: [true, 'Please provide transaction amount'],
      min: [0, 'Amount cannot be negative'],
    },
    currency: {
      type: String,
      default: 'INR',
      uppercase: true,
      trim: true,
    },
    paymentMethod: {
      type: String,
      enum: ['escrow', 'upi', 'netbanking', 'card', 'bank_transfer', 'cod'],
      default: 'escrow',
    },
    transactionType: {
      type: String,
      enum: ['escrow_lock', 'seller_payout', 'transporter_payout', 'hub_payout', 'refund'],
      required: [true, 'Please specify transaction type'],
    },
    status: {
      type: String,
      enum: ['pending', 'escrow_locked', 'disbursed', 'failed', 'refunded'],
      default: 'pending',
    },
    gatewayTransactionId: {
      type: String,
      trim: true,
    },
    notes: {
      type: String,
      trim: true,
    },
  },
  {
    timestamps: true,
  }
);

paymentTransactionSchema.index({ orderId: 1, transactionType: 1 });
paymentTransactionSchema.index({ payerId: 1, createdAt: -1 });
paymentTransactionSchema.index({ payeeId: 1, createdAt: -1 });

module.exports = mongoose.model('PaymentTransaction', paymentTransactionSchema);
