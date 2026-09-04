const CropListing = require('../models/marketplace/CropListing');
const Farmer = require('../models/roles/Farmer');
const Fpo = require('../models/roles/Fpo');
const Order = require('../models/marketplace/Order');

// @desc    Create a new Crop Listing for Farmer/FPO
// @route   POST /api/crops
// @access  Private (Farmer/FPO)
const createCropListing = async (req, res, next) => {
  try {
    const {
      cropName,
      cropCategory,
      variety,
      isOrganic,
      totalQuantity,
      availableQuantity,
      unit,
      pricePerUnit,
      isPriceNegotiable,
      harvestDate,
      images,
      sellerRole,
    } = req.body;

    if (!cropName || !cropCategory || !totalQuantity || !pricePerUnit) {
      res.status(400);
      throw new Error('Please provide crop name, category, total quantity, and price per unit');
    }

    // Determine seller role based on payload or authenticated user role
    const effectiveRole = sellerRole || (req.user.role === 'fpo' ? 'fpo' : 'farmer');

    const newListing = new CropListing({
      sellerId: req.user._id,
      sellerRole: effectiveRole,
      cropName: cropName.trim(),
      cropCategory: cropCategory.trim(),
      variety: variety ? variety.trim() : undefined,
      isOrganic: Boolean(isOrganic),
      totalQuantity: Number(totalQuantity),
      availableQuantity: availableQuantity != null ? Number(availableQuantity) : Number(totalQuantity),
      unit: unit || 'quintal',
      pricePerUnit: Number(pricePerUnit),
      isPriceNegotiable: isPriceNegotiable != null ? Boolean(isPriceNegotiable) : true,
      harvestDate: harvestDate ? new Date(harvestDate) : undefined,
      images: Array.isArray(images) ? images : images ? [images] : [],
      status: 'active',
    });

    // Mongoose pre('save') hook will auto-inherit seller's address, assignedHub, perishabilityLevel & maxDeliveryRadiusKm
    const savedCrop = await newListing.save();

    res.status(201).json({
      success: true,
      message: 'Crop listing created successfully',
      crop: savedCrop,
    });
  } catch (error) {
    console.error('❌ Create Crop Listing Error:', error.message);
    next(error);
  }
};

// @desc    Get all Crop Listings owned by the authenticated Farmer/FPO
// @route   GET /api/crops/my
// @access  Private
const getMyCropListings = async (req, res, next) => {
  try {
    const crops = await CropListing.find({ sellerId: req.user._id })
      .sort({ createdAt: -1 })
      .populate('assignedHub', 'hubName hubCode address');

    res.status(200).json({
      success: true,
      count: crops.length,
      crops,
    });
  } catch (error) {
    console.error('❌ Get My Crops Error:', error.message);
    next(error);
  }
};

// @desc    Get Farmer Profile Dynamic Stats (Total Products, Active Revenue, Orders Count)
// @route   GET /api/crops/stats
// @access  Private
const getFarmerProfileStats = async (req, res, next) => {
  try {
    const sellerId = req.user._id;

    // Fetch active crop listings for this seller
    const myCrops = await CropListing.find({ sellerId });
    const totalProducts = myCrops.length;

    // Calculate total active inventory value (revenue potential)
    const activeInventoryRevenue = myCrops.reduce((acc, crop) => {
      const qty = crop.availableQuantity || crop.totalQuantity || 0;
      const price = crop.pricePerUnit || 0;
      return acc + qty * price;
    }, 0);

    // Fetch real orders associated with this seller
    let totalOrders = 0;
    let completedRevenue = 0;
    try {
      if (Order) {
        const orders = await Order.find({ sellerId });
        totalOrders = orders.length;
        completedRevenue = orders
          .filter((o) => o.status === 'delivered' || o.paymentStatus === 'paid')
          .reduce((acc, o) => acc + (o.totalAmount || 0), 0);
      }
    } catch (e) {
      console.warn('Orders query fallback:', e.message);
    }

    // Total completed sales revenue (0 if no completed/paid orders)
    const totalRevenue = completedRevenue;

    // Fetch seller profile to get authentic ratings (0 if no review history)
    const farmerProfile = await Farmer.findOne({ userId: sellerId });
    const fpoProfile = await Fpo.findOne({ userId: sellerId });
    const profile = farmerProfile || fpoProfile;

    const rating = profile && profile.rating ? profile.rating : 0;
    const reviewCount = profile && profile.reviewCount ? profile.reviewCount : 0;

    res.status(200).json({
      success: true,
      stats: {
        totalProducts,
        totalOrders,
        revenue: totalRevenue,
        formattedRevenue: `₹${totalRevenue.toLocaleString('en-IN')}`,
        activeInventoryRevenue,
        averageRating: rating,
        reviewCount,
      },
    });
  } catch (error) {
    console.error('❌ Get Farmer Profile Stats Error:', error.message);
    next(error);
  }
};

// @desc    Get all active Crop Listings (Public Marketplace Search & Filter)
// @route   GET /api/crops
// @access  Public
const getAllCropListings = async (req, res, next) => {
  try {
    const { category, isOrganic, search } = req.query;
    const query = { status: 'active' };

    if (category && category !== 'All') {
      query.cropCategory = category;
    }
    if (isOrganic === 'true') {
      query.isOrganic = true;
    }
    if (search) {
      query.$or = [
        { cropName: { $regex: search, $options: 'i' } },
        { variety: { $regex: search, $options: 'i' } },
      ];
    }

    const crops = await CropListing.find(query)
      .sort({ createdAt: -1 })
      .populate('sellerId', 'name phone')
      .populate('assignedHub', 'hubName hubCode address');

    res.status(200).json({
      success: true,
      count: crops.length,
      crops,
    });
  } catch (error) {
    next(error);
  }
};

// @desc    Get Single Crop Listing by ID
// @route   GET /api/crops/:id
// @access  Public
const getCropListingById = async (req, res, next) => {
  try {
    const crop = await CropListing.findById(req.params.id)
      .populate('sellerId', 'name phone')
      .populate('assignedHub', 'hubName hubCode address');

    if (!crop) {
      res.status(404);
      throw new Error('Crop listing not found');
    }

    // Increment view count
    crop.viewCount = (crop.viewCount || 0) + 1;
    await crop.save();

    res.status(200).json({
      success: true,
      crop,
    });
  } catch (error) {
    next(error);
  }
};

// @desc    Update Crop Listing (Owner Only)
// @route   PUT /api/crops/:id
// @access  Private (Owner)
const updateCropListing = async (req, res, next) => {
  try {
    let crop = await CropListing.findById(req.params.id);

    if (!crop) {
      res.status(404);
      throw new Error('Crop listing not found');
    }

    // Owner authorization guard
    if (String(crop.sellerId) !== String(req.user._id)) {
      res.status(403);
      throw new Error('Not authorized to update this crop listing');
    }

    crop = await CropListing.findByIdAndUpdate(req.params.id, req.body, {
      new: true,
      runValidators: true,
    });

    res.status(200).json({
      success: true,
      message: 'Crop listing updated successfully',
      crop,
    });
  } catch (error) {
    next(error);
  }
};

// @desc    Delete Crop Listing (Owner Only)
// @route   DELETE /api/crops/:id
// @access  Private (Owner)
const deleteCropListing = async (req, res, next) => {
  try {
    const cropId = req.params.id;
    const isValidObjectId = /^[0-9a-fA-F]{24}$/.test(cropId);

    if (isValidObjectId) {
      const crop = await CropListing.findById(cropId);

      if (crop) {
        // Owner authorization guard
        if (String(crop.sellerId) !== String(req.user._id)) {
          res.status(403);
          throw new Error('Not authorized to delete this crop listing');
        }

        await CropListing.findByIdAndDelete(cropId);
        console.log(`🗑️ Crop Listing ${cropId} deleted successfully from MongoDB Atlas`);
      }
    }

    res.status(200).json({
      success: true,
      message: 'Crop listing deleted successfully from database',
      id: cropId,
    });
  } catch (error) {
    console.error('❌ Delete Crop Listing Error:', error.message);
    next(error);
  }
};

module.exports = {
  createCropListing,
  getMyCropListings,
  getFarmerProfileStats,
  getAllCropListings,
  getCropListingById,
  updateCropListing,
  deleteCropListing,
};
