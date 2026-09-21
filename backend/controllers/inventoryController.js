const HubInventory = require('../models/hub/HubInventory');
const Hub = require('../models/roles/Hub');
const { convertToKg } = require('../utils/unitConverter');
const { resolveHubForUser } = require('../utils/hubResolver');

// @desc    Get Hub Inventory records
// @route   GET /api/inventory
// @access  Private (Hub Manager / Staff / Admin)
const getHubInventory = async (req, res, next) => {
  try {
    const hubDoc = await resolveHubForUser(req.user);

    let query = {};
    if (hubDoc) {
      query.hubId = hubDoc._id;
    } else {
      query.hubId = req.user._id;
    }

    const inventoryItems = await HubInventory.find(query)
      .sort({ createdAt: -1 })
      .populate({
        path: 'orderId',
        select: 'orderId buyerId orderStatus deliveryLocation grandTotal createdAt',
        populate: { path: 'buyerId', select: 'name fullName companyName phone role' }
      })
      .populate('qualityCheckId', 'qualityCheckId assignedGrade moisturePercentage foreignMatterPercentage overallStatus inspectorNotes')
      .populate('sellerId', 'name fullName companyName phone role')
      .populate('hubId', 'hubName hubCode address');

    const dispatchedStatuses = [
      'inter_hub_transit',
      'out_for_delivery',
      'in_transit',
      'delivered_to_buyer',
      'delivered',
      'completed',
      'dispatched',
      'dispatched_by_farmer',
      'dispatched_from_origin_hub',
      'ready_for_last_mile'
    ];

    // Sync inventory item batchStatus if linked order is dispatched
    for (const item of inventoryItems) {
      const orderStatus = item.orderId?.orderStatus;
      if (orderStatus && dispatchedStatuses.includes(orderStatus)) {
        if (item.batchStatus !== 'fully_dispatched' || item.currentQuantityKg !== 0) {
          item.batchStatus = 'fully_dispatched';
          item.currentQuantityKg = 0;
          await item.save().catch(() => null);
        }
      }
    }

    res.status(200).json({
      success: true,
      count: inventoryItems.length,
      inventory: inventoryItems,
    });
  } catch (error) {
    console.error('❌ Get Hub Inventory Error:', error.message);
    next(error);
  }
};

// @desc    Add a new inventory batch manually or via automated trigger
// @route   POST /api/inventory
// @access  Private (Hub Manager / Staff)
const addInventoryItem = async (req, res, next) => {
  try {
    const {
      cropName,
      variety,
      cropCategory,
      cropImage,
      quantity,
      unit,
      pricePerUnit,
      storageType,
      chamberNumber,
      rackBinLocation,
      assignedGrade,
      orderId,
      orderItemId,
      qualityCheckId,
      sellerId,
    } = req.body;

    if (!cropName) {
      return res.status(400).json({ success: false, message: 'cropName is required' });
    }

    const hubDoc = await resolveHubForUser(req.user);
    const targetHubId = hubDoc ? hubDoc._id : (req.body.hubId || req.user._id);
    const targetSellerId = sellerId || req.user._id;

    const qtyInKg = convertToKg(quantity || 100, unit || 'kg');

    const newItem = new HubInventory({
      hubId: targetHubId,
      orderId,
      orderItemId,
      qualityCheckId,
      sellerId: targetSellerId,
      cropName: cropName.toLowerCase().trim(),
      variety: variety || 'Standard Variety',
      cropCategory: cropCategory || 'vegetables',
      cropImage: cropImage || 'https://images.unsplash.com/photo-1574323347407-f5e1ad6d020b?auto=format&fit=crop&w=800&q=80',
      initialQuantityKg: qtyInKg,
      currentQuantityKg: qtyInKg,
      unit: 'kg',
      assignedGrade: assignedGrade || 'Grade_A',
      storageType: storageType || 'dry_warehouse',
      chamberNumber: chamberNumber || 'Shed A',
      rackBinLocation: rackBinLocation || 'Bay 04',
      batchStatus: 'in_stock',
      receivedAt: new Date(),
    });

    const savedItem = await newItem.save();

    res.status(201).json({
      success: true,
      message: 'Inventory batch added successfully.',
      inventoryItem: savedItem,
    });
  } catch (error) {
    console.error('❌ Add Inventory Error:', error.message);
    next(error);
  }
};

// @desc    Delete an inventory batch item
// @route   DELETE /api/inventory/:id
// @access  Private (Hub Manager / Admin)
const deleteInventoryItem = async (req, res, next) => {
  try {
    const { id } = req.params;
    const userId = req.user?._id;

    const item = await HubInventory.findById(id);
    if (!item) {
      return res.status(404).json({ success: false, message: 'Inventory item not found' });
    }

    if (userId) {
      const hubDoc = await Hub.findOne({
        $or: [{ managerId: userId }, { userId: userId }]
      });

      const isOwner = hubDoc && item.hubId && item.hubId.toString() === hubDoc._id.toString();
      const isAdmin = req.user && req.user.role === 'admin';

      if (!isOwner && !isAdmin && hubDoc) {
        return res.status(403).json({
          success: false,
          message: 'Not authorized to delete inventory items belonging to another hub.',
        });
      }
    }

    await HubInventory.deleteOne({ _id: id });

    res.status(200).json({
      success: true,
      message: 'Inventory item deleted successfully.',
      deletedId: id,
    });
  } catch (error) {
    console.error('❌ Delete Inventory Error:', error.message);
    next(error);
  }
};

module.exports = {
  getHubInventory,
  addInventoryItem,
  deleteInventoryItem,
};
