const User = require('../models/roles/User');
const Farmer = require('../models/roles/Farmer');
const Fpo = require('../models/roles/Fpo');
const Hub = require('../models/roles/Hub');
const CropListing = require('../models/marketplace/CropListing');

/**
 * Formats address object or string into a clean, human-readable full address string
 */
function formatDbAddress(addrObj, defaultFallback = 'Registered Location') {
  if (!addrObj) return defaultFallback;
  if (typeof addrObj === 'string') return addrObj.trim() || defaultFallback;

  const parts = [
    addrObj.hubName || null,
    addrObj.addressLine || addrObj.addressLine1 || addrObj.street || null,
    addrObj.village && addrObj.village !== addrObj.addressLine ? addrObj.village : null,
    addrObj.taluka || addrObj.tehsil || addrObj.city || null,
    addrObj.district || null,
    addrObj.state || null,
  ].filter(Boolean);

  let formatted = parts.join(', ');
  if (addrObj.pincode) {
    formatted += (formatted ? ' - ' : '') + addrObj.pincode;
  }
  return formatted || defaultFallback;
}

/**
 * Resolves authentic Farmer farm address directly from DB models
 */
async function resolveFarmerDbAddress(sellerObj, cropObj, item) {
  if (cropObj && cropObj.location && (cropObj.location.addressLine || cropObj.location.village || cropObj.location.district)) {
    return formatDbAddress(cropObj.location, 'Farmer Agricultural Field Site');
  }

  if (sellerObj && sellerObj.address && (sellerObj.address.addressLine || sellerObj.address.village || sellerObj.address.district)) {
    return formatDbAddress(sellerObj.address, 'Farmer Agricultural Field Site');
  }

  const sellerId = sellerObj?._id || cropObj?.sellerId || item?.sellerId;
  if (sellerId) {
    try {
      const farmerDoc = await Farmer.findOne({ userId: sellerId });
      if (farmerDoc && farmerDoc.address && (farmerDoc.address.addressLine || farmerDoc.address.village || farmerDoc.address.district)) {
        return formatDbAddress(farmerDoc.address, 'Farmer Agricultural Field Site');
      }

      const fpoDoc = await Fpo.findOne({ userId: sellerId });
      if (fpoDoc && fpoDoc.address && (fpoDoc.address.addressLine || fpoDoc.address.village || fpoDoc.address.district)) {
        return formatDbAddress(fpoDoc.address, 'FPO Collective Processing Site');
      }

      const userDoc = await User.findById(sellerId);
      if (userDoc && userDoc.address && (userDoc.address.addressLine || userDoc.address.village || userDoc.address.district)) {
        return formatDbAddress(userDoc.address, 'Farmer Agricultural Field Site');
      }
    } catch (err) {
      console.warn('⚠️ Farmer address DB lookup notice:', err.message);
    }
  }

  const cropListingId = cropObj?._id || item?.cropListingId;
  if (cropListingId) {
    try {
      const cropDoc = await CropListing.findById(cropListingId);
      if (cropDoc && cropDoc.location && (cropDoc.location.addressLine || cropDoc.location.village || cropDoc.location.district)) {
        return formatDbAddress(cropDoc.location, 'Farmer Agricultural Field Site');
      }
    } catch (err) {
      console.warn('⚠️ CropListing address DB lookup notice:', err.message);
    }
  }

  return 'Farmer Farm Site, Rural Agricultural Zone';
}

/**
 * Resolves authentic Mandi Hub address directly from DB models
 */
async function resolveHubDbAddress(hubIdOrObj) {
  if (!hubIdOrObj) return 'Regional Mandi Hub';
  
  let hubObj = typeof hubIdOrObj === 'object' && hubIdOrObj.address ? hubIdOrObj : null;
  if (!hubObj && typeof hubIdOrObj === 'string' && /^[0-9a-fA-F]{24}$/.test(hubIdOrObj)) {
    try {
      hubObj = await Hub.findById(hubIdOrObj).lean();
    } catch (e) {}
  }

  if (hubObj) {
    const hubName = hubObj.hubName || (hubObj.address?.district ? `${hubObj.address.district} Regional Mandi Hub` : 'Regional Mandi Hub');
    const addrStr = formatDbAddress(hubObj.address, '');
    return addrStr ? `${hubName}, ${addrStr}` : hubName;
  }

  return 'Regional Mandi Hub';
}

/**
 * Resolves authentic Buyer delivery address directly from DB models
 */
async function resolveBuyerDbAddress(buyerIdOrObj, deliveryAddress) {
  if (deliveryAddress) {
    return formatDbAddress(deliveryAddress, 'Buyer Delivery Address');
  }

  let buyerObj = typeof buyerIdOrObj === 'object' && buyerIdOrObj.address ? buyerIdOrObj : null;
  const buyerId = buyerObj?._id || buyerIdOrObj;

  if (!buyerObj && buyerId && /^[0-9a-fA-F]{24}$/.test(buyerId.toString())) {
    try {
      buyerObj = await User.findById(buyerId).lean();
    } catch (e) {}
  }

  if (buyerObj && buyerObj.address && (buyerObj.address.addressLine || buyerObj.address.village || buyerObj.address.district)) {
    return formatDbAddress(buyerObj.address, 'Buyer Delivery Address');
  }

  return 'Buyer Commercial Delivery Address';
}

module.exports = {
  formatDbAddress,
  resolveFarmerDbAddress,
  resolveHubDbAddress,
  resolveBuyerDbAddress,
};
