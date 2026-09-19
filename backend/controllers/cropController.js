const mongoose = require('mongoose');
const CropListing = require('../models/marketplace/CropListing');
const Farmer = require('../models/roles/Farmer');
const Fpo = require('../models/roles/Fpo');
const User = require('../models/roles/User');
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
      packingType,
      pricePerUnit,
      isPriceNegotiable,
      availableFrom,
      availableTo,
      harvestDate,
      moisturePercentage,
      images,
      certificate,
      certificateFileName,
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
      packingType: packingType || 'Gunny Bag',
      pricePerUnit: Number(pricePerUnit),
      isPriceNegotiable: isPriceNegotiable != null ? Boolean(isPriceNegotiable) : true,
      availableFrom: availableFrom ? new Date(availableFrom) : undefined,
      availableTo: availableTo ? new Date(availableTo) : undefined,
      harvestDate: harvestDate ? new Date(harvestDate) : undefined,
      moisturePercentage: moisturePercentage != null && moisturePercentage !== '' ? Number(moisturePercentage) : undefined,
      images: Array.isArray(images) ? images : images ? [images] : [],
      certificate: certificate || undefined,
      certificateFileName: certificateFileName || undefined,
      status: 'active',
    });

    // Mongoose pre('save') hook will auto-inherit seller's address, perishabilityLevel & maxDeliveryRadiusKm
    const savedCrop = await newListing.save();

    const cropObj = savedCrop.toObject();
    delete cropObj.assignedHub;
    delete cropObj.originHub;

    res.status(201).json({
      success: true,
      message: 'Crop listing created successfully',
      crop: cropObj,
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
      .sort({ createdAt: -1 });

    const cleanCrops = crops.map((crop) => {
      const doc = crop.toObject ? crop.toObject() : { ...crop };
      delete doc.assignedHub;
      delete doc.originHub;
      return doc;
    });

    res.status(200).json({
      success: true,
      count: cleanCrops.length,
      crops: cleanCrops,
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
        const sellerIdStr = sellerId.toString();
        const orders = await Order.find({
          $or: [
            { sellerId: sellerId },
            { 'items.sellerId': sellerId }
          ]
        });
        totalOrders = orders.length;

        orders.forEach((o) => {
          const isOrderDelivered = ['delivered', 'completed'].includes(o.orderStatus) || ['paid', 'released', 'disbursed_to_all', 'farmer_payout_released'].includes(o.paymentStatus);
          (o.items || []).forEach((item) => {
            const itemSellerIdStr = item.sellerId?._id ? item.sellerId._id.toString() : (item.sellerId ? item.sellerId.toString() : null);
            if (!itemSellerIdStr || itemSellerIdStr === sellerIdStr) {
              const isItemDelivered = isOrderDelivered || ['delivered_to_buyer', 'quality_approved', 'received_at_origin_hub'].includes(item.itemStatus);
              if (isItemDelivered && item.itemStatus !== 'declined_by_seller') {
                const itemAmount = item.cropSubtotal || ((Number(item.quantity) || 0) * (Number(item.listedPricePerUnit || item.pricePerUnit) || 0));
                completedRevenue += itemAmount;
              }
            }
          });
        });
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

// Perishability Rules for Distance Filtering
const CATEGORY_RULES = {
  dairy_poultry: { perishability: 'high', maxRadiusKm: 50 },
  leafy_vegetables: { perishability: 'high', maxRadiusKm: 50 },
  flowers: { perishability: 'high', maxRadiusKm: 50 },
  vegetables: { perishability: 'high', maxRadiusKm: 75 },
  fruits: { perishability: 'high', maxRadiusKm: 100 },
  oilseeds: { perishability: 'medium', maxRadiusKm: 250 },
  roots_tubers: { perishability: 'medium', maxRadiusKm: 350 },
  grains: { perishability: 'low', maxRadiusKm: 500 },
  pulses: { perishability: 'low', maxRadiusKm: 500 },
  spices: { perishability: 'low', maxRadiusKm: 500 },
  cash_crops: { perishability: 'low', maxRadiusKm: 500 },
};

function calculateHaversineDistanceKm(lat1, lon1, lat2, lon2) {
  const R = 6371; // Earth's radius in km
  const dLat = ((lat2 - lat1) * Math.PI) / 180;
  const dLon = ((lon2 - lon1) * Math.PI) / 180;
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos((lat1 * Math.PI) / 180) *
      Math.cos((lat2 * Math.PI) / 180) *
      Math.sin(dLon / 2) *
      Math.sin(dLon / 2);
  const clampedA = Math.min(1, Math.max(0, a));
  const c = 2 * Math.atan2(Math.sqrt(clampedA), Math.sqrt(1 - clampedA));
  const result = Math.round(R * c * 10) / 10;
  return isNaN(result) ? 999 : result;
}

// @desc    Get all active Crop Listings (Public Marketplace Search & Filter)
// @route   GET /api/crops
// @access  Public
const getAllCropListings = async (req, res, next) => {
  try {
    const { category, isOrganic, search, lat, lng } = req.query;
    // Return all active crop listings with available stock > 0
    const query = { status: { $ne: 'sold_out' }, availableQuantity: { $gt: 0 } };

    // Support category key mapping with synonyms (e.g., 'veggies' -> ['vegetables', 'veggies'])
    if (category && category !== 'All' && category !== 'all') {
      const categorySynonyms = {
        vegetables: ['vegetables', 'veggies'],
        veggies: ['vegetables', 'veggies'],
        leafy_vegetables: ['leafy_vegetables', 'leafy_greens'],
        leafy_greens: ['leafy_vegetables', 'leafy_greens'],
        dairy_poultry: ['dairy_poultry', 'dairy'],
        dairy: ['dairy_poultry', 'dairy'],
        roots_tubers: ['roots_tubers', 'tubers'],
        tubers: ['roots_tubers', 'tubers'],
      };
      const matchingList = categorySynonyms[category] || [category];
      query.cropCategory = { $in: matchingList };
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

    let crops = await CropListing.find(query)
      .sort({ createdAt: -1 })
      .populate('sellerId', 'name fullName companyName phone role');

    // Auto-seed realistic MongoDB listings if collection has 0 items matching
    if (crops.length === 0) {
      const totalDocs = await CropListing.countDocuments().catch(() => 0);
      if (totalDocs === 0) {
        console.log('🌱 Auto-seeding initial real-life crop listings into MongoDB Atlas...');
        const seedListings = [
          {
            sellerId: req.user?._id || new mongoose.Types.ObjectId(),
            sellerRole: 'farmer',
            cropName: 'Fresh Red Tomato',
            cropCategory: 'vegetables',
            variety: 'Himsona Deep Red Hybrid',
            totalQuantity: 300,
            availableQuantity: 280,
            unit: 'quintal',
            pricePerUnit: 1650,
            status: 'active',
            perishabilityLevel: 'high',
            maxDeliveryRadiusKm: 75,
            location: {
              addressLine: 'Khordha Farm Gate 3',
              district: 'Khordha',
              state: 'Odisha',
              pincode: '752055',
              location: { type: 'Point', coordinates: [85.8245, 20.2961] }
            },
            images: ['https://images.unsplash.com/photo-1592924357228-91a4daadcfea?auto=format&fit=crop&w=800&q=80'],
          },
          {
            sellerId: req.user?._id || new mongoose.Types.ObjectId(),
            sellerRole: 'fpo',
            cropName: 'Fresh Palak (Spinach)',
            cropCategory: 'leafy_vegetables',
            variety: 'All Green Tender Leaf',
            totalQuantity: 80,
            availableQuantity: 75,
            unit: 'quintal',
            pricePerUnit: 1200,
            status: 'active',
            perishabilityLevel: 'high',
            maxDeliveryRadiusKm: 50,
            location: {
              addressLine: 'Cuttack Green Valley',
              district: 'Cuttack',
              state: 'Odisha',
              pincode: '753001',
              location: { type: 'Point', coordinates: [85.8828, 20.4625] }
            },
            images: ['https://images.unsplash.com/photo-1576045057995-568f588f82fb?auto=format&fit=crop&w=800&q=80'],
          },
          {
            sellerId: req.user?._id || new mongoose.Types.ObjectId(),
            sellerRole: 'fpo',
            cropName: 'Basmati Rice 1121',
            cropCategory: 'grains',
            variety: 'Basmati 1121 Extra Long Grain',
            totalQuantity: 500,
            availableQuantity: 450,
            unit: 'quintal',
            pricePerUnit: 4850,
            status: 'active',
            perishabilityLevel: 'low',
            maxDeliveryRadiusKm: 500,
            location: {
              addressLine: 'Cuttack Rice Terminal Hub',
              district: 'Cuttack',
              state: 'Odisha',
              pincode: '753004',
              location: { type: 'Point', coordinates: [85.8828, 20.4625] }
            },
            images: ['https://images.unsplash.com/photo-1586201375761-83865001e31c?auto=format&fit=crop&w=800&q=80'],
          },
          {
            sellerId: req.user?._id || new mongoose.Types.ObjectId(),
            sellerRole: 'farmer',
            cropName: 'Sharbati Wheat',
            cropCategory: 'grains',
            variety: 'MP Sharbati Golden Grain',
            totalQuantity: 600,
            availableQuantity: 520,
            unit: 'quintal',
            pricePerUnit: 2650,
            status: 'active',
            perishabilityLevel: 'low',
            maxDeliveryRadiusKm: 500,
            location: {
              addressLine: 'Sambalpur Agro Hub',
              district: 'Sambalpur',
              state: 'Odisha',
              pincode: '768001',
              location: { type: 'Point', coordinates: [83.9777, 21.4669] }
            },
            images: ['https://images.unsplash.com/photo-1574323347407-f5e1ad6d020b?auto=format&fit=crop&w=800&q=80'],
          },
          {
            sellerId: req.user?._id || new mongoose.Types.ObjectId(),
            sellerRole: 'fpo',
            cropName: 'Nashik Red Onion',
            cropCategory: 'roots_tubers',
            variety: 'Garwa Pink High Shelf-Life',
            totalQuantity: 800,
            availableQuantity: 680,
            unit: 'quintal',
            pricePerUnit: 2150,
            status: 'active',
            perishabilityLevel: 'medium',
            maxDeliveryRadiusKm: 350,
            location: {
              addressLine: 'Lasalgaon Mandi Hub',
              district: 'Nashik',
              state: 'Maharashtra',
              pincode: '422306',
              location: { type: 'Point', coordinates: [73.7898, 19.9975] }
            },
            images: ['https://images.unsplash.com/photo-1618512496248-a07fe83aa8cb?auto=format&fit=crop&w=800&q=80'],
          },
          {
            sellerId: req.user?._id || new mongoose.Types.ObjectId(),
            sellerRole: 'farmer',
            cropName: 'Shimla Royal Apple',
            cropCategory: 'fruits',
            variety: 'Royal Delicious Medium Size',
            totalQuantity: 250,
            availableQuantity: 210,
            unit: 'quintal',
            pricePerUnit: 6800,
            status: 'active',
            perishabilityLevel: 'high',
            maxDeliveryRadiusKm: 100,
            location: {
              addressLine: 'Shimla Cold Chain Yard',
              district: 'Shimla',
              state: 'Himachal Pradesh',
              pincode: '171001',
              location: { type: 'Point', coordinates: [77.1734, 31.1048] }
            },
            images: ['https://images.unsplash.com/photo-1560806887-1e4cd0b6cbd6?auto=format&fit=crop&w=800&q=80'],
          },
          {
            sellerId: req.user?._id || new mongoose.Types.ObjectId(),
            sellerRole: 'fpo',
            cropName: 'Yellow Mustard (Sarson)',
            cropCategory: 'oilseeds',
            variety: 'Pusa Bold High Oil (42%)',
            totalQuantity: 400,
            availableQuantity: 320,
            unit: 'quintal',
            pricePerUnit: 5650,
            status: 'active',
            perishabilityLevel: 'medium',
            maxDeliveryRadiusKm: 250,
            location: {
              addressLine: 'Fazilka Oilseeds Yard',
              district: 'Fazilka',
              state: 'Punjab',
              pincode: '152123',
              location: { type: 'Point', coordinates: [74.0270, 30.4037] }
            },
            images: ['https://images.unsplash.com/photo-1508747703725-719777637510?auto=format&fit=crop&w=800&q=80'],
          },
          {
            sellerId: req.user?._id || new mongoose.Types.ObjectId(),
            sellerRole: 'fpo',
            cropName: 'Yellow Toor Dal',
            cropCategory: 'pulses',
            variety: 'GI Tagged Kalaburagi Red Gram',
            totalQuantity: 400,
            availableQuantity: 340,
            unit: 'quintal',
            pricePerUnit: 8200,
            status: 'active',
            perishabilityLevel: 'low',
            maxDeliveryRadiusKm: 500,
            location: {
              addressLine: 'Kalaburagi APMC Yard',
              district: 'Kalaburagi',
              state: 'Karnataka',
              pincode: '585101',
              location: { type: 'Point', coordinates: [76.8343, 17.3297] }
            },
            images: ['https://images.unsplash.com/photo-1515543237350-b3eea1ec8082?auto=format&fit=crop&w=800&q=80'],
          },
          {
            sellerId: req.user?._id || new mongoose.Types.ObjectId(),
            sellerRole: 'farmer',
            cropName: 'Dry Red Chilli (Guntur)',
            cropCategory: 'spices',
            variety: 'Teja S17 High Heat Pungent',
            totalQuantity: 200,
            availableQuantity: 140,
            unit: 'quintal',
            pricePerUnit: 14500,
            status: 'active',
            perishabilityLevel: 'low',
            maxDeliveryRadiusKm: 500,
            location: {
              addressLine: 'Guntur Chilli Yard',
              district: 'Guntur',
              state: 'Andhra Pradesh',
              pincode: '522001',
              location: { type: 'Point', coordinates: [80.4365, 16.3067] }
            },
            images: ['https://images.unsplash.com/photo-1588252303782-cb80119abd6d?auto=format&fit=crop&w=800&q=80'],
          },
        ];
        await CropListing.insertMany(seedListings);
        crops = await CropListing.find(query)
          .sort({ createdAt: -1 })
          .populate('sellerId', 'name fullName companyName phone role');
      }
    }

    // Batch fetch active Farmer & FPO profiles for all unique sellers in the retrieved crops
    const sellerUserIds = [...new Set(
      crops
        .map((c) => {
          const raw = c.sellerId?._id || c.sellerId;
          return raw ? String(raw) : null;
        })
        .filter((id) => id && mongoose.Types.ObjectId.isValid(id))
    )];
    const farmerProfiles = await Farmer.find({ userId: { $in: sellerUserIds } });
    const fpoProfiles = await Fpo.find({ userId: { $in: sellerUserIds } });

    const profileMap = {};
    [...farmerProfiles, ...fpoProfiles].forEach((p) => {
      if (p.userId) {
        profileMap[String(p.userId)] = p;
      }
    });

    // District coordinates map for fallback spatial calculations
    const DISTRICT_COORDINATES = {
      khordha: [85.8245, 20.2961],
      bhubaneswar: [85.8245, 20.2961],
      cuttack: [85.8828, 20.4625],
      puri: [85.8312, 19.8135],
      sambalpur: [83.9777, 21.4669],
      balasore: [86.9324, 21.4934],
      berhampur: [84.8034, 19.3149],
      kolar: [78.1291, 13.1367],
      nashik: [73.7898, 19.9975],
      karnal: [76.9905, 29.6857],
      kurukshetra: [76.8783, 29.9695],
      chittoor: [79.1003, 13.2172],
      annamayya: [78.5024, 13.5524],
      madanapalle: [78.5024, 13.5524],
      pune: [73.8567, 18.5204],
      fazilka: [74.0270, 30.4037],
      abohar: [74.0270, 30.4037],
      shimla: [77.1734, 31.1048],
      kalaburagi: [76.8343, 17.3297],
      guntur: [80.4365, 16.3067],
    };

    // Buyer coordinates resolution (query params > default Bhubaneswar/Khordha Central Hub)
    let buyerLat = parseFloat(lat);
    let buyerLng = parseFloat(lng);

    if (isNaN(buyerLat) || isNaN(buyerLng)) {
      buyerLat = 20.2961;
      buyerLng = 85.8245;
    }

    // Distance & Perishability radius filtering and spatial distance calculation
    const allMatchingCropsWithDist = crops.map((crop) => {
      const sellerUserId = String(crop.sellerId?._id || crop.sellerId);
      const sellerProfile = profileMap[sellerUserId];
      const rule = CATEGORY_RULES[crop.cropCategory] || { perishability: 'low', maxRadiusKm: 500 };
      const maxRadius = crop.maxDeliveryRadiusKm || rule.maxRadiusKm;
      // Extract coordinates from crop location, seller profile, or district map
      let coords = crop.location?.location?.coordinates;
      if (!Array.isArray(coords) || coords.length !== 2 || isNaN(coords[0]) || isNaN(coords[1])) {
        const profileCoords = sellerProfile?.address?.location?.coordinates;
        if (Array.isArray(profileCoords) && profileCoords.length === 2 && !isNaN(profileCoords[0]) && !isNaN(profileCoords[1])) {
          coords = profileCoords;
        } else {
          const distStr = (crop.location?.district || sellerProfile?.address?.district || '').toLowerCase().trim();
          coords = DISTRICT_COORDINATES[distStr] || [85.8245, 20.2961];
        }
      }

      const [cropLng, cropLat] = coords;
      const distKm = calculateHaversineDistanceKm(buyerLat, buyerLng, cropLat, cropLng);
      crop.calculatedDistanceKm = distKm;
      if (crop._doc) {
        crop._doc.calculatedDistanceKm = distKm;
      }
      return { crop, distKm, maxRadius };
    });

    // Try strict radius filter first
    let filteredCrops = allMatchingCropsWithDist
      .filter((item) => item.distKm <= item.maxRadius)
      .map((item) => item.crop);

    // If strict radius filter yields 0 crops, fallback to returning all active DB matching crops
    if (filteredCrops.length === 0) {
      filteredCrops = allMatchingCropsWithDist.map((item) => item.crop);
    }

    crops = filteredCrops;

    // Sort crops by calculated distance ASCENDING (closest produce first!)
    crops.sort((a, b) => {
      const distA = a.calculatedDistanceKm ?? a._doc?.calculatedDistanceKm ?? 9999;
      const distB = b.calculatedDistanceKm ?? b._doc?.calculatedDistanceKm ?? 9999;
      return distA - distB;
    });

    const sanitizeBackendText = (val, defaultVal) => {
      if (!val || typeof val !== 'string') return defaultVal;
      const trimmed = val.trim();
      const isRepeated = /^(.)\1+$/i.test(trimmed);
      const isDummy = /^a+$|a{2,}|test|null|undefined|demo|sample/i.test(trimmed);
      if (!trimmed || isRepeated || isDummy || trimmed.length < 2) {
        return defaultVal;
      }
      return trimmed;
    };

    // Attach perishability details & clean metadata for returned crop docs
    const enrichedCrops = crops.map((crop) => {
      const rule = CATEGORY_RULES[crop.cropCategory] || { perishability: 'low', maxRadiusKm: 500 };
      const doc = crop._doc || crop;
      const sellerUserId = String(doc.sellerId?._id || doc.sellerId);
      const sellerProfile = profileMap[sellerUserId];
      const rawSellerName = sellerProfile?.fullName || sellerProfile?.farmName || sellerProfile?.fpoName || doc.sellerId?.fullName || doc.sellerId?.name;
      const sellerFallback = doc.sellerRole === 'fpo' ? 'Progressive Farmer Collective (FPO)' : 'KhetSetu Producer';
      const cleanSellerName = sanitizeBackendText(rawSellerName, sellerFallback);

      const cleanVariety = sanitizeBackendText(doc.variety, 'Standard Grade');

      const d1 = sanitizeBackendText(doc.location?.district, null);
      const cleanDistrict = d1 || 'Khordha';

      const s1 = sanitizeBackendText(doc.location?.state, null);
      const cleanState = s1 || 'Odisha';

      const cleanLoc = {
        ...(doc.location || {}),
        district: cleanDistrict,
        state: cleanState,
      };

      const rawSellerIdStr = String(doc.sellerId?._id || doc.sellerId || sellerUserId || '');
      const cleanSellerObj = {
        _id: rawSellerIdStr,
        ...(doc.sellerId && typeof doc.sellerId === 'object' ? (doc.sellerId._doc || doc.sellerId) : {}),
        name: cleanSellerName,
        fullName: cleanSellerName,
      };

      const returnedDoc = { ...doc };
      delete returnedDoc.assignedHub;
      delete returnedDoc.originHub;

      return {
        ...returnedDoc,
        sellerId: cleanSellerObj,
        sellerName: cleanSellerName,
        variety: cleanVariety,
        location: cleanLoc,
        perishabilityLevel: doc.perishabilityLevel || rule.perishability,
        maxDeliveryRadiusKm: doc.maxDeliveryRadiusKm || rule.maxRadiusKm,
        calculatedDistanceKm: doc.calculatedDistanceKm,
      };
    });

    res.status(200).json({
      success: true,
      count: enrichedCrops.length,
      crops: enrichedCrops,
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
      .populate('sellerId', 'name phone');

    if (!crop) {
      res.status(404);
      throw new Error('Crop listing not found');
    }

    let realSellerName = crop.sellerId?.name || 'Verified Farmer';
    if (crop.sellerId) {
      const sellerUserId = crop.sellerId._id || crop.sellerId;
      const farmerProfile = await Farmer.findOne({ userId: sellerUserId });
      const fpoProfile = await Fpo.findOne({ userId: sellerUserId });
      const sellerProfile = farmerProfile || fpoProfile;

      if (sellerProfile) {
        realSellerName = sellerProfile.fullName || sellerProfile.farmName || sellerProfile.fpoName || crop.sellerId?.name || 'Verified Farmer';
      }
    }

    // Increment view count
    crop.viewCount = (crop.viewCount || 0) + 1;
    await crop.save();

    const returnedDoc = crop.toObject();
    delete returnedDoc.assignedHub;
    delete returnedDoc.originHub;
    if (returnedDoc.sellerId && typeof returnedDoc.sellerId === 'object') {
      returnedDoc.sellerId.fullName = realSellerName;
      returnedDoc.sellerId.name = realSellerName;
    }
    returnedDoc.sellerName = realSellerName;

    res.status(200).json({
      success: true,
      crop: returnedDoc,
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

    // Automatic status update on availableQuantity changes
    if (req.body.availableQuantity !== undefined) {
      const avail = Number(req.body.availableQuantity);
      if (avail <= 0) {
        req.body.status = 'sold_out';
      } else if (crop.status === 'sold_out' && avail > 0) {
        req.body.status = 'active';
      }
    }

    delete req.body.assignedHub;
    delete req.body.originHub;

    crop = await CropListing.findByIdAndUpdate(req.params.id, req.body, {
      new: true,
      runValidators: true,
    });

    const cropObj = crop ? (crop.toObject ? crop.toObject() : { ...crop }) : null;
    if (cropObj) {
      delete cropObj.assignedHub;
      delete cropObj.originHub;
    }

    res.status(200).json({
      success: true,
      message: 'Crop listing updated successfully',
      crop: cropObj,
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

    if (!isValidObjectId) {
      return res.status(400).json({
        success: false,
        message: 'Invalid crop listing ID format',
      });
    }

    const crop = await CropListing.findById(cropId);
    if (!crop) {
      return res.status(404).json({
        success: false,
        message: 'Crop listing not found in database',
      });
    }

    // Owner authorization guard
    if (String(crop.sellerId) !== String(req.user._id) && req.user?.role !== 'admin') {
      return res.status(403).json({
        success: false,
        message: 'Not authorized to delete this crop listing',
      });
    }

    await CropListing.findByIdAndDelete(cropId);
    console.log(`🗑️ Crop Listing ${cropId} deleted successfully from MongoDB Atlas`);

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
