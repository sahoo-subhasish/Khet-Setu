const Farmer = require('../models/Farmer');
const Fpo = require('../models/Fpo');
const IndustrialBuyer = require('../models/IndustrialBuyer');
const IndividualBuyer = require('../models/IndividualBuyer');
const DeliveryAgent = require('../models/DeliveryAgent');
const Hub = require('../models/Hub');
const User = require('../models/User');

// Helper to sanitize Address GeoJSON location
const sanitizeAddress = (addr) => {
  if (!addr) return undefined;
  const cleaned = { ...addr };
  if (cleaned.location) {
    const coords = cleaned.location.coordinates;
    if (
      !Array.isArray(coords) ||
      coords.length !== 2 ||
      typeof coords[0] !== 'number' ||
      typeof coords[1] !== 'number' ||
      isNaN(coords[0]) ||
      isNaN(coords[1])
    ) {
      delete cleaned.location;
    } else {
      cleaned.location = {
        type: 'Point',
        coordinates: coords,
      };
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

// @desc    Create/Update Farmer Profile
// @route   POST /api/profile/farmer
// @access  Private
const createFarmerProfile = async (req, res, next) => {
  try {
    const { address, farmSize, farmSizeUnit, aadhaarNumber, verification, assignedHub } = req.body;

    const profileData = {
      userId: req.user._id,
      address: sanitizeAddress(address),
      farmSize,
      farmSizeUnit: farmSizeUnit || 'acre',
      aadhaarNumber,
      assignedHub: assignedHub || undefined,
    };

    if (verification) {
      profileData.verification = verification;
    }

    const farmer = await Farmer.findOneAndUpdate(
      { userId: req.user._id },
      profileData,
      { new: true, upsert: true, runValidators: true }
    );

    res.status(200).json({
      success: true,
      message: 'Farmer profile saved successfully',
      data: farmer,
    });
  } catch (error) {
    next(error);
  }
};

// @desc    Create/Update FPO Profile
// @route   POST /api/profile/fpo
// @access  Private
const createFpoProfile = async (req, res, next) => {
  try {
    const { fpoName, registrationNumber, address, totalFarmersCount, gstin, contactPerson, aadhaarNumber, verification, assignedHub } = req.body;

    const profileData = {
      userId: req.user._id,
      fpoName,
      registrationNumber,
      address: sanitizeAddress(address),
      totalFarmersCount: totalFarmersCount || 0,
      gstin,
      assignedHub: assignedHub || undefined,
    };

    if (contactPerson) {
      profileData.contactPerson = contactPerson;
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

    res.status(200).json({
      success: true,
      message: 'FPO profile saved successfully',
      data: fpo,
    });
  } catch (error) {
    next(error);
  }
};

// @desc    Create/Update Industrial Buyer Profile
// @route   POST /api/profile/industrial-buyer
// @access  Private
const createIndustrialBuyerProfile = async (req, res, next) => {
  try {
    const { companyName, registrationNumber, gstin, businessType, address, monthlyRequirementQuintals, verification, assignedHub } = req.body;

    const profileData = {
      userId: req.user._id,
      companyName,
      registrationNumber,
      gstin,
      businessType: businessType || 'food_processing',
      address: sanitizeAddress(address),
      monthlyRequirementQuintals,
      assignedHub: assignedHub || undefined,
    };

    if (verification) {
      profileData.verification = verification;
    }

    const industrialBuyer = await IndustrialBuyer.findOneAndUpdate(
      { userId: req.user._id },
      profileData,
      { new: true, upsert: true, runValidators: true }
    );

    res.status(200).json({
      success: true,
      message: 'Industrial Buyer profile saved successfully',
      data: industrialBuyer,
    });
  } catch (error) {
    next(error);
  }
};

// @desc    Create/Update Individual Buyer Profile
// @route   POST /api/profile/individual-buyer
// @access  Private
const createIndividualBuyerProfile = async (req, res, next) => {
  try {
    const { address, deliveryInstructions } = req.body;

    const profileData = {
      userId: req.user._id,
      address: sanitizeAddress(address),
      deliveryInstructions,
    };

    const individualBuyer = await IndividualBuyer.findOneAndUpdate(
      { userId: req.user._id },
      profileData,
      { new: true, upsert: true, runValidators: true }
    );

    res.status(200).json({
      success: true,
      message: 'Individual Buyer profile saved successfully',
      data: individualBuyer,
    });
  } catch (error) {
    next(error);
  }
};

// @desc    Create/Update Delivery Agent Profile
// @route   POST /api/profile/delivery-agent
// @access  Private
const createDeliveryAgentProfile = async (req, res, next) => {
  try {
    const { drivingLicenseNumber, aadhaarNumber, vehicleDetails, address, verification, assignedHub } = req.body;

    const profileData = {
      userId: req.user._id,
      drivingLicenseNumber,
      aadhaarNumber,
      vehicleDetails,
      address: sanitizeAddress(address),
      assignedHub: assignedHub || undefined,
    };

    if (verification) {
      profileData.verification = verification;
    }

    const deliveryAgent = await DeliveryAgent.findOneAndUpdate(
      { userId: req.user._id },
      profileData,
      { new: true, upsert: true, runValidators: true }
    );

    res.status(200).json({
      success: true,
      message: 'Delivery Agent profile saved successfully',
      data: deliveryAgent,
    });
  } catch (error) {
    next(error);
  }
};

// @desc    Create/Update Hub Profile
// @route   POST /api/profile/hub
// @access  Private
const createHubProfile = async (req, res, next) => {
  try {
    const {
      hubName,
      hubCode,
      address,
      contactPhone,
      storageCapacity,
      facilitiesAvailable,
      servedPincodes,
      status,
    } = req.body;

    if (!hubName || !hubName.trim()) {
      res.status(400);
      throw new Error('Please provide Hub Name');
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
    };

    const hub = await Hub.findOneAndUpdate(
      { $or: [{ managerId: req.user._id }, { userId: req.user._id }] },
      profileData,
      { new: true, upsert: true, runValidators: true }
    );

    res.status(200).json({
      success: true,
      message: 'Hub profile saved successfully',
      data: hub,
    });
  } catch (error) {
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
      Farmer.findOne({ userId: user._id }),
      Fpo.findOne({ userId: user._id }),
      IndustrialBuyer.findOne({ userId: user._id }),
      IndividualBuyer.findOne({ userId: user._id }),
      DeliveryAgent.findOne({ userId: user._id }),
      Hub.findOne({ $or: [{ managerId: user._id }, { userId: user._id }] }),
    ]);

    if (user.role === 'farmer') roleProfile = farmer;
    else if (user.role === 'fpo') roleProfile = fpo;
    else if (user.role === 'industrial_buyer') roleProfile = indBuyer;
    else if (user.role === 'individual_buyer') roleProfile = indvBuyer;
    else if (user.role === 'delivery_agent') roleProfile = delAgent;
    else if (user.role === 'hub') roleProfile = hub;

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
      user,
      roleProfile,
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

    if (!role || !validRoles.includes(role)) {
      res.status(400);
      throw new Error(`Invalid role. Allowed roles: ${validRoles.join(', ')}`);
    }

    const user = await User.findByIdAndUpdate(
      req.user._id,
      { role },
      { new: true, runValidators: true }
    );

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
