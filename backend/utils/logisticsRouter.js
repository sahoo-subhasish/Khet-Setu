const Hub = require('../models/roles/Hub');
const { assignNearestHub } = require('./hubAssigner');

const DISTRICT_COORDS = {
  khordha: { lat: 20.1825, lng: 85.6171 },
  bhubaneswar: { lat: 20.2961, lng: 85.8246 },
  dhenkanal: { lat: 20.6593, lng: 85.5978 },
  cuttack: { lat: 20.4625, lng: 85.8828 },
  deogarh: { lat: 21.5333, lng: 84.7333 },
  koraput: { lat: 18.8135, lng: 82.7123 },
  damanjodi: { lat: 18.7758, lng: 82.9056 },
  puri: { lat: 19.8135, lng: 85.8312 },
  kolar: { lat: 13.1367, lng: 78.1292 },
  nashik: { lat: 19.9975, lng: 73.7898 },
  pune: { lat: 18.5204, lng: 73.8567 },
  chittoor: { lat: 13.2172, lng: 79.1003 },
  sehore: { lat: 23.2031, lng: 77.0844 },
  agra: { lat: 27.1767, lng: 78.0081 },
};

/**
 * Calculates Haversine distance in kilometers between two lat/lng coordinates.
 */
function calculateHaversineDistanceKm(lat1, lon1, lat2, lon2) {
  const R = 6371; // Earth radius in km
  const dLat = ((lat2 - lat1) * Math.PI) / 180;
  const dLon = ((lon2 - lon1) * Math.PI) / 180;
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos((lat1 * Math.PI) / 180) *
      Math.cos((lat2 * Math.PI) / 180) *
      Math.sin(dLon / 2) *
      Math.sin(dLon / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return R * c;
}

/**
 * Resolves the optimal Last-Mile Delivery Hub for multi-farmer procurement orders.
 *
 * Algorithm Rules:
 * 1. Collect all unique origin hubs from order items.
 * 2. Compute Haversine distance from each origin hub to the buyer delivery address.
 * 3. Pick the closest origin hub (H_closest).
 * 4. If d_min <= 500 km -> H_closest becomes the Last-Mile Delivery Hub (no 3rd buyer hub needed).
 * 5. If d_min > 500 km  -> Assign a dedicated buyer-side hub via assignNearestHub.
 *
 * @param {Array} processedItems - Processed items array with assignedHub / originHubId documents
 * @param {Object} buyerAddress - Buyer address / location object
 * @returns {Promise<Object>} Routing result containing destinationHub, involvedHubIds, totalHubsInvolved, routingDetails
 */
async function resolveOptimalLastMileHub(processedItems = [], buyerAddress = {}) {
  const originHubMap = new Map();

  for (const item of processedItems) {
    const hubObj = item.assignedHubDoc || item.assignedHub || item.originHubId;
    if (hubObj && hubObj._id) {
      originHubMap.set(hubObj._id.toString(), hubObj);
    } else if (typeof hubObj === 'string' && /^[0-9a-fA-F]{24}$/.test(hubObj)) {
      try {
        const hDoc = await Hub.findById(hubObj);
        if (hDoc) originHubMap.set(hDoc._id.toString(), hDoc);
      } catch (e) {}
    }
  }

  const uniqueOriginHubs = Array.from(originHubMap.values());
  const involvedHubIds = Array.from(originHubMap.keys());
  const isMultiHubOrder = involvedHubIds.length > 1;

  if (uniqueOriginHubs.length === 0) {
    const fallbackHub = await assignNearestHub(buyerAddress?.location, buyerAddress);
    return {
      destinationHub: fallbackHub,
      involvedHubIds: [fallbackHub._id],
      totalHubsInvolved: 1,
      isMultiHubOrder: false,
      isNewBuyerHubCreated: true,
      minDistanceKm: 0,
      routingDetails: []
    };
  }

  // Determine buyer coordinates
  let buyerCoords = null;
  if (buyerAddress?.location?.coordinates?.length === 2) {
    buyerCoords = {
      lng: Number(buyerAddress.location.coordinates[0]),
      lat: Number(buyerAddress.location.coordinates[1])
    };
  } else if (buyerAddress?.district || buyerAddress?.addressLine) {
    const text = `${buyerAddress.district || ''} ${buyerAddress.addressLine || ''}`.toLowerCase();
    for (const [key, coords] of Object.entries(DISTRICT_COORDS)) {
      if (text.includes(key)) {
        buyerCoords = coords;
        break;
      }
    }
  }
  if (!buyerCoords) {
    buyerCoords = { lat: 20.2961, lng: 85.8246 }; // Default to Khordha/Bhubaneswar area
  }

  let minDistanceKm = Infinity;
  let closestOriginHub = uniqueOriginHubs[0];

  const hubDistances = uniqueOriginHubs.map((hub) => {
    let hubCoords = null;
    if (hub.address?.location?.coordinates?.length === 2) {
      hubCoords = {
        lng: Number(hub.address.location.coordinates[0]),
        lat: Number(hub.address.location.coordinates[1])
      };
    } else if (hub.address?.district || hub.hubName) {
      const text = `${hub.address?.district || ''} ${hub.hubName || ''}`.toLowerCase();
      for (const [key, coords] of Object.entries(DISTRICT_COORDS)) {
        if (text.includes(key)) {
          hubCoords = coords;
          break;
        }
      }
    }
    if (!hubCoords) hubCoords = { lat: 20.6593, lng: 85.5978 };

    const distanceKm = calculateHaversineDistanceKm(buyerCoords.lat, buyerCoords.lng, hubCoords.lat, hubCoords.lng);
    if (distanceKm < minDistanceKm) {
      minDistanceKm = distanceKm;
      closestOriginHub = hub;
    }

    return {
      hub,
      distanceKm: Math.round(distanceKm)
    };
  });

  let destinationHub = closestOriginHub;
  let isNewBuyerHubCreated = false;

  if (minDistanceKm > 500) {
    destinationHub = await assignNearestHub(buyerAddress?.location, buyerAddress);
    isNewBuyerHubCreated = true;
    if (!involvedHubIds.includes(destinationHub._id.toString())) {
      involvedHubIds.push(destinationHub._id.toString());
    }
  }

  const routingDetails = hubDistances.map(({ hub, distanceKm }) => ({
    originHubId: hub._id,
    originHubName: hub.hubName,
    distanceToBuyerKm: distanceKm,
    isLastMileHub: hub._id.toString() === destinationHub._id.toString(),
    action: hub._id.toString() === destinationHub._id.toString()
      ? 'Consolidate & Final Open-Box Delivery to Buyer'
      : `Transit Produce Directly to ${destinationHub.hubName}`
  }));

  return {
    destinationHub,
    involvedHubIds,
    totalHubsInvolved: involvedHubIds.length,
    isMultiHubOrder: involvedHubIds.length > 1,
    isNewBuyerHubCreated,
    minDistanceKm: Math.round(minDistanceKm),
    routingDetails
  };
}

module.exports = {
  calculateHaversineDistanceKm,
  resolveOptimalLastMileHub
};
