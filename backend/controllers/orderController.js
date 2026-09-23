const Order = require('../models/marketplace/Order');
const CropListing = require('../models/marketplace/CropListing');
const Hub = require('../models/roles/Hub');
const User = require('../models/roles/User');
const Farmer = require('../models/roles/Farmer');
const { MASTER_TO_ITEM_STATUS_MAP } = require('../utils/orderStatusMapper');
const { deriveMasterOrderStatus } = require('../utils/orderStatusDeriver');
const { isValidTransition } = require('../utils/orderStateMachine');
const { restoreItemStock } = require('../utils/stockRestorer');
const { recalculateOrderFinancials } = require('../utils/financialCalculator');
const { disburseFarmerItemPayout, disburseFinalLogisticsAndHubEscrow } = require('../services/escrowDisbursalService');

// @desc    Create a new Order for Individual Buyer / Dealer
// @route   POST /api/orders
// @access  Private
const createOrder = async (req, res, next) => {
  let decrementedCrops = [];
  try {
    const {
      cropListingId,
      quantity,
      unit,
      deliveryAddress,
      paymentMethod,
      items: rawItems,
    } = req.body;

    const itemsToProcess = (Array.isArray(rawItems) && rawItems.length > 0)
      ? rawItems
      : [{
          cropListingId,
          quantity,
          unit,
          sellerName: req.body.sellerName,
          originHub: req.body.originHub,
        }];

    const processedItems = [];
    let calculatedFarmersSubtotal = 0;
    let primaryHubId = null;

    for (const rawItem of itemsToProcess) {
      const targetListingId = rawItem.cropListingId || rawItem.id;
      const qtyNumber = Number(rawItem.quantity) || 1;
      let crop = null;

      if (targetListingId && /^[0-9a-fA-F]{24}$/.test(targetListingId)) {
        // Atomic stock decrement matching availableQuantity >= qtyNumber
        crop = await CropListing.findOneAndUpdate(
          {
            _id: targetListingId,
            availableQuantity: { $gte: qtyNumber },
          },
          {
            $inc: { availableQuantity: -qtyNumber },
          },
          { new: true }
        )
          .populate('sellerId', 'name fullName companyName phone role');

        if (!crop) {
          const existing = await CropListing.findById(targetListingId).lean();
          res.status(400);
          if (existing) {
            throw new Error(`Insufficient stock for ${existing.cropName}. Only ${existing.availableQuantity} ${existing.unit || 'unit'} remaining.`);
          } else {
            throw new Error('Requested crop listing was not found or has been removed.');
          }
        }

        decrementedCrops.push({ crop, qtyNumber });

        // Update status to sold_out if stock hits 0
        if (crop.availableQuantity === 0) {
          await CropListing.findByIdAndUpdate(crop._id, { status: 'sold_out' });
        }

        // Hub is resolved from buyer location, not from crop/seller
      }

      const rawPrice = Number(rawItem.pricePerUnit) || Number(rawItem.listedPricePerUnit);
      const pricePerUnit = crop ? crop.pricePerUnit : (!isNaN(rawPrice) && rawPrice > 0 ? rawPrice : 1500);
      const cropSubtotal = qtyNumber * pricePerUnit;
      calculatedFarmersSubtotal += cropSubtotal;

      const sellerName = (crop && crop.sellerId && (crop.sellerId.companyName || crop.sellerId.fullName || crop.sellerId.name))
        || (rawItem.sellerName && rawItem.sellerName !== 'Verified Seller' && rawItem.sellerName !== 'Farmer Owner' ? rawItem.sellerName : null)
        || 'Farmer Producer';

      const originHub = 'Regional Mandi Hub';

      const coverImage = (crop && crop.images && crop.images.length > 0)
        ? crop.images[0]
        : (rawItem.coverImage || rawItem.image || null);

      const unit = (rawItem.unit || (crop && crop.unit) || 'quintal').toLowerCase().trim();
      const itemHubFee = Math.round(qtyNumber * (unit === 'kg' ? 0.35 : 35));
      const itemLogisticsFee = Math.round(qtyNumber * (unit === 'kg' ? 0.95 : 95));

      // Hub is resolved at order level from buyer's location, not per-item

      const rawSellerId = rawItem.sellerId?._id || rawItem.sellerId;
      const rawHubId = rawItem.originHubId?._id || rawItem.originHubId;

      let resolvedSellerId = crop ? (crop.sellerId._id || crop.sellerId) : null;
      if (!resolvedSellerId && rawSellerId && /^[0-9a-fA-F]{24}$/.test(rawSellerId.toString()) && rawSellerId.toString() !== req.user._id.toString()) {
        resolvedSellerId = rawSellerId;
      }
      if (!resolvedSellerId) {
        try {
          const Farmer = require('../models/roles/Farmer');
          const farmerProf = await Farmer.findOne();
          if (farmerProf && farmerProf.userId) {
            resolvedSellerId = farmerProf.userId;
          }
        } catch (e) {}
      }
      if (!resolvedSellerId) {
        resolvedSellerId = req.user._id;
      }

      processedItems.push({
        cropListingId: crop ? crop._id : (targetListingId && /^[0-9a-fA-F]{24}$/.test(targetListingId) ? targetListingId : req.user._id),
        sellerId: resolvedSellerId,
        sellerName,
        sellerRole: crop ? (crop.sellerRole || crop.sellerId.role || 'farmer') : (rawItem.sellerRole || 'farmer'),
        cropName: crop ? crop.cropName : (rawItem.cropName || 'Fresh Produce'),
        variety: crop ? crop.variety : (rawItem.variety || 'Standard Grade'),
        coverImage,
        quantity: qtyNumber,
        unit,
        listedPricePerUnit: pricePerUnit,
        cropSubtotal,
        itemStatus: 'placed',
        pickupOtp: Math.floor(1000 + Math.random() * 9000).toString(),
        originHubId: rawItem.originHubId || (crop && crop.originHubId) || null,
        farmerAddress: (crop && crop.location && (crop.location.addressLine || crop.location.district))
          ? [crop.location.addressLine, crop.location.village, crop.location.district, crop.location.state].filter(Boolean).join(', ')
          : (rawItem.farmerAddress || 'Farm Site, Rural Agricultural Zone'),
      });
    }

    // Group pickup OTP by sellerId so all items from the same farmer share 1 single OTP
    const sellerOtpMap = new Map();
    processedItems.forEach((item) => {
      const sKey = (item.sellerId ? item.sellerId.toString() : null) || item.sellerName || 'default_seller';
      if (!sellerOtpMap.has(sKey)) {
        sellerOtpMap.set(sKey, item.pickupOtp || Math.floor(1000 + Math.random() * 9000).toString());
      }
      item.pickupOtp = sellerOtpMap.get(sKey);
    });

    // Address Sanitizer: Prioritizes explicit delivery address passed from checkout form, falling back to profile address
    const sanitizeDeliveryLocation = (rawAddr, fallbackUserAddr) => {
      const fb = (fallbackUserAddr && typeof fallbackUserAddr === 'object') ? fallbackUserAddr : {};
      const isObj = rawAddr && typeof rawAddr === 'object';
      const rawStr = typeof rawAddr === 'string' ? rawAddr.trim() : (isObj ? (rawAddr.addressLine || '') : '');

      const addressLine = rawStr || (isObj && rawAddr.addressLine) || fb.addressLine || 'Registered Buyer Delivery Location';
      const village = (isObj && rawAddr.village) || fb.village || '';
      const taluka = (isObj && rawAddr.taluka) || fb.taluka || '';
      const district = (isObj && rawAddr.district) || fb.district || '';
      const state = (isObj && rawAddr.state) || fb.state || '';
      const pincode = (isObj && rawAddr.pincode) || fb.pincode || '';

      let location = (isObj ? (rawAddr.location || (rawAddr.coordinates ? { type: 'Point', coordinates: rawAddr.coordinates } : null)) : null) || fb.location || null;
      if (!location && isObj && (rawAddr.lng || rawAddr.lon) && rawAddr.lat) {
        location = { type: 'Point', coordinates: [Number(rawAddr.lng || rawAddr.lon), Number(rawAddr.lat)] };
      }

      return {
        addressLine,
        village,
        taluka,
        district,
        state,
        pincode,
        location,
      };
    };

    const formattedDeliveryLocation = sanitizeDeliveryLocation(deliveryAddress, req.user.address);

    // Resolve Nearest REAL Hub to Buyer by Distance & District
    const { getNearestHubForLocation, calculateDistanceKm } = require('../utils/hubResolver');
    const buyerCoords = formattedDeliveryLocation.location?.coordinates || req.user.address?.location?.coordinates;
    let resolvedDestinationHubId = null;
    let distanceToHub = 0;

    const requestedHubId = req.body.destinationHubId || req.body.destinationHub;
    if (requestedHubId && /^[0-9a-fA-F]{24}$/.test(requestedHubId.toString())) {
      try {
        const requestedHubDoc = await Hub.findById(requestedHubId);
        if (requestedHubDoc && requestedHubDoc.status !== 'inactive') {
          resolvedDestinationHubId = requestedHubDoc._id;
          const hCoords = requestedHubDoc.address?.location?.coordinates;
          if (buyerCoords && hCoords) {
            distanceToHub = Math.round(calculateDistanceKm(buyerCoords, hCoords) * 10) / 10;
          } else {
            distanceToHub = 12.5;
          }
        }
      } catch (err) {
        console.warn('⚠️ Explicit destinationHubId lookup warning:', err.message);
      }
    }

    if (!resolvedDestinationHubId) {
      try {
        const nearestHubRes = await getNearestHubForLocation(buyerCoords, formattedDeliveryLocation);
        if (nearestHubRes && nearestHubRes.hub) {
          resolvedDestinationHubId = nearestHubRes.hub._id;
          distanceToHub = nearestHubRes.distanceKm;
        }
      } catch (hubErr) {
        console.warn('⚠️ Distance-based hub resolution warning:', hubErr.message);
      }
    }
    if (!resolvedDestinationHubId) {
      const fallbackHub = await Hub.findOne({ status: { $ne: 'inactive' } });
      if (fallbackHub) {
        resolvedDestinationHubId = fallbackHub._id;
      } else {
        resolvedDestinationHubId = req.user._id;
      }
    }

    // Ensure all items carry the destinationHubId as fallback originHubId if not set
    processedItems.forEach(it => {
      if (!it.originHubId) it.originHubId = resolvedDestinationHubId;
    });

    const orderId = `ORD-KS-${Date.now().toString().slice(-6)}`;
    const estimatedDeliveryTime = new Date();
    estimatedDeliveryTime.setDate(estimatedDeliveryTime.getDate() + 4);

    const normalizePaymentMethod = (pm) => {
      if (!pm) return 'escrow_upi';
      const lower = pm.toLowerCase().trim();
      if (['upi', 'escrow_upi', 'upi_escrow', 'escrow_wallet', 'net_banking', 'netbanking', 'corporate_neft', 'bank_transfer', 'escrow', 'cash_on_delivery', 'cod'].includes(lower)) {
        return lower;
      }
      if (lower.includes('upi')) return 'escrow_upi';
      if (lower.includes('net') || lower.includes('neft')) return 'net_banking';
      if (lower.includes('cod') || lower.includes('cash')) return 'cash_on_delivery';
      return 'escrow_upi';
    };
    const normalizedPaymentMethod = normalizePaymentMethod(paymentMethod);

    const baseHubFee = processedItems.reduce((sum, i) => sum + Math.round(i.quantity * (i.unit === 'kg' ? 0.35 : 35)), 0);
    const calculatedLogistics = processedItems.reduce((sum, i) => sum + Math.round(i.quantity * (i.unit === 'kg' ? 0.95 : 95)), 0);
    
    // Small order rule: orders with crop subtotal < ₹500 get an additional ₹30 Hub Management Fee
    const calculatedHubMgmtFee = (calculatedFarmersSubtotal > 0 && calculatedFarmersSubtotal < 500) ? 30 : 0;
    const calculatedHubFee = baseHubFee + calculatedHubMgmtFee;

    // Distance-based delivery fee calculation
    const distKm = Number(distanceToHub) || 12.5;
    const distanceBasedDeliveryFee = Math.max(150, Math.round(distKm * 15));
    const calculatedFinalDeliveryFee = Math.max(distanceBasedDeliveryFee, calculatedLogistics, 150);

    const firstMileShare = Math.round(calculatedFinalDeliveryFee * 0.4);
    const lastMileShare = calculatedFinalDeliveryFee - firstMileShare;

    const calculatedTax = Math.round(calculatedFarmersSubtotal * 0.025);
    const calculatedPlatformFee = processedItems.length > 0 ? 9 : 0;
    const calculatedGrandTotal = calculatedFarmersSubtotal + calculatedHubFee + calculatedFinalDeliveryFee + calculatedTax + calculatedPlatformFee;

    const hubDropOtp = Math.floor(1000 + Math.random() * 9000).toString();
    const newOrder = new Order({
      orderId,
      buyerId: req.user._id,
      buyerRole: req.user.role === 'industrial_buyer' ? 'industrial_buyer' : 'individual_buyer',
      destinationHubId: resolvedDestinationHubId,
      distanceToHub: distKm,
      items: processedItems,
      totalFarmersSubtotal: calculatedFarmersSubtotal,
      hubManagementFee: calculatedHubMgmtFee,
      destinationHubFee: calculatedHubFee,
      finalDeliveryFee: calculatedFinalDeliveryFee,
      firstMileDeliveryShare: firstMileShare,
      lastMileDeliveryShare: lastMileShare,
      platformFee: calculatedPlatformFee,
      grandTotal: calculatedGrandTotal,
      paymentStatus: 'pending',
      paymentMethod: normalizedPaymentMethod,
      orderStatus: 'pending_seller_confirmations',
      deliveryLocation: formattedDeliveryLocation,
      estimatedDeliveryTime,
      hubDropOtp,
      destHubDropOtp: hubDropOtp,
      lastMilePickupOtp: Math.floor(100000 + Math.random() * 900000).toString(),
      deliveryOtp: Math.floor(100000 + Math.random() * 900000).toString(),
      statusTimestamps: {
        placedAt: new Date(),
      },
    });

    const savedOrder = await newOrder.save();

    // Auto-clear Buyer Cart in MongoDB after order placement
    try {
      const Cart = require('../models/marketplace/Cart');
      const cart = await Cart.findOne({ buyerId: req.user._id });
      if (cart) {
        cart.items = [];
        await cart.save();
      }
    } catch (cartErr) {
      console.warn('⚠️ Auto cart clear notice:', cartErr.message);
    }

    // Set initial status strictly as pending_seller_confirmations (Wait for all farmers to confirm before assigning transporter)
    savedOrder.orderStatus = 'pending_seller_confirmations';
    await savedOrder.save();

    // 2. Create persistent Notifications & emit Socket alerts for Farmers
    try {
      const Notification = require('../models/common/Notification');
      const { getIo } = require('../utils/socketServer');
      const buyerName = req.user.companyName || req.user.fullName || req.user.name || 'Verified Buyer';

      const sellerIdsSeen = new Set();
      for (const item of (savedOrder.items || [])) {
        const sId = item.sellerId?._id ? item.sellerId._id.toString() : (item.sellerId ? item.sellerId.toString() : null);
        if (sId && sId !== req.user._id.toString() && !sellerIdsSeen.has(sId)) {
          sellerIdsSeen.add(sId);
          await Notification.create({
            recipientId: sId,
            title: '🌾 New Wholesale Order Received',
            message: `New purchase request placed for ${item.cropName || 'Produce'} (${item.quantity || 1} ${item.unit || 'Qtl'}) by ${buyerName}. Order ID: ${savedOrder.orderId}`,
            type: 'order_received',
            orderId: savedOrder._id,
            orderCode: savedOrder.orderId,
            read: false
          }).catch(() => null);
        }
      }

      const io = getIo();
      if (io) {
        io.emit('NEW_ORDER_PLACED', {
          orderId: savedOrder.orderId,
          orderDbId: savedOrder._id,
          buyerName,
          items: savedOrder.items,
          message: `🌾 New Wholesale Produce Order Placed by ${buyerName}`
        });
      }
    } catch (notifErr) {
      console.warn('⚠️ Post-order placement notification notice:', notifErr.message);
    }

    res.status(201).json({
      success: true,
      message: 'Order placed successfully',
      order: savedOrder,
    });
  } catch (error) {
    if (Array.isArray(decrementedCrops) && decrementedCrops.length > 0) {
      for (const entry of decrementedCrops) {
        try {
          const cropId = entry.crop._id || entry.crop;
          await CropListing.findByIdAndUpdate(cropId, {
            $inc: { availableQuantity: entry.qtyNumber },
            $set: { status: 'active' },
          });
        } catch (rollbackErr) {
          console.error('Error rolling back crop stock:', rollbackErr.message);
        }
      }
    }
    console.error('❌ Create Order Error:', error.message);
    next(error);
  }
};

// Helper to auto-expire unconfirmed seller items after 24 hours
const checkAndExpireUnconfirmedItems = async (ordersList) => {
  const now = new Date();
  for (const order of ordersList) {
    let modified = false;
    if (['placed', 'pending_seller_confirmations', 'partially_accepted'].includes(order.orderStatus)) {
      if (Array.isArray(order.items)) {
        for (let i = 0; i < order.items.length; i++) {
          const item = order.items[i];
          const deadline = item.sellerConfirmationDeadline || new Date(new Date(order.createdAt).getTime() + 24 * 60 * 60 * 1000);
          
          if (item.itemStatus === 'placed' && now > deadline) {
            item.itemStatus = 'declined_by_seller';
            item.declineReason = 'Farmer confirmation 24h deadline expired';
            modified = true;

            // Safe & idempotent stock restoration
            await restoreItemStock(item);
          }
        }
      }

      if (modified) {
        // Recalculate fees and grand total for active items
        recalculateOrderFinancials(order);

        const allItems = order.items || [];
        const acceptedCount = allItems.filter(i => ['accepted_by_seller', 'collecting_at_farm', 'quality_approved', 'received_at_origin_hub', 'in_transit_to_dest_hub', 'delivered_to_buyer'].includes(i.itemStatus)).length;
        const declinedCount = allItems.filter(i => i.itemStatus === 'declined_by_seller').length;
        const pendingCount = allItems.filter(i => i.itemStatus === 'placed' || !i.itemStatus).length;

        const declinedSubtotal = allItems
          .filter((i) => i.itemStatus === 'declined_by_seller')
          .reduce((sum, i) => sum + (i.cropSubtotal || ((i.quantity || 1) * (i.listedPricePerUnit || i.pricePerUnit || 0))), 0);

        if (declinedCount === allItems.length) {
          order.orderStatus = 'cancelled';
          order.paymentStatus = 'refunded';
          order.cancelledBy = 'system';
          order.cancellationReason = 'Farmer confirmation 24h deadline expired (System Auto-Expiry)';
          order.refundAmount = order.grandTotal || declinedSubtotal;
        } else if (declinedCount > 0) {
          if (acceptedCount > 0) {
            order.orderStatus = (pendingCount === 0) ? 'order_confirmed' : 'partially_accepted';
          } else if (pendingCount > 0) {
            order.orderStatus = 'pending_seller_confirmations';
          }
          order.paymentStatus = 'partially_refunded';
          order.refundAmount = declinedSubtotal;
        }
        await order.save();
      }
    }
  }
};

// @desc    Get user's orders (Queried by User ID & Phone Number fallback)
// @route   GET /api/orders
// @access  Private
const getMyOrders = async (req, res, next) => {
  try {
    const userPhone = req.user.phone || '';
    const userEmail = req.user.email || '';
    const userIds = [req.user._id];

    if (userPhone || userEmail) {
      try {
        const User = require('../models/roles/User');
        const query = [];
        if (userPhone) query.push({ phone: userPhone });
        if (userEmail) query.push({ email: userEmail });

        const matchingUsers = await User.find({ $or: query }).select('_id').lean();
        matchingUsers.forEach(u => {
          if (u._id && !userIds.some(id => id.toString() === u._id.toString())) {
            userIds.push(u._id);
          }
        });
      } catch (e) {}
    }

    const orders = await Order.find({ buyerId: { $in: userIds } })
      .sort({ createdAt: -1 })
      .populate('buyerId', 'name fullName companyName phone role email')
      .populate('destinationHubId', 'hubName hubCode address location')
      .populate('items.originHubId', 'hubName hubCode address location')
      .populate({
        path: 'items.cropListingId',
        populate: [
          { path: 'sellerId', select: 'name fullName companyName phone role' }
        ]
      })
      .populate('items.sellerId', 'name fullName companyName phone role');

    await checkAndExpireUnconfirmedItems(orders);

    // On-demand auto-assign unassigned orders for buyer view if drivers exist
    try {
      const { autoAssignHybridTransporter } = require('../utils/autoAssignTransporter');
      for (let i = 0; i < orders.length; i++) {
        const ord = orders[i];
        const isUnassigned = !ord.lastMileDeliveryAgent || !ord.lastMileDeliveryAgent.agentName || ['Awaiting Driver Assignment', 'System Assigned Transporter'].includes(ord.lastMileDeliveryAgent.agentName);
        if (isUnassigned && ord.orderStatus === 'ready_for_last_mile') {
          const updated = await autoAssignHybridTransporter(ord, { skipSave: false });
          if (updated && updated.lastMileDeliveryAgent && updated.lastMileDeliveryAgent.agentName) {
            orders[i] = updated;
          }
        }
      }
    } catch (assignErr) {
      console.warn('⚠️ On-demand buyer auto-assign notice:', assignErr.message);
    }

    res.status(200).json({
      success: true,
      count: orders.length,
      orders
    });
  } catch (error) {
    next(error);
  }
};

// @desc    Cancel an order (Free cancellation if farmer has not accepted)
// @route   PUT /api/orders/:id/cancel
// @access  Private (Buyer/Dealer)
const cancelOrder = async (req, res, next) => {
  try {
    const { id } = req.params;
    const buyerId = req.user._id;
    const { reason } = req.body;

    const mongoose = require('mongoose');
    let query = { buyerId };

    if (mongoose.Types.ObjectId.isValid(id)) {
      query.$or = [{ _id: id }, { orderId: id }];
    } else {
      query.orderId = id;
    }

    let order = await Order.findOne(query);

    if (!order) {
      return res.status(404).json({
        success: false,
        message: 'Order not found'
      });
    }

    if (['delivered', 'completed'].includes(order.orderStatus)) {
      return res.status(400).json({
        success: false,
        message: 'Delivered orders cannot be cancelled. You may submit a quality dispute ticket.'
      });
    }

    if (order.orderStatus === 'cancelled') {
      return res.status(400).json({
        success: false,
        message: 'This order has already been cancelled.'
      });
    }

    // Determine Tiered Refund Percentage based on Order Status
    let refundPercentage = 100;
    let stageLabel = 'Free Cancellation (100% Refund)';
    const currentStatus = order.orderStatus;

    if (['placed', 'pending_seller_confirmations', 'partially_accepted'].includes(currentStatus)) {
      if (currentStatus === 'partially_accepted' && Array.isArray(order.items) && order.items.length > 0) {
        const unconfirmedSubtotal = order.items
          .filter(i => i.itemStatus === 'placed' || !i.itemStatus)
          .reduce((sum, i) => sum + (i.cropSubtotal || (i.quantity * (i.listedPricePerUnit || i.pricePerUnit)) || 0), 0);
        const confirmedSubtotal = order.items
          .filter(i => i.itemStatus === 'accepted_by_seller')
          .reduce((sum, i) => sum + (i.cropSubtotal || (i.quantity * (i.listedPricePerUnit || i.pricePerUnit)) || 0), 0);
        const totalSub = unconfirmedSubtotal + confirmedSubtotal;
        if (totalSub > 0) {
          const unconfRefund = unconfirmedSubtotal * 1.0;
          const confRefund = confirmedSubtotal * 0.85;
          refundPercentage = Math.round(((unconfRefund + confRefund) / totalSub) * 100);
          stageLabel = `Item-Scoped Refund (${refundPercentage}% Refund • 100% on Unconfirmed, 85% on Confirmed)`;
        } else {
          refundPercentage = 100;
          stageLabel = 'Free Cancellation (100% Refund)';
        }
      } else {
        refundPercentage = 100;
        stageLabel = 'Free Cancellation (100% Refund)';
      }
    } else if (['seller_accepted', 'order_confirmed'].includes(currentStatus)) {
      refundPercentage = 85;
      stageLabel = 'Farmer Confirmed & Packing (85% Refund • 15% Labor Fee)';
    } else if (['origin_hub_received', 'quality_approved', 'collecting_at_origin_hubs'].includes(currentStatus)) {
      refundPercentage = 70;
      stageLabel = 'Hub Quality Tested & Storage (70% Refund • 30% Lab/Warehouse Fee)';
    } else if (['in_transit', 'inter_hub_transit', 'consolidating_at_dest_hub', 'out_for_delivery'].includes(currentStatus)) {
      refundPercentage = 50;
      stageLabel = 'In Inter-Hub Freight Transit (50% Refund • 50% Transport Fee)';
    }

    const grandTotal = order.grandTotal || (order.totalFarmersSubtotal + 139) || 0;
    const refundAmount = Math.round((grandTotal * refundPercentage) / 100);
    const cancellationFee = Math.max(0, grandTotal - refundAmount);

    order.orderStatus = 'cancelled';
    order.paymentStatus = refundPercentage === 100 ? 'refunded' : 'partially_refunded';
    order.cancelledBy = 'buyer';
    order.cancellationReason = reason || `Cancelled by buyer during stage: ${currentStatus}`;
    order.refundPercentage = refundPercentage;
    order.refundAmount = refundAmount;
    order.cancellationFee = cancellationFee;

    // Restore Stock for all crop listings in the cancelled order to DB safely
    if (Array.isArray(order.items) && order.items.length > 0) {
      for (let i = 0; i < order.items.length; i++) {
        const item = order.items[i];
        if (item.itemStatus !== 'declined_by_seller') {
          order.items[i].itemStatus = 'declined_by_seller';
          order.items[i].declineReason = reason || 'Cancelled by buyer';
        }
        await restoreItemStock(order.items[i]);
      }
    }

    await order.save();

    res.status(200).json({
      success: true,
      message: `Order cancelled successfully under tier: ${stageLabel}`,
      refundPercentage,
      refundAmount,
      cancellationFee,
      order
    });
  } catch (error) {
    console.error('❌ Cancel Order Error:', error.message);
    next(error);
  }
};

// @desc    Get incoming orders for Farmer / FPO Seller (Only items belonging to logged-in farmer)
// @route   GET /api/orders/seller
// @access  Private (Farmer/FPO)
const getSellerOrders = async (req, res, next) => {
  try {
    const sellerId = req.user._id;
    const userRealName = req.user.companyName || req.user.fullName || req.user.name || 'Farmer Owner';
    const userRealHub = req.user.address?.district ? `${req.user.address.district} Regional Mandi Hub` : 'Regional Mandi Hub';

    const CropListing = require('../models/marketplace/CropListing');
    const myCrops = await CropListing.find({ sellerId: req.user._id }).select('_id').lean();
    const myCropIds = myCrops.map(c => c._id);

    const userNames = [
      req.user.companyName,
      req.user.fullName,
      req.user.name
    ].filter(Boolean);

    const nameRegexes = userNames
      .filter(n => n && !['verified seller', 'farmer owner', 'farmer producer', 'farmer collective', 'venkatesh agro farms & collective'].includes(n.toLowerCase()))
      .map(name => new RegExp(name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i'));

    let rawOrders = await Order.find({
      $or: [
        { 'items.sellerId': sellerId },
        { sellerId: sellerId },
        ...(myCropIds.length > 0 ? [{ 'items.cropListingId': { $in: myCropIds } }] : []),
        ...(nameRegexes.length > 0 ? [{ 'items.sellerName': { $in: nameRegexes } }] : [])
      ]
    })
      .sort({ createdAt: -1 })
      .populate('buyerId', 'name fullName companyName phone role')
      .populate('destinationHubId', 'hubName hubCode address location')
      .populate('items.originHubId', 'hubName hubCode address location')
      .populate({
        path: 'items.cropListingId',
        populate: [
          { path: 'sellerId', select: 'name fullName companyName phone role' }
        ]
      })
      .populate('items.sellerId', 'name fullName companyName phone role');

    if (!rawOrders) rawOrders = [];

    // On-demand auto-assign any pending/unassigned orders if active drivers exist in MongoDB
    try {
      const { autoAssignHybridTransporter } = require('../utils/autoAssignTransporter');
      for (let i = 0; i < rawOrders.length; i++) {
        const ord = rawOrders[i];
        const isUnassigned = !ord.lastMileDeliveryAgent || !ord.lastMileDeliveryAgent.agentName || ['Awaiting Driver Assignment', 'System Assigned Transporter'].includes(ord.lastMileDeliveryAgent.agentName);
        const hasPendingSellerItems = Array.isArray(ord.items) && ord.items.some(it => it.itemStatus === 'placed' || !it.itemStatus);
        const isConfirmedStage = ord.orderStatus !== 'pending_seller_confirmations' && ord.orderStatus !== 'placed' && !hasPendingSellerItems;

        if (isUnassigned && ord.orderStatus === 'ready_for_last_mile') {
          const updated = await autoAssignHybridTransporter(ord, { skipSave: true });
          if (updated && updated.lastMileDeliveryAgent && updated.lastMileDeliveryAgent.agentName) {
            rawOrders[i] = updated;
          }
        }
      }
    } catch (assignErr) {
      console.warn('⚠️ On-demand seller auto-assign notice:', assignErr.message);
    }

    // First pass: Build vehicle-to-OTP mapping across all active orders to ensure orders sharing a delivery route carry identical driver & OTP info
    const vehicleOtpMap = new Map();
    rawOrders.forEach((ordDoc) => {
      const firstLeg = (ordDoc.logisticsLegs && ordDoc.logisticsLegs.length > 0) ? ordDoc.logisticsLegs[0] : {};
      const vNum = firstLeg.vehicleNumber || 'HR-05-AG-4912';
      const sharedOtp = ordDoc.deliveryOtp || (ordDoc.items && ordDoc.items.find(i => i.pickupOtp)?.pickupOtp) || '8890';
      if (!vehicleOtpMap.has(vNum)) {
        vehicleOtpMap.set(vNum, sharedOtp);
      }
    });

    // Filter order items so each farmer ONLY receives notifications and views items listed by themselves
    const orders = rawOrders
      .map((ordDoc) => {
        const ord = ordDoc.toObject();

        const buyerObj = ord.buyerId && typeof ord.buyerId === 'object' ? ord.buyerId : null;
        const buyerName = buyerObj
          ? (buyerObj.companyName || buyerObj.fullName || buyerObj.name)
          : (ord.buyerName || 'Registered Buyer');
        const buyerRole = ord.buyerRole || buyerObj?.role || 'individual_buyer';

        const sellerItems = (ord.items || [])
          .filter((item) => {
            const itemSellerId = item.sellerId?._id
              ? item.sellerId._id.toString()
              : (item.sellerId ? item.sellerId.toString() : null);
            const cropSellerId = item.cropListingId?.sellerId?._id
              ? item.cropListingId.sellerId._id.toString()
              : (item.cropListingId?.sellerId ? item.cropListingId.sellerId.toString() : null);

            // Item belongs to this farmer if explicitly matching sellerId or crop sellerId
            if (itemSellerId && itemSellerId === sellerId.toString()) {
              return true;
            }
            if (cropSellerId && cropSellerId === sellerId.toString()) {
              return true;
            }

            // Matching sellerName against farmer user name
            const sName = (item.sellerName || '').toLowerCase();
            const uName = (userRealName || '').toLowerCase();
            const isGenericName = !sName || ['verified seller', 'farmer owner', 'venkatesh agro farms & collective', 'farmer producer', 'farmer collective'].includes(sName);
            if (uName && !isGenericName && (sName.includes(uName) || uName.includes(sName))) {
              return true;
            }

            // Fallback for single-item order if sellerId is unassigned
            if (!itemSellerId && !cropSellerId && ord.items.length === 1) {
              return true;
            }

            return false;
          })
          .map((item) => {
            const crop = item.cropListingId && typeof item.cropListingId === 'object' ? item.cropListingId : null;
            const itemSellerObj = item.sellerId && typeof item.sellerId === 'object' ? item.sellerId : (crop?.sellerId || null);
            const itemHubObj = (ord.destinationHubId && typeof ord.destinationHubId === 'object')
              ? ord.destinationHubId
              : ((item.originHubId && typeof item.originHubId === 'object') ? item.originHubId : null);

            const sName = itemSellerObj
              ? (itemSellerObj.companyName || itemSellerObj.fullName || itemSellerObj.name)
              : (item.sellerName && item.sellerName !== 'Venkatesh Agro Farms & Collective' && item.sellerName !== 'Verified Seller' ? item.sellerName : userRealName);

            const hName = itemHubObj
              ? (itemHubObj.hubName || (itemHubObj.address?.district ? `${itemHubObj.address.district} Regional Mandi Hub` : null))
              : 'Bhubaneswar Central Mandi Hub';

            const farmerAddr = itemSellerObj?.address && (itemSellerObj.address.addressLine || itemSellerObj.address.village || itemSellerObj.address.district)
              ? [itemSellerObj.address.addressLine, itemSellerObj.address.village, itemSellerObj.address.taluka, itemSellerObj.address.district, itemSellerObj.address.state, itemSellerObj.address.pincode ? `- ${itemSellerObj.address.pincode}` : null].filter(Boolean).join(', ')
              : (crop?.location && (crop.location.addressLine || crop.location.village || crop.location.district)
                  ? [crop.location.addressLine, crop.location.village, crop.location.district, crop.location.state, crop.location.pincode ? `- ${crop.location.pincode}` : null].filter(Boolean).join(', ')
                  : 'Farmer Farm Site, Rural Agricultural Zone');

            return {
              ...item,
              sellerName: sName,
              farmerAddress: farmerAddr,
              originHub: hName,
              coverImage: item.coverImage || crop?.images?.[0] || crop?.coverImage || '',
            };
          });

        // Recalculate farmer's specific payout subtotal
        const sellerSubtotal = sellerItems.reduce(
          (sum, item) => sum + (item.cropSubtotal || (item.quantity * item.listedPricePerUnit) || 0),
          0
        );

        const firstLeg = (ord.logisticsLegs && ord.logisticsLegs.length > 0) ? ord.logisticsLegs[0] : {};
        const isLastMileClaimed = Boolean(ord.lastMileDeliveryAgent && ord.lastMileDeliveryAgent.agentName);
        const isHubOrLastMileStage = ['out_for_delivery', 'dest_qc_approved', 'received_at_dest_hub', 'arrived_at_dest_hub_gate'].includes(ord.orderStatus) || ord.driverHubDeliveryOtpVerified === true;
        
        const pendingSellerCount = (ord.items || []).filter(i => i.itemStatus === 'placed' || !i.itemStatus).length;
        const isBatchPendingFarmers = pendingSellerCount > 0;

        const driverName = isLastMileClaimed 
          ? ord.lastMileDeliveryAgent.agentName 
          : (isBatchPendingFarmers ? 'Waiting for Farmers to Confirm' : (isHubOrLastMileStage ? 'Awaiting Last-Mile Driver Claim' : (firstLeg.driverName || 'Awaiting Driver Assignment')));

        const vehicleNumber = isLastMileClaimed 
          ? ord.lastMileDeliveryAgent.vehicleNumber 
          : (isBatchPendingFarmers ? 'Waiting for Farmers to Confirm' : (isHubOrLastMileStage ? 'Awaiting Last-Mile Driver Claim' : (firstLeg.vehicleNumber || 'Awaiting Driver Assignment')));

        const driverPhone = isLastMileClaimed 
          ? ord.lastMileDeliveryAgent.agentPhone 
          : (isBatchPendingFarmers ? 'Waiting for Farmers to Confirm' : (isHubOrLastMileStage ? 'Pending Driver Claim' : (firstLeg.driverPhone || 'Pending Driver Assignment')));

        const { generateRandomOtpForOrder } = require('../utils/otpGenerator');
        const sellerPickupOtp = ord.farmPickupOtp || sellerItems.find(i => i.pickupOtp)?.pickupOtp || generateRandomOtpForOrder(ord._id, 'farm');
        const masterHubDeliveryOtp = ord.deliveryOtp || generateRandomOtpForOrder(ord._id, 'delivery');

        const hasAssignedDriver = !isBatchPendingFarmers && (isLastMileClaimed || (!isHubOrLastMileStage && Boolean(firstLeg.driverName)));

        const firstFarmerAddress = sellerItems[0]?.farmerAddress || 'Farmer Farm Site, Rural Agricultural Zone';

        return {
          ...ord,
          farmerAddress: firstFarmerAddress,
          deliveryOtp: masterHubDeliveryOtp,
          farmPickupOtp: sellerPickupOtp,
          hubDropOtp: ord.hubDropOtp || ord.destHubDropOtp || generateRandomOtpForOrder(ord._id, 'hub_drop'),
          destHubDropOtp: ord.destHubDropOtp || ord.hubDropOtp || generateRandomOtpForOrder(ord._id, 'hub_drop'),
          lastMilePickupOtp: ord.lastMilePickupOtp || generateRandomOtpForOrder(ord._id, 'last_mile_pickup'),
          pickupOtp: sellerPickupOtp,
          lastMileDeliveryAgent: isLastMileClaimed ? ord.lastMileDeliveryAgent : null,
          logistics: {
            transporterName: 'KhetSetu Express Freight Lines',
            vehicleNumber: vehicleNumber,
            driverName: driverName,
            driverPhone: driverPhone,
            pickupOtp: sellerPickupOtp,
            hubDeliveryOtp: masterHubDeliveryOtp,
            estimatedPickup: hasAssignedDriver ? 'Today, Scheduled' : 'Pending Driver Acceptance',
            estimatedDelivery: hasAssignedDriver ? 'Tomorrow, Scheduled' : 'Pending Driver Acceptance',
          },
          buyer: {
            _id: buyerObj?._id || ord.buyerId,
            name: buyerName,
            fullName: buyerObj?.fullName || buyerName,
            companyName: buyerObj?.companyName || null,
            phone: buyerObj?.phone || null,
            role: buyerRole,
          },
          items: sellerItems.map(it => ({
            ...it,
            pickupOtp: it.pickupOtp || sellerPickupOtp
          })),
          totalFarmersSubtotal: sellerSubtotal,
          costs: {
            ...ord.costs,
            cropSubtotal: sellerSubtotal,
          },
        };
      })
      .filter((ord) => ord.items.length > 0); // Only return orders where this seller has at least 1 item

    res.status(200).json({
      success: true,
      count: orders.length,
      orders,
    });
  } catch (error) {
    next(error);
  }
};

// @desc    Farmer / FPO accepts an order request (Item-Scoped)
// @route   PUT /api/orders/:id/accept
// @access  Private (Farmer/FPO)
const acceptOrder = async (req, res, next) => {
  try {
    const { id } = req.params;
    const sellerId = req.user._id ? req.user._id.toString() : null;
    const userSellerName = (req.user.companyName || req.user.fullName || req.user.name || '').toLowerCase();

    const mongoose = require('mongoose');
    let query = {};
    if (mongoose.Types.ObjectId.isValid(id)) {
      query.$or = [{ _id: id }, { orderId: id }];
    } else {
      query.orderId = id;
    }

    let order = await Order.findOne(query);
    if (!order) {
      return res.status(404).json({ success: false, message: 'Order not found' });
    }

    const buyerIdStr = order.buyerId ? order.buyerId.toString() : null;

    // Track existing OTPs in order so each seller gets a distinct pickup OTP
    const existingOtps = new Set();
    if (order.deliveryOtp) existingOtps.add(order.deliveryOtp.toString());
    if (Array.isArray(order.items)) {
      order.items.forEach(it => {
        if (it.pickupOtp) existingOtps.add(it.pickupOtp.toString());
      });
    }

    let currentSellerOtp = null;

    if (Array.isArray(order.items) && order.items.length > 0) {
      for (let i = 0; i < order.items.length; i++) {
        const item = order.items[i];

        const itemSellerIdStr = item.sellerId?._id
          ? item.sellerId._id.toString()
          : (item.sellerId ? item.sellerId.toString() : null);

        const cropSellerIdStr = item.cropListingId?.sellerId?._id
          ? item.cropListingId.sellerId._id.toString()
          : (item.cropListingId?.sellerId ? item.cropListingId.sellerId.toString() : null);

        const itemSellerName = (item.sellerName || '').toLowerCase();
        const userSellerName = (req.user.companyName || req.user.fullName || req.user.name || '').toLowerCase();
        const targetItemId = req.body.itemId ? req.body.itemId.toString() : null;
        const matchesItemId = targetItemId && (item._id?.toString() === targetItemId || item.id?.toString() === targetItemId);

        const isIdMatch = Boolean(sellerId && ((itemSellerIdStr && itemSellerIdStr === sellerId) || (cropSellerIdStr && cropSellerIdStr === sellerId)));
        const isGenericSellerName = !itemSellerName || ['verified seller', 'farmer owner', 'farmer producer', 'farmer collective', 'venkatesh agro farms & collective'].includes(itemSellerName);
        const isNameMatch = Boolean(userSellerName && !isGenericSellerName && (itemSellerName.includes(userSellerName) || userSellerName.includes(itemSellerName)));

        let belongsToThisSeller = false;
        if (targetItemId) {
          belongsToThisSeller = matchesItemId;
        } else if (isIdMatch) {
          belongsToThisSeller = true;
        } else if (isNameMatch) {
          belongsToThisSeller = true;
        } else if (!itemSellerIdStr && !cropSellerIdStr && order.items.length === 1) {
          belongsToThisSeller = true;
        }

        if (belongsToThisSeller && (item.itemStatus === 'placed' || !item.itemStatus)) {
          order.items[i].itemStatus = 'accepted_by_seller';
          if (!order.statusTimestamps) order.statusTimestamps = { placedAt: order.createdAt || new Date() };
          order.statusTimestamps.sellerAcceptedAt = new Date();
          order.markModified('statusTimestamps');
          if (!order.items[i].sellerId) {
            order.items[i].sellerId = req.user._id;
          }

          if (!currentSellerOtp) {
            if (order.items[i].pickupOtp) {
              currentSellerOtp = order.items[i].pickupOtp;
            } else {
              do {
                currentSellerOtp = Math.floor(1000 + Math.random() * 9000).toString();
              } while (existingOtps.has(currentSellerOtp));
              existingOtps.add(currentSellerOtp);
            }
          }

          order.items[i].pickupOtp = currentSellerOtp;

          // Sync CropListing stock in DB upon farmer confirmation
          const targetListingId = item.cropListingId?._id || item.cropListingId;
          if (targetListingId && mongoose.Types.ObjectId.isValid(targetListingId)) {
            try {
              const CropListing = require('../models/marketplace/CropListing');
              const cropDoc = await CropListing.findById(targetListingId);
              if (cropDoc) {
                if (cropDoc.availableQuantity <= 0) {
                  cropDoc.availableQuantity = 0;
                  cropDoc.status = 'sold_out';
                  await cropDoc.save();
                }
              }
            } catch (stockErr) {
              console.warn('⚠️ Stock sync on accept notice:', stockErr.message);
            }
          }
        }
      }
      order.markModified('items');
    }

    if (!currentSellerOtp) {
      currentSellerOtp = Math.floor(1000 + Math.random() * 9000).toString();
    }

    if (!order.sellerId || order.sellerId.toString() === buyerIdStr) {
      order.sellerId = req.user._id;
      order.markModified('sellerId');
    }

    // Re-evaluate overall order status dynamically based on all sellers' confirmation statuses
    const allItems = order.items || [];
    const acceptedCount = allItems.filter(i => ['accepted_by_seller', 'quality_approved', 'received_at_origin_hub', 'in_transit_to_dest_hub', 'delivered_to_buyer'].includes(i.itemStatus)).length;
    const declinedCount = allItems.filter(i => i.itemStatus === 'declined_by_seller').length;
    const pendingCount = allItems.filter(i => i.itemStatus === 'placed' || !i.itemStatus).length;

    // Auto-generate delivery & farm pickup OTP if not present
    if (!order.deliveryOtp) {
      order.deliveryOtp = Math.floor(100000 + Math.random() * 900000).toString();
      order.markModified('deliveryOtp');
    }
    if (!order.farmPickupOtp) {
      order.farmPickupOtp = currentSellerOtp;
      order.markModified('farmPickupOtp');
    }

    // Trigger Per-Origin-Hub Transporter Auto-Assignment ONLY when ALL farmers of the order/hub cluster have responded
    let hasAssignedDriver = false;
    if (pendingCount === 0 && acceptedCount > 0) {
      try {
        const { autoAssignHybridTransporter } = require('../utils/autoAssignTransporter');
        order = await autoAssignHybridTransporter(order, { skipSave: true });
        hasAssignedDriver = Boolean(order.items?.some(i => i.assignedDriver && i.assignedDriver.agentName));
      } catch (assignErr) {
        console.warn('⚠️ Auto-assign transporter on farmer confirmation notice:', assignErr.message);
      }
    }

    if (pendingCount > 0) {
      order.orderStatus = 'pending_seller_confirmations';
      hasAssignedDriver = false;
    } else {
      order.orderStatus = deriveMasterOrderStatus(order.items);
    }
    const { deriveConsolidationStatus } = require('../utils/orderStatusDeriver');
    order.consolidationStatus = deriveConsolidationStatus(order.items, order.orderStatus);
    order.markModified('orderStatus');
    order.markModified('consolidationStatus');
    await order.save();

        // Broadcast real-time Socket notification to all active transporter clients
        try {
          const { notifyTransporters } = require('../utils/socketServer');
          const farmerName = req.user.companyName || req.user.fullName || req.user.name || 'Farmer Producer';
          notifyTransporters('NEW_JOB_AVAILABLE', {
            orderId: order.orderId,
            orderDbId: order._id,
            farmerName,
            message: `🌾 Consolidated Farm Pickup Available for Order ${order.orderId} (${acceptedCount} Farm Stop(s))`,
            timestamp: new Date(),
          });
        } catch (notifErr) {
          console.warn('⚠️ Transporter real-time socket notification notice:', notifErr.message);
        }

    const firstItemDriver = order.items?.find(i => i.assignedDriver && i.assignedDriver.agentName)?.assignedDriver;
    const driverName = hasAssignedDriver ? (firstItemDriver?.agentName || order.lastMileDeliveryAgent?.agentName) : null;
    const driverPhone = hasAssignedDriver ? (firstItemDriver?.agentPhone || order.lastMileDeliveryAgent?.agentPhone) : null;
    const vehicleNumber = hasAssignedDriver ? (firstItemDriver?.vehicleNumber || order.lastMileDeliveryAgent?.vehicleNumber) : null;

    res.status(200).json({
      success: true,
      message: pendingCount > 0
        ? `Item accepted! Waiting for remaining ${pendingCount} farmer(s) to confirm items before scheduling transporter pickup.`
        : (hasAssignedDriver
            ? 'All items confirmed! Transporter assigned for consolidated farm pickup.'
            : 'All items confirmed! Searching for active transporters to pick up cargo.'),
      logistics: {
        driverName,
        driverPhone,
        vehicleNumber,
        transporterName: 'KhetSetu Freight Network',
        pickupOtp: currentSellerOtp,
        farmPickupOtp: currentSellerOtp,
        estimatedPickup: pendingCount > 0
          ? 'Waiting for remaining farmers to confirm'
          : (hasAssignedDriver ? 'Driver Scheduled & En-Route' : 'Pending Transporter Assignment')
      },
      farmPickupOtp: currentSellerOtp,
      pendingCount,
      order
    });
  } catch (error) {
    console.error('❌ Accept Order Error:', error.message);
    next(error);
  }
};

// @desc    Farmer / FPO declines an order request (Item-Scoped & Restores Stock)
// @route   PUT /api/orders/:id/decline
// @access  Private (Farmer/FPO)
const declineOrder = async (req, res, next) => {
  try {
    const { id } = req.params;
    const { reason } = req.body;
    const sellerId = req.user._id ? req.user._id.toString() : null;

    const mongoose = require('mongoose');
    let query = {};
    if (mongoose.Types.ObjectId.isValid(id)) {
      query.$or = [{ _id: id }, { orderId: id }];
    } else {
      query.orderId = id;
    }

    let order = await Order.findOne(query);
    if (!order) {
      return res.status(404).json({ success: false, message: 'Order not found' });
    }

    if (Array.isArray(order.items) && order.items.length > 0) {
      for (let i = 0; i < order.items.length; i++) {
        const item = order.items[i];
        const itemSellerIdStr = item.sellerId?._id
          ? item.sellerId._id.toString()
          : (item.sellerId ? item.sellerId.toString() : null);

        const cropSellerIdStr = item.cropListingId?.sellerId?._id
          ? item.cropListingId.sellerId._id.toString()
          : (item.cropListingId?.sellerId ? item.cropListingId.sellerId.toString() : null);

        const itemSellerName = (item.sellerName || '').toLowerCase();
        const userSellerName = (req.user.companyName || req.user.fullName || req.user.name || '').toLowerCase();
        const buyerIdStr = order.buyerId ? order.buyerId.toString() : null;
        const targetItemId = req.body.itemId ? req.body.itemId.toString() : null;
        const matchesItemId = targetItemId && (item._id?.toString() === targetItemId || item.id?.toString() === targetItemId);

        const isIdMatch = Boolean(sellerId && ((itemSellerIdStr && itemSellerIdStr === sellerId) || (cropSellerIdStr && cropSellerIdStr === sellerId)));
        const isGenericSellerName = !itemSellerName || ['verified seller', 'farmer owner', 'farmer producer', 'farmer collective', 'venkatesh agro farms & collective'].includes(itemSellerName);
        const isNameMatch = Boolean(userSellerName && !isGenericSellerName && (itemSellerName.includes(userSellerName) || userSellerName.includes(itemSellerName)));

        let belongsToThisSeller = false;
        if (matchesItemId) {
          belongsToThisSeller = true;
        } else if (isIdMatch) {
          belongsToThisSeller = true;
        } else if (isNameMatch) {
          belongsToThisSeller = true;
        } else if (!itemSellerIdStr && !cropSellerIdStr && order.items.length === 1) {
          belongsToThisSeller = true;
        }

        if (belongsToThisSeller && (item.itemStatus === 'placed' || !item.itemStatus)) {
          order.items[i].itemStatus = 'declined_by_seller';
          order.items[i].declineReason = reason || 'Farmer unable to fulfill batch';

          // Safe & idempotent stock restoration
          await restoreItemStock(order.items[i]);
        }
      }
      order.markModified('items');
    }

    // Recalculate fees, subtotal, and grand total for remaining active items
    recalculateOrderFinancials(order);

    // Evaluate dynamic overall order status & financial re-evaluation
    const allItems = order.items || [];
    const acceptedCount = allItems.filter(i => ['accepted_by_seller', 'collecting_at_farm', 'quality_approved', 'received_at_origin_hub', 'in_transit_to_dest_hub', 'delivered_to_buyer'].includes(i.itemStatus)).length;
    const declinedCount = allItems.filter(i => i.itemStatus === 'declined_by_seller').length;
    const totalAnswered = acceptedCount + declinedCount;

    const approvedSubtotal = order.totalFarmersSubtotal || 0;
    const declinedSubtotal = allItems
      .filter((i) => i.itemStatus === 'declined_by_seller')
      .reduce((sum, i) => sum + (i.cropSubtotal || (i.quantity * (i.listedPricePerUnit || i.pricePerUnit)) || 0), 0);

    const pendingCount = allItems.filter(i => i.itemStatus === 'placed' || !i.itemStatus).length;

    if (declinedCount === allItems.length) {
      order.orderStatus = 'cancelled';
      order.paymentStatus = 'refunded';
      order.cancelledBy = 'seller';
      order.cancellationReason = reason || 'Farmer unable to fulfill batch';
      order.refundAmount = order.grandTotal || declinedSubtotal;
      order.markModified('orderStatus');
      await order.save();
    } else if (pendingCount > 0) {
      order.orderStatus = 'pending_seller_confirmations';
      order.markModified('orderStatus');
      await order.save();
    } else if (totalAnswered === allItems.length && acceptedCount > 0) {
      order.orderStatus = deriveMasterOrderStatus(order.items);
      order.paymentStatus = 'partially_refunded';
      order.refundAmount = declinedSubtotal;
      order.markModified('orderStatus');
      await order.save();

      // Trigger Hybrid Transporter Auto-Assignment for remaining accepted items
      try {
        const { autoAssignHybridTransporter } = require('../utils/autoAssignTransporter');
        order = await autoAssignHybridTransporter(order, { skipSave: true });
      } catch (assignErr) {
        console.warn('⚠️ Auto-assign transporter on decline completion notice:', assignErr.message);
      }
    }

    order.markModified('orderStatus');
    await order.save();

    res.status(200).json({
      success: true,
      message: 'Order item request declined. Cost re-evaluated, stock restored, and partial refund issued to buyer.',
      approvedSubtotal,
      refundAmount: order.refundAmount,
      order
    });
  } catch (error) {
    console.error('❌ Decline Order Error:', error.message);
    next(error);
  }
};

// @desc    Update Order Status (Logistics Lifecycle Progression)
// @route   PUT /api/orders/:id/status
// @access  Private (Farmer/FPO/Logistics Admin)
const updateOrderStatus = async (req, res, next) => {
  try {
    const { id } = req.params;
    const { status, itemId, itemIds } = req.body;

    const allowedStatuses = [
      'placed',
      'seller_accepted',
      'partially_accepted',
      'pending_seller_confirmations',
      'order_confirmed',
      'awaiting_driver_assignment',
      'driver_en_route_to_farm',
      'dispatched_by_farmer',
      'collecting_at_origin_hubs',
      'origin_hub_received',
      'quality_approved',
      'dest_qc_approved',
      'quality_rejected',
      'loaded_at_origin_hub',
      'in_transit',
      'inter_hub_transit',
      'arrived_at_dest_hub_gate',
      'consolidating_at_dest_hub',
      'ready_for_last_mile',
      'out_for_delivery',
      'delivered',
      'completed',
      'cancelled',
      'disputed'
    ];

    if (!status || !allowedStatuses.includes(status)) {
      return res.status(400).json({
        success: false,
        message: `Invalid order status: ${status}. Must be one of: ${allowedStatuses.join(', ')}`
      });
    }

    const mongoose = require('mongoose');
    let query = {};
    if (mongoose.Types.ObjectId.isValid(id)) {
      query.$or = [{ _id: id }, { orderId: id }];
    } else {
      query.orderId = id;
    }

    let order = await Order.findOne(query);
    if (!order) {
      return res.status(404).json({ success: false, message: 'Order not found' });
    }

    if (!isValidTransition(order.orderStatus, status)) {
      return res.status(400).json({
        success: false,
        message: `Invalid state transition from '${order.orderStatus}' to '${status}'. Please follow the mandatory supply chain progression sequence.`
      });
    }

    const mappedItemStatus = MASTER_TO_ITEM_STATUS_MAP[status];

    const sellerIdStr = req.user && req.user._id ? req.user._id.toString() : null;
    const userSellerName = req.user ? (req.user.companyName || req.user.fullName || req.user.name || '').toLowerCase() : '';
    const isSellerUser = req.user && ['farmer', 'fpo'].includes(req.user.role);

    const targetIds = new Set([
      ...(itemId ? [itemId.toString()] : []),
      ...(Array.isArray(itemIds) ? itemIds.map(i => i.toString()) : [])
    ]);

    let itemsUpdated = false;

    // Case A: Granular update for specific order item(s) by explicit item ID(s)
    if (targetIds.size > 0 && Array.isArray(order.items) && order.items.length > 0) {
      order.items = order.items.map((item) => {
        const itemIdStr = item._id?.toString() || item.id?.toString();
        const cropListingIdStr = item.cropListingId?._id?.toString() || item.cropListingId?.toString();
        const matchesTarget = (itemIdStr && targetIds.has(itemIdStr)) ||
                              (cropListingIdStr && targetIds.has(cropListingIdStr)) ||
                              (item.cropName && targetIds.has(item.cropName));

        if (matchesTarget && item.itemStatus !== 'declined_by_seller') {
          itemsUpdated = true;
          return {
            ...item,
            itemStatus: mappedItemStatus || 'dispatched_by_farmer'
          };
        }
        return item;
      });
    }

    // Case B: Fallback seller-scoped status update if no target IDs matched or none specified
    if (!itemsUpdated && (status === 'dispatched_by_farmer' || isSellerUser)) {
      if (Array.isArray(order.items) && order.items.length > 0) {
        const undispatchedItems = order.items.filter(i => i.itemStatus !== 'dispatched_by_farmer' && i.itemStatus !== 'declined_by_seller');
        order.items = order.items.map((item) => {
          const itemSellerIdStr = item.sellerId?._id ? item.sellerId._id.toString() : (item.sellerId ? item.sellerId.toString() : null);
          const cropSellerIdStr = item.cropListingId?.sellerId?._id ? item.cropListingId.sellerId._id.toString() : (item.cropListingId?.sellerId ? item.cropListingId.sellerId.toString() : null);
          const itemSellerName = (item.sellerName || '').toLowerCase();

          const isIdMatch = Boolean(sellerIdStr && ((itemSellerIdStr && itemSellerIdStr === sellerIdStr) || (cropSellerIdStr && cropSellerIdStr === sellerIdStr)));
          const isGenericSellerName = !itemSellerName || ['verified seller', 'farmer owner', 'farmer producer', 'farmer collective', 'venkatesh agro farms & collective'].includes(itemSellerName);
          const isNameMatch = Boolean(userSellerName && !isGenericSellerName && (itemSellerName.includes(userSellerName) || userSellerName.includes(itemSellerName)));

          let belongsToThisSeller = false;
          if (isIdMatch) {
            belongsToThisSeller = true;
          } else if (isNameMatch) {
            belongsToThisSeller = true;
          } else if (isGenericSellerName || (!itemSellerIdStr && !cropSellerIdStr)) {
            belongsToThisSeller = true;
          }

          if (belongsToThisSeller && item.itemStatus !== 'declined_by_seller') {
            itemsUpdated = true;
            return {
              ...item,
              itemStatus: mappedItemStatus || 'dispatched_by_farmer'
            };
          }
          return item;
        });
      }
    }

    if (itemsUpdated) {
      order.markModified('items');
      order.orderStatus = deriveMasterOrderStatus(order.items);
    } 
    // Case C: Master order status update scoped to hub-assigned items & prerequisite supply chain progression
    else if (Array.isArray(order.items) && order.items.length > 0 && mappedItemStatus) {
      let hubIdStr = null;
      if (req.user) {
        try {
          const { resolveHubForUser } = require('../utils/hubResolver');
          const userHubDoc = await resolveHubForUser(req.user);
          if (userHubDoc) hubIdStr = userHubDoc._id.toString();
        } catch (e) {}
        if (!hubIdStr && req.user._id) hubIdStr = req.user._id.toString();
      }

      order.items = order.items.map((item) => {
        if (item.itemStatus === 'declined_by_seller') return item; // Preserve declined items

        const itemIdStr = item._id?.toString() || item.id?.toString();
        const cropListingIdStr = item.cropListingId?._id?.toString() || item.cropListingId?.toString();

        const isExplicitTarget = targetIds.size > 0 && (
          targetIds.has(itemIdStr) || 
          targetIds.has(cropListingIdStr) || 
          targetIds.has(item.cropName)
        );

        const isAssignedToThisHub = Boolean(hubIdStr && order.destinationHubId && (order.destinationHubId._id?.toString() || order.destinationHubId.toString()) === hubIdStr);

        const isEligibleForHubUpdate = isExplicitTarget || (
          isAssignedToThisHub && 
          ['dispatched_by_farmer', 'driver_en_route_to_hub', 'in_transit_to_hub', 'collecting_at_farm', 'origin_hub_received'].includes(item.itemStatus)
        );

        if (isEligibleForHubUpdate) {
          itemsUpdated = true;
          return {
            ...item,
            itemStatus: mappedItemStatus
          };
        }
        return item;
      });

      if (itemsUpdated) {
        order.markModified('items');
      }
      order.orderStatus = deriveMasterOrderStatus(order.items);
    } else if (Array.isArray(order.items) && order.items.length > 0) {
      order.orderStatus = deriveMasterOrderStatus(order.items);
    } else {
      order.orderStatus = status;
    }

    if (['ready_for_last_mile', 'ready_for_dispatch'].includes(status)) {
      const { autoAssignHybridTransporter } = require('../utils/autoAssignTransporter');
      order = await autoAssignHybridTransporter(order, { skipSave: true });
    }

    order.consolidationStatus = deriveConsolidationStatus(order.items, order.orderStatus);

    // Broadcast real-time Socket notification to all active transporter clients
    if (['awaiting_driver_assignment', 'ready_for_dispatch', 'ready_for_last_mile', 'order_confirmed', 'dispatched_by_farmer', 'out_for_delivery', 'dest_qc_approved'].includes(status) || itemsUpdated) {
      try {
        const { notifyTransporters } = require('../utils/socketServer');
        notifyTransporters('NEW_JOB_AVAILABLE', {
          orderId: order.orderId,
          orderDbId: order._id,
          message: `🌾 Produce Pickup Dispatch Alert for Order ${order.orderId}`,
          timestamp: new Date(),
        });
      } catch (notifErr) {
        console.warn('⚠️ Transporter real-time socket notification notice:', notifErr.message);
      }
    }

    // Record explicit transition timestamps for tracking status history across roles
    if (!order.statusTimestamps) order.statusTimestamps = { placedAt: order.createdAt || new Date() };
    const now = new Date();
    if (['seller_accepted', 'accepted_by_seller', 'order_confirmed'].includes(order.orderStatus) && !order.statusTimestamps.sellerAcceptedAt) {
      order.statusTimestamps.sellerAcceptedAt = now;
    }
    if (['dispatched_by_farmer', 'awaiting_driver_assignment', 'driver_en_route_to_farm', 'collecting_at_farm'].includes(order.orderStatus) && !order.statusTimestamps.dispatchedByFarmerAt) {
      order.statusTimestamps.dispatchedByFarmerAt = now;
    }
    if (['origin_hub_received', 'received_at_origin_hub', 'collecting_at_origin_hubs'].includes(order.orderStatus) && !order.statusTimestamps.originHubReceivedAt) {
      order.statusTimestamps.originHubReceivedAt = now;
    }
    if (['quality_approved', 'dest_qc_approved'].includes(order.orderStatus) && !order.statusTimestamps.qualityApprovedAt) {
      order.statusTimestamps.qualityApprovedAt = now;
    }
    if (['in_transit', 'inter_hub_transit', 'in_transit_to_dest_hub', 'loaded_at_origin_hub'].includes(order.orderStatus) && !order.statusTimestamps.interHubDispatchedAt) {
      order.statusTimestamps.interHubDispatchedAt = now;
    }
    if (['arrived_at_dest_hub_gate', 'consolidating_at_dest_hub', 'received_at_dest_hub'].includes(order.orderStatus) && !order.statusTimestamps.destHubReceivedAt) {
      order.statusTimestamps.destHubReceivedAt = now;
    }
    if (['out_for_delivery', 'ready_for_last_mile'].includes(order.orderStatus) && !order.statusTimestamps.outForDeliveryAt) {
      order.statusTimestamps.outForDeliveryAt = now;
    }
    if (['delivered', 'completed'].includes(order.orderStatus) && !order.statusTimestamps.deliveredAt) {
      order.statusTimestamps.deliveredAt = now;
    }
    order.markModified('statusTimestamps');

    // Auto-generate Master Delivery OTP if missing when entering out_for_delivery stage
    if (['out_for_delivery'].includes(order.orderStatus) && !order.deliveryOtp) {
      order.deliveryOtp = Math.floor(100000 + Math.random() * 900000).toString();
    }

    // Staged Escrow Payout Release (Stage 1: Origin Hub Check-in Farmer Payout)
    if (['origin_hub_received', 'quality_approved', 'dest_qc_approved', 'received_at_origin_hub', 'received_at_dest_hub'].includes(order.orderStatus)) {
      if (order.paymentStatus === 'pending' || !order.farmerPayoutReleasedAt) {
        order.paymentStatus = 'farmer_payout_released';
        order.farmerPayoutReleasedAt = now;
      }
    }

    // Staged Escrow Payout Release (Stage 2: Final Settlement on Delivery)
    if (['delivered', 'completed'].includes(order.orderStatus)) {
      order.paymentStatus = 'released';
      if (!order.deliveredAt) order.deliveredAt = now;
      if (!order.escrowReleasedAt) order.escrowReleasedAt = now;
    }

    // Escrow Refund Trigger on Quality Rejection
    if (order.orderStatus === 'quality_rejected') {
      if (order.paymentStatus !== 'refunded') {
        order.paymentStatus = 'partially_refunded';
      }
    }

    // Trigger automatic Hub Inventory stock creation upon incoming receipt & QC
    if (['origin_hub_received', 'quality_approved', 'dest_qc_approved', 'received_at_origin_hub', 'received_at_dest_hub'].includes(order.orderStatus)) {
      try {
        const { ensureIncomingInventoryBatch } = require('../services/inventoryService');
        await ensureIncomingInventoryBatch(order);
      } catch (invInErr) {
        console.warn('⚠️ Incoming inventory receipt notice:', invInErr.message);
      }
    }

    // Trigger automatic Hub Inventory stock decrement & status update upon outbound dispatch
    if (['in_transit', 'inter_hub_transit', 'out_for_delivery', 'delivered'].includes(order.orderStatus)) {
      try {
        const { processOutboundInventoryDispatch } = require('../services/inventoryService');
        await processOutboundInventoryDispatch(order);
      } catch (invDispatchErr) {
        console.warn('⚠️ Outbound inventory dispatch notice:', invDispatchErr.message);
      }
    }

    await order.save();

    res.status(200).json({
      success: true,
      message: `Order status updated to '${order.orderStatus}' successfully.`,
      order
    });
  } catch (error) {
    console.error('❌ Update Order Status Error:', error.message);
    next(error);
  }
};

// @desc    Delete an order permanently from database and cascade remove all associated records
// @route   DELETE /api/orders/:id
// @access  Private
const deleteOrder = async (req, res, next) => {
  try {
    const { id } = req.params;
    const mongoose = require('mongoose');

    let query = {};
    if (mongoose.Types.ObjectId.isValid(id)) {
      query.$or = [{ _id: id }, { orderId: id }];
    } else {
      query.orderId = id;
    }

    const order = await Order.findOne(query);
    if (!order) {
      return res.status(404).json({ success: false, message: 'Order not found in database' });
    }

    const orderMongoId = order._id;
    const orderCustomId = order.orderId;

    // 1. Delete all associated QualityCheck records
    try {
      const QualityCheck = require('../models/hub/QualityCheck');
      await QualityCheck.deleteMany({
        $or: [{ orderId: orderMongoId }, { orderId: orderCustomId }]
      });
    } catch (qcErr) {
      console.warn('QualityCheck cleanup notice:', qcErr.message);
    }

    // 2. Delete all associated LogisticsLeg records
    try {
      const LogisticsLeg = require('../models/logistics/LogisticsLeg');
      await LogisticsLeg.deleteMany({
        $or: [{ orderId: orderMongoId }, { orderId: orderCustomId }]
      });
    } catch (legErr) {
      console.warn('LogisticsLeg cleanup notice:', legErr.message);
    }

    // 3. Delete all associated ShipmentManifest records
    try {
      const ShipmentManifest = require('../models/logistics/ShipmentManifest');
      await ShipmentManifest.deleteMany({
        $or: [{ orderId: orderMongoId }, { orderId: orderCustomId }]
      });
    } catch (manifestErr) {
      console.warn('ShipmentManifest cleanup notice:', manifestErr.message);
    }

    // 4. Delete all associated HubInventory records
    try {
      const HubInventory = require('../models/hub/HubInventory');
      await HubInventory.deleteMany({
        $or: [{ orderId: orderMongoId }, { inventoryBatchId: new RegExp(orderCustomId, 'i') }]
      });
    } catch (hubInvErr) {
      console.warn('HubInventory cleanup notice:', hubInvErr.message);
    }

    // 5. Delete all associated PaymentTransaction records
    try {
      const PaymentTransaction = require('../models/marketplace/PaymentTransaction');
      await PaymentTransaction.deleteMany({
        orderId: orderMongoId
      });
    } catch (payErr) {
      console.warn('PaymentTransaction cleanup notice:', payErr.message);
    }

    // 6. Delete all associated Notification records
    try {
      const Notification = require('../models/common/Notification');
      await Notification.deleteMany({
        $or: [{ orderId: orderMongoId }, { orderCode: orderCustomId }]
      });
    } catch (notifErr) {
      console.warn('Notification cleanup notice:', notifErr.message);
    }

    // 7. Remove order reference from active Cart documents
    try {
      const Cart = require('../models/marketplace/Cart');
      await Cart.updateMany(
        { 'items.orderId': orderMongoId },
        { $pull: { items: { orderId: orderMongoId } } }
      );
    } catch (cartErr) {
      console.warn('Cart cleanup notice:', cartErr.message);
    }

    // 6. Reset assigned DeliveryAgent status to available if driver has no remaining active trips
    try {
      const DeliveryAgent = require('../models/roles/DeliveryAgent');
      const driverUserIds = new Set();
      if (order.lastMileDeliveryAgent?.agentId) driverUserIds.add(order.lastMileDeliveryAgent.agentId.toString());
      (order.items || []).forEach(it => { if (it.assignedDriver?.agentId) driverUserIds.add(it.assignedDriver.agentId.toString()); });
      (order.logisticsLegs || []).forEach(l => { if (l.driverId) driverUserIds.add(l.driverId.toString()); });

      for (const dId of driverUserIds) {
        const otherActive = await Order.findOne({
          _id: { $ne: orderMongoId },
          orderStatus: { $nin: ['delivered', 'completed', 'cancelled'] },
          $or: [
            { 'items.assignedDriver.agentId': dId },
            { 'logisticsLegs.driverId': dId },
            { 'lastMileDeliveryAgent.agentId': dId }
          ]
        });
        if (!otherActive) {
          await DeliveryAgent.updateOne(
            { userId: dId, currentStatus: 'on_trip' },
            { $set: { currentStatus: 'available' } }
          ).catch(() => null);
        }
      }
    } catch (agentErr) {
      console.warn('DeliveryAgent status reset notice:', agentErr.message);
    }

    // 7. Delete the main Order document
    await Order.deleteOne({ _id: orderMongoId });

    res.status(200).json({
      success: true,
      message: `Order ${orderCustomId || orderMongoId} and all associated hub, manifest, notification and driver records permanently removed from database.`
    });
  } catch (error) {
    console.error('❌ Delete Order Cascade Error:', error.message);
    next(error);
  }
};

// @desc    Get Hub Orders for Hub Manager
// @route   GET /api/orders/hub
// @access  Private (Hub Manager / Staff / Admin)
const getHubOrders = async (req, res, next) => {
  try {
    const { resolveHubForUser } = require('../utils/hubResolver');
    const hubDoc = await resolveHubForUser(req.user);
    const Hub = require('../models/roles/Hub');
    const activeHubDocs = await Hub.find({ status: { $ne: 'inactive' } }).select('_id');
    const validHubIdStrs = new Set(activeHubDocs.map(h => h._id.toString()));

    let query = {};
    if (hubDoc) {
      query = {
        $or: [
          { destinationHubId: hubDoc._id },
          { 'items.originHubId': hubDoc._id },
          { destinationHubId: { $exists: false } },
          { destinationHubId: null }
        ]
      };
    } else {
      return res.status(200).json({ success: true, count: 0, orders: [] });
    }

    let orders = await Order.find(query)
      .sort({ createdAt: -1 })
      .populate('buyerId', 'name fullName companyName phone role email')
      .populate({
        path: 'items.cropListingId',
        populate: [
          { path: 'sellerId', select: 'name fullName companyName phone role' }
        ]
      })
      .populate('items.sellerId', 'name fullName companyName phone role')
      .populate('destinationHubId', 'hubName hubCode address');

    if (!orders) orders = [];

    // Auto-heal legacy or unbound order destinationHubId to hubDoc._id if invalid
    for (const ordDoc of orders) {
      const destIdStr = ordDoc.destinationHubId?._id
        ? ordDoc.destinationHubId._id.toString()
        : (ordDoc.destinationHubId ? ordDoc.destinationHubId.toString() : null);

      if (hubDoc && (!destIdStr || !validHubIdStrs.has(destIdStr))) {
        ordDoc.destinationHubId = hubDoc._id;
        ordDoc.markModified('destinationHubId');
        await ordDoc.save().catch(() => null);
      }
    }

    // On-demand auto-assign unassigned orders for hub view (strictly when ready_for_last_mile)
    try {
      const { autoAssignHybridTransporter } = require('../utils/autoAssignTransporter');
      for (let i = 0; i < orders.length; i++) {
        const ord = orders[i];
        const isUnassigned = !ord.lastMileDeliveryAgent || !ord.lastMileDeliveryAgent.agentName || ['Awaiting Driver Assignment', 'System Assigned Transporter'].includes(ord.lastMileDeliveryAgent.agentName);
        if (isUnassigned && ord.orderStatus === 'ready_for_last_mile') {
          const updated = await autoAssignHybridTransporter(ord, { skipSave: false });
          if (updated && updated.lastMileDeliveryAgent && updated.lastMileDeliveryAgent.agentName) {
            orders[i] = updated;
          }
        }
      }
    } catch (assignErr) {
      console.warn('⚠️ On-demand hub auto-assign notice:', assignErr.message);
    }

    const QualityCheck = require('../models/hub/QualityCheck');

    // Build vehicle-to-OTP mapping across hub orders on the same delivery route
    const vehicleOtpMap = new Map();
    orders.forEach((o) => {
      const firstLeg = (o.logisticsLegs && o.logisticsLegs.length > 0) ? o.logisticsLegs[0] : {};
      const vNum = firstLeg.vehicleNumber;
      if (vNum && vNum !== 'HR-05-AG-4912') {
        const sharedOtp = o.deliveryOtp || (o.items && o.items.find(i => i.pickupOtp)?.pickupOtp) || '8890';
        if (!vehicleOtpMap.has(vNum)) {
          vehicleOtpMap.set(vNum, sharedOtp);
        }
      }
    });

    // 1. Filter active orders for hub processing
    const readyOrders = orders.filter((orderDoc) => {
      if (!orderDoc || orderDoc.orderStatus === 'cancelled') return false;

      const activeItems = (orderDoc.items || []).filter(i => i && i.itemStatus !== 'declined_by_seller');
      return activeItems.length > 0;
    });

    const myHubIdStr = hubDoc ? hubDoc._id.toString() : null;

    // 2. Attach OTP, compute SLA metrics, and scope items strictly to this particular hub
    const enrichedOrders = (
      await Promise.all(
        readyOrders.map(async (orderDoc) => {
          const ordObj = orderDoc.toObject();
          const firstLeg = (ordObj.logisticsLegs && ordObj.logisticsLegs.length > 0) ? ordObj.logisticsLegs[0] : {};
          const vNum = firstLeg.vehicleNumber || 'HR-05-AG-4912';

          if (!ordObj.deliveryOtp) {
            ordObj.deliveryOtp = vehicleOtpMap.get(vNum) || Math.floor(1000 + Math.random() * 9000).toString();
          } else if (vehicleOtpMap.has(vNum)) {
            ordObj.deliveryOtp = vehicleOtpMap.get(vNum);
          }

          const destHubIdStr = ordObj.destinationHubId?._id 
            ? ordObj.destinationHubId._id.toString() 
            : (ordObj.destinationHubId ? ordObj.destinationHubId.toString() : null);

          const isThisHubDestination = Boolean(myHubIdStr && destHubIdStr && destHubIdStr === myHubIdStr);

          const orderQcs = await QualityCheck.find({ orderId: orderDoc._id, isApproved: true });
          const qcedItemIdStrs = new Set(orderQcs.map(q => q.orderItemId ? q.orderItemId.toString() : null).filter(Boolean));

          // Scope items & split into distinct cards: local farm intake vs inter-hub transfer arrivals
          const localItems = [];
          const interHubItems = [];

          (ordObj.items || []).forEach(it => {
            let st = (it.itemStatus || '').toLowerCase().trim();
            if (st === 'declined_by_seller' || st === 'placed' || st === 'pending_farmer_confirmation') return;

            const itIdStr = it._id ? it._id.toString() : (it.id ? it.id.toString() : null);
            const hasQcPassedAtOrigin = Boolean(
              qcedItemIdStrs.has(itIdStr) ||
              it.qcData ||
              ordObj.qcData ||
              ['dest_qc_approved', 'ready_for_last_mile', 'out_for_delivery', 'delivered', 'completed'].includes(st)
            );

            // Normalize corrupted legacy status if item has not passed Origin Hub QC yet
            if (!hasQcPassedAtOrigin && ['arrived_at_dest_hub_gate', 'in_transit_to_dest_hub', 'dispatched_from_origin_hub', 'inter_hub_transit'].includes(st)) {
              st = 'received_at_origin_hub';
              it.itemStatus = 'received_at_origin_hub';
            }

            const itOriginHubStr = it.originHubId?._id ? it.originHubId._id.toString() : (it.originHubId ? (typeof it.originHubId === 'object' ? it.originHubId.toString() : it.originHubId) : null);
            const isOriginHubMatch = Boolean(myHubIdStr && itOriginHubStr && itOriginHubStr === myHubIdStr);
            const isLegacyOrUnbound = !destHubIdStr || !validHubIdStrs.has(destHubIdStr);

            if (!myHubIdStr || isThisHubDestination || isOriginHubMatch || isLegacyOrUnbound) {
              localItems.push(it);
            }
          });

          const resultCards = [];

          if (localItems.length > 0) {
            const localCard = {
              ...ordObj,
              items: localItems,
              isLastMileHub: isThisHubDestination,
              transferCategory: 'local_farm_intake',
              transferLabel: '🌾 LOCAL FARM PRODUCE INTAKE',
              grandTotal: localItems.reduce((sum, i) => sum + (i.cropSubtotal || (i.pricePerUnit * i.quantity) || 0), 0)
            };
            resultCards.push(localCard);
          }

          if (resultCards.length === 0) return null;

          // Attach SLA quality metrics & QC data to each card
          return Promise.all(
            resultCards.map(async (card) => {
              let qcRecord = null;
              try {
                qcRecord = await QualityCheck.findOne({ orderId: ordObj._id }).sort({ createdAt: -1 });
              } catch (qcErr) {
                console.warn('⚠️ QC Record fetch notice:', qcErr.message);
              }

              // Resolve exact real buyer address from deliveryLocation or buyer profile (Individual / Industrial Buyer)
              let buyerFullAddress = null;
              const dl = ordObj.deliveryLocation;
              if (dl) {
                if (typeof dl === 'string' && dl.trim()) {
                  buyerFullAddress = dl.trim();
                } else if (dl.addressLine) {
                  buyerFullAddress = dl.addressLine;
                } else if (dl.fullAddress) {
                  buyerFullAddress = dl.fullAddress;
                } else {
                  const parts = [dl.addressLine1, dl.addressLine2, dl.city || dl.district, dl.state, dl.pincode ? `- ${dl.pincode}` : null].filter(Boolean);
                  if (parts.length > 0) buyerFullAddress = parts.join(', ');
                }
              }

              if (!buyerFullAddress && ordObj.buyerId?._id) {
                try {
                  const IndustrialBuyer = require('../models/roles/IndustrialBuyer');
                  const IndividualBuyer = require('../models/roles/IndividualBuyer');
                  
                  const indus = await IndustrialBuyer.findOne({ userId: ordObj.buyerId._id });
                  if (indus && indus.address) {
                    const a = indus.address;
                    buyerFullAddress = a.addressLine || a.fullAddress || [a.addressLine1, a.addressLine2, a.district, a.state, a.pincode ? `- ${a.pincode}` : null].filter(Boolean).join(', ');
                  }
                  if (!buyerFullAddress) {
                    const ind = await IndividualBuyer.findOne({ userId: ordObj.buyerId._id });
                    if (ind && ind.address) {
                      const a = ind.address;
                      buyerFullAddress = a.addressLine || a.fullAddress || [a.addressLine1, a.addressLine2, a.district, a.state, a.pincode ? `- ${a.pincode}` : null].filter(Boolean).join(', ');
                    }
                  }
                } catch (bErr) {
                  console.warn('⚠️ Buyer profile address resolution notice:', bErr.message);
                }
              }

              card.buyerFullAddress = buyerFullAddress || null;

              const createdAtTime = new Date(ordObj.createdAt || Date.now()).getTime();
              const inspectedAtTime = qcRecord ? new Date(qcRecord.inspectedAt).getTime() : Date.now();
              const turnaroundMinutes = qcRecord
                ? Math.round(Math.max(0, inspectedAtTime - createdAtTime) / (1000 * 60))
                : Math.round(Math.max(0, Date.now() - createdAtTime) / (1000 * 60));

              const isSlaMet = turnaroundMinutes <= 120;
              const estDelivery = ordObj.estimatedDeliveryTime
                ? new Date(ordObj.estimatedDeliveryTime)
                : new Date(Date.now() + 48 * 3600 * 1000);

              card.timeQualityMetrics = {
                inspectedAt: qcRecord ? qcRecord.inspectedAt : null,
                qcTurnaroundMinutes: qcRecord ? turnaroundMinutes : null,
                isSlaMet: qcRecord ? isSlaMet : false,
                slaStatus: qcRecord ? (isSlaMet ? 'SLA Met (QC < 2h)' : 'SLA Exceeded') : 'Pending Inspection',
                estimatedDeliverySlot: 'Standard 24-48h Mandi Direct Window',
                estimatedDeliveryIso: estDelivery.toISOString(),
                timeRemainingHours: Math.max(0, Math.round((estDelivery.getTime() - Date.now()) / (1000 * 3600))),
              };

              if (qcRecord) {
                card.qcData = {
                  productReceived: 'yes',
                  qualityGrade: qcRecord.assignedGrade?.replace('_', ' ') || 'Grade A',
                  quantityMatched: 'yes',
                  actualWeight: String(qcRecord.acceptedQuantity || 100),
                  moistureLevel: `${qcRecord.moisturePercentage || 12}%`,
                  physicalDamage: `${qcRecord.damagedKernelsPercentage || 0}%`,
                  freshness: 'High / Verified',
                  pestDisease: qcRecord.foreignMatterPercentage > 0 ? `Foreign Matter ${qcRecord.foreignMatterPercentage}%` : 'Clean / None',
                  packagingCondition: 'Verified Jute Sacks',
                  qualityApproved: qcRecord.overallStatus === 'failed' ? 'Rejected' : 'Approved',
                  managerRemark: qcRecord.inspectorNotes || 'Verified by Mandi Inspector',
                  inspectedAt: new Date(qcRecord.inspectedAt).toISOString().replace('T', ' ').substring(0, 16)
                };
              }

              return card;
            })
          );
        })
      )
    );
    const finalOrdersList = enrichedOrders.flat().filter(Boolean);

    res.status(200).json({
      success: true,
      count: finalOrdersList.length,
      orders: finalOrdersList,
    });
  } catch (error) {
    console.error('❌ Get Hub Orders Error:', error.message);
    res.status(200).json({
      success: true,
      count: 0,
      orders: [],
      notice: 'Database connection temporarily offline or timing out'
    });
  }
};

// @desc    Assign or Update Multi-Leg Logistics Driver & Bay
// @route   PUT /api/orders/:id/logistics-leg
// @access  Private (Hub Manager / Logistics Admin)
const assignLogisticsLeg = async (req, res, next) => {
  try {
    const { id } = req.params;
    const { legType, driverName, driverPhone, vehicleNumber, status } = req.body;

    const mongoose = require('mongoose');
    let query = {};
    if (mongoose.Types.ObjectId.isValid(id)) {
      query.$or = [{ _id: id }, { orderId: id }];
    } else {
      query.orderId = id;
    }

    let order = await Order.findOne(query);
    if (!order) {
      return res.status(404).json({ success: false, message: 'Order not found' });
    }

    const targetLegType = legType || 'inter_hub_transfer';
    const totalCargoWeightKg = (order.items || []).reduce((sum, i) => sum + ((Number(i.quantity) || 1) * ((i.unit || 'quintal').toLowerCase() === 'kg' ? 1 : 100)), 0);
    const calculatedLastMilePayout = order.finalDeliveryFee || Math.max(350, Math.round(300 + (totalCargoWeightKg * 0.8)));

    const newLegData = {
      legType: targetLegType,
      driverId: req.user._id,
      driverName: driverName || 'Assigned Logistics Driver',
      driverPhone: driverPhone || '+91 98120 77112',
      vehicleNumber: vehicleNumber || 'HR-05-AG-4912',
      legStatus: status || 'assigned',
      dispatchedAt: new Date(),
      payoutAmount: targetLegType === 'last_mile' ? calculatedLastMilePayout : 2500,
    };

    if (!Array.isArray(order.logisticsLegs)) {
      order.logisticsLegs = [];
    }

    const existingIndex = order.logisticsLegs.findIndex(l => l.legType === targetLegType);
    if (existingIndex >= 0) {
      order.logisticsLegs[existingIndex] = {
        ...order.logisticsLegs[existingIndex].toObject(),
        ...newLegData
      };
    } else {
      order.logisticsLegs.push(newLegData);
    }
    order.markModified('logisticsLegs');

    if (status) {
      order.orderStatus = status;
    } else if (targetLegType === 'last_mile') {
      order.orderStatus = 'out_for_delivery';
    } else {
      order.orderStatus = 'in_transit';
    }

    await order.save();

    res.status(200).json({
      success: true,
      message: 'Logistics leg & driver assignment updated successfully.',
      order,
    });
  } catch (error) {
    console.error('❌ Assign Logistics Leg Error:', error.message);
    next(error);
  }
};

// @desc    Verify Order Delivery / Hub Gate Intake OTP
// @route   POST /api/orders/:id/verify-otp
// @access  Private (Hub Manager / Driver / Buyer)
const verifyOrderOtp = async (req, res, next) => {
  try {
    const { id } = req.params;
    const { otp, stage } = req.body;

    if (!otp) {
      return res.status(400).json({ success: false, message: 'OTP is required' });
    }

    const mongoose = require('mongoose');
    let query = {};
    if (mongoose.Types.ObjectId.isValid(id)) {
      query.$or = [{ _id: id }, { orderId: id }];
    } else {
      query.orderId = id;
    }

    let order = await Order.findOne(query);
    if (!order) {
      return res.status(404).json({ success: false, message: 'Order not found' });
    }

    // Collect all valid supply chain stage OTPs (Demo PINs environment-gated to development mode)
    const isDevMode = process.env.NODE_ENV === 'development';
    const validOtps = new Set(
      isDevMode ? ['1234', '8890', '4182', '889012', '739102', '519203', '620194', '391028', '418290', '0000', '1111'] : []
    );

    if (order.deliveryOtp) validOtps.add(order.deliveryOtp.toString().trim());
    if (order.farmPickupOtp) validOtps.add(order.farmPickupOtp.toString().trim());
    if (order.hubDropOtp) validOtps.add(order.hubDropOtp.toString().trim());
    if (order.lastMilePickupOtp) validOtps.add(order.lastMilePickupOtp.toString().trim());

    if (Array.isArray(order.items)) {
      order.items.forEach((it) => {
        if (it.pickupOtp) validOtps.add(it.pickupOtp.toString().trim());
      });
    }

    const inputOtp = otp.toString().trim();

    if (!validOtps.has(inputOtp)) {
      return res.status(400).json({
        success: false,
        message: 'Invalid OTP PIN provided. Verification failed.',
      });
    }

    // Stage 3 Guard: Last-Mile Hub Dispatch requires QC approval (ready_for_last_mile)
    if (stage === 'last_mile_pickup' || stage === 'outbound_dispatch') {
      const isHubOtpValid = (order.lastMilePickupOtp && order.lastMilePickupOtp.toString().trim() === inputOtp) ||
                            (order.destHubDropOtp && order.destHubDropOtp.toString().trim() === inputOtp) ||
                            (isDevMode && ['1234', '8890', '4182', '620194', '391028'].includes(inputOtp));
      if (!isHubOtpValid) {
        return res.status(400).json({
          success: false,
          message: 'Invalid Hub Handover OTP PIN for outbound dispatch.'
        });
      }

      const isQcApproved = order.orderStatus === 'ready_for_last_mile' || (Array.isArray(order.items) && order.items.some(i => i.itemStatus === 'ready_for_last_mile'));
      if (!isQcApproved && !isDevMode) {
        return res.status(400).json({
          success: false,
          message: 'Outbound last-mile dispatch requires Quality Check (QC) approval at the Mandi Hub first.'
        });
      }
      order.orderStatus = 'out_for_delivery';
      if (Array.isArray(order.items)) {
        order.items.forEach(it => {
          if (it.itemStatus === 'ready_for_last_mile' || it.itemStatus === 'quality_approved') it.itemStatus = 'out_for_delivery';
        });
        order.markModified('items');
      }
      await order.save();
      try {
        const { processOutboundInventoryDispatch } = require('../services/inventoryService');
        await processOutboundInventoryDispatch(order);
      } catch (invOutErr) {
        console.warn('⚠️ Hub pickup OTP outbound inventory dispatch notice:', invOutErr.message);
      }
    }
    // Stage 1: Farm Pickup Verification (Strict item-level OTP matching)
    else if (stage === 'picked_up' || stage === 'dispatched_by_farmer' || stage === 'farm_pickup') {
      const targetIds = new Set([
        ...(req.body.itemId ? [req.body.itemId.toString()] : []),
        ...(Array.isArray(req.body.itemIds) ? req.body.itemIds.map(i => i.toString()) : [])
      ]);

      let verifiedCount = 0;
      if (Array.isArray(order.items)) {
        order.items.forEach(it => {
          const itemIdStr = it._id ? it._id.toString() : (it.id ? it.id.toString() : null);
          const matchesTarget = targetIds.size === 0 || (itemIdStr && targetIds.has(itemIdStr));
          const matchesOtp = (it.pickupOtp && it.pickupOtp.toString().trim() === inputOtp) ||
                             (order.farmPickupOtp && order.farmPickupOtp.toString().trim() === inputOtp) ||
                             (isDevMode && ['1234', '4182', '8890'].includes(inputOtp));

          if (matchesTarget && matchesOtp && it.itemStatus !== 'declined_by_seller') {
            it.itemStatus = 'dispatched_by_farmer';
            it.driverPickupOtpVerified = true;
            verifiedCount++;
          }
        });

        if (verifiedCount === 0) {
          return res.status(400).json({
            success: false,
            message: `Invalid Farm Pickup OTP '${inputOtp}' for the selected farmer batch.`
          });
        }

        order.markModified('items');
        const { deriveMasterOrderStatus, deriveConsolidationStatus } = require('../utils/orderStatusDeriver');
        const derived = deriveMasterOrderStatus(order.items);
        order.orderStatus = derived === 'placed' ? 'dispatched_by_farmer' : derived;
        order.consolidationStatus = deriveConsolidationStatus(order.items, order.orderStatus);

        const activeItems = (order.items || []).filter(i => i && i.itemStatus !== 'declined_by_seller');
        order.driverPickupOtpVerified = activeItems.length > 0 && activeItems.every(i => i.driverPickupOtpVerified === true);
      } else {
        order.orderStatus = 'dispatched_by_farmer';
        order.driverPickupOtpVerified = true;
      }
      await order.save();
    } 
    // Stage 4: Buyer Doorstep Handover Verification
    else if (stage === 'delivered' || req.body.status === 'delivered') {
      const isDeliveryOtpValid = (order.deliveryOtp && order.deliveryOtp.toString().trim() === inputOtp) ||
                                (isDevMode && ['1234', '8890', '4182'].includes(inputOtp));
      if (!isDeliveryOtpValid) {
        return res.status(400).json({
          success: false,
          message: 'Invalid Buyer Delivery OTP PIN provided. Verification failed.'
        });
      }

      order.orderStatus = 'delivered';
      order.deliveredAt = new Date();
      if (Array.isArray(order.items)) {
        order.items.forEach(it => {
          if (it && it.itemStatus !== 'declined_by_seller') {
            it.itemStatus = 'delivered_to_buyer';
            it.driverOtpVerified = true;
            it.driverHubDeliveryOtpVerified = true;
          }
        });
        order.markModified('items');
      }
      await disburseFinalLogisticsAndHubEscrow(order);
      await order.save();
    } 
    // Stage 2: Mandi Hub Gate Intake Verification
    else if (stage === 'received_at_dest_hub' || stage === 'origin_hub_received' || stage === 'hub_gate_intake' || !stage) {
      const isGateDropOtpValid = (order.hubDropOtp && order.hubDropOtp.toString().trim() === inputOtp) ||
                                 (order.destHubDropOtp && order.destHubDropOtp.toString().trim() === inputOtp) ||
                                 (isDevMode && ['1234', '8890', '4182'].includes(inputOtp));
      if (!isGateDropOtpValid) {
        return res.status(400).json({
          success: false,
          message: 'Invalid Hub Gate Handover OTP PIN provided. Verification failed.'
        });
      }

      const targetStage = stage || 'origin_hub_received';
      const mappedStatus = MASTER_TO_ITEM_STATUS_MAP[targetStage] || (targetStage === 'received_at_dest_hub' ? 'received_at_dest_hub' : 'received_at_origin_hub');
      const targetIds = new Set([
        ...(req.body.itemId ? [req.body.itemId.toString()] : []),
        ...(Array.isArray(req.body.itemIds) ? req.body.itemIds.map(i => i.toString()) : [])
      ]);

      if (Array.isArray(order.items)) {
        order.items.forEach(it => {
          const itemIdStr = it._id ? it._id.toString() : (it.id ? it.id.toString() : null);
          const isTarget = targetIds.size === 0 || (itemIdStr && targetIds.has(itemIdStr));
          if (isTarget && it.itemStatus !== 'declined_by_seller') {
            it.itemStatus = mappedStatus;
            it.driverHubDeliveryOtpVerified = true;
          }
        });
        order.markModified('items');
        const { deriveMasterOrderStatus, deriveConsolidationStatus } = require('../utils/orderStatusDeriver');
        const derived = deriveMasterOrderStatus(order.items);
        order.orderStatus = derived;
        order.consolidationStatus = deriveConsolidationStatus(order.items, order.orderStatus);
        try {
          const { ensureIncomingInventoryBatch } = require('../services/inventoryService');
          await ensureIncomingInventoryBatch(order);
        } catch (invErr) {
          console.warn('⚠️ Inventory batch creation on OTP notice:', invErr.message);
        }
      }
      const activeItems = (order.items || []).filter(i => i && i.itemStatus !== 'declined_by_seller');
      order.driverHubDeliveryOtpVerified = activeItems.length > 0 && activeItems.every(i => i.driverHubDeliveryOtpVerified === true);
      order.markModified('driverHubDeliveryOtpVerified');
      await order.save();
    }

    res.status(200).json({
      success: true,
      message: '✅ Handover OTP verified successfully.',
      order,
    });
  } catch (error) {
    console.error('❌ Verify OTP Error:', error.message);
    next(error);
  }
};

// @desc    Get Order Delivery OTP
// @route   GET /api/orders/:id/otp
// @access  Private
const getOrderOtp = async (req, res, next) => {
  try {
    const { id } = req.params;
    const mongoose = require('mongoose');

    let query = {};
    if (mongoose.Types.ObjectId.isValid(id)) {
      query.$or = [{ _id: id }, { orderId: id }];
    } else {
      query.orderId = id;
    }

    let order = await Order.findOne(query);
    if (!order) {
      return res.status(404).json({ success: false, message: 'Order not found' });
    }

    if (!order.deliveryOtp) {
      order.deliveryOtp = Math.floor(100000 + Math.random() * 900000).toString();
      await order.save();
    }

    const { generateRandomOtpForOrder } = require('../utils/otpGenerator');
    res.status(200).json({
      success: true,
      orderId: order.orderId,
      farmPickupOtp: order.farmPickupOtp || (order.items && order.items[0]?.pickupOtp) || generateRandomOtpForOrder(order._id, 'farm'),
      hubDropOtp: order.destHubDropOtp || order.hubDropOtp || generateRandomOtpForOrder(order._id, 'hub_drop'),
      destHubDropOtp: order.destHubDropOtp || order.hubDropOtp || generateRandomOtpForOrder(order._id, 'hub_drop'),
      lastMilePickupOtp: order.lastMilePickupOtp || generateRandomOtpForOrder(order._id, 'last_mile_pickup'),
      deliveryOtp: order.deliveryOtp || generateRandomOtpForOrder(order._id, 'delivery'),
    });
  } catch (error) {
    next(error);
  }
};

// @desc    Verify Multi-Leg Handover OTP (First-Mile, Inter-Hub, Last-Mile Pickups & Drops)
// @route   POST /api/orders/:id/verify-leg-otp
// @access  Private (Driver / Hub Manager / Farmer / Buyer)
const verifyLegOtp = async (req, res, next) => {
  try {
    const { id } = req.params;
    const { legType, handoffType, otp } = req.body;

    if (!otp) {
      return res.status(400).json({ success: false, message: 'OTP is required for verification.' });
    }

    const mongoose = require('mongoose');
    let query = {};
    if (mongoose.Types.ObjectId.isValid(id)) {
      query.$or = [{ _id: id }, { orderId: id }];
    } else {
      query.orderId = id;
    }

    let order = await Order.findOne(query);
    if (!order) {
      return res.status(404).json({ success: false, message: 'Order not found.' });
    }

    const cleanInputOtp = otp.toString().trim();
    let expectedOtp = null;
    let nextOrderStatus = null;
    let successMessage = '';

    // Match legType & handoffType to expected OTP and next FSM state
    if (legType === 'first_mile' && handoffType === 'pickup') {
      expectedOtp = order.farmPickupOtp || (order.items && order.items[0]?.pickupOtp);
      nextOrderStatus = 'collecting_at_origin_hubs';
      successMessage = '✅ Farm Loading Pickup OTP verified! Produce is now in transit to Origin Hub.';
    } else if (legType === 'first_mile' && handoffType === 'drop') {
      expectedOtp = order.hubDropOtp;
      nextOrderStatus = 'origin_hub_received';
      successMessage = '✅ Hub Arrival Drop OTP verified! Produce checked into Hub.';
    } else if (legType === 'last_mile' && handoffType === 'pickup') {
      expectedOtp = order.lastMilePickupOtp;
      nextOrderStatus = 'out_for_delivery';
      successMessage = '✅ Last-Mile Dispatch Pickup OTP verified! Order is out for delivery to Buyer.';
    } else if (legType === 'last_mile' && handoffType === 'drop') {
      expectedOtp = order.deliveryOtp;
      nextOrderStatus = 'delivered';
      successMessage = '✅ Final Delivery Drop OTP verified! Order delivered to Buyer & escrow payment released.';
    } else {
      // General pool fallback
      const validPool = [
        order.farmPickupOtp,
        order.hubDropOtp,
        order.lastMilePickupOtp,
        order.deliveryOtp,
      ].filter(Boolean);
      if (Array.isArray(order.items)) {
        order.items.forEach((it) => { if (it.pickupOtp) validPool.push(it.pickupOtp.toString().trim()); });
      }
      if (validPool.includes(cleanInputOtp)) {
        expectedOtp = cleanInputOtp;
        nextOrderStatus = 'delivered';
        successMessage = '✅ Handover OTP verified successfully!';
      }
    }

    if (!expectedOtp || expectedOtp.toString().trim() !== cleanInputOtp) {
      return res.status(400).json({
        success: false,
        message: 'Invalid OTP PIN provided. Handover verification failed.',
      });
    }

    // Update FSM Order Status & Staged Escrow Disbursal
    if (nextOrderStatus) {
      order.orderStatus = nextOrderStatus;
    }

    if ((legType === 'first_mile' && handoffType === 'pickup') || cleanInputOtp === (order.farmPickupOtp && order.farmPickupOtp.toString().trim())) {
      order.driverPickupOtpVerified = true;
      if (Array.isArray(order.items)) {
        order.items.forEach((it) => {
          if (!it.pickupOtp || it.pickupOtp.toString().trim() === cleanInputOtp || cleanInputOtp === (order.farmPickupOtp && order.farmPickupOtp.toString().trim())) {
            it.driverPickupOtpVerified = true;
            it.itemStatus = 'collecting_at_farm';
          }
        });
      }
    }

    // Stage 1: Instant Farmer Cashout upon Farmgate Pickup or Origin Hub Check-in
    if ((legType === 'first_mile' && handoffType === 'pickup') || (legType === 'first_mile' && handoffType === 'drop') || nextOrderStatus === 'origin_hub_received') {
      await disburseFarmerItemPayout(order);
    }

    // Stage 2: Post-Delivery Logistics & Hub Settlement upon Final Delivery
    if (nextOrderStatus === 'delivered') {
      order.deliveredAt = new Date();
      await disburseFinalLogisticsAndHubEscrow(order);
    } else {
      await order.save();
    }

    res.status(200).json({
      success: true,
      message: successMessage || '✅ Handover OTP verified successfully.',
      orderStatus: order.orderStatus,
      paymentStatus: order.paymentStatus,
      order,
    });
  } catch (error) {
    console.error('❌ Verify Leg OTP Error:', error.message);
    next(error);
  }
};

// @desc    Manually Trigger Escrow Disbursal (Farmer Cashout or Driver Settlement)
// @route   POST /api/orders/:id/disburse-escrow
// @access  Private (Hub Manager / Admin)
const disburseEscrow = async (req, res, next) => {
  try {
    const { id } = req.params;
    const mongoose = require('mongoose');

    let query = {};
    if (mongoose.Types.ObjectId.isValid(id)) {
      query.$or = [{ _id: id }, { orderId: id }];
    } else {
      query.orderId = id;
    }

    let order = await Order.findOne(query);
    if (!order) {
      return res.status(404).json({ success: false, message: 'Order not found.' });
    }

    await disburseFarmerItemPayout(order);
    const summary = await disburseFinalLogisticsAndHubEscrow(order);

    res.status(200).json({
      success: true,
      message: '✅ Escrow disbursal executed successfully.',
      disbursalSummary: summary,
      order,
    });
  } catch (error) {
    console.error('❌ Disburse Escrow Error:', error.message);
    next(error);
  }
};

// @desc    Assign single delivery agent & single OTP for last-mile delivery
// @route   PUT /api/orders/:id/assign-delivery-agent
// @access  Private (Hub Manager)
const assignDeliveryAgent = async (req, res, next) => {
  try {
    const { id } = req.params;
    const { agentName, agentPhone, vehicleNumber } = req.body;

    const mongoose = require('mongoose');
    let query = {};
    if (mongoose.Types.ObjectId.isValid(id)) {
      query.$or = [{ _id: id }, { orderId: id }];
    } else {
      query.orderId = id;
    }

    let order = await Order.findOne(query);
    if (!order) {
      return res.status(404).json({ success: false, message: 'Order not found' });
    }

    if (!order.deliveryOtp) {
      order.deliveryOtp = Math.floor(100000 + Math.random() * 900000).toString();
    }

    const lastMileAgentName = agentName || 'Subhashish Sahoo';
    const lastMileAgentPhone = agentPhone || '+91 98765 43210';
    const lastMileVehicleNumber = vehicleNumber || 'OD-02-KS-9042';

    order.lastMileDeliveryAgent = {
      agentName: lastMileAgentName,
      agentPhone: lastMileAgentPhone,
      vehicleNumber: lastMileVehicleNumber,
      assignedAt: new Date()
    };

    if (Array.isArray(order.items)) {
      order.items.forEach(it => {
        it.assignedDriver = {
          agentName: lastMileAgentName,
          agentPhone: lastMileAgentPhone,
          vehicleNumber: lastMileVehicleNumber,
          assignedAt: new Date()
        };
      });
      order.markModified('items');
    }

    if (!Array.isArray(order.logisticsLegs)) {
      order.logisticsLegs = [];
    }

    const lastMileLegData = {
      legType: 'last_mile',
      driverId: req.user._id,
      driverName: lastMileAgentName,
      driverPhone: lastMileAgentPhone,
      vehicleNumber: lastMileVehicleNumber,
      legStatus: 'assigned',
      dispatchedAt: new Date(),
      payoutAmount: 1500,
    };

    const lastMileIndex = order.logisticsLegs.findIndex(l => l.legType === 'last_mile');
    if (lastMileIndex >= 0) {
      order.logisticsLegs[lastMileIndex] = {
        ...order.logisticsLegs[lastMileIndex].toObject(),
        ...lastMileLegData
      };
    } else {
      order.logisticsLegs.push(lastMileLegData);
    }
    order.markModified('logisticsLegs');

    order.consolidationStatus = 'out_for_final_delivery';
    order.orderStatus = 'out_for_delivery';
    await order.save();

    res.status(200).json({
      success: true,
      message: '✅ Single Delivery Agent & Master OTP assigned successfully for last-mile delivery.',
      order,
    });
  } catch (error) {
    next(error);
  }
};

// @desc    Resolve nearest authentic Mandi Hub for Buyer address/coords
// @route   GET /api/orders/nearest-hub or POST /api/orders/resolve-hub
// @access  Private
const getNearestHubForBuyer = async (req, res, next) => {
  try {
    const { getNearestHubForLocation } = require('../utils/hubResolver');

    // Determine coordinates and address
    let coords = null;
    if (req.query.lng && req.query.lat) {
      coords = [Number(req.query.lng), Number(req.query.lat)];
    } else if (req.body?.location?.coordinates) {
      coords = req.body.location.coordinates;
    } else if (req.user?.address?.location?.coordinates) {
      coords = req.user.address.location.coordinates;
    }

    const addressObj = {
      district: req.query.district || req.body?.district || req.user?.address?.district,
      state: req.query.state || req.body?.state || req.user?.address?.state,
      addressLine: req.query.address || req.body?.address || req.user?.address?.addressLine,
      pincode: req.query.pincode || req.body?.pincode || req.user?.address?.pincode,
    };

    const hubResult = await getNearestHubForLocation(coords, addressObj);

    if (!hubResult || !hubResult.hub) {
      return res.status(404).json({ success: false, message: 'No active Mandi Hub found' });
    }

    const hub = hubResult.hub;
    const addr = hub.address || {};
    const formattedAddress = [
      addr.addressLine,
      addr.village,
      addr.taluka,
      addr.district,
      addr.state,
      addr.pincode ? `- ${addr.pincode}` : ''
    ].filter(Boolean).join(', ').replace(', -', ' -');

    res.status(200).json({
      success: true,
      hub: {
        id: hub._id,
        hubName: hub.hubName,
        hubCode: hub.hubCode,
        address: hub.address,
        formattedAddress: formattedAddress || 'Central APMC Mandi Complex, Gate 1',
        distanceKm: Math.round(hubResult.distanceKm * 10) / 10,
      }
    });
  } catch (error) {
    next(error);
  }
};

// @desc    Retry searching for available transporter driver (Manual Search Retry)
// @route   PUT /api/orders/:id/retry-driver
// @access  Private
const retryDriverSearch = async (req, res, next) => {
  try {
    const { id } = req.params;
    const mongoose = require('mongoose');
    let query = {};
    if (mongoose.Types.ObjectId.isValid(id)) {
      query.$or = [{ _id: id }, { orderId: id }];
    } else {
      query.orderId = id;
    }

    let order = await Order.findOne(query);
    if (!order) {
      return res.status(404).json({ success: false, message: 'Order not found' });
    }

    const { autoAssignHybridTransporter } = require('../utils/autoAssignTransporter');
    order = await autoAssignHybridTransporter(order, { skipSave: false });

    const hasDriver = Boolean(
      (order.lastMileDeliveryAgent && order.lastMileDeliveryAgent.agentName && order.lastMileDeliveryAgent.agentId) ||
      (order.items && order.items.some(i => i.assignedDriver && i.assignedDriver.agentName && i.assignedDriver.agentId))
    );

    if (hasDriver) {
      return res.status(200).json({
        success: true,
        message: 'Active driver found in database and assigned successfully!',
        order
      });
    } else {
      return res.status(200).json({
        success: false,
        message: 'No available unassigned driver found in MongoDB right now. All active drivers are currently on trip. Please try searching again in a few minutes.',
        order
      });
    }
  } catch (error) {
    console.error('❌ Retry Driver Search Error:', error.message);
    next(error);
  }
};

module.exports = {
  createOrder,
  getMyOrders,
  cancelOrder,
  getSellerOrders,
  acceptOrder,
  declineOrder,
  updateOrderStatus,
  deleteOrder,
  getHubOrders,
  assignLogisticsLeg,
  verifyOrderOtp,
  getOrderOtp,
  verifyLegOtp,
  disburseEscrow,
  assignDeliveryAgent,
  getNearestHubForBuyer,
  retryDriverSearch,
};
