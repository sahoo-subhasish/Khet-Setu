const DeliveryAgent = require('../models/roles/DeliveryAgent');
const User = require('../models/roles/User');
const Order = require('../models/marketplace/Order');
const Hub = require('../models/roles/Hub');
const { notifyTransporters } = require('./socketServer');

/**
 * Safely extracts GeoJSON coordinates [longitude, latitude] handling inverted [lat, lng] data
 */
function extractNormalizedCoords(doc) {
  if (!doc) return [85.8245, 20.2961];
  const c = doc?.currentLocation?.coordinates || doc?.address?.location?.coordinates || [85.8245, 20.2961];
  if (!Array.isArray(c) || c.length < 2) return [85.8245, 20.2961];
  let [n0, n1] = c.map(Number);
  if (isNaN(n0) || isNaN(n1)) return [85.8245, 20.2961];

  // If n0 is latitude (|n0| <= 90) and n1 is longitude (|n1| > 90), swap them to [lng, lat]
  if (Math.abs(n0) <= 90 && Math.abs(n1) > 90) {
    return [n1, n0];
  }
  return [n0, n1];
}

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
 * Helper to resolve candidate DeliveryAgent specifically for a given Hub ID
 * Prioritizes GPS proximity (closest driver first) and caps maximum assignment radius at 150 km.
 */
async function resolveDriverForHub(hubIdToSearch, cargoWeightKg = 0, excludeDriverIds = []) {
  try {
    let hubDoc = null;
    if (hubIdToSearch) {
      hubDoc = await Hub.findById(hubIdToSearch).catch(() => null);
    }
    const hubCoords = extractNormalizedCoords(hubDoc);
    const hubDistrict = hubDoc?.address?.district ? hubDoc.address.district.trim().toLowerCase() : null;
    const activeStatusQuery = { $nin: ['offline', 'suspended', 'on_trip'] };
    const MAX_RADIUS_KM = 150; // Maximum allowed distance from Mandi Hub to driver (prevents assigning drivers 700+ km away)

    const excludeSet = new Set((excludeDriverIds || []).map(id => id ? id.toString() : ''));

    const isExcluded = (driverDoc) => {
      if (!excludeSet || excludeSet.size === 0) return false;
      const dUserId = driverDoc.userId?._id ? driverDoc.userId._id.toString() : (driverDoc.userId ? driverDoc.userId.toString() : driverDoc._id.toString());
      const dAgentId = driverDoc._id ? driverDoc._id.toString() : '';
      return excludeSet.has(dUserId) || excludeSet.has(dAgentId);
    };

    const satisfiesPayloadCapacity = (driverDoc) => {
      if (!cargoWeightKg) return true;
      const capacityKg = Number(driverDoc?.vehicleDetails?.payloadCapacityKg) || 0;
      return capacityKg === 0 || capacityKg >= cargoWeightKg;
    };

    // Find all active drivers in MongoDB
    const activeAgents = await DeliveryAgent.find({ currentStatus: activeStatusQuery }).populate('userId');
    if (!activeAgents || activeAgents.length === 0) return null;

    // Filter out excluded drivers & calculate exact GPS distance for each candidate
    const candidatesWithDistance = activeAgents
      .filter(d => !isExcluded(d))
      .map(d => {
        const dCoords = extractNormalizedCoords(d);
        const distKm = calculateDistanceKm(dCoords, hubCoords);
        const dDistrict = d.address?.district ? d.address.district.trim().toLowerCase() : null;
        const isDistrictMatch = hubDistrict && dDistrict && dDistrict === hubDistrict;
        return { driver: d, distKm, isDistrictMatch, meetsCapacity: satisfiesPayloadCapacity(d) };
      })
      .filter(item => item.distKm <= MAX_RADIUS_KM); // Enforce strict 150km radius cap!

    if (candidatesWithDistance.length === 0) return null;

    // Sort candidate drivers: Primary = Meets Cargo Capacity, Secondary = Distance (ascending - closest driver first!), Tertiary = District Match
    candidatesWithDistance.sort((a, b) => {
      if (b.meetsCapacity !== a.meetsCapacity) return b.meetsCapacity ? 1 : -1;
      // If distances are within 20km of each other, prefer district match
      if (Math.abs(a.distKm - b.distKm) < 20 && a.isDistrictMatch !== b.isDistrictMatch) {
        return b.isDistrictMatch ? 1 : -1;
      }
      return a.distKm - b.distKm;
    });

    const bestMatch = candidatesWithDistance[0];
    if (!bestMatch) return null;

    const candidateDriver = bestMatch.driver;
    const uObj = (candidateDriver.userId && typeof candidateDriver.userId === 'object' && candidateDriver.userId._id) ? candidateDriver.userId : null;
    const selectedUser = uObj || {
      _id: (candidateDriver.userId && candidateDriver.userId._id) ? candidateDriver.userId._id : (candidateDriver.userId || candidateDriver._id),
      name: candidateDriver.fullName || candidateDriver.name || 'Transporter',
      fullName: candidateDriver.fullName || candidateDriver.name || 'Transporter',
      phone: candidateDriver.phone || '',
      vehicleNumber: candidateDriver.vehicleDetails?.vehicleNumber || 'Unregistered'
    };

    const driverName = (candidateDriver?.fullName || selectedUser?.fullName || selectedUser?.companyName || selectedUser?.name || 'Transporter').trim();
    const driverPhone = (candidateDriver?.phone || selectedUser?.phone || '').trim();
    const vehicleNumber = (candidateDriver?.vehicleDetails?.vehicleNumber || selectedUser?.vehicleNumber || 'Unregistered').trim();

    return { candidateDriver, selectedUser, driverName, driverPhone, vehicleNumber, distKm: bestMatch.distKm };
  } catch (err) {
    return null;
  }
}

async function autoAssignHybridTransporter(orderOrId, options = {}) {
  const { skipSave = false } = options;
  try {
    let order = typeof orderOrId === 'object' && orderOrId._id ? orderOrId : await Order.findById(orderOrId);
    if (!order) return null;

    const totalItemsCount = Array.isArray(order.items) ? order.items.length : 0;
    const pendingItemsCount = Array.isArray(order.items)
      ? order.items.filter(i => i.itemStatus === 'placed' || !i.itemStatus).length
      : 0;

    // Guard: Wait until ALL farmers of the hub cluster accept or decline before assigning a transporter
    if (totalItemsCount > 0 && pendingItemsCount > 0) {
      console.log(`⏳ [Hybrid Auto-Assign] Waiting for all farmers of Order ${order.orderId} to confirm/decline (${pendingItemsCount} of ${totalItemsCount} still pending). Skipping driver assignment until all farmers respond.`);
      return order;
    }

    // Resolve Hub details & Hub location
    let targetHubId = order.destinationHubId?._id || order.destinationHubId || order.items?.[0]?.originHubId;
    let targetHub = null;
    if (targetHubId) {
      targetHub = await Hub.findById(targetHubId).catch(() => null);
    }

    const hubCoords = targetHub?.address?.location?.coordinates || [85.8245, 20.2961];

    // Calculate total shipment cargo weight in Kg
    const totalShipmentWeightKg = Array.isArray(order.items)
      ? order.items.reduce((sum, it) => {
          const qty = Number(it.quantity) || 1;
          const u = (it.unit || 'quintal').toLowerCase();
          return sum + (qty * (u === 'kg' ? 1 : 100));
        }, 0)
      : 0;

    const buyerIdStr = order.buyerId ? order.buyerId.toString() : null;

    // ------------------------------------------------------------------
    // SELF-HEALING SWEEP:
    // Reset drivers marked 'on_trip' if they have 0 active incomplete orders in MongoDB
    // ------------------------------------------------------------------
    try {
      const activeOrders = await Order.find({
        orderStatus: { $nin: ['delivered', 'completed', 'cancelled'] }
      }).select('items logisticsLegs lastMileDeliveryAgent');

      const activeDriverIds = new Set();
      activeOrders.forEach(ord => {
        (ord.items || []).forEach(it => {
          if (it.assignedDriver?.agentId && !it.originHubDeliveryOtpVerified) {
            activeDriverIds.add(it.assignedDriver.agentId.toString());
          }
        });
        (ord.logisticsLegs || []).forEach(leg => {
          if (leg.driverId && leg.legStatus !== 'completed') {
            activeDriverIds.add(leg.driverId.toString());
          }
        });
        if (ord.lastMileDeliveryAgent?.agentId && !['delivered', 'completed'].includes(ord.orderStatus)) {
          activeDriverIds.add(ord.lastMileDeliveryAgent.agentId.toString());
        }
      });

      const staleOnTripAgents = await DeliveryAgent.find({ currentStatus: 'on_trip' });
      for (const agent of staleOnTripAgents) {
        const uId = agent.userId?._id ? agent.userId._id.toString() : (agent.userId ? agent.userId.toString() : agent._id.toString());
        const aId = agent._id ? agent._id.toString() : '';
        if (!activeDriverIds.has(uId) && !activeDriverIds.has(aId)) {
          console.log(`🧹 [Self-Healing] Driver ${agent.fullName || agent._id} had no active orders. Resetting status to 'available'.`);
          agent.currentStatus = 'available';
          await agent.save().catch(() => null);
        }
      }
    } catch (healErr) {
      console.warn('⚠️ Self-healing sweep notice:', healErr.message);
    }

    // ------------------------------------------------------------------
    // EXCLUSION LOGIC:
    // 1. Exclude ALL drivers currently marked 'on_trip'
    // 2. Exclude ALL drivers assigned to active uncompleted legs of OTHER orders
    // Different Order IDs MUST get different transporters.
    // ------------------------------------------------------------------
    const excludedFirstMileDriverIds = new Set();
    const excludedLastMileDriverIds = new Set();

    try {
      // Collect all drivers currently on active trips in MongoDB
      const onTripAgents = await DeliveryAgent.find({ currentStatus: 'on_trip' });
      onTripAgents.forEach(agent => {
        if (agent.userId) {
          const uId = agent.userId._id ? agent.userId._id.toString() : agent.userId.toString();
          excludedFirstMileDriverIds.add(uId);
          excludedLastMileDriverIds.add(uId);
        }
        if (agent._id) {
          const aId = agent._id.toString();
          excludedFirstMileDriverIds.add(aId);
          excludedLastMileDriverIds.add(aId);
        }
      });

      // Collect drivers assigned to active legs of other orders
      const activeOtherOrders = await Order.find({
        _id: { $ne: order._id },
        orderStatus: { $nin: ['delivered', 'completed', 'cancelled'] }
      }).select('_id buyerId items logisticsLegs destinationHubId lastMileDeliveryAgent');

      activeOtherOrders.forEach(ord => {
        (ord.items || []).forEach(it => {
          if (it.assignedDriver?.agentId && !it.originHubDeliveryOtpVerified) {
            const agId = it.assignedDriver.agentId.toString();
            excludedFirstMileDriverIds.add(agId);
            excludedLastMileDriverIds.add(agId);
          }
        });
        (ord.logisticsLegs || []).forEach(leg => {
          if (leg.legType === 'first_mile' && leg.driverId && leg.legStatus !== 'completed') {
            const dId = leg.driverId.toString();
            excludedFirstMileDriverIds.add(dId);
            excludedLastMileDriverIds.add(dId);
          }
        });
        if (ord.lastMileDeliveryAgent?.agentId) {
          const lmId = ord.lastMileDeliveryAgent.agentId.toString();
          excludedLastMileDriverIds.add(lmId);
          excludedFirstMileDriverIds.add(lmId);
        }
      });
    } catch (exErr) {
      console.warn('⚠️ Excluded drivers lookup notice:', exErr.message);
    }

    const isLastMileExcluded = (driverDoc) => {
      if (!excludedLastMileDriverIds || excludedLastMileDriverIds.size === 0) return false;
      const dUserId = driverDoc.userId?._id ? driverDoc.userId._id.toString() : (driverDoc.userId ? driverDoc.userId.toString() : driverDoc._id.toString());
      const dAgentId = driverDoc._id ? driverDoc._id.toString() : '';
      return excludedLastMileDriverIds.has(dUserId) || excludedLastMileDriverIds.has(dAgentId);
    };

    let candidateDriver = null;
    let selectedUser = null;

    // Helper to assign candidate driver and user profile robustly
    const assignCandidate = (agentDoc) => {
      if (!agentDoc) return false;
      candidateDriver = agentDoc;
      const uObj = (agentDoc.userId && typeof agentDoc.userId === 'object' && agentDoc.userId._id) ? agentDoc.userId : null;
      if (uObj) {
        selectedUser = uObj;
      } else {
        const uId = (agentDoc.userId && agentDoc.userId._id)
          ? agentDoc.userId._id
          : (agentDoc.userId || agentDoc._id);
        selectedUser = {
          _id: uId,
          name: agentDoc.fullName || 'Transporter',
          fullName: agentDoc.fullName || 'Transporter',
          phone: agentDoc.phone || '',
          vehicleNumber: agentDoc.vehicleDetails?.vehicleNumber || 'Unregistered'
        };
      }
      return true;
    };

    // Helper to check if driver's vehicle capacity meets total cargo weight requirement
    const satisfiesPayloadCapacity = (driverDoc) => {
      if (!totalShipmentWeightKg) return true;
      const capacityKg = Number(driverDoc?.vehicleDetails?.payloadCapacityKg) || 0;
      return capacityKg === 0 || capacityKg >= totalShipmentWeightKg;
    };

    const activeStatusQuery = { $nin: ['offline', 'suspended', 'on_trip'] };

    // Priority 0: Re-assign Previous Leg Driver (ONLY if previous leg was NOT already completed and driver is NOT on another active trip)
    const previousDriverIds = new Set();
    if (Array.isArray(order.items)) {
      order.items.forEach(it => {
        if (it.assignedDriver?.agentId && !it.originHubDeliveryOtpVerified) {
          previousDriverIds.add(it.assignedDriver.agentId.toString());
        }
      });
    }
    if (Array.isArray(order.logisticsLegs)) {
      order.logisticsLegs.forEach(leg => {
        if (leg.driverId) previousDriverIds.add(leg.driverId.toString());
      });
    }

    if (previousDriverIds.size > 0) {
      const prevDriverArray = Array.from(previousDriverIds);
      const prevAgents = await DeliveryAgent.find({
        userId: { $in: prevDriverArray },
        currentStatus: activeStatusQuery,
      }).populate('userId');

      if (prevAgents.length > 0) {
        const matchingPrevAgent = prevAgents.find(d => satisfiesPayloadCapacity(d) && !isLastMileExcluded(d));
        if (matchingPrevAgent) {
          assignCandidate(matchingPrevAgent);
        }
      }
    }

    // Priority 1: Match online available drivers associated with this Mandi Hub (strictly non-excluded)
    if (!candidateDriver) {
      const hubDistrict = targetHub?.address?.district ? targetHub.address.district.trim().toLowerCase() : null;
      const hubAgents = await DeliveryAgent.find({
        currentStatus: activeStatusQuery,
        ...(hubDistrict ? { 'address.district': new RegExp(`^${hubDistrict}$`, 'i') } : {})
      }).populate('userId');

      if (hubAgents.length > 0) {
        hubAgents.sort((a, b) => {
          const aHubMatch = hubDistrict && a.address?.district?.toLowerCase() === hubDistrict ? 1 : 0;
          const bHubMatch = hubDistrict && b.address?.district?.toLowerCase() === hubDistrict ? 1 : 0;
          if (bHubMatch !== aHubMatch) return bHubMatch - aHubMatch;

          const coordsA = a.currentLocation?.coordinates || a.address?.location?.coordinates || [85.8245, 20.2961];
          const coordsB = b.currentLocation?.coordinates || b.address?.location?.coordinates || [85.8245, 20.2961];
          return calculateDistanceKm(coordsA, hubCoords) - calculateDistanceKm(coordsB, hubCoords);
        });

        const eligibleHubAgent = hubAgents.find(d => satisfiesPayloadCapacity(d) && !isLastMileExcluded(d))
                              || hubAgents.find(d => !isLastMileExcluded(d));
        if (eligibleHubAgent) {
          assignCandidate(eligibleHubAgent);
        }
      }
    }

    // Priority 2: Proximity Search (Closest online driver by GPS coordinates, strictly non-excluded)
    if (!candidateDriver) {
      const activeAgents = await DeliveryAgent.find({
        currentStatus: activeStatusQuery,
      }).populate('userId');

      if (activeAgents.length > 0) {
        const eligibleAgents = activeAgents.filter(d => satisfiesPayloadCapacity(d) && !isLastMileExcluded(d));
        const poolToUse = eligibleAgents.length > 0 ? eligibleAgents : activeAgents.filter(d => !isLastMileExcluded(d));

        if (poolToUse.length > 0) {
          poolToUse.sort((a, b) => {
            const coordsA = a.currentLocation?.coordinates || a.address?.location?.coordinates || [85.8245, 20.2961];
            const coordsB = b.currentLocation?.coordinates || b.address?.location?.coordinates || [85.8245, 20.2961];
            return calculateDistanceKm(coordsA, hubCoords) - calculateDistanceKm(coordsB, hubCoords);
          });

          assignCandidate(poolToUse[0]);
        }
      }
    }

    // Priority 3: Any registered DeliveryAgent doc in MongoDB (strictly non-excluded)
    if (!candidateDriver) {
      const activeAgents = await DeliveryAgent.find({ currentStatus: activeStatusQuery }).populate('userId').catch(() => null);
      if (activeAgents && activeAgents.length > 0) {
        const anyAgent = activeAgents.find(d => !isLastMileExcluded(d));
        if (anyAgent) {
          assignCandidate(anyAgent);
        }
      }
    }

    // No available unassigned driver found in MongoDB: Return order with searching status (NO FAKE DRIVER ASSIGNMENT)
    if (!candidateDriver && !selectedUser) {
      console.log(`⚠️ [Hybrid Auto-Assign] No available unassigned driver in MongoDB for Order ${order.orderId}. Setting driverSearchStatus = 'no_driver_available'`);
      order.lastMileDeliveryAgent = null;
      order.driverSearchStatus = 'no_driver_available';
      order.driverSearchingUntil = new Date(Date.now() + 5 * 60 * 1000); // 5 min searching window
      order.markModified('driverSearchStatus');
      order.markModified('driverSearchingUntil');
      order.markModified('lastMileDeliveryAgent');
      if (!skipSave) await order.save();
      return order;
    }

    const driverName = (candidateDriver?.fullName || selectedUser?.fullName || selectedUser?.companyName || selectedUser?.name || 'Assigned Transporter').trim();
    const driverPhone = (candidateDriver?.phone || selectedUser?.phone || '9999999992').trim();
    const vehicleNumber = (candidateDriver?.vehicleDetails?.vehicleNumber || selectedUser?.vehicleNumber || 'OD 02 AB 1234').trim();

    const prevAgentId = order.lastMileDeliveryAgent?.agentId ? order.lastMileDeliveryAgent.agentId.toString() : null;
    const newAgentId = (selectedUser?._id || candidateDriver?.userId || candidateDriver?._id)?.toString();
    const isDriverReassigned = prevAgentId && newAgentId && prevAgentId !== newAgentId;

    if (isDriverReassigned) {
      // Regenerate pickup OTPs if still in pickup stage
      if (!order.driverPickupOtpVerified) {
        order.farmPickupOtp = Math.floor(1000 + Math.random() * 9000).toString();
        order.markModified('farmPickupOtp');
      }
      // Regenerate last mile pickup OTP if in last mile stage and not already set
      if (['ready_for_last_mile', 'out_for_delivery'].includes(order.orderStatus)) {
        if (!order.lastMilePickupOtp) {
          order.lastMilePickupOtp = Math.floor(100000 + Math.random() * 900000).toString();
          order.markModified('lastMilePickupOtp');
        }
      }
    }

    // Cargo Overcapacity Check: Calculate if single vehicle capacity is exceeded
    const assignedCapacityKg = Number(candidateDriver?.vehicleDetails?.payloadCapacityKg) || 1500;
    if (totalShipmentWeightKg > 0 && totalShipmentWeightKg > assignedCapacityKg) {
      const extraTrucksNeeded = Math.ceil(totalShipmentWeightKg / assignedCapacityKg) - 1;
      order.overcapacityNotice = {
        isOvercapacity: true,
        requiredCapacityKg: totalShipmentWeightKg,
        assignedCapacityKg: assignedCapacityKg,
        extraTrucksNeeded: Math.max(1, extraTrucksNeeded),
        flaggedAt: new Date()
      };
      order.markModified('overcapacityNotice');

      // Socket notification to Hub Managers
      notifyTransporters('CARGO_OVERCAPACITY_ALERT', {
        orderId: order.orderId,
        orderDbId: order._id,
        requiredCapacityKg: totalShipmentWeightKg,
        assignedCapacityKg: assignedCapacityKg,
        extraTrucksNeeded: Math.max(1, extraTrucksNeeded),
        message: `⚠️ Heavy Cargo Alert: Order ${order.orderId} (${totalShipmentWeightKg} Kg) exceeds single truck capacity (${assignedCapacityKg} Kg). ${Math.max(1, extraTrucksNeeded)} extra vehicle(s) recommended.`
      });
    }

    // Assign lastMileDeliveryAgent ONLY when ALL active items across all hubs have completed Destination Hub QC
    const activeItems = (order.items || []).filter(i => i && i.itemStatus !== 'declined_by_seller');
    const destIdStr = order.destinationHubId?._id ? order.destinationHubId._id.toString() : (order.destinationHubId ? order.destinationHubId.toString() : null);

    const isItemDestQcDone = (i) => {
      if (['dest_qc_approved', 'ready_for_last_mile', 'out_for_delivery', 'delivered_to_buyer', 'delivered'].includes(i.itemStatus)) return true;
      return false;
    };

    const isAllItemsQcApproved = activeItems.length > 0 && activeItems.every(isItemDestQcDone);

    if (isAllItemsQcApproved) {
      if (order.orderStatus !== 'out_for_delivery' && order.orderStatus !== 'delivered') {
        order.orderStatus = 'ready_for_last_mile';
      }

      if (candidateDriver || selectedUser) {
        order.lastMileDeliveryAgent = {
          agentId: selectedUser?._id || candidateDriver?.userId || candidateDriver?._id,
          agentName: driverName,
          agentPhone: driverPhone,
          vehicleNumber: vehicleNumber,
          assignedAt: new Date(),
        };
      }
    } else {
      order.lastMileDeliveryAgent = null;
      if (['ready_for_last_mile', 'out_for_delivery'].includes(order.orderStatus)) {
        const { deriveMasterOrderStatus } = require('./orderStatusDeriver');
        order.orderStatus = deriveMasterOrderStatus(order.items);
      }
    }

    if (Array.isArray(order.items)) {
      // Group items by origin hub ID to assign per-hub pickup drivers
      const hubItemGroups = new Map();
      const defaultHubIdStr = (order.destinationHubId?._id || order.destinationHubId || targetHubId || 'DEFAULT_HUB').toString();

      order.items.forEach(it => {
        let hubIdStr = it.originHubId?._id
          ? it.originHubId._id.toString()
          : (it.originHubId
            ? (typeof it.originHubId === 'object' ? it.originHubId.toString() : it.originHubId)
            : defaultHubIdStr);

        if (!hubIdStr || hubIdStr === '[object Object]') {
          hubIdStr = defaultHubIdStr;
        }

        if (!hubItemGroups.has(hubIdStr)) hubItemGroups.set(hubIdStr, []);
        hubItemGroups.get(hubIdStr).push(it);
      });

      for (const [hubIdStr, itemsInHub] of hubItemGroups.entries()) {
        const filterHubId = options.targetHubId ? options.targetHubId.toString() : null;
        if (filterHubId && hubIdStr !== filterHubId) continue;

        // Check if ALL items in this origin hub group have completed farmer response (accepted or declined)
        const pendingInHub = itemsInHub.filter(i => i.itemStatus === 'placed' || !i.itemStatus);
        const acceptedInHub = itemsInHub.filter(i => i.itemStatus !== 'declined_by_seller' && i.itemStatus !== 'placed' && i.itemStatus);

        // STRICT GUARANTEE: Wait until 100% of farmers in this origin hub group respond (pendingInHub.length === 0)
        if (pendingInHub.length === 0 && acceptedInHub.length > 0) {
          // Check if ANY item in this origin hub group already has an assigned driver
          const existingDriverItem = itemsInHub.find(i => i.assignedDriver && i.assignedDriver.agentName && i.assignedDriver.agentId);

          let hubDriver = candidateDriver;
          let hubUser = selectedUser;
          let hubDriverName = driverName;
          let hubDriverPhone = driverPhone;
          let hubVehicleNumber = vehicleNumber;

          if (existingDriverItem) {
            // Reuse existing assigned 1st-mile driver across ALL items in this origin hub group
            const ed = existingDriverItem.assignedDriver;
            itemsInHub.forEach(it => {
              if (it.itemStatus !== 'declined_by_seller') {
                it.assignedDriver = {
                  agentId: ed.agentId,
                  agentName: ed.agentName,
                  agentPhone: ed.agentPhone,
                  vehicleNumber: ed.vehicleNumber,
                  assignedAt: ed.assignedAt || new Date()
                };
                if (!it.pickupOtp) {
                  it.pickupOtp = (Math.floor(1000 + Math.random() * 9000)).toString();
                }
              }
              if (isAllItemsQcApproved && ['dest_qc_approved', 'ready_for_last_mile'].includes(it.itemStatus)) {
                it.itemStatus = 'ready_for_last_mile';
              }
            });
          } else {
            // Resolve 1st-mile driver once for all items in this origin hub group
            if (hubIdStr && hubIdStr !== 'DEFAULT_HUB') {
              const hubCargoWeightKg = itemsInHub.reduce((sum, it) => {
                const qty = Number(it.quantity) || 1;
                const u = (it.unit || 'quintal').toLowerCase();
                return sum + (qty * (u === 'kg' ? 1 : 100));
              }, 0);

              const res = await resolveDriverForHub(hubIdStr, hubCargoWeightKg, Array.from(excludedFirstMileDriverIds));
              if (res && (res.candidateDriver || res.selectedUser)) {
                hubDriver = res.candidateDriver;
                hubUser = res.selectedUser;
                hubDriverName = res.driverName;
                hubDriverPhone = res.driverPhone;
                hubVehicleNumber = res.vehicleNumber;
              }
            }

            const sharedDriverObj = {
              agentId: hubUser?._id || hubDriver?.userId || hubDriver?._id,
              agentName: hubDriverName,
              agentPhone: hubDriverPhone,
              vehicleNumber: hubVehicleNumber,
              assignedAt: new Date(),
            };

            if (sharedDriverObj.agentId) {
              const dStr = sharedDriverObj.agentId.toString();
              excludedFirstMileDriverIds.add(dStr);
              excludedLastMileDriverIds.add(dStr);
            }

            const sellerOtpMap = new Map();
            itemsInHub.forEach(it => {
              if (it.itemStatus !== 'declined_by_seller') {
                it.assignedDriver = { ...sharedDriverObj };
                const sKey = (it.sellerId ? it.sellerId.toString() : null) || it.sellerName || 'default_seller';
                if (!sellerOtpMap.has(sKey)) {
                  sellerOtpMap.set(sKey, it.pickupOtp || (Math.floor(1000 + Math.random() * 9000)).toString());
                }
                it.pickupOtp = sellerOtpMap.get(sKey);
              }
              if (isAllItemsQcApproved && ['dest_qc_approved', 'ready_for_last_mile'].includes(it.itemStatus)) {
                it.itemStatus = 'ready_for_last_mile';
              }
            });

            if (!Array.isArray(order.logisticsLegs)) {
              order.logisticsLegs = [];
            }
            const hasFirstMile = order.logisticsLegs.some(l => l.legType === 'first_mile');
            if (!hasFirstMile && (sharedDriverObj.agentId || sharedDriverObj.agentName)) {
              order.logisticsLegs.push({
                legType: 'first_mile',
                driverId: sharedDriverObj.agentId,
                driverName: sharedDriverObj.agentName,
                driverPhone: sharedDriverObj.agentPhone,
                vehicleNumber: sharedDriverObj.vehicleNumber,
                legStatus: 'assigned',
                dispatchedAt: new Date(),
                payoutAmount: 850,
              });
              order.markModified('logisticsLegs');
            }
          }
        }
      }
      order.markModified('items');
    }

    // Progression Rule: Once 1st mile transporter is assigned, advance orderStatus from order_confirmed to driver_en_route_to_farm
    const hasFirstMileAssigned = Array.isArray(order.logisticsLegs) && order.logisticsLegs.some(l => l.legType === 'first_mile' && (l.driverId || l.driverName));
    if (hasFirstMileAssigned && ['order_confirmed', 'seller_accepted', 'placed', 'awaiting_driver_assignment'].includes(order.orderStatus)) {
      order.orderStatus = 'driver_en_route_to_farm';
    } else if (!order.orderStatus || order.orderStatus === 'placed') {
      order.orderStatus = 'order_confirmed';
    }

    order.markModified('lastMileDeliveryAgent');
    order.markModified('orderStatus');
    if (!skipSave) {
      await order.save();
    }

    // Create persistent Notification record in MongoDB for driver reconnect sync
    try {
      const Notification = require('../models/common/Notification');
      await Notification.create({
        recipientId: selectedUser._id,
        title: '⚡ New Delivery Shipment Assigned',
        message: `You have been assigned to order ${order.orderId}. Pickup OTP & vehicle details are live on your dashboard.`,
        type: 'shipment_assigned',
        orderId: order._id,
        orderCode: order.orderId,
        read: false
      });
    } catch (notifStoreErr) {
      console.warn('⚠️ Persistent notification store notice:', notifStoreErr.message);
    }

    // Update driver currentStatus to on_trip in DeliveryAgent collection
    try {
      if (candidateDriver) {
        candidateDriver.currentStatus = 'on_trip';
        await candidateDriver.save().catch(() => null);
      }
      if (selectedUser && selectedUser._id) {
        await DeliveryAgent.updateMany(
          { $or: [{ userId: selectedUser._id }, { _id: selectedUser._id }] },
          { $set: { currentStatus: 'on_trip' } }
        ).catch(() => null);
      }
      if (Array.isArray(order.items)) {
        for (const it of order.items) {
          if (it.assignedDriver?.agentId) {
            await DeliveryAgent.updateMany(
              { $or: [{ userId: it.assignedDriver.agentId }, { _id: it.assignedDriver.agentId }] },
              { $set: { currentStatus: 'on_trip' } }
            ).catch(() => null);
          }
        }
      }
    } catch (statusErr) {
      console.warn('⚠️ Driver status update to on_trip failed:', statusErr.message);
    }

    // Emit real-time Socket notification to assigned driver
    notifyTransporters('SHIPMENT_ASSIGNED_TO_DRIVER', {
      orderId: order.orderId,
      orderDbId: order._id,
      assignedDriverId: selectedUser._id.toString(),
      driverName: driverName,
      message: `⚡ New Last-Mile Delivery Shipment Assigned to You by Hub Dispatch!`,
      timestamp: new Date(),
    });

    console.log(`✅ [Hybrid Auto-Assign] Assigned Order ${order.orderId} to Driver ${driverName} (${selectedUser._id})`);
    return order;
  } catch (err) {
    console.error('❌ Hybrid Auto-Assign Error:', err.message);
    return orderOrId;
  }
}

module.exports = {
  autoAssignHybridTransporter,
  calculateDistanceKm,
};
