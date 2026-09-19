/**
 * Recalculates order subtotal, hub handling fees, logistics fees, tax, platform fee,
 * and grandTotal for active (non-declined) items in an order.
 * 
 * @param {Object} order - Mongoose Order document
 */
const recalculateOrderFinancials = (order) => {
  if (!order || !Array.isArray(order.items)) return;

  let activeSubtotal = 0;
  let hubFeeSum = 0;
  let logisticsFeeSum = 0;

  order.items.forEach((item) => {
    if (!['declined_by_seller', 'quality_rejected'].includes(item.itemStatus)) {
      const qty = Number(item.quantity) || 0;
      const price = Number(item.listedPricePerUnit) || Number(item.pricePerUnit) || 0;
      item.cropSubtotal = qty * price;
      activeSubtotal += item.cropSubtotal;

      hubFeeSum += Math.round(qty * (item.unit === 'kg' ? 0.35 : 35));
      logisticsFeeSum += Math.round(qty * (item.unit === 'kg' ? 0.95 : 95));
    } else {
      item.cropSubtotal = 0;
    }
  });

  // Small order rule: orders with crop subtotal < ₹500 get an additional ₹30 Hub Management Fee
  const hubMgmtFee = (activeSubtotal > 0 && activeSubtotal < 500) ? 30 : 0;
  const totalHubFee = hubFeeSum + hubMgmtFee;

  // Distance-based delivery price calculation
  const distKm = Number(order.distanceToHub) || 12.5;
  const distanceBasedDeliveryFee = Math.max(150, Math.round(distKm * 15));
  const deliveryFee = Math.max(distanceBasedDeliveryFee, logisticsFeeSum, 150);

  const firstMileShare = Math.round(deliveryFee * 0.4);
  const lastMileShare = deliveryFee - firstMileShare;

  const tax = Math.round(activeSubtotal * 0.05);
  const platformFee = Math.round(activeSubtotal * 0.02);

  order.totalFarmersSubtotal = activeSubtotal;
  order.hubManagementFee = hubMgmtFee;
  order.destinationHubFee = totalHubFee;
  order.finalDeliveryFee = deliveryFee;
  order.firstMileDeliveryShare = firstMileShare;
  order.lastMileDeliveryShare = lastMileShare;

  // Backwards compatibility aliases
  order.originHubsFee = totalHubFee;
  order.interHubTransportFee = deliveryFee;
  order.platformFee = platformFee;
  order.grandTotal = activeSubtotal > 0 ? (activeSubtotal + totalHubFee + deliveryFee + tax + platformFee) : 0;
};

module.exports = { recalculateOrderFinancials };
