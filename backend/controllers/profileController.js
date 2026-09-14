const Farmer = require('../models/roles/Farmer');
const Fpo = require('../models/roles/Fpo');
const IndustrialBuyer = require('../models/roles/IndustrialBuyer');
const IndividualBuyer = require('../models/roles/IndividualBuyer');
const DeliveryAgent = require('../models/roles/DeliveryAgent');
const Hub = require('../models/roles/Hub');
const User = require('../models/roles/User');
const CropListing = require('../models/marketplace/CropListing');

// Helper to sanitize Address GeoJSON location
const sanitizeAddress = (addr) => {
  if (!addr) return undefined;
  const cleaned = { ...addr };
  if (cleaned.location) {
    const coords = cleaned.location.coordinates;
    if (Array.isArray(coords) && coords.length === 2) {
      const lng = Number(coords[0]);
      const lat = Number(coords[1]);

      if (!isNaN(lng) && !isNaN(lat) && lng >= -180 && lng <= 180 && lat >= -90 && lat <= 90) {
        cleaned.location = {
          type: 'Point',
          coordinates: [lng, lat],
        };
      } else {
        delete cleaned.location;
      }
    } else {
      delete cleaned.location;
    }
  }
  return cleaned;
};

// Helper to validate required address fields
const validateAddressRequired = (addr) => {
  if (!addr) return 'Address details are required';
  if (!addr.addressLine || !addr.addressLine.trim()) return 'Address Line is required';
  if (!addr.village || !addr.village.trim()) return 'Village / City is required';
  if (!addr.district || !addr.district.trim()) return 'District is required';
  if (!addr.state || !addr.state.trim()) return 'State is required';
  if (!addr.pincode || !addr.pincode.trim()) return 'Pincode is required';
  return null;
};

// Helper to sanitize ObjectId strings (e.g. 'hub_auto' -> undefined)
const sanitizeObjectId = (id) => {
  if (!id || typeof id !== 'string' || !/^[0-9a-fA-F]{24}$/.test(id)) {
    return undefined;
  }
  return id;
};

// Helper to auto-find nearest active Hub within 500km radius of an address
const autoAssignNearestHub = async (address) => {
  if (!address) return undefined;

  try {
    let nearestHub = null;

    // 1. Try 2dsphere GeoJSON spatial query if location coordinates are valid
    if (
      address.location &&
      Array.isArray(address.location.coordinates) &&
      address.location.coordinates.length === 2 &&
      typeof address.location.coordinates[0] === 'number' &&
      typeof address.location.coordinates[1] === 'number' &&
      !isNaN(address.location.coordinates[0]) &&
      !isNaN(address.location.coordinates[1])
    ) {
      const [lng, lat] = address.location.coordinates;
      nearestHub = await Hub.findOne({
        status: 'active',
        'address.location': {
          $near: {
            $geometry: {
              type: 'Point',
              coordinates: [lng, lat],
            },
            $maxDistance: 500 * 1000, // 500 km radius limit
          },
        },
      });
    }

    // 2. Fallback: match by servedPincodes, district, or state if geo-coordinates are missing
    if (!nearestHub && address.pincode) {
      nearestHub = await Hub.findOne({
        status: 'active',
        servedPincodes: address.pincode,
      });
    }

    if (!nearestHub && address.district) {
      nearestHub = await Hub.findOne({
        status: 'active',
        'address.district': new RegExp(`^${address.district.trim()}$`, 'i'),
      });
    }

    if (!nearestHub && address.state) {
      nearestHub = await Hub.findOne({
        status: 'active',
        'address.state': new RegExp(`^${address.state.trim()}$`, 'i'),
      });
    }

    return nearestHub ? nearestHub._id : undefined;
  } catch (error) {
    console.warn('⚠️ Auto-assign nearest hub query warning:', error.message);
    return undefined;
  }
};

// Helper to auto-assign / re-assign Farmers and FPOs to their nearest active Hub
const autoAssignHubToUnassignedUsers = async (hub) => {
  try {
    if (!hub || hub.status !== 'active') return;

    // Fetch all farmers and FPOs
    const farmers = await Farmer.find({});
    const fpos = await Fpo.find({});
    const allUsers = [...farmers, ...fpos];

    for (const entity of allUsers) {
      if (!entity.address) continue;

      // Re-evaluate the closest active Hub for this entity's address
      const nearestHubId = await autoAssignNearestHub(entity.address);

      if (nearestHubId && String(entity.assignedHub) !== String(nearestHubId)) {
        entity.assignedHub = nearestHubId;
        await entity.save();
        console.log(`📌 Re-assigned nearest Hub (ID: ${nearestHubId}) to user ID: ${entity._id}`);
        try {
          const CropListing = require('../models/marketplace/CropListing');
          const sellerUserId = entity.userId || entity._id;
          const updateFields = { assignedHub: nearestHubId };
          if (entity.address) updateFields.location = entity.address;
          await CropListing.updateMany(
            { sellerId: sellerUserId },
            { $set: updateFields }
          );
          console.log(`🌾 Cascaded nearest Hub (ID: ${nearestHubId}) to crop listings of seller: ${sellerUserId}`);
        } catch (cropErr) {
          console.warn('⚠️ Error cascading nearest Hub to CropListings:', cropErr.message);
        }
      }
    }
  } catch (err) {
    console.warn('⚠️ Error in autoAssignHubToUnassignedUsers:', err.message);
  }
};

// @desc    Create/Update Farmer Profile
// @route   POST /api/profile/farmer
// @access  Private
const createFarmerProfile = async (req, res, next) => {
  try {
    const { fullName, address, farmSize, farmSizeUnit, aadhaarNumber, verification, assignedHub } = req.body;

    if (fullName) {
      await User.findByIdAndUpdate(req.user._id, { name: fullName });
    }

    const cleanAddress = sanitizeAddress(address);
    // Always compute and assign the nearest active Hub for the farmer's location, even if an older hub exists
    let finalAssignedHub = cleanAddress ? await autoAssignNearestHub(cleanAddress) : undefined;
    if (!finalAssignedHub) {
      finalAssignedHub = sanitizeObjectId(assignedHub);
    }

    const profileData = {
      userId: req.user._id,
      fullName: fullName || req.user.name,
      address: cleanAddress,
      farmSize: Number(farmSize) || 0,
      farmSizeUnit: farmSizeUnit || 'acre',
      aadhaarNumber: aadhaarNumber || undefined,
      assignedHub: finalAssignedHub,
    };

    if (verification) {
      profileData.verification = verification;
    }

    const farmer = await Farmer.findOneAndUpdate(
      { userId: req.user._id },
      profileData,
      { new: true, upsert: true, runValidators: true }
    );

    console.log('✅ Farmer Document Saved Successfully in MongoDB Atlas:', farmer._id);
    if (finalAssignedHub) {
      console.log('📍 Auto-Assigned Nearest Hub ID to Farmer:', finalAssignedHub);
      try {
        const CropListing = require('../models/marketplace/CropListing');
        const updateFields = { assignedHub: finalAssignedHub };
        if (cleanAddress) updateFields.location = cleanAddress;
        const cascadeRes = await CropListing.updateMany(
          { sellerId: req.user._id },
          { $set: updateFields }
        );
        console.log(`🌾 Cascade updated assignedHub to ${finalAssignedHub} on ${cascadeRes.modifiedCount} crop listing(s) for farmer ${req.user._id}`);
      } catch (cropErr) {
        console.warn('⚠️ Error cascading assignedHub to crop listings:', cropErr.message);
      }
    }

    res.status(200).json({
      success: true,
      message: 'Farmer profile saved successfully',
      data: farmer,
    });
  } catch (error) {
    console.error('❌ Farmer Profile Save Error:', error.message);
    next(error);
  }
};

// @desc    Create/Update FPO Profile
// @route   POST /api/profile/fpo
// @access  Private
const createFpoProfile = async (req, res, next) => {
  try {
    const { fpoName, registrationNumber, address, totalFarmersCount, gstin, contactPerson, aadhaarNumber, verification, assignedHub } = req.body;

    const displayName = fpoName || (contactPerson && contactPerson.name);
    if (displayName) {
      await User.findByIdAndUpdate(req.user._id, { name: displayName });
    }

    const cleanAddress = sanitizeAddress(address);
    // Always compute and assign the nearest active Hub for the FPO's location, even if an older hub exists
    let finalAssignedHub = cleanAddress ? await autoAssignNearestHub(cleanAddress) : undefined;
    if (!finalAssignedHub) {
      finalAssignedHub = sanitizeObjectId(assignedHub);
    }

    const profileData = {
      userId: req.user._id,
      fpoName,
      registrationNumber,
      address: cleanAddress,
      totalFarmersCount: totalFarmersCount || 0,
      gstin: gstin || undefined,
      assignedHub: finalAssignedHub,
    };

    if (contactPerson) {
      profileData.contactPerson = {
        name: contactPerson.name,
        designation: contactPerson.designation || undefined,
        phone: contactPerson.phone || undefined,
        aadhaarNumber: contactPerson.aadhaarNumber || undefined,
      };
      if (contactPerson.aadhaarNumber) {
        profileData.aadhaarNumber = contactPerson.aadhaarNumber;
      }
    } else if (aadhaarNumber) {
      profileData.aadhaarNumber = aadhaarNumber;
    }

    if (verification) {
      profileData.verification = verification;
    }

    const fpo = await Fpo.findOneAndUpdate(
      { userId: req.user._id },
      profileData,
      { new: true, upsert: true, runValidators: true }
    );

    console.log('✅ FPO Document Saved Successfully in MongoDB Atlas:', fpo._id);
    if (finalAssignedHub) {
      console.log('📍 Auto-Assigned Nearest Hub ID to FPO:', finalAssignedHub);
      try {
        const CropListing = require('../models/marketplace/CropListing');
        const updateFields = { assignedHub: finalAssignedHub };
        if (cleanAddress) updateFields.location = cleanAddress;
        const cascadeRes = await CropListing.updateMany(
          { sellerId: req.user._id },
          { $set: updateFields }
        );
        console.log(`🌾 Cascade updated assignedHub to ${finalAssignedHub} on ${cascadeRes.modifiedCount} crop listing(s) for FPO ${req.user._id}`);
      } catch (cropErr) {
        console.warn('⚠️ Error cascading assignedHub to crop listings:', cropErr.message);
      }
    }

    res.status(200).json({
      success: true,
      message: 'FPO profile saved successfully',
      data: fpo,
    });
  } catch (error) {
    console.error('❌ FPO Profile Save Error:', error.message);
    next(error);
  }
};

// @desc    Create/Update Industrial Buyer Profile
// @route   POST /api/profile/industrial-buyer
// @access  Private
const createIndustrialBuyerProfile = async (req, res, next) => {
  try {
    const { companyName, registrationNumber, gstin, businessType, address, monthlyRequirementQuintals, verification, assignedHub } = req.body;

    if (companyName) {
      await User.findByIdAndUpdate(req.user._id, { name: companyName });
    }

    const profileData = {
      userId: req.user._id,
      companyName,
      registrationNumber,
      gstin: gstin || undefined,
      businessType: businessType || 'food_processing',
      address: sanitizeAddress(address),
      monthlyRequirementQuintals,
      assignedHub: sanitizeObjectId(assignedHub),
    };

    if (verification) {
      profileData.verification = verification;
    }

    const industrialBuyer = await IndustrialBuyer.findOneAndUpdate(
      { userId: req.user._id },
      profileData,
      { new: true, upsert: true, runValidators: true }
    );

    console.log('✅ Industrial Buyer Saved Successfully in MongoDB Atlas:', industrialBuyer._id);

    res.status(200).json({
      success: true,
      message: 'Industrial Buyer profile saved successfully',
      data: industrialBuyer,
    });
  } catch (error) {
    console.error('❌ Industrial Buyer Save Error:', error.message);
    next(error);
  }
};

// @desc    Create/Update Individual Buyer Profile
// @route   POST /api/profile/individual-buyer
// @access  Private
const createIndividualBuyerProfile = async (req, res, next) => {
  try {
    const { fullName, address, deliveryInstructions } = req.body;

    if (fullName) {
      await User.findByIdAndUpdate(req.user._id, { name: fullName });
    }

    const profileData = {
      userId: req.user._id,
      fullName: fullName || req.user.name,
      address: sanitizeAddress(address),
      deliveryInstructions,
    };

    const individualBuyer = await IndividualBuyer.findOneAndUpdate(
      { userId: req.user._id },
      profileData,
      { new: true, upsert: true, runValidators: true }
    );

    console.log('✅ Individual Buyer Saved Successfully in MongoDB Atlas:', individualBuyer._id);

    res.status(200).json({
      success: true,
      message: 'Individual Buyer profile saved successfully',
      data: individualBuyer,
    });
  } catch (error) {
    console.error('❌ Individual Buyer Save Error:', error.message);
    next(error);
  }
};

// @desc    Create/Update Delivery Agent Profile
// @route   POST /api/profile/delivery-agent
// @access  Private
const createDeliveryAgentProfile = async (req, res, next) => {
  try {
    const { fullName, drivingLicenseNumber, aadhaarNumber, vehicleDetails, address, currentLocation, verification, assignedHub } = req.body;

    if (fullName) {
      await User.findByIdAndUpdate(req.user._id, { name: fullName });
    }

    const cleanAddress = sanitizeAddress(address);
    const coords = currentLocation?.coordinates || cleanAddress?.location?.coordinates || [78.9629, 20.5937];

    const profileData = {
      userId: req.user._id,
      fullName: fullName || req.user.name,
      drivingLicenseNumber,
      aadhaarNumber: aadhaarNumber || undefined,
      vehicleDetails: {
        vehicleType: vehicleDetails?.vehicleType || 'pickup_van',
        vehicleNumber: vehicleDetails?.vehicleNumber ? vehicleDetails.vehicleNumber.toUpperCase() : 'MH12AB1234',
        payloadCapacityKg: Number(vehicleDetails?.payloadCapacityKg) || 0,
      },
      address: cleanAddress,
      currentLocation: {
        type: 'Point',
        coordinates: [Number(coords[0]) || 78.9629, Number(coords[1]) || 20.5937],
      },
      assignedHub: sanitizeObjectId(assignedHub),
    };

    if (verification) {
      profileData.verification = verification;
    }

    const deliveryAgent = await DeliveryAgent.findOneAndUpdate(
      { userId: req.user._id },
      profileData,
      { new: true, upsert: true, runValidators: true }
    );

    console.log('✅ Delivery Agent Saved Successfully in MongoDB Atlas:', deliveryAgent._id);

    res.status(200).json({
      success: true,
      message: 'Delivery Agent profile saved successfully',
      data: deliveryAgent,
    });
  } catch (error) {
    console.error('❌ Delivery Agent Save Error:', error.message);
    next(error);
  }
};

// @desc    Create/Update Hub Profile
// @route   POST /api/profile/hub
// @access  Private
const createHubProfile = async (req, res, next) => {
  try {
    const {
      fullName,
      hubName,
      hubCode,
      address,
      contactPhone,
      storageCapacity,
      facilitiesAvailable,
      servedPincodes,
      status,
      operatingHours,
      loadingDocksCount,
      managerEmail,
      totalCratesCapacity,
    } = req.body;

    if (!hubName || !hubName.trim()) {
      res.status(400);
      throw new Error('Please provide Hub Name');
    }

    const managerName = fullName || hubName;
    if (managerName) {
      await User.findByIdAndUpdate(req.user._id, { name: managerName.trim() });
    }

    // Auto-generate hubCode if not provided
    let finalHubCode = hubCode ? hubCode.trim().toUpperCase() : '';
    if (!finalHubCode) {
      const randomSuffix = Math.floor(100000 + Math.random() * 900000);
      finalHubCode = `HUB-${randomSuffix}`;
    }

    const profileData = {
      managerId: req.user._id,
      userId: req.user._id,
      hubName: hubName.trim(),
      hubCode: finalHubCode,
      address: sanitizeAddress(address),
      contactPhone: contactPhone || req.user.phone,
      storageCapacity: storageCapacity || {},
      facilitiesAvailable: facilitiesAvailable || [],
      servedPincodes: servedPincodes || [],
      status: status || 'active',
      operatingHours: operatingHours || '06:00 AM - 09:00 PM',
      loadingDocksCount: Number(loadingDocksCount) >= 0 ? Number(loadingDocksCount) : 4,
      managerEmail: managerEmail || req.user.email || '',
      totalCratesCapacity: Number(totalCratesCapacity) >= 0 ? Number(totalCratesCapacity) : 2500,
    };

    const hub = await Hub.findOneAndUpdate(
      { $or: [{ managerId: req.user._id }, { userId: req.user._id }] },
      profileData,
      { new: true, upsert: true, runValidators: true }
    );

    console.log('✅ Hub Manager Saved Successfully in MongoDB Atlas:', hub._id);

    // Asynchronously trigger auto-assignment of this new Hub to unassigned Farmers/FPOs within 500km
    autoAssignHubToUnassignedUsers(hub).catch((err) =>
      console.warn('⚠️ Error running autoAssignHubToUnassignedUsers:', err.message)
    );

    res.status(200).json({
      success: true,
      message: 'Hub profile saved successfully',
      data: hub,
    });
  } catch (error) {
    console.error('❌ Hub Manager Profile Save Error:', error.message);
    next(error);
  }
};

// @desc    Get Current User's Full Profile (User + Role Profile Document)
// @route   GET /api/profile/me
// @access  Private
const getMyFullProfile = async (req, res, next) => {
  try {
    const user = await User.findById(req.user._id);
    let roleProfile = null;

    // Fetch all existing role documents for this user
    const [farmer, fpo, indBuyer, indvBuyer, delAgent, hub] = await Promise.all([
      Farmer.findOne({ userId: user._id }).populate('assignedHub'),
      Fpo.findOne({ userId: user._id }).populate('assignedHub'),
      IndustrialBuyer.findOne({ userId: user._id }),
      IndividualBuyer.findOne({ userId: user._id }),
      DeliveryAgent.findOne({ userId: user._id }).populate('assignedHub'),
      Hub.findOne({ $or: [{ managerId: user._id }, { userId: user._id }] }),
    ]);

    if (user.role === 'farmer') roleProfile = farmer;
    else if (user.role === 'fpo') roleProfile = fpo;
    else if (user.role === 'industrial_buyer') roleProfile = indBuyer;
    else if (user.role === 'individual_buyer') roleProfile = indvBuyer;
    else if (user.role === 'delivery_agent') roleProfile = delAgent;
    else if (user.role === 'hub') roleProfile = hub;

    let roleObj = roleProfile ? roleProfile.toObject() : null;

    // Calculate Haversine distance in KM if coordinates exist
    if (roleObj && roleObj.assignedHub && typeof roleObj.assignedHub === 'object' && roleObj.address) {
      const farmCoords = roleObj.address.location?.coordinates;
      const hubCoords = roleObj.assignedHub.address?.location?.coordinates;
      if (Array.isArray(farmCoords) && Array.isArray(hubCoords) && farmCoords.length === 2 && hubCoords.length === 2) {
        const [lng1, lat1] = farmCoords;
        const [lng2, lat2] = hubCoords;
        if (lat1 && lng1 && lat2 && lng2) {
          const R = 6371;
          const dLat = (lat2 - lat1) * (Math.PI / 180);
          const dLng = (lng2 - lng1) * (Math.PI / 180);
          const a = Math.sin(dLat/2)*Math.sin(dLat/2) + Math.cos(lat1*(Math.PI/180))*Math.cos(lat2*(Math.PI/180))*Math.sin(dLng/2)*Math.sin(dLng/2);
          const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1-a));
          roleObj.assignedHub.distanceKm = Math.round(R * c * 10) / 10;
        }
      }
    }

    // Collect any previously saved common fields across roles
    const savedFields = {
      aadhaarNumber:
        farmer?.aadhaarNumber ||
        delAgent?.aadhaarNumber ||
        fpo?.contactPerson?.aadhaarNumber ||
        fpo?.aadhaarNumber ||
        '',
      gstin: fpo?.gstin || indBuyer?.gstin || '',
      registrationNumber: fpo?.registrationNumber || indBuyer?.registrationNumber || '',
      address:
        roleProfile?.address ||
        farmer?.address ||
        fpo?.address ||
        indBuyer?.address ||
        indvBuyer?.address ||
        delAgent?.address ||
        hub?.address ||
        {},
    };

    res.status(200).json({
      success: true,
      user,
      roleProfile: roleObj || roleProfile,
      savedFields,
    });
  } catch (error) {
    next(error);
  }
};

// @desc    Update User Role
// @route   PUT /api/profile/role
// @access  Private
const updateUserRole = async (req, res, next) => {
  try {
    const { role } = req.body;
    const validRoles = [
      'farmer',
      'fpo',
      'individual_buyer',
      'industrial_buyer',
      'delivery_agent',
      'hub',
    ];

    let normalizedRole = role ? role.toLowerCase().trim() : '';
    if (normalizedRole === 'dealer') normalizedRole = 'individual_buyer';
    if (normalizedRole === 'transporter') normalizedRole = 'delivery_agent';
    if (normalizedRole === 'hubmanager' || normalizedRole === 'hub_manager') normalizedRole = 'hub';

    if (!normalizedRole || !validRoles.includes(normalizedRole)) {
      res.status(400);
      throw new Error(`Invalid role. Allowed roles: ${validRoles.join(', ')}`);
    }

    const user = await User.findByIdAndUpdate(
      req.user._id,
      { role: normalizedRole },
      { new: true, runValidators: true }
    );

    // Solution B: Automatically manage listing lifecycle on role switch
    const isSellerRole = ['farmer', 'fpo'].includes(normalizedRole);
    if (!isSellerRole) {
      // User switched to a non-seller role (e.g. Delivery Agent, Buyer, Hub Manager)
      // Auto-pause active crop listings so buyers cannot place unfulfillable orders
      const pauseResult = await CropListing.updateMany(
        { sellerId: req.user._id, status: 'active' },
        { status: 'paused_role_change' }
      );
      if (pauseResult.modifiedCount > 0) {
        console.log(`⏸️ Auto-paused ${pauseResult.modifiedCount} active crop listings for user ${req.user._id} due to role change to ${normalizedRole}`);
      }
    } else {
      // User switched back to Farmer / FPO role
      // Auto-unpause previously paused listings back to active
      const unpauseResult = await CropListing.updateMany(
        { sellerId: req.user._id, status: 'paused_role_change' },
        { status: 'active' }
      );
      if (unpauseResult.modifiedCount > 0) {
        console.log(`▶️ Auto-unpaused ${unpauseResult.modifiedCount} crop listings for user ${req.user._id} upon returning to ${normalizedRole} role`);
      }
    }

    res.status(200).json({
      success: true,
      message: `Role changed to ${role.toUpperCase()} successfully`,
      user,
    });
  } catch (error) {
    next(error);
  }
};

module.exports = {
  createFarmerProfile,
  createFpoProfile,
  createIndustrialBuyerProfile,
  createIndividualBuyerProfile,
  createDeliveryAgentProfile,
  createHubProfile,
  getMyFullProfile,
  updateUserRole,
};
