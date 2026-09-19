const Hub = require('../models/roles/Hub');

/**
 * Calculates straight-line distance in kilometers between two GPS coordinates [lng, lat]
 */
function calculateDistanceKm(coords1, coords2) {
  if (!Array.isArray(coords1) || !Array.isArray(coords2) || coords1.length < 2 || coords2.length < 2) {
    return 999;
  }
  const [lng1, lat1] = coords1.map(Number);
  const [lng2, lat2] = coords2.map(Number);
  if (isNaN(lng1) || isNaN(lat1) || isNaN(lng2) || isNaN(lat2)) return 999;

  const R = 6371; // Earth's radius in km
  const dLat = ((lat2 - lat1) * Math.PI) / 180;
  const dLng = ((lng2 - lng1) * Math.PI) / 180;
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos((lat1 * Math.PI) / 180) * Math.cos((lat2 * Math.PI) / 180) * Math.sin(dLng / 2) * Math.sin(dLng / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return R * c;
}

/**
 * Resolves the closest active REAL Mandi Hub for a given buyer location [lng, lat] and/or address by distance.
 * @param {Array<Number>} buyerCoords - [longitude, latitude]
 * @param {Object} buyerAddress - Optional address object { district, state, addressLine }
 * @returns {Promise<{ hub: Object, distanceKm: number }>}
 */
async function getNearestHubForLocation(buyerCoords, buyerAddress = {}) {
  const fallbackCoords = [85.8245, 20.2961]; // Bhubaneswar Central Mandi Hub fallback
  const hasValidCoords = Array.isArray(buyerCoords) && buyerCoords.length === 2 && !isNaN(buyerCoords[0]) && !isNaN(buyerCoords[1]) && (buyerCoords[0] !== 0 || buyerCoords[1] !== 0);
  const validCoords = hasValidCoords ? buyerCoords : fallbackCoords;

  let activeHubs = await Hub.find({ status: { $ne: 'inactive' } });

  if (!activeHubs || activeHubs.length === 0) {
    const seedHubs = [
      {
        hubName: 'Bhubaneswar Central Mandi Hub',
        hubCode: 'HUB-BBSR-01',
        address: {
          addressLine: 'Unit 2, APMC Mandi Complex, Gate 1',
          district: 'Khordha',
          state: 'Odisha',
          pincode: '751001',
          location: { type: 'Point', coordinates: fallbackCoords }
        },
        status: 'active',
        isDemoHub: false,
      },
      {
        hubName: 'Cuttack Regional APMC Mandi Hub',
        hubCode: 'HUB-CTC-01',
        address: {
          addressLine: 'Malgodown APMC Market Yard',
          district: 'Cuttack',
          state: 'Odisha',
          pincode: '753003',
          location: { type: 'Point', coordinates: [85.8830, 20.4625] }
        },
        status: 'active',
        isDemoHub: false,
      },
      {
        hubName: 'Sambalpur Western Mandi Hub',
        hubCode: 'HUB-SBP-01',
        address: {
          addressLine: 'Khetrajpur APMC Mandi Complex',
          district: 'Sambalpur',
          state: 'Odisha',
          pincode: '768003',
          location: { type: 'Point', coordinates: [83.9856, 21.4669] }
        },
        status: 'active',
        isDemoHub: false,
      },
      {
        hubName: 'Berhampur Southern Mandi Hub',
        hubCode: 'HUB-BAM-01',
        address: {
          addressLine: 'Bada Bazar APMC Yard',
          district: 'Ganjam',
          state: 'Odisha',
          pincode: '760002',
          location: { type: 'Point', coordinates: [84.7941, 19.3150] }
        },
        status: 'active',
        isDemoHub: false,
      }
    ];
    try {
      activeHubs = await Hub.insertMany(seedHubs);
    } catch (e) {
      activeHubs = await Hub.find({ status: { $ne: 'inactive' } });
    }
  }

  // Prefer real hubs over demo hubs if real hubs exist
  const realHubs = activeHubs.filter(h => !h.isDemoHub);
  const hubPool = realHubs.length > 0 ? realHubs : activeHubs;

  // 1. If buyer coords are available, calculate Haversine distance
  if (hasValidCoords) {
    let nearestHub = hubPool[0];
    let minDistance = Infinity;

    for (const hub of hubPool) {
      const hubCoords = hub.address?.location?.coordinates || fallbackCoords;
      const dist = calculateDistanceKm(validCoords, hubCoords);
      if (dist < minDistance) {
        minDistance = dist;
        nearestHub = hub;
      }
    }

    return {
      hub: nearestHub,
      distanceKm: Number(minDistance.toFixed(2)),
    };
  }

  // 2. If coords missing, attempt district / state / city text match from DB
  const isStr = typeof buyerAddress === 'string';
  const district = (isStr ? '' : (buyerAddress.district || '')).trim().toLowerCase();
  const state = (isStr ? '' : (buyerAddress.state || '')).trim().toLowerCase();
  const rawAddrLine = isStr ? buyerAddress : (buyerAddress.addressLine || buyerAddress.formattedAddress || '');
  const fullText = `${rawAddrLine} ${district} ${state}`.trim().toLowerCase();

  if (fullText) {
    const districtMatch = hubPool.find(h => {
      const hDist = (h.address?.district || '').trim().toLowerCase();
      const hName = (h.hubName || '').trim().toLowerCase();
      const hCode = (h.hubCode || '').trim().toLowerCase();
      return (
        (hDist && fullText.includes(hDist)) ||
        (hName && fullText.includes(hName)) ||
        (hCode && fullText.includes(hCode)) ||
        (district && hDist && hDist.includes(district))
      );
    });
    if (districtMatch) {
      return { hub: districtMatch, distanceKm: 12.5 };
    }

    const stateMatch = hubPool.find(h => {
      const hState = (h.address?.state || '').trim().toLowerCase();
      return hState && (fullText.includes(hState) || (state && hState.includes(state)));
    });
    if (stateMatch) {
      return { hub: stateMatch, distanceKm: 28.0 };
    }
  }

  return {
    hub: hubPool[0],
    distanceKm: 15.0,
  };
}

/**
 * Resolves the Hub document associated with a user.
 * - If user has associatedHubId, fetch that Hub.
 * - If user manages/owns a Hub, fetch that Hub.
 * - Fallback: Return any active Hub in the DB.
 * 
 * @param {Object} user - User model instance from req.user
 * @returns {Promise<Object|null>} Hub Mongoose document
 */
const resolveHubForUser = async (user) => {
  if (!user) return null;

  try {
    // 1. Direct associatedHubId reference on User
    if (user.associatedHubId) {
      const hub = await Hub.findById(user.associatedHubId);
      if (hub) return hub;
    }

    // 2. Hub where user is manager/owner
    const managedHub = await Hub.findOne({
      $or: [
        { managerId: user._id },
        { userId: user._id },
        { ownerId: user._id },
        { createdBy: user._id }
      ]
    });
    if (managedHub) return managedHub;

    // 3. Fallback: Return any active Hub
    const defaultHub = await Hub.findOne({ status: { $ne: 'inactive' } });
    return defaultHub || null;
  } catch (err) {
    console.warn('⚠️ resolveHubForUser notice:', err.message);
    return null;
  }
};

module.exports = {
  calculateDistanceKm,
  getNearestHubForLocation,
  resolveHubForUser,
};
