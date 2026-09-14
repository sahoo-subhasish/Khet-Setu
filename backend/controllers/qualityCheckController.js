const QualityCheck = require('../models/hub/QualityCheck');
const Order = require('../models/marketplace/Order');
const { convertToKg } = require('../utils/unitConverter');

// @desc    Create a new Quality Check Report for an Order Item
// @route   POST /api/quality-check
// @access  Private (Hub Manager / Staff)
const createQualityCheck = async (req, res, next) => {
  try {
    const {
      orderId,
      orderItemId,
      targetItemId: reqTargetItemId,
      cropListingId,
      hubId,
      declaredQuantity,
      receivedQuantity,
      acceptedQuantity,
      unit,
      assignedGrade,
      moisturePercentage,
      foreignMatterPercentage,
      damagedKernelsPercentage,
      overallStatus,
      rejectionReason,
      inspectorNotes,
      inspectionPhotos,
    } = req.body;

    if (!orderId) {
      return res.status(400).json({ success: false, message: 'orderId is required' });
    }

    const mongoose = require('mongoose');
    let query = {};
    if (mongoose.Types.ObjectId.isValid(orderId)) {
      query.$or = [{ _id: orderId }, { orderId }];
    } else {
      query.orderId = orderId;
    }

    const orderDoc = await Order.findOne(query);
    if (!orderDoc) {
      return res.status(404).json({ success: false, message: 'Order not found' });
    }

    // Determine target item robustly from orderItemId, targetItemId, or itemId
    const requestedItemId = orderItemId || reqTargetItemId || req.body.itemId;
    let targetItem = null;
    let targetItemId = null;

    if (Array.isArray(orderDoc.items) && orderDoc.items.length > 0) {
      if (requestedItemId) {
        targetItem = orderDoc.items.find(
          (i) => (i._id && i._id.toString() === requestedItemId.toString()) || (i.id && i.id.toString() === requestedItemId.toString())
        );
      }
      if (!targetItem) {
        targetItem = orderDoc.items[0];
      }
      targetItemId = targetItem._id;
    }

    const targetListingId = cropListingId || (targetItem ? targetItem.cropListingId : null) || req.user._id;
    const targetSellerId = (targetItem ? targetItem.sellerId : null) || req.user._id;
    const targetCropName = targetItem ? targetItem.cropName : 'Fresh Produce';
    const targetVariety = targetItem ? targetItem.variety : 'Standard';

    const declQty = Number(declaredQuantity) || (targetItem ? targetItem.quantity : 100);
    const recQty = Number(receivedQuantity) || declQty;
    const accQty = Number(acceptedQuantity) || (overallStatus === 'failed' ? 0 : recQty);
    const qcCustomId = req.body.qualityCheckId || `QC-${new Date().getFullYear()}-${Math.floor(1000 + Math.random() * 9000)}`;

    const newQc = new QualityCheck({
      qualityCheckId: qcCustomId,
      orderId: orderDoc._id,
      orderItemId: targetItemId || orderDoc._id,
      cropListingId: targetListingId,
      hubId: hubId || orderDoc.destinationHubId || req.user._id,
      inspectorId: req.user._id.toString(),
      inspectorName: req.user.companyName || req.user.fullName || req.user.name || 'Hub Quality Inspector',
      sellerId: targetSellerId,
      cropName: targetCropName,
      variety: targetVariety,
      declaredQuantity: declQty,
      receivedQuantity: recQty,
      acceptedQuantity: accQty,
      unit: unit || (targetItem ? targetItem.unit : 'quintal'),
      assignedGrade: assignedGrade || (overallStatus === 'failed' ? 'Rejected' : 'Grade_A'),
      moisturePercentage: Number(moisturePercentage) || 12,
      foreignMatterPercentage: Number(foreignMatterPercentage) || 0,
      damagedKernelsPercentage: Number(damagedKernelsPercentage) || 0,
      overallStatus: overallStatus || (assignedGrade === 'Rejected' ? 'failed' : 'passed'),
      rejectionReason,
      inspectorNotes: inspectorNotes || 'Inspected at Hub Mandi Gate.',
      inspectionPhotos: inspectionPhotos || [],
    });

    const savedQc = await newQc.save();

    // Calculate Turnaround Time (difference between Order arrival/creation and Quality Check)
    const arrivalTime = orderDoc.updatedAt || orderDoc.createdAt || new Date();
    const turnaroundMs = Math.max(0, new Date(savedQc.inspectedAt).getTime() - new Date(arrivalTime).getTime());
    const qcTurnaroundMinutes = Math.round(turnaroundMs / (1000 * 60));
    const isSlaCompliant = qcTurnaroundMinutes <= 120; // SLA Target: QC completed within 2 hours of receipt

    // Update corresponding item and order status
    const isApproved = savedQc.overallStatus !== 'failed' && savedQc.assignedGrade !== 'Rejected';
    const isDestHub = orderDoc.orderStatus === 'arrived_at_dest_hub_gate' ||
      orderDoc.orderStatus === 'received_at_dest_hub' ||
      orderDoc.orderStatus === 'dest_qc_approved' ||
      orderDoc.orderStatus === 'consolidating_at_dest_hub' ||
      (orderDoc.destinationHubId && savedQc.hubId && savedQc.hubId.toString() === orderDoc.destinationHubId.toString());
    const newItemStatus = isApproved ? (isDestHub ? 'dest_qc_approved' : 'quality_approved') : 'quality_rejected';

    if (!isApproved && !savedQc.qcReturnOtp) {
      savedQc.qcReturnOtp = Math.floor(100000 + Math.random() * 900000).toString();
      savedQc.qcTurnaroundMinutes = qcTurnaroundMinutes;
      await savedQc.save();
    }

    if (Array.isArray(orderDoc.items)) {
      orderDoc.items = orderDoc.items.map((item) => {
        const isMatch = targetItemId && ((item._id && item._id.toString() === targetItemId.toString()) || (item.id && item.id.toString() === targetItemId.toString()));
        if (isMatch) {
          const acceptedQty = Number(savedQc.acceptedQuantity);
          const declaredQty = Number(savedQc.declaredQuantity) || item.quantity;
          const unitPrice = Number(item.pricePerUnit || item.listedPricePerUnit || 0);

          // Update active item quantity to accepted quantity when approved
          const finalQty = (acceptedQty > 0 && isApproved) ? acceptedQty : (isApproved ? item.quantity : 0);
          const updatedSubtotal = finalQty * unitPrice;

          return {
            ...item,
            quantity: finalQty,
            acceptedQuantity: acceptedQty,
            declaredQuantity: declaredQty,
            cropSubtotal: updatedSubtotal,
            itemStatus: newItemStatus,
          };
        }
        return item;
      });
      orderDoc.markModified('items');
    }

    const { recalculateOrderFinancials } = require('../utils/financialCalculator');
    recalculateOrderFinancials(orderDoc);

    if (isApproved) {
      if (savedQc.declaredQuantity > savedQc.acceptedQuantity && savedQc.acceptedQuantity > 0) {
        orderDoc.paymentStatus = 'partially_refunded';
        orderDoc.refundAmount = (savedQc.declaredQuantity - savedQc.acceptedQuantity) * (targetItem?.pricePerUnit || 0);
      } else if (orderDoc.paymentStatus === 'pending' || !orderDoc.farmerPayoutReleasedAt) {
        orderDoc.paymentStatus = 'farmer_payout_released';
        orderDoc.farmerPayoutReleasedAt = new Date();
      }
    } else {
      // Rejection handling: Restore listing stock & recalculate buyer financials / refund
      const { restoreItemStock } = require('../utils/stockRestorer');
      if (targetItem) {
        await restoreItemStock(targetItem);
      }
      orderDoc.paymentStatus = 'partially_refunded';
    }

    // Evaluate whether ALL items in multi-farmer order have completed Hub QC inspection
    const activeItems = (orderDoc.items || []).filter(i => i.itemStatus !== 'declined_by_seller');
    const qcDoneStatuses = ['quality_approved', 'dest_qc_approved', 'ready_for_last_mile', 'quality_rejected'];
    const allItemsQcCompleted = activeItems.length > 0 && activeItems.every(i => qcDoneStatuses.includes(i.itemStatus));
    const anyItemApproved = activeItems.some(i => ['quality_approved', 'dest_qc_approved', 'ready_for_last_mile'].includes(i.itemStatus));

    if (allItemsQcCompleted) {
      if (anyItemApproved) {
        orderDoc.orderStatus = 'ready_for_last_mile';
        orderDoc.driverHubDeliveryOtpVerified = false;
        orderDoc.markModified('driverHubDeliveryOtpVerified');

        if (!orderDoc.deliveryOtp) {
          orderDoc.deliveryOtp = Math.floor(100000 + Math.random() * 900000).toString();
          orderDoc.markModified('deliveryOtp');
        }
        if (!orderDoc.lastMilePickupOtp) {
          orderDoc.lastMilePickupOtp = Math.floor(100000 + Math.random() * 900000).toString();
          orderDoc.markModified('lastMilePickupOtp');
        }

        // Auto-assign single Last-Mile Delivery Transporter ONLY when ALL items in the shipment complete QC
        try {
          const { autoAssignHybridTransporter } = require('../utils/autoAssignTransporter');
          orderDoc = await autoAssignHybridTransporter(orderDoc);

          // Notify assigned driver of ready last-mile shipment
          if (orderDoc.lastMileDeliveryAgent?.agentId) {
            const Notification = require('../models/common/Notification');
            await Notification.create({
              recipientId: orderDoc.lastMileDeliveryAgent.agentId,
              title: '🚛 Last-Mile Buyer Delivery Active!',
              message: `Order ${orderDoc.orderId} passed Mandi Hub QC! Cargo is loaded & ready for doorstep buyer delivery.`,
              type: 'shipment_assigned',
              orderId: orderDoc._id,
              orderCode: orderDoc.orderId,
              read: false,
            }).catch(() => null);
          }
        } catch (assignErr) {
          console.warn('⚠️ Auto-assign last mile transporter on QC approval notice:', assignErr.message);
        }
      } else {
        orderDoc.orderStatus = 'quality_rejected';
      }
    } else {
      // Defer last-mile driver assignment until remaining items in multi-farmer batch complete Hub QC
      orderDoc.orderStatus = 'consolidating_at_dest_hub';
    }

    const { deriveConsolidationStatus } = require('../utils/orderStatusDeriver');
    orderDoc.consolidationStatus = deriveConsolidationStatus(orderDoc.items, orderDoc.orderStatus);
    await orderDoc.save();

    // Auto-create HubInventory batch stock record in MongoDB if QC passed
    if (isApproved) {
      try {
        const { ensureIncomingInventoryBatch } = require('../services/inventoryService');
        await ensureIncomingInventoryBatch(orderDoc, targetItemId, savedQc.hubId);
      } catch (invErr) {
        console.warn('⚠️ Auto HubInventory creation notice:', invErr.message);
      }
    }

    res.status(201).json({
      success: true,
      message: 'Quality Check inspection report recorded successfully.',
      qualityCheck: savedQc,
      timeQualityMetrics: {
        inspectedAt: savedQc.inspectedAt,
        qcTurnaroundMinutes,
        isSlaCompliant,
        slaBadge: isSlaCompliant ? 'SLA Met (QC < 2h)' : 'SLA Exceeded',
      },
      order: orderDoc,
    });
  } catch (error) {
    console.error('❌ Create Quality Check Error:', error.message);
    next(error);
  }
};

// @desc    Get Quality Check report by Order ID
// @route   GET /api/quality-check/:orderId
// @access  Private
const getQualityCheckByOrder = async (req, res, next) => {
  try {
    const { orderId } = req.params;
    const mongoose = require('mongoose');

    let query = {};
    if (mongoose.Types.ObjectId.isValid(orderId)) {
      query.$or = [{ orderId: orderId }, { _id: orderId }];
    } else {
      query.orderId = orderId;
    }

    const qcRecord = await QualityCheck.findOne(query).sort({ createdAt: -1 });

    if (!qcRecord) {
      return res.status(404).json({
        success: false,
        message: 'No Quality Check record found for this order',
      });
    }

    res.status(200).json({
      success: true,
      qualityCheck: qcRecord,
    });
  } catch (error) {
    next(error);
  }
};

module.exports = {
  createQualityCheck,
  getQualityCheckByOrder,
};
