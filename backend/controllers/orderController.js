const Order = require('../models/marketplace/Order');
const CropListing = require('../models/marketplace/CropListing');

// @desc    Create a new Order for Individual Buyer / Dealer
// @route   POST /api/orders
// @access  Private
const createOrder = async (req, res, next) => {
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
        crop = await CropListing.findById(targetListingId)
          .populate('sellerId', 'name fullName companyName phone role')
          .populate('assignedHub', 'hubName hubCode address');
      }

      if (crop) {
        if (crop.availableQuantity < qtyNumber) {
          res.status(400);
          throw new Error(`Insufficient stock for ${crop.cropName}. Only ${crop.availableQuantity} ${crop.unit} remaining.`);
        }

        // Decrement stock
        crop.availableQuantity = Math.max(0, crop.availableQuantity - qtyNumber);
        if (crop.availableQuantity === 0) {
          crop.status = 'sold_out';
        }
        await crop.save();

        if (!primaryHubId && crop.assignedHub) {
          primaryHubId = crop.assignedHub._id || crop.assignedHub;
        }
      }

      const pricePerUnit = crop ? crop.pricePerUnit : (Number(rawItem.pricePerUnit) || 1500);
      const cropSubtotal = qtyNumber * pricePerUnit;
      calculatedFarmersSubtotal += cropSubtotal;

      const sellerName = (crop && crop.sellerId && (crop.sellerId.companyName || crop.sellerId.fullName || crop.sellerId.name))
        || (rawItem.sellerName && rawItem.sellerName !== 'Verified Seller' && rawItem.sellerName !== 'Farmer Owner' ? rawItem.sellerName : null)
        || 'Farmer Producer';

      const originHub = (crop && crop.assignedHub && (crop.assignedHub.hubName || (crop.assignedHub.address?.district ? `${crop.assignedHub.address.district} Regional Mandi Hub` : null)))
        || (rawItem.originHub && rawItem.originHub !== 'Local Hub' && rawItem.originHub !== 'Central Hub' ? rawItem.originHub : null)
        || 'Regional Mandi Hub';

      const coverImage = (crop && crop.images && crop.images.length > 0)
        ? crop.images[0]
        : (rawItem.coverImage || rawItem.image || null);

      const unit = rawItem.unit || (crop && crop.unit) || 'quintal';
      const itemHubFee = Math.round(qtyNumber * (unit === 'kg' ? 0.35 : 35));
      const itemLogisticsFee = Math.round(qtyNumber * (unit === 'kg' ? 0.95 : 95));

      processedItems.push({
        cropListingId: crop ? crop._id : (targetListingId && /^[0-9a-fA-F]{24}$/.test(targetListingId) ? targetListingId : req.user._id),
        sellerId: crop ? (crop.sellerId._id || crop.sellerId) : req.user._id,
        sellerName,
        sellerRole: crop ? (crop.sellerRole || crop.sellerId.role || 'farmer') : 'farmer',
        originHubId: (crop && crop.assignedHub ? (crop.assignedHub._id || crop.assignedHub) : req.user._id),
        originHub,
        cropName: crop ? crop.cropName : (rawItem.cropName || 'Fresh Produce'),
        variety: crop ? crop.variety : (rawItem.variety || 'Standard Grade'),
        coverImage,
        quantity: qtyNumber,
        unit,
        listedPricePerUnit: pricePerUnit,
        cropSubtotal,
        itemStatus: 'placed',
      });
    }

    const orderId = `ORD-KS-${Date.now().toString().slice(-6)}`;
    const estimatedDeliveryTime = new Date();
    estimatedDeliveryTime.setDate(estimatedDeliveryTime.getDate() + 4);

    const normalizedPaymentMethod = ['netbanking', 'corporate_neft'].includes(paymentMethod)
      ? 'net_banking'
      : (paymentMethod || 'escrow');

    const calculatedHubFee = processedItems.reduce((sum, i) => sum + Math.round(i.quantity * (i.unit === 'kg' ? 0.35 : 35)), 0);
    const calculatedLogistics = processedItems.reduce((sum, i) => sum + Math.round(i.quantity * (i.unit === 'kg' ? 0.95 : 95)), 0);
    const calculatedTax = Math.round(calculatedFarmersSubtotal * 0.025);
    const calculatedPlatformFee = processedItems.length > 0 ? 9 : 0;
    const calculatedGrandTotal = calculatedFarmersSubtotal + calculatedHubFee + calculatedLogistics + calculatedTax + calculatedPlatformFee;

    const newOrder = new Order({
      orderId,
      buyerId: req.user._id,
      buyerRole: req.user.role === 'industrial_buyer' ? 'industrial_buyer' : 'individual_buyer',
      destinationHubId: primaryHubId || req.user._id,
      items: processedItems,
      totalFarmersSubtotal: calculatedFarmersSubtotal,
      originHubsFee: calculatedHubFee,
      interHubTransportFee: calculatedLogistics,
      platformFee: calculatedPlatformFee,
      grandTotal: calculatedGrandTotal,
      paymentStatus: 'pending',
      paymentMethod: normalizedPaymentMethod,
      orderStatus: 'placed',
      deliveryLocation: deliveryAddress || {},
      estimatedDeliveryTime,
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

    res.status(201).json({
      success: true,
      message: 'Order placed successfully',
      order: savedOrder,
    });
  } catch (error) {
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

            // Restore Stock
            const targetListingId = item.cropListingId?._id || item.cropListingId;
            if (targetListingId) {
              try {
                const CropListing = require('../models/marketplace/CropListing');
                const crop = await CropListing.findById(targetListingId);
                if (crop) {
                  crop.availableQuantity = (crop.availableQuantity || 0) + (Number(item.quantity) || 1);
                  if (crop.status === 'sold_out' && crop.availableQuantity > 0) {
                    crop.status = 'active';
                  }
                  await crop.save();
                }
              } catch (e) {}
            }
          }
        }
      }

      if (modified) {
        const allItems = order.items || [];
        const acceptedCount = allItems.filter(i => ['accepted_by_seller', 'quality_approved', 'received_at_origin_hub', 'in_transit_to_dest_hub', 'delivered_to_buyer'].includes(i.itemStatus)).length;
        const declinedCount = allItems.filter(i => i.itemStatus === 'declined_by_seller').length;
        const pendingCount = allItems.filter(i => i.itemStatus === 'placed' || !i.itemStatus).length;

        if (declinedCount === allItems.length) {
          order.orderStatus = 'cancelled';
          order.paymentStatus = 'refunded';
          order.cancelledBy = 'system';
          order.cancellationReason = 'Farmer confirmation 24h deadline expired (System Auto-Expiry)';
        } else if (pendingCount === 0 && acceptedCount > 0) {
          order.orderStatus = 'order_confirmed';
          if (declinedCount > 0) {
            order.paymentStatus = 'partially_refunded';
          }
        } else if (acceptedCount > 0) {
          order.orderStatus = 'partially_accepted';
          if (declinedCount > 0) {
            order.paymentStatus = 'partially_refunded';
          }
        }
        await order.save();
      }
    }
  }
};

// @desc    Get user's orders
// @route   GET /api/orders
// @access  Private
const getMyOrders = async (req, res, next) => {
  try {
    const orders = await Order.find({ buyerId: req.user._id })
      .sort({ createdAt: -1 })
      .populate('buyerId', 'name fullName companyName phone role email')
      .populate({
        path: 'items.cropListingId',
        populate: [
          { path: 'sellerId', select: 'name fullName companyName phone role' },
          { path: 'assignedHub', select: 'hubName hubCode address' }
        ]
      })
      .populate('items.sellerId', 'name fullName companyName phone role')
      .populate('items.originHubId', 'hubName hubCode address');

    await checkAndExpireUnconfirmedItems(orders);

    res.status(200).json({
      success: true,
      count: orders.length,
      orders,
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

    if (['placed', 'pending_seller_confirmations'].includes(currentStatus)) {
      refundPercentage = 100;
      stageLabel = 'Free Cancellation (100% Refund)';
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

    // Restore Stock for all crop listings in the cancelled order to DB
    const CropListing = require('../models/marketplace/CropListing');
    if (Array.isArray(order.items) && order.items.length > 0) {
      for (let i = 0; i < order.items.length; i++) {
        const item = order.items[i];
        if (item.itemStatus !== 'declined_by_seller') {
          order.items[i].itemStatus = 'declined_by_seller';
          order.items[i].declineReason = reason || 'Cancelled by buyer';
        }

        const targetListingId = item.cropListingId?._id || item.cropListingId;
        if (targetListingId && mongoose.Types.ObjectId.isValid(targetListingId)) {
          try {
            const crop = await CropListing.findById(targetListingId);
            if (crop) {
              crop.availableQuantity = (crop.availableQuantity || 0) + (Number(item.quantity) || 1);
              if (crop.status === 'sold_out' && crop.availableQuantity > 0) {
                crop.status = 'active';
              }
              await crop.save();
            }
          } catch (stockErr) {
            console.warn('⚠️ Buyer cancellation stock restoration error:', stockErr.message);
          }
        }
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

    const rawOrders = await Order.find({
      $or: [
        { 'items.sellerId': sellerId },
        { sellerId: sellerId },
        { 'items.sellerId': null },
        { 'items.sellerId': { $exists: false } }
      ]
    })
      .sort({ createdAt: -1 })
      .populate('buyerId', 'name fullName companyName phone role')
      .populate({
        path: 'items.cropListingId',
        populate: [
          { path: 'sellerId', select: 'name fullName companyName phone role' },
          { path: 'assignedHub', select: 'hubName hubCode address' }
        ]
      })
      .populate('items.sellerId', 'name fullName companyName phone role')
      .populate('items.originHubId', 'hubName hubCode address');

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
            const buyerIdStr = ord.buyerId?._id ? ord.buyerId._id.toString() : (ord.buyerId ? ord.buyerId.toString() : null);

            // Item belongs to this farmer if explicitly matching sellerId or crop sellerId or unassigned
            if (itemSellerId === sellerId.toString() || cropSellerId === sellerId.toString()) {
              return true;
            }
            if (!itemSellerId || itemSellerId === buyerIdStr) {
              return true;
            }
            return false;
          })
          .map((item) => {
            const crop = item.cropListingId && typeof item.cropListingId === 'object' ? item.cropListingId : null;
            const itemSellerObj = item.sellerId && typeof item.sellerId === 'object' ? item.sellerId : (crop?.sellerId || null);
            const itemHubObj = item.originHubId && typeof item.originHubId === 'object' ? item.originHubId : (crop?.assignedHub || null);

            const sName = itemSellerObj
              ? (itemSellerObj.companyName || itemSellerObj.fullName || itemSellerObj.name)
              : (item.sellerName && item.sellerName !== 'Venkatesh Agro Farms & Collective' && item.sellerName !== 'Verified Seller' ? item.sellerName : userRealName);

            const hName = itemHubObj
              ? (itemHubObj.hubName || (itemHubObj.address?.district ? `${itemHubObj.address.district} Regional Mandi Hub` : null))
              : (item.originHub && item.originHub !== 'Khordha Regional Mandi Hub' && item.originHub !== 'Local Hub' ? item.originHub : userRealHub);

            const coverImage = (crop && crop.images && crop.images.length > 0)
              ? crop.images[0]
              : (item.coverImage || item.image || null);

            return {
              ...item,
              sellerName: sName,
              originHub: hName,
              coverImage,
            };
          });

        // Recalculate farmer's specific payout subtotal
        const sellerSubtotal = sellerItems.reduce(
          (sum, item) => sum + (item.cropSubtotal || (item.quantity * item.listedPricePerUnit) || 0),
          0
        );

        return {
          ...ord,
          buyer: {
            _id: buyerObj?._id || ord.buyerId,
            name: buyerName,
            fullName: buyerObj?.fullName || buyerName,
            companyName: buyerObj?.companyName || null,
            phone: buyerObj?.phone || null,
            role: buyerRole,
          },
          items: sellerItems,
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
    const sellerId = req.user._id;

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

        const belongsToThisSeller = (
          (itemSellerIdStr && itemSellerIdStr === sellerId.toString()) ||
          (cropSellerIdStr && cropSellerIdStr === sellerId.toString()) ||
          (itemSellerName && userSellerName && (itemSellerName.includes(userSellerName) || userSellerName.includes(itemSellerName))) ||
          (order.items.length === 1 && (!itemSellerIdStr || itemSellerIdStr === buyerIdStr))
        );

        if (belongsToThisSeller && (item.itemStatus === 'placed' || !item.itemStatus)) {
          order.items[i].itemStatus = 'accepted_by_seller';
          order.items[i].sellerId = sellerId;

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

    if (!order.sellerId || order.sellerId.toString() === buyerIdStr) {
      order.sellerId = sellerId;
      order.markModified('sellerId');
    }

    // Evaluate dynamic overall order status
    const allItems = order.items || [];
    const acceptedCount = allItems.filter(i => ['accepted_by_seller', 'quality_approved', 'received_at_origin_hub', 'in_transit_to_dest_hub', 'delivered_to_buyer'].includes(i.itemStatus)).length;
    const declinedCount = allItems.filter(i => i.itemStatus === 'declined_by_seller').length;
    const totalAnswered = acceptedCount + declinedCount;

    if (declinedCount === allItems.length) {
      order.orderStatus = 'cancelled';
      order.paymentStatus = 'refunded';
      order.cancelledBy = 'seller';
    } else if (totalAnswered === allItems.length && acceptedCount > 0) {
      order.orderStatus = 'order_confirmed';
      if (declinedCount > 0) {
        order.paymentStatus = 'partially_refunded';
      }
    } else if (acceptedCount > 0) {
      order.orderStatus = 'partially_accepted';
    }

    order.markModified('orderStatus');
    await order.save();

    res.status(200).json({
      success: true,
      message: 'Order accepted successfully. Harvest loading initiated.',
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

        const belongsToThisSeller = (
          (itemSellerIdStr && sellerId && itemSellerIdStr === sellerId.toString()) ||
          (cropSellerIdStr && sellerId && cropSellerIdStr === sellerId.toString()) ||
          (itemSellerName && userSellerName && (itemSellerName.includes(userSellerName) || userSellerName.includes(itemSellerName))) ||
          (order.items.length === 1 && (!itemSellerIdStr || itemSellerIdStr === buyerIdStr))
        );

        if (belongsToThisSeller && (item.itemStatus === 'placed' || !item.itemStatus)) {
          order.items[i].itemStatus = 'declined_by_seller';
          order.items[i].declineReason = reason || 'Farmer unable to fulfill batch';

          // Restore Crop Listing Stock on Decline
          const targetListingId = item.cropListingId?._id || item.cropListingId;
          if (targetListingId && mongoose.Types.ObjectId.isValid(targetListingId)) {
            try {
              const crop = await CropListing.findById(targetListingId);
              if (crop) {
                crop.availableQuantity = (crop.availableQuantity || 0) + (Number(item.quantity) || 1);
                if (crop.status === 'sold_out' && crop.availableQuantity > 0) {
                  crop.status = 'active';
                }
                await crop.save();
              }
            } catch (stockErr) {
              console.warn('⚠️ Stock restoration error:', stockErr.message);
            }
          }
        }
      }
      order.markModified('items');
    }

    // Evaluate dynamic overall order status & financial re-evaluation
    const allItems = order.items || [];
    const acceptedCount = allItems.filter(i => i.itemStatus === 'accepted_by_seller').length;
    const declinedCount = allItems.filter(i => i.itemStatus === 'declined_by_seller').length;
    const totalAnswered = acceptedCount + declinedCount;

    // Financial Re-evaluation: Active vs Declined Subtotals
    const approvedSubtotal = allItems
      .filter((i) => i.itemStatus !== 'declined_by_seller')
      .reduce((sum, i) => sum + (i.cropSubtotal || (i.quantity * (i.listedPricePerUnit || i.pricePerUnit)) || 0), 0);

    const declinedSubtotal = allItems
      .filter((i) => i.itemStatus === 'declined_by_seller')
      .reduce((sum, i) => sum + (i.cropSubtotal || (i.quantity * (i.listedPricePerUnit || i.pricePerUnit)) || 0), 0);

    order.totalFarmersSubtotal = approvedSubtotal;

    if (declinedCount === allItems.length) {
      order.orderStatus = 'cancelled';
      order.paymentStatus = 'refunded';
      order.cancelledBy = 'seller';
      order.cancellationReason = reason || 'Farmer unable to fulfill batch';
      order.refundAmount = order.grandTotal || declinedSubtotal;
    } else if (totalAnswered === allItems.length && acceptedCount > 0) {
      order.orderStatus = 'order_confirmed';
      order.paymentStatus = 'partially_refunded';
      order.refundAmount = declinedSubtotal;
    } else if (declinedCount > 0) {
      order.orderStatus = 'partially_accepted';
      order.paymentStatus = 'partially_refunded';
      order.refundAmount = declinedSubtotal;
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
    const { status } = req.body;

    const allowedStatuses = [
      'placed',
      'seller_accepted',
      'partially_accepted',
      'origin_hub_received',
      'quality_approved',
      'in_transit',
      'delivered',
      'cancelled'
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

    order.orderStatus = status;

    // Item-level status progression alignment
    if (Array.isArray(order.items) && order.items.length > 0) {
      order.items = order.items.map((item) => {
        if (item.itemStatus === 'declined_by_seller') return item; // Preserve declined status

        let newItemStatus = item.itemStatus;
        if (status === 'origin_hub_received') newItemStatus = 'received_at_origin_hub';
        else if (status === 'quality_approved') newItemStatus = 'quality_approved';
        else if (status === 'in_transit') newItemStatus = 'in_transit_to_dest_hub';
        else if (status === 'delivered') newItemStatus = 'delivered_to_buyer';

        return {
          ...item,
          itemStatus: newItemStatus
        };
      });
    }

    // Escrow payout release on successful open-box delivery
    if (status === 'delivered') {
      order.paymentStatus = 'released';
    }

    await order.save();

    res.status(200).json({
      success: true,
      message: `Order status updated to '${status}' successfully.`,
      order
    });
  } catch (error) {
    console.error('❌ Update Order Status Error:', error.message);
    next(error);
  }
};

// @desc    Delete an order permanently from database
// @route   DELETE /api/orders/:id
// @access  Private (Buyer/Farmer/Admin)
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
      return res.status(404).json({
        success: false,
        message: 'Order not found or already deleted from database'
      });
    }

    const userIdStr = req.user._id.toString();
    const isBuyer = order.buyerId && order.buyerId.toString() === userIdStr;
    const isSeller = (order.sellerId && order.sellerId.toString() === userIdStr) ||
      (order.items && order.items.some(i => i.sellerId && (i.sellerId._id ? i.sellerId._id.toString() : i.sellerId.toString()) === userIdStr));

    if (!isBuyer && !isSeller && req.user.role !== 'admin') {
      return res.status(403).json({
        success: false,
        message: 'Not authorized to delete this order'
      });
    }

    await Order.deleteOne({ _id: order._id });

    res.status(200).json({
      success: true,
      message: 'Order deleted successfully from database',
      deletedId: order.orderId || order._id
    });
  } catch (error) {
    console.error('❌ Delete Order Error:', error.message);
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
};
