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
    if (item.itemStatus !== 'declined_by_seller') {
      const qty = Number(item.quantity) || 1;
      const price = Number(item.listedPricePerUnit) || Number(item.pricePerUnit) || 0;
      item.cropSubtotal = qty * price;
      activeSubtotal += item.cropSubtotal;

      hubFeeSum += Math.round(qty * (item.unit === 'kg' ? 0.35 : 35));
      logisticsFeeSum += Math.round(qty * (item.unit === 'kg' ? 0.95 : 95));
    }
  });

  const tax = Math.round(activeSubtotal * 0.025);
  const platformFee = activeSubtotal > 0 ? 9 : 0;

  order.totalFarmersSubtotal = activeSubtotal;
  order.originHubsFee = hubFeeSum;
  order.interHubTransportFee = logisticsFeeSum;
  order.platformFee = platformFee;
  order.grandTotal = activeSubtotal > 0 ? (activeSubtotal + hubFeeSum + logisticsFeeSum + tax + platformFee) : 0;
};

module.exports = { recalculateOrderFinancials };
