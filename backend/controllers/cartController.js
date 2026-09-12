const Cart = require('../models/marketplace/Cart');
const CropListing = require('../models/marketplace/CropListing');

// @desc    Get user's current cart
// @route   GET /api/cart
// @access  Private (Buyer/Dealer)
exports.getCart = async (req, res, next) => {
  try {
    const buyerId = req.user._id;
    let cart = await Cart.findOne({ buyerId })
      .populate({
        path: 'items.cropListingId',
        model: 'CropListing',
        populate: [
          { path: 'sellerId', select: 'name fullName companyName phone role' },
          { path: 'assignedHub', select: 'hubName hubCode address' }
        ]
      })
      .populate('items.originHubId', 'hubName hubCode address')
      .populate('items.sellerId', 'name fullName companyName phone role');

    if (!cart) {
      cart = await Cart.create({
        buyerId,
        items: []
      });
    }

    const cartObj = cart.toObject();
    let hasStockWarning = false;

    if (cartObj.items && cartObj.items.length > 0) {
      cartObj.items = cartObj.items.map((item) => {
        const listing = item.cropListingId && typeof item.cropListingId === 'object' ? item.cropListingId : null;
        const availableQty = listing ? listing.availableQuantity : (item.availableQuantitySnapshot || 0);
        const listingStatus = listing ? listing.status : 'active';

        const isSoldOut = listingStatus === 'sold_out' || availableQty <= 0;
        const isInsufficient = !isSoldOut && item.quantity > availableQty;

        if (isSoldOut || isInsufficient) {
          hasStockWarning = true;
        }

        return {
          ...item,
          availableQuantity: availableQty,
          stockAlert: {
            availableQuantity: availableQty,
            isInsufficient,
            isSoldOut,
            listingStatus
          }
        };
      });
    }

    res.status(200).json({
      success: true,
      hasStockWarning,
      cart: cartObj
    });
  } catch (error) {
    next(error);
  }
};

// @desc    Add or update item in cart
// @route   POST /api/cart/add
// @access  Private (Buyer/Dealer)
exports.addToCart = async (req, res, next) => {
  try {
    const buyerId = req.user._id;
    const {
      cropListingId,
      quantity = 1,
      unit,
      cropName,
      variety,
      coverImage,
      pricePerUnit,
      sellerId,
      sellerRole,
      originHub,
      packingType
    } = req.body;

    if (!cropListingId) {
      return res.status(400).json({
        success: false,
        message: 'cropListingId is required'
      });
    }

    const mongoose = require('mongoose');
    let listing = null;
    if (mongoose.Types.ObjectId.isValid(cropListingId)) {
      listing = await CropListing.findById(cropListingId).catch(() => null);
    }

    const numQty = Number(quantity);
    if (numQty <= 0) {
      return res.status(400).json({
        success: false,
        message: 'Quantity must be at least 1'
      });
    }

    let cart = await Cart.findOne({ buyerId });
    if (!cart) {
      cart = new Cart({ buyerId, items: [] });
    }

    const existingIndex = cart.items.findIndex(
      (item) => item.cropListingId.toString() === cropListingId.toString()
    );

    const selectedUnit = unit || (listing ? listing.unit : 'quintal');
    const itemPrice = listing ? listing.pricePerUnit : (Number(pricePerUnit) || 0);
    const itemCropName = listing ? listing.cropName : (cropName || 'Fresh Produce');
    const itemVariety = listing ? listing.variety : (variety || '');
    const itemImage = listing && listing.images && listing.images.length > 0
      ? listing.images[0]
      : (coverImage || 'https://images.unsplash.com/photo-1592924357228-91a4daadcfea?auto=format&fit=crop&w=800&q=80');

    const maxAvailable = listing ? listing.availableQuantity : 500;
    let isCapped = false;
    let finalQty = numQty;

    if (existingIndex > -1) {
      // Update existing item quantity
      const currentQty = cart.items[existingIndex].quantity;
      if (currentQty + numQty > maxAvailable) {
        finalQty = Math.max(1, maxAvailable);
        isCapped = true;
      } else {
        finalQty = currentQty + numQty;
      }
      cart.items[existingIndex].quantity = finalQty;
      cart.items[existingIndex].unit = selectedUnit;
      cart.items[existingIndex].pricePerUnit = itemPrice;
      cart.items[existingIndex].itemSubtotal = finalQty * itemPrice;
      cart.items[existingIndex].availableQuantitySnapshot = maxAvailable;
    } else {
      // Add new item
      if (numQty > maxAvailable) {
        finalQty = Math.max(1, maxAvailable);
        isCapped = true;
      }
      cart.items.push({
        cropListingId: cropListingId.toString(),
        sellerId: listing ? listing.sellerId : (sellerId || req.user._id),
        sellerRole: listing ? listing.sellerRole : (sellerRole || 'farmer'),
        originHubId: listing ? listing.assignedHub : null,
        cropName: itemCropName,
        variety: itemVariety,
        coverImage: itemImage,
        packingType: listing ? listing.packingType : (packingType || 'Gunny Bag'),
        isOrganic: listing ? listing.isOrganic : false,
        quantity: finalQty,
        unit: selectedUnit,
        pricePerUnit: itemPrice,
        itemSubtotal: finalQty * itemPrice,
        minOrderQuantity: listing ? listing.minOrderQuantity : 1,
        availableQuantitySnapshot: maxAvailable
      });
    }

    await cart.save();

    res.status(200).json({
      success: true,
      isCapped,
      message: isCapped
        ? `Quantity set to maximum available stock of ${maxAvailable} ${selectedUnit}`
        : 'Item added to cart successfully',
      maxAvailable,
      cart
    });
  } catch (error) {
    next(error);
  }
};

// @desc    Update quantity or unit of a cart item
// @route   PUT /api/cart/item
// @access  Private (Buyer/Dealer)
exports.updateCartItem = async (req, res, next) => {
  try {
    const buyerId = req.user._id;
    const { cropListingId, quantity, unit } = req.body;

    if (!cropListingId) {
      return res.status(400).json({
        success: false,
        message: 'cropListingId is required'
      });
    }

    const cart = await Cart.findOne({ buyerId });
    if (!cart) {
      return res.status(404).json({
        success: false,
        message: 'Cart not found'
      });
    }

    const itemIndex = cart.items.findIndex(
      (item) => item.cropListingId.toString() === cropListingId.toString()
    );

    if (itemIndex === -1) {
      return res.status(404).json({
        success: false,
        message: 'Item not found in cart'
      });
    }

    let isCapped = false;
    let maxAvailable = 500;
    let itemPrice = Number(cart.items[itemIndex].pricePerUnit) || 0;

    const mongoose = require('mongoose');
    if (mongoose.Types.ObjectId.isValid(cropListingId)) {
      const listing = await CropListing.findById(cropListingId).catch(() => null);
      if (listing) {
        maxAvailable = listing.availableQuantity;
        if (listing.pricePerUnit) {
          itemPrice = Number(listing.pricePerUnit);
        }
      }
    }

    if (quantity !== undefined) {
      let numQty = Number(quantity);
      if (numQty <= 0) {
        cart.items.splice(itemIndex, 1);
      } else {
        if (numQty > maxAvailable) {
          numQty = Math.max(1, maxAvailable);
          isCapped = true;
        }
        cart.items[itemIndex].quantity = numQty;
        cart.items[itemIndex].pricePerUnit = itemPrice;
        cart.items[itemIndex].itemSubtotal = numQty * itemPrice;
      }
    }

    if (unit && cart.items[itemIndex]) {
      cart.items[itemIndex].unit = unit;
    }

    await cart.save();

    res.status(200).json({
      success: true,
      isCapped,
      message: isCapped
        ? `Quantity set to maximum available stock of ${maxAvailable} ${cart.items[itemIndex]?.unit || 'quintal'}`
        : 'Cart item updated',
      maxAvailable,
      cart
    });
  } catch (error) {
    next(error);
  }
};

// @desc    Remove an item from cart
// @route   DELETE /api/cart/item/:cropListingId
// @access  Private (Buyer/Dealer)
exports.removeFromCart = async (req, res, next) => {
  try {
    const buyerId = req.user._id;
    const { cropListingId } = req.params;

    const cart = await Cart.findOne({ buyerId });
    if (!cart) {
      return res.status(404).json({
        success: false,
        message: 'Cart not found'
      });
    }

    const targetIdStr = cropListingId.toString().trim();
    cart.items = cart.items.filter(
      (item) =>
        item.cropListingId.toString().trim() !== targetIdStr &&
        item._id.toString().trim() !== targetIdStr
    );

    await cart.save();

    res.status(200).json({
      success: true,
      message: 'Item removed from cart',
      cart
    });
  } catch (error) {
    next(error);
  }
};

// @desc    Clear entire cart
// @route   DELETE /api/cart/clear
// @access  Private (Buyer/Dealer)
exports.clearCart = async (req, res, next) => {
  try {
    const buyerId = req.user._id;

    const cart = await Cart.findOne({ buyerId });
    if (cart) {
      cart.items = [];
      await cart.save();
    }

    res.status(200).json({
      success: true,
      message: 'Cart cleared successfully',
      cart
    });
  } catch (error) {
    next(error);
  }
};

// @desc    Sync / merge local cart with backend DB
// @route   POST /api/cart/sync
// @access  Private (Buyer/Dealer)
exports.syncCart = async (req, res, next) => {
  try {
    const buyerId = req.user._id;
    const { items = [] } = req.body;

    let cart = await Cart.findOne({ buyerId });
    if (!cart) {
      cart = new Cart({ buyerId, items: [] });
    }

    for (const localItem of items) {
      if (!localItem.cropListingId) continue;
      const listing = await CropListing.findById(localItem.cropListingId);
      if (!listing || listing.status !== 'active') continue;

      const existingIndex = cart.items.findIndex(
        (i) => i.cropListingId.toString() === localItem.cropListingId.toString()
      );

      const coverImage =
        listing.images && listing.images.length > 0
          ? listing.images[0]
          : 'https://images.unsplash.com/photo-1592924357228-91a4daadcfea?auto=format&fit=crop&w=800&q=80';

      if (existingIndex > -1) {
        cart.items[existingIndex].quantity = Math.max(
          cart.items[existingIndex].quantity,
          Number(localItem.quantity) || 1
        );
      } else {
        cart.items.push({
          cropListingId: listing._id,
          sellerId: listing.sellerId,
          sellerRole: listing.sellerRole,
          originHubId: listing.assignedHub,
          cropName: listing.cropName,
          variety: listing.variety || '',
          coverImage: coverImage,
          packingType: listing.packingType || 'Gunny Bag',
          isOrganic: listing.isOrganic || false,
          quantity: Number(localItem.quantity) || 1,
          unit: localItem.unit || listing.unit || 'quintal',
          pricePerUnit: listing.pricePerUnit,
          itemSubtotal: (Number(localItem.quantity) || 1) * listing.pricePerUnit,
          minOrderQuantity: listing.minOrderQuantity || 1,
          availableQuantitySnapshot: listing.availableQuantity
        });
      }
    }

    await cart.save();

    res.status(200).json({
      success: true,
      message: 'Cart synced successfully',
      cart
    });
  } catch (error) {
    next(error);
  }
};
