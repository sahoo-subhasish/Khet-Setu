const HubInventory = require('../models/hub/HubInventory');
const { convertToKg } = require('../utils/unitConverter');

/**
 * Automatically creates a HubInventory stock batch when produce is received at a Hub.
 * Ensures incoming produce is immediately visible in Hub Inventory.
 * 
 * @param {Object} orderDoc - Mongoose Order document
 * @param {String|ObjectId} itemId - Optional target item ID
 * @param {String|ObjectId} targetHubId - Optional Hub ID
 */
const ensureIncomingInventoryBatch = async (orderDoc, itemId = null, targetHubId = null) => {
  if (!orderDoc || !Array.isArray(orderDoc.items) || orderDoc.items.length === 0) {
    return;
  }

  for (const item of orderDoc.items) {
    if (item.itemStatus === 'declined_by_seller') continue;

    const itemIdStr = item._id ? item._id.toString() : (item.id ? item.id.toString() : null);
    if (itemId && itemIdStr && itemIdStr !== itemId.toString()) continue;

    const resolvedHubId = targetHubId || item.originHubId || orderDoc.originHubId || orderDoc.destinationHubId || item.sellerId;
    const resolvedSellerId = item.sellerId || orderDoc.sellerId || orderDoc.buyerId;

    if (!resolvedHubId || !resolvedSellerId) continue;

    // Check if an inventory batch already exists for this order item at this specific hub
    const existing = await HubInventory.findOne({
      $or: [
        { orderItemId: item._id, hubId: resolvedHubId },
        { orderId: orderDoc._id, orderItemId: item._id },
        { orderId: orderDoc._id, cropName: (item.cropName || '').toLowerCase().trim(), hubId: resolvedHubId }
      ]
    });

    if (!existing) {
      const qtyKg = convertToKg(item.quantity, item.unit);
      const cropNameClean = (item.cropName || 'fresh produce').toLowerCase().trim();
      const cropCode = cropNameClean.substring(0, 3).toUpperCase();
      const batchCode = `INV-${cropCode}-${new Date().getFullYear()}-${Math.floor(1000 + Math.random() * 9000)}`;

      const newInv = new HubInventory({
        inventoryBatchId: batchCode,
        hubId: resolvedHubId,
        orderId: orderDoc._id,
        orderItemId: item._id,
        sellerId: resolvedSellerId,
        cropName: cropNameClean,
        variety: item.variety || 'Grade A Standard',
        cropCategory: item.cropCategory || 'vegetables',
        cropImage: item.coverImage || item.image || 'https://images.unsplash.com/photo-1574323347407-f5e1ad6d020b?auto=format&fit=crop&w=800&q=80',
        initialQuantityKg: qtyKg,
        currentQuantityKg: qtyKg,
        unit: 'kg',
        assignedGrade: item.qualityGrade || 'Grade_A',
        storageType: 'dry_warehouse',
        chamberNumber: 'Shed A - Mandi Storage',
        rackBinLocation: 'Bay 04',
        batchStatus: 'in_stock',
        receivedAt: new Date(),
      });

      await newInv.save();
    }
  }
};

/**
 * Decrements Hub Inventory batch stock when produce is dispatched from a Hub.
 * Adjusts currentQuantityKg and updates batchStatus ('partially_dispatched' / 'fully_dispatched').
 * 
 * @param {Object} orderDoc - Mongoose Order document
 */
const processOutboundInventoryDispatch = async (orderDoc) => {
  if (!orderDoc || !Array.isArray(orderDoc.items) || orderDoc.items.length === 0) {
    return;
  }

  for (const item of orderDoc.items) {
    if (item.itemStatus === 'declined_by_seller') continue;

    const itemIdStr = item._id ? item._id.toString() : (item.id ? item.id.toString() : null);
    if (!itemIdStr) continue;

    const itemQuantityKg = convertToKg(item.quantity, item.unit);

    const resolvedHubId = item.originHubId || orderDoc.originHubId || orderDoc.destinationHubId;

    // Locate active HubInventory batch linked to this order or orderItem that has NOT yet recorded this item's dispatch
    const invBatch = await HubInventory.findOne({
      $or: [
        { orderItemId: item._id },
        ...(resolvedHubId ? [{ orderId: orderDoc._id, hubId: resolvedHubId }] : [{ orderId: orderDoc._id }])
      ],
      batchStatus: { $in: ['in_stock', 'partially_dispatched'] },
      dispatchedItemIds: { $ne: itemIdStr }
    });

    if (invBatch) {
      // Decrement available batch stock idempotently
      const currentVal = invBatch.currentQuantityKg !== undefined ? invBatch.currentQuantityKg : invBatch.initialQuantityKg;
      invBatch.currentQuantityKg = Math.max(0, currentVal - itemQuantityKg);

      if (!Array.isArray(invBatch.dispatchedItemIds)) {
        invBatch.dispatchedItemIds = [];
      }
      invBatch.dispatchedItemIds.push(itemIdStr);

      if (invBatch.currentQuantityKg === 0) {
        invBatch.batchStatus = 'fully_dispatched';
      } else {
        invBatch.batchStatus = 'partially_dispatched';
      }

      await invBatch.save();
    }
  }
};

module.exports = { ensureIncomingInventoryBatch, processOutboundInventoryDispatch };
