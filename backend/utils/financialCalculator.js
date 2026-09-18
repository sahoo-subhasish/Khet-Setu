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

  const tax = Math.round(activeSubtotal * 0.025);
  const platformFee = activeSubtotal > 0 ? 9 : 0;
  const deliveryFee = Math.max(350, logisticsFeeSum);

  order.totalFarmersSubtotal = activeSubtotal;
  order.destinationHubFee = hubFeeSum;
  order.finalDeliveryFee = deliveryFee;
  // Backwards compatibility aliases
  order.originHubsFee = hubFeeSum;
  order.interHubTransportFee = logisticsFeeSum;
  order.platformFee = platformFee;
  order.grandTotal = activeSubtotal > 0 ? (activeSubtotal + hubFeeSum + deliveryFee + tax + platformFee) : 0;
};

module.exports = { recalculateOrderFinancials };
