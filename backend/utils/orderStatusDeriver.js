/**
 * Priority weights for single-hub order item fulfillment states.
 * Higher values represent further advancement along the supply chain.
 */
const ITEM_PROGRESSION_WEIGHTS = {
  declined_by_seller: -1,
  placed: 0,
  accepted_by_seller: 1,
  ready_for_dispatch: 1.5,
  awaiting_driver_assignment: 1.5,
  driver_en_route_to_farm: 1.8,
  dispatched_by_farmer: 2,
  collecting_at_farm: 2,
  received_at_origin_hub: 3,
  quality_approved: 4,
  ready_for_last_mile: 6,
  out_for_delivery: 7,
  delivered_to_buyer: 8,
  delivered: 8,
  completed: 8,
  disputed: 9,
};

/**
 * Dynamically derives the master orderStatus for single-hub orders based on the lowest common
 * progress weight among all active (non-declined) items in the order.
 * 
 * @param {Array} items - Array of order item sub-documents
 * @returns {String} Master orderStatus
 */
const deriveMasterOrderStatus = (items = []) => {
  if (!Array.isArray(items) || items.length === 0) {
    return 'placed';
  }

  const activeItems = items.filter(i => i && i.itemStatus !== 'declined_by_seller');

  if (activeItems.length === 0) {
    return 'cancelled';
  }

  const allDelivered = activeItems.every(i => ['delivered', 'completed', 'delivered_to_buyer'].includes(i.itemStatus));
  if (allDelivered) return 'delivered';

  const allOutForDelivery = activeItems.every(i => ['out_for_delivery', 'delivered_to_buyer', 'delivered', 'completed'].includes(i.itemStatus));
  if (allOutForDelivery) return 'out_for_delivery';

  const allReadyForLastMile = activeItems.every(i => ['ready_for_last_mile', 'out_for_delivery', 'delivered_to_buyer', 'delivered', 'completed'].includes(i.itemStatus));
  if (allReadyForLastMile) return 'ready_for_last_mile';

  // Find the minimum progress weight among active items
  const minWeight = Math.min(
    ...activeItems.map(i => ITEM_PROGRESSION_WEIGHTS[i.itemStatus] ?? 0)
  );

  switch (minWeight) {
    case -1: return 'quality_rejected';
    case 0: return 'pending_seller_confirmations';
    case 1: return 'order_confirmed';
    case 1.5: return 'awaiting_driver_assignment';
    case 1.8: return 'driver_en_route_to_farm';
    case 2: return 'dispatched_by_farmer';
    case 3: return 'origin_hub_received';
    case 4: return 'quality_approved';
    case 6: return 'ready_for_last_mile';
    case 7: return 'out_for_delivery';
    case 8: return 'delivered';
    case 9: return 'disputed';
    default: return 'placed';
  }
};

/**
 * Dynamically derives consolidationStatus for single-hub orders based on item states.
 * 
 * Enum options:
 * - 'awaiting_origin_pickups'
 * - 'consolidated_at_last_mile'
 * - 'out_for_final_delivery'
 * 
 * @param {Array} items - Order items
 * @param {String} masterStatus - Derived master orderStatus
 * @returns {String} consolidationStatus
 */
const deriveConsolidationStatus = (items = [], masterStatus = 'placed') => {
  if (['out_for_delivery', 'delivered', 'completed'].includes(masterStatus)) {
    return 'out_for_final_delivery';
  }
  if (['ready_for_last_mile', 'quality_approved'].includes(masterStatus)) {
    return 'consolidated_at_last_mile';
  }
  return 'awaiting_origin_pickups';
};

module.exports = { ITEM_PROGRESSION_WEIGHTS, deriveMasterOrderStatus, deriveConsolidationStatus };
