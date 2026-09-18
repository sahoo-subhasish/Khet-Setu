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
 * Resolves the nearest hub to the buyer for the single-hub order model.
 * All items from all farmers are collected at this single hub.
 *
 * @param {Array} processedItems - (unused in single-hub model, kept for API compatibility)
 * @param {Object} buyerAddress - Buyer address / location object
 * @returns {Promise<Object>} Routing result containing destinationHub
 */
async function resolveOptimalLastMileHub(processedItems = [], buyerAddress = {}) {
  // In the single-hub model, the destination hub is simply the nearest hub to the buyer.
  // No origin hub comparison needed — all items go to the buyer's nearest hub.
  const destinationHub = await assignNearestHub(buyerAddress?.location, buyerAddress);
  
  if (!destinationHub) {
    throw new Error('Could not resolve a destination hub for the buyer address.');
  }

  return {
    destinationHub,
    involvedHubIds: [destinationHub._id],
    totalHubsInvolved: 1,
    isMultiHubOrder: false,
    isNewBuyerHubCreated: false,
    minDistanceKm: 0,
    routingDetails: [{
      hubId: destinationHub._id,
      hubName: destinationHub.hubName,
      action: 'Single hub — all items collected here, QC, then last-mile to buyer'
    }]
  };
}

module.exports = {
  calculateHaversineDistanceKm,
  resolveOptimalLastMileHub
};
