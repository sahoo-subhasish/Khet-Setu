/**
 * Priority weights for order item fulfillment states.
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
  in_transit_to_dest_hub: 5,
  arrived_at_dest_hub_gate: 5.5,
  received_at_dest_hub: 6,
  dest_qc_approved: 6.5,
  ready_for_last_mile: 6.8,
  out_for_delivery: 7,
  delivered_to_buyer: 8,
  disputed: 9,
};

/**
 * Dynamically derives the master orderStatus based on the lowest common
 * progress weight among all active (non-declined) items in the order.
 * 
 * @param {Array} items - Array of order item sub-documents
 * @returns {String} Master orderStatus
 */
const deriveMasterOrderStatus = (items = []) => {
  if (!Array.isArray(items) || items.length === 0) {
    return 'placed';
  }

  const activeItems = items.filter(i => i.itemStatus !== 'declined_by_seller');

  if (activeItems.length === 0) {
    return 'cancelled';
  }

  const allDelivered = activeItems.every(i => i.itemStatus === 'delivered' || i.itemStatus === 'completed');
  if (allDelivered) return 'delivered';

  const allOutForDelivery = activeItems.every(i => ['out_for_delivery', 'delivered_to_buyer', 'delivered', 'completed'].includes(i.itemStatus));
  if (allOutForDelivery) return 'out_for_delivery';

  const allReadyForLastMile = activeItems.every(i => ['ready_for_last_mile', 'out_for_delivery', 'delivered', 'completed'].includes(i.itemStatus));
  if (allReadyForLastMile) return 'ready_for_last_mile';

  const qcDoneStatuses = ['quality_approved', 'dest_qc_approved', 'ready_for_last_mile', 'quality_rejected'];
  const allCompletedQc = activeItems.every(i => qcDoneStatuses.includes(i.itemStatus));
  const anyApproved = activeItems.some(i => ['quality_approved', 'dest_qc_approved', 'ready_for_last_mile'].includes(i.itemStatus));

  if (allCompletedQc) {
    return anyApproved ? 'ready_for_last_mile' : 'quality_rejected';
  }

  const hubAdvancedStatuses = ['received_at_dest_hub', 'consolidating_at_dest_hub', 'dest_qc_approved', 'quality_approved', 'ready_for_last_mile', 'out_for_delivery', 'delivered'];
  const anyAtHub = activeItems.some(i => hubAdvancedStatuses.includes(i.itemStatus));

  if (anyAtHub) {
    return 'consolidating_at_dest_hub';
  }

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
    case 5: return 'inter_hub_transit';
    case 5.5: return 'arrived_at_dest_hub_gate';
    case 6: return 'consolidating_at_dest_hub';
    case 6.5: return 'dest_qc_approved';
    case 6.8: return 'ready_for_last_mile';
    case 7: return 'out_for_delivery';
    case 8: return 'delivered';
    case 9: return 'disputed';
    default: return 'placed';
  }
};

/**
 * Dynamically derives consolidationStatus for multi-hub/single-hub orders based on item states.
 * 
 * Enum options:
 * - 'awaiting_origin_pickups'
 * - 'in_inter_hub_transit'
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
  if (masterStatus === 'consolidating_at_dest_hub') {
    return 'consolidated_at_last_mile';
  }

  if (!Array.isArray(items) || items.length === 0) {
    return ['origin_hub_received', 'quality_approved', 'inter_hub_transit', 'in_transit'].includes(masterStatus)
      ? 'in_inter_hub_transit'
      : 'awaiting_origin_pickups';
  }

  const activeItems = items.filter(i => i && i.itemStatus !== 'declined_by_seller');
  if (activeItems.length === 0) {
    return 'awaiting_origin_pickups';
  }

  const minWeight = Math.min(
    ...activeItems.map(i => ITEM_PROGRESSION_WEIGHTS[i.itemStatus] ?? 0)
  );

  if (minWeight >= 7) {
    return 'out_for_final_delivery';
  }
  if (minWeight === 6) {
    return 'consolidated_at_last_mile';
  }
  if (minWeight >= 3 || ['origin_hub_received', 'quality_approved', 'inter_hub_transit', 'in_transit'].includes(masterStatus)) {
    return 'in_inter_hub_transit';
  }

  return 'awaiting_origin_pickups';
};

module.exports = { ITEM_PROGRESSION_WEIGHTS, deriveMasterOrderStatus, deriveConsolidationStatus };
