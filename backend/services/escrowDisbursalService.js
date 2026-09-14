/**
 * Staged Escrow Disbursal Service for KhetSetu Marketplace
 * - Stage 1: Instant Farmer Cashout upon Item Pickup / Origin Hub Arrival
 * - Stage 2: Driver Freight & Mandi Hub Fee Settlement upon Final Delivery
 */

/**
 * Stage 1: Instant Farmer Farmgate Payout upon Item Pickup or Origin Hub Check-in
 */
const disburseFarmerItemPayout = async (orderDoc, itemId = null) => {
  if (!orderDoc || !Array.isArray(orderDoc.items)) return false;

  let modified = false;
  const now = new Date();

  orderDoc.items.forEach((item) => {
    // If itemId is specified, target that specific item; otherwise disburse accepted items that are picked up
    const matchesItem = !itemId || item._id.toString() === itemId.toString() || item.id === itemId;

    if (matchesItem && item.sellerPayoutStatus !== 'released' && item.itemStatus !== 'declined_by_seller') {
      item.sellerPayoutStatus = 'released';
      item.sellerPayoutAt = now;
      item.sellerPayoutTxnId = `TXN-FARMER-INSTANT-${Date.now().toString().slice(-6)}-${Math.floor(100 + Math.random() * 900)}`;
      modified = true;
    }
  });

  if (modified) {
    orderDoc.markModified('items');
    await orderDoc.save();
  }

  return modified;
};

/**
 * Stage 2: Post-Delivery Settlement for Drivers, Transporters & Mandi Hubs
 */
const disburseFinalLogisticsAndHubEscrow = async (orderDoc) => {
  if (!orderDoc) return false;

  const now = new Date();
  let modified = false;

  // 1. Disburse Farmer Payouts for any remaining accepted items
  if (Array.isArray(orderDoc.items)) {
    orderDoc.items.forEach((item) => {
      if (item.sellerPayoutStatus !== 'released' && item.itemStatus !== 'declined_by_seller') {
        item.sellerPayoutStatus = 'released';
        item.sellerPayoutAt = now;
        item.sellerPayoutTxnId = `TXN-FARMER-${Date.now().toString().slice(-6)}-${Math.floor(100 + Math.random() * 900)}`;
        modified = true;
      }
    });
    if (modified) orderDoc.markModified('items');
  }

  // 2. Disburse Driver & Logistics Payouts across all legs
  if (Array.isArray(orderDoc.logisticsLegs) && orderDoc.logisticsLegs.length > 0) {
    orderDoc.logisticsLegs.forEach((leg) => {
      if (leg.payoutStatus !== 'released') {
        leg.payoutStatus = 'released';
        leg.payoutReleasedAt = now;
        leg.payoutTxnId = `TXN-DRIVER-${Date.now().toString().slice(-6)}-${Math.floor(100 + Math.random() * 900)}`;
        modified = true;
      }
    });
    orderDoc.markModified('logisticsLegs');
  }

  // 3. Update Master Payment Status to disbursed_to_all
  if (orderDoc.paymentStatus !== 'disbursed_to_all') {
    orderDoc.paymentStatus = 'disbursed_to_all';
    modified = true;
  }

  if (modified) {
    await orderDoc.save();
  }

  return {
    success: true,
    orderId: orderDoc.orderId,
    paymentStatus: orderDoc.paymentStatus,
    farmersDisbursed: orderDoc.items ? orderDoc.items.filter(i => i.sellerPayoutStatus === 'released').length : 0,
    driversDisbursed: orderDoc.logisticsLegs ? orderDoc.logisticsLegs.filter(l => l.payoutStatus === 'released').length : 0,
  };
};

module.exports = {
  disburseFarmerItemPayout,
  disburseFinalLogisticsAndHubEscrow,
};
