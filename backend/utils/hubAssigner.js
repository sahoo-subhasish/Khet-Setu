const Hub = require('../models/roles/Hub');

/**
 * Assigns the nearest active REAL Hub within 500km to a given location/address.
 * If no real Hub is within 500km, it auto-creates and returns a Demo Hub for that location/district.
 * 
 * @param {Object} location - GeoJSON location object { type: 'Point', coordinates: [lng, lat] }
 * @param {Object} address - Address object { state, district, city, pincode }
 * @returns {Promise<Object>} Mongoose Hub document
 */
const assignNearestHub = async (location, address = {}) => {
  const maxDistanceMeters = 500000; // 500 km radius limit

  // 1. Try finding nearest REAL active Hub within 500km via 2dsphere spatial index
  if (location && Array.isArray(location.coordinates) && location.coordinates.length === 2) {
    const lng = Number(location.coordinates[0]);
    const lat = Number(location.coordinates[1]);

    if (!isNaN(lng) && !isNaN(lat)) {
      try {
        const realHub = await Hub.findOne({
          status: 'active',
          isDemoHub: { $ne: true },
          'address.location': {
            $nearSphere: {
              $geometry: {
                type: 'Point',
                coordinates: [lng, lat],
              },
              $maxDistance: maxDistanceMeters,
            },
          },
        });

        if (realHub) {
          return realHub;
        }
      } catch (geoErr) {
        console.warn('⚠️ Spatial proximity query warning:', geoErr.message);
      }
    }
  }

  // 2. Fallback: Search for matching real Hub by district or state if coordinates missing/out of range
  if (address && (address.district || address.state)) {
    try {
      const matchingRealHub = await Hub.findOne({
        status: 'active',
        isDemoHub: { $ne: true },
        $or: [
          ...(address.district ? [{ 'address.district': new RegExp(address.district, 'i') }] : []),
          ...(address.state ? [{ 'address.state': new RegExp(address.state, 'i') }] : [])
        ]
      });

      if (matchingRealHub) {
        return matchingRealHub;
      }
    } catch (e) {}
  }

  // 3. No real Hub within 500km found -> Check if a Demo Hub already exists for this district
  const districtName = (address && address.district) ? address.district.trim() : 'Regional';
  const stateName = (address && address.state) ? address.state.trim() : 'Central';

  try {
    let demoHub = await Hub.findOne({
      isDemoHub: true,
      $or: [
        { 'address.district': new RegExp(districtName, 'i') },
        { hubCode: new RegExp(`HUB-DEMO-${districtName}`, 'i') }
      ]
    });

    if (demoHub) {
      return demoHub;
    }

    // 4. Auto-create a Demo Hub for this district if none exists
    const suffix = Math.floor(1000 + Math.random() * 9000);
    const demoHubCode = `HUB-DEMO-${districtName.toUpperCase().replace(/\s+/g, '')}-${suffix}`;
    const demoHubName = `[Demo] ${districtName} Mandi Central Hub`;

    demoHub = new Hub({
      hubName: demoHubName,
      hubCode: demoHubCode,
      isDemoHub: true,
      address: {
        addressLine: address.addressLine || `${districtName} Mandi Yard Gate 1`,
        district: districtName,
        state: stateName,
        pincode: address.pincode || '751001',
        location: (location && Array.isArray(location.coordinates) && location.coordinates.length === 2)
          ? location
          : { type: 'Point', coordinates: [85.8246, 20.2961] } // Default fallback coordinates
      },
      contactPhone: '+91 98765 00000',
      status: 'active',
      facilitiesAvailable: ['cold_storage', 'quality_grading', 'weighbridge', 'moisture_testing', 'dry_warehouse']
    });

    await demoHub.save();
    return demoHub;
  } catch (createErr) {
    console.error('❌ Failed to auto-create Demo Hub:', createErr.message);
    // Fallback to any active hub in DB
    return await Hub.findOne();
  }
};

module.exports = { assignNearestHub };
