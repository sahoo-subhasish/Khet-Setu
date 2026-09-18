const Hub = require('../models/roles/Hub');
const { assignNearestHub } = require('./hubAssigner');

const DISTRICT_COORDS = {
  ghatikia: { lat: 20.2780, lng: 85.7890 },
  khandagiri: { lat: 20.2780, lng: 85.7890 },
  '751003': { lat: 20.2780, lng: 85.7890 },
  '751001': { lat: 20.2961, lng: 85.8246 },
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
  mumbai: { lat: 19.0760, lng: 72.8777 },
  delhi: { lat: 28.6139, lng: 77.2090 },
  bengaluru: { lat: 12.9716, lng: 77.5946 },
  hyderabad: { lat: 17.3850, lng: 78.4867 },
  kolkata: { lat: 22.5726, lng: 88.3639 },
  ahmedabad: { lat: 23.0225, lng: 72.5714 },
  chennai: { lat: 13.0827, lng: 80.2707 },
  jaipur: { lat: 26.9124, lng: 75.7873 },
  lucknow: { lat: 26.8467, lng: 80.9462 },
  patna: { lat: 25.5941, lng: 85.1376 },
  indore: { lat: 22.7196, lng: 75.8577 },
  sambalpur: { lat: 21.4669, lng: 83.9812 },
  berhampur: { lat: 19.3150, lng: 84.7941 },
  balasore: { lat: 21.4934, lng: 86.9135 },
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
 * 4. If d_min <= 500 km -> H_closest becomes the Last-Mile Delivery Hub (closest assigned hub).
 * 5. If d_min > 500 km  -> No assigned origin hub is under 500 km -> Assign a new dedicated buyer-side hub via assignNearestHub.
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
  if (buyerAddress?.location?.coordinates?.length === 2 && (Number(buyerAddress.location.coordinates[0]) !== 0 || Number(buyerAddress.location.coordinates[1]) !== 0)) {
    buyerCoords = {
      lng: Number(buyerAddress.location.coordinates[0]),
      lat: Number(buyerAddress.location.coordinates[1])
    };
  } else if (buyerAddress?.district || buyerAddress?.addressLine || buyerAddress?.state) {
    const text = `${buyerAddress.district || ''} ${buyerAddress.city || ''} ${buyerAddress.state || ''} ${buyerAddress.addressLine || ''}`.toLowerCase();
    for (const [key, coords] of Object.entries(DISTRICT_COORDS)) {
      if (text.includes(key)) {
        buyerCoords = coords;
        break;
      }
    }
  }
  if (!buyerCoords) {
    buyerCoords = { lat: 20.2961, lng: 85.8246 }; // Default fallback coordinates
  }

  let minDistanceKm = Infinity;
  let closestOriginHub = uniqueOriginHubs[0];

  const hubDistances = uniqueOriginHubs.map((hub) => {
    let hubCoords = null;
    if (hub.address?.location?.coordinates?.length === 2 && (Number(hub.address.location.coordinates[0]) !== 0 || Number(hub.address.location.coordinates[1]) !== 0)) {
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
    console.log(`📍 [Destination Hub Router] Closest assigned origin hub (${closestOriginHub.hubName}) is ${Math.round(minDistanceKm)} km from buyer (exceeds 500 km limit). Assigning new buyer-side Destination Hub.`);
    destinationHub = await assignNearestHub(buyerAddress?.location, buyerAddress);
    isNewBuyerHubCreated = true;
    if (!involvedHubIds.includes(destinationHub._id.toString())) {
      involvedHubIds.push(destinationHub._id.toString());
    }
  } else {
    console.log(`📍 [Destination Hub Router] Closest assigned origin hub (${closestOriginHub.hubName}) is ${Math.round(minDistanceKm)} km from buyer (under 500 km limit). Selected as Destination Hub.`);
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
