/**
 * Finite State Machine (FSM) rules for Order & Item lifecycle transitions.
 * Ensures strict supply chain progression and prevents state jumping.
 */

const ALLOWED_STATE_TRANSITIONS = {
  placed: ['seller_accepted', 'partially_accepted', 'pending_seller_confirmations', 'order_confirmed', 'dispatched_by_farmer', 'collecting_at_origin_hubs', 'origin_hub_received', 'quality_approved', 'in_transit', 'inter_hub_transit', 'out_for_delivery', 'delivered', 'cancelled'],
  pending_seller_confirmations: ['seller_accepted', 'partially_accepted', 'order_confirmed', 'dispatched_by_farmer', 'collecting_at_origin_hubs', 'origin_hub_received', 'quality_approved', 'in_transit', 'inter_hub_transit', 'out_for_delivery', 'delivered', 'cancelled'],
  seller_accepted: ['dispatched_by_farmer', 'collecting_at_origin_hubs', 'origin_hub_received', 'quality_approved', 'in_transit', 'inter_hub_transit', 'out_for_delivery', 'delivered', 'cancelled'],
  partially_accepted: ['dispatched_by_farmer', 'collecting_at_origin_hubs', 'origin_hub_received', 'quality_approved', 'in_transit', 'inter_hub_transit', 'out_for_delivery', 'delivered', 'cancelled'],
  order_confirmed: ['dispatched_by_farmer', 'collecting_at_origin_hubs', 'origin_hub_received', 'quality_approved', 'in_transit', 'inter_hub_transit', 'out_for_delivery', 'delivered', 'cancelled'],
  dispatched_by_farmer: ['dispatched_by_farmer', 'collecting_at_origin_hubs', 'origin_hub_received', 'quality_approved', 'in_transit', 'inter_hub_transit', 'consolidating_at_dest_hub', 'out_for_delivery', 'delivered', 'cancelled'],
  collecting_at_origin_hubs: ['origin_hub_received', 'quality_approved', 'in_transit', 'inter_hub_transit', 'consolidating_at_dest_hub', 'out_for_delivery', 'delivered', 'cancelled'],
  origin_hub_received: ['quality_approved', 'quality_rejected', 'in_transit', 'inter_hub_transit', 'consolidating_at_dest_hub', 'out_for_delivery', 'delivered', 'disputed', 'cancelled'],
  quality_approved: ['in_transit', 'inter_hub_transit', 'consolidating_at_dest_hub', 'out_for_delivery', 'delivered', 'cancelled'],
  quality_rejected: ['cancelled', 'disputed', 'quality_approved', 'placed', 'partially_refunded'],
  in_transit: ['inter_hub_transit', 'consolidating_at_dest_hub', 'out_for_delivery', 'delivered', 'disputed'],
  inter_hub_transit: ['received_at_dest_hub', 'consolidating_at_dest_hub', 'dest_qc_approved', 'out_for_delivery', 'delivered', 'disputed'],
  received_at_dest_hub: ['dest_qc_approved', 'out_for_delivery', 'delivered', 'disputed'],
  dest_qc_approved: ['out_for_delivery', 'delivered', 'completed', 'disputed'],
  consolidating_at_dest_hub: ['dest_qc_approved', 'out_for_delivery', 'delivered', 'disputed'],
  out_for_delivery: ['delivered', 'completed', 'disputed'],
  delivered: ['completed', 'disputed'],
  completed: [],
  cancelled: [],
  disputed: ['cancelled', 'quality_approved', 'in_transit', 'delivered'],
};

/**
 * Validates if a state transition from currentStatus to targetStatus is allowed.
 *
 * @param {String} currentStatus - Current order/item status
 * @param {String} targetStatus - Requested target status
 * @returns {Boolean} True if valid transition
 */
const isValidTransition = (currentStatus, targetStatus) => {
  if (!currentStatus || !targetStatus) return false;
  if (currentStatus === targetStatus) return true; // Idempotent updates allowed

  const ITEM_PROGRESSION_WEIGHTS = {
    cancelled: -1,
    quality_rejected: -1,
    placed: 0,
    pending_seller_confirmations: 0,
    seller_accepted: 1,
    partially_accepted: 1,
    order_confirmed: 1,
    dispatched_by_farmer: 2,
    collecting_at_origin_hubs: 2,
    origin_hub_received: 3,
    quality_approved: 4,
    in_transit: 5,
    inter_hub_transit: 5,
    received_at_dest_hub: 6,
    dest_qc_approved: 6.5,
    consolidating_at_dest_hub: 6.8,
    out_for_delivery: 7,
    delivered: 8,
    completed: 9
  };

  const currentWeight = ITEM_PROGRESSION_WEIGHTS[currentStatus] ?? 0;
  const targetWeight = ITEM_PROGRESSION_WEIGHTS[targetStatus] ?? 0;

  // Forward supply chain progression (currentWeight <= targetWeight) is ALWAYS allowed
  if (currentStatus !== 'cancelled' && currentStatus !== 'completed' && targetWeight >= currentWeight) {
    return true;
  }

  const allowedNext = ALLOWED_STATE_TRANSITIONS[currentStatus] || [];
  return allowedNext.includes(targetStatus);
};

module.exports = { ALLOWED_STATE_TRANSITIONS, isValidTransition };
