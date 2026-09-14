/**
 * Bi-directional mapping dictionary between master Order orderStatus
 * and orderItemSchema itemStatus.
 */
const MASTER_TO_ITEM_STATUS_MAP = {
  placed: 'placed',
  seller_accepted: 'accepted_by_seller',
  partially_accepted: 'accepted_by_seller',
  pending_seller_confirmations: 'placed',
  order_confirmed: 'accepted_by_seller',
  awaiting_driver_assignment: 'awaiting_driver_assignment',
  dispatched_by_farmer: 'dispatched_by_farmer',
  collecting_at_origin_hubs: 'dispatched_by_farmer',
  origin_hub_received: 'received_at_origin_hub',
  received_at_dest_hub: 'received_at_dest_hub',
  dest_qc_approved: 'dest_qc_approved',
  quality_approved: 'quality_approved',
  quality_rejected: 'quality_rejected',
  in_transit: 'in_transit_to_dest_hub',
  inter_hub_transit: 'in_transit_to_dest_hub',
  consolidating_at_dest_hub: 'received_at_dest_hub',
  out_for_delivery: 'out_for_delivery',
  delivered: 'delivered_to_buyer',
  completed: 'delivered_to_buyer',
  cancelled: 'declined_by_seller',
  disputed: 'disputed',
};

module.exports = { MASTER_TO_ITEM_STATUS_MAP };
