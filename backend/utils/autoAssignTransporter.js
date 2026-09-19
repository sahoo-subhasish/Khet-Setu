const DeliveryAgent = require('../models/roles/DeliveryAgent');
const User = require('../models/roles/User');
const Order = require('../models/marketplace/Order');
const Hub = require('../models/roles/Hub');
const { notifyTransporters } = require('./socketServer');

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
 * Hybrid Automatic Transporter Assignment Algorithm
 * Priority 1: Available drivers registered at the Mandi Hub
 * Priority 2: Closest online available driver by GPS proximity
 * Priority 3: System fallback transporter partner
 * 
 * @param {Object|String} orderOrId - Order Mongoose document or Order ID string
 * @returns {Promise<Object>} Updated Order document
 */
/**
 * Helper to resolve candidate DeliveryAgent specifically for a given Hub ID
 */
async function resolveDriverForHub(hubIdToSearch, cargoWeightKg = 0, excludeDriverIds = []) {
  try {
    let hubDoc = null;
    if (hubIdToSearch) {
      hubDoc = await Hub.findById(hubIdToSearch).catch(() => null);
    }
    const hubCoords = hubDoc?.address?.location?.coordinates || [85.8245, 20.2961];
    const hubDistrict = hubDoc?.address?.district ? hubDoc.address.district.trim().toLowerCase() : null;
    const activeStatusQuery = { $nin: ['offline', 'suspended', 'on_trip'] };

    const excludeSet = new Set((excludeDriverIds || []).map(id => id ? id.toString() : ''));

    const isExcluded = (driverDoc) => {
      if (!excludeSet || excludeSet.size === 0) return false;
      const dUserId = driverDoc.userId?._id ? driverDoc.userId._id.toString() : (driverDoc.userId ? driverDoc.userId.toString() : driverDoc._id.toString());
      return excludeSet.has(dUserId);
    };

    const satisfiesPayloadCapacity = (driverDoc) => {
      if (!cargoWeightKg) return true;
      const capacityKg = Number(driverDoc?.vehicleDetails?.payloadCapacityKg) || 0;
      return capacityKg === 0 || capacityKg >= cargoWeightKg;
    };

    let candidateDriver = null;
    let selectedUser = null;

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
      candidateDriver = hubAgents.find(d => satisfiesPayloadCapacity(d) && !isExcluded(d))
                     || hubAgents.find(d => !isExcluded(d))
                     || hubAgents.find(satisfiesPayloadCapacity)
                     || hubAgents[0];
    }

    if (!candidateDriver) {
      const activeAgents = await DeliveryAgent.find({ currentStatus: activeStatusQuery }).populate('userId');
      if (activeAgents.length > 0) {
        const eligibleAgents = activeAgents.filter(satisfiesPayloadCapacity);
        const poolToUse = eligibleAgents.length > 0 ? eligibleAgents : activeAgents;
        poolToUse.sort((a, b) => {
          const coordsA = a.currentLocation?.coordinates || a.address?.location?.coordinates || [85.8245, 20.2961];
          const coordsB = b.currentLocation?.coordinates || b.address?.location?.coordinates || [85.8245, 20.2961];
          return calculateDistanceKm(coordsA, hubCoords) - calculateDistanceKm(coordsB, hubCoords);
        });
        candidateDriver = poolToUse.find(d => !isExcluded(d)) || poolToUse[0];
      }
    }

    if (!candidateDriver) {
      const allActive = await DeliveryAgent.find({ currentStatus: activeStatusQuery }).populate('userId').catch(() => null);
      if (allActive && allActive.length > 0) {
        candidateDriver = allActive.find(d => !isExcluded(d)) || allActive[0];
      } else {
        candidateDriver = await DeliveryAgent.findOne({ currentStatus: activeStatusQuery }).populate('userId').catch(() => null);
      }
    }

    if (candidateDriver) {
      selectedUser = typeof candidateDriver.userId === 'object' && candidateDriver.userId ? candidateDriver.userId : {
        _id: candidateDriver.userId || candidateDriver._id,
        name: candidateDriver.fullName || candidateDriver.name || 'Assigned Transporter',
        fullName: candidateDriver.fullName || candidateDriver.name || 'Assigned Transporter',
        phone: candidateDriver.phone || '+91 98765 43210',
        vehicleNumber: candidateDriver.vehicleDetails?.vehicleNumber || 'KA-05-TR-1082'
      };
    } else {
      selectedUser = await User.findOne({ role: { $in: ['transporter', 'transporter_partner', 'delivery_agent', 'driver'] } }).catch(() => null);
    }

    const driverName = (candidateDriver?.fullName || selectedUser?.fullName || selectedUser?.companyName || selectedUser?.name || 'Assigned Transporter').trim();
    const driverPhone = (candidateDriver?.phone || selectedUser?.phone || '+91 98765 43210').trim();
    const vehicleNumber = (candidateDriver?.vehicleDetails?.vehicleNumber || selectedUser?.vehicleNumber || 'KA-05-TR-1082').trim();

    return { candidateDriver, selectedUser, driverName, driverPhone, vehicleNumber };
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
    // EXCLUSION LOGIC:
    // If 2 orders are placed at the same hub for DIFFERENT buyers,
    // assign DIFFERENT transporters for 1st-mile and last-mile shipments.
    // ------------------------------------------------------------------
    const excludedFirstMileDriverIds = new Set();
    const excludedLastMileDriverIds = new Set();

    if (buyerIdStr) {
      try {
        const activeOtherOrders = await Order.find({
          buyerId: { $ne: order.buyerId },
          orderStatus: { $nin: ['delivered', 'completed', 'cancelled'] }
        }).select('_id buyerId items logisticsLegs destinationHubId lastMileDeliveryAgent');

        activeOtherOrders.forEach(ord => {
          // Collect 1st-mile driver IDs assigned to other buyers' orders
          (ord.items || []).forEach(it => {
            if (it.assignedDriver?.agentId && !it.originHubDeliveryOtpVerified) {
              excludedFirstMileDriverIds.add(it.assignedDriver.agentId.toString());
            }
          });
          (ord.logisticsLegs || []).forEach(leg => {
            if (leg.legType === 'first_mile' && leg.driverId && leg.legStatus !== 'completed') {
              excludedFirstMileDriverIds.add(leg.driverId.toString());
            }
          });

          // Collect last-mile driver IDs assigned to other buyers' orders at the same destination hub
          const sameDestHub = targetHubId && ord.destinationHubId && (ord.destinationHubId.toString() === targetHubId.toString());
          if (sameDestHub && ord.lastMileDeliveryAgent?.agentId) {
            excludedLastMileDriverIds.add(ord.lastMileDeliveryAgent.agentId.toString());
          }
        });
      } catch (exErr) {
        console.warn('⚠️ Excluded drivers lookup notice:', exErr.message);
      }
    }

    const isLastMileExcluded = (driverDoc) => {
      if (!excludedLastMileDriverIds || excludedLastMileDriverIds.size === 0) return false;
      const dUserId = driverDoc.userId?._id ? driverDoc.userId._id.toString() : (driverDoc.userId ? driverDoc.userId.toString() : driverDoc._id.toString());
      return excludedLastMileDriverIds.has(dUserId);
    };

    let candidateDriver = null;
    let selectedUser = null;

    // Ensure all transporter users have active DeliveryAgent profile docs in MongoDB
    try {
      const transporterUsers = await User.find({ role: { $in: ['transporter', 'transporter_partner', 'delivery_agent', 'driver'] } });
      for (const tu of transporterUsers) {
        const existingAgent = await DeliveryAgent.findOne({ userId: tu._id });
        if (!existingAgent) {
          await DeliveryAgent.create({
            userId: tu._id,
            fullName: tu.companyName || tu.fullName || tu.name || 'Assigned Transporter',
            phone: tu.phone || '9999999992',
            drivingLicenseNumber: 'DL-OD-2026-9042',
            aadhaarNumber: '7391-4820-9102',
            vehicleDetails: { vehicleType: 'pickup_van', vehicleNumber: tu.vehicleNumber || 'OD 02 AB 1234', payloadCapacityKg: 1500 },
            currentStatus: 'available'
          }).catch(() => null);
        } else {
          let updatedNeeded = false;
          if (!existingAgent.fullName) { existingAgent.fullName = tu.companyName || tu.fullName || tu.name || 'Assigned Transporter'; updatedNeeded = true; }
          if (!existingAgent.phone) { existingAgent.phone = tu.phone || '9999999992'; updatedNeeded = true; }
          if (!existingAgent.vehicleDetails || !existingAgent.vehicleDetails.vehicleNumber) {
            existingAgent.vehicleDetails = {
              vehicleType: existingAgent.vehicleDetails?.vehicleType || 'pickup_van',
              vehicleNumber: tu.vehicleNumber || existingAgent.vehicleDetails?.vehicleNumber || 'OD 02 AB 1234',
              payloadCapacityKg: existingAgent.vehicleDetails?.payloadCapacityKg || 1500
            };
            updatedNeeded = true;
          }
          if (updatedNeeded) await existingAgent.save().catch(() => null);
        }
      }
    } catch (syncErr) {
      console.warn('⚠️ Driver auto-sync notice:', syncErr.message);
    }

    // Helper to assign candidate driver and user profile robustly
    const assignCandidate = (agentDoc) => {
      if (!agentDoc) return false;
      candidateDriver = agentDoc;
      if (agentDoc.userId && typeof agentDoc.userId === 'object' && (agentDoc.userId.name || agentDoc.userId.fullName || agentDoc.userId.companyName)) {
        selectedUser = agentDoc.userId;
      } else {
        selectedUser = {
          _id: agentDoc.userId?._id || agentDoc.userId || agentDoc._id,
          name: agentDoc.fullName || 'Assigned Transporter',
          fullName: agentDoc.fullName || 'Assigned Transporter',
          phone: agentDoc.phone || '9999999992',
          vehicleNumber: agentDoc.vehicleDetails?.vehicleNumber || 'OD 02 AB 1234'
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

    // Priority 0: Re-assign Previous Leg Driver (ONLY if previous leg was NOT already completed at Origin Hub)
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
        const matchingPrevAgent = prevAgents.find(satisfiesPayloadCapacity) || prevAgents[0];
        assignCandidate(matchingPrevAgent);
      }
    }

    // Priority 1: Match online available drivers associated with this Mandi Hub or matching Hub District
    if (!candidateDriver) {
      const hubDistrict = targetHub?.address?.district ? targetHub.address.district.trim().toLowerCase() : null;
      const hubAgents = await DeliveryAgent.find({
        currentStatus: activeStatusQuery,
        ...(hubDistrict ? { 'address.district': new RegExp(`^${hubDistrict}$`, 'i') } : {})
      }).populate('userId');

      if (hubAgents.length > 0) {
        // Sort drivers: District matching first, then by proximity
        hubAgents.sort((a, b) => {
          const aHubMatch = hubDistrict && a.address?.district?.toLowerCase() === hubDistrict ? 1 : 0;
          const bHubMatch = hubDistrict && b.address?.district?.toLowerCase() === hubDistrict ? 1 : 0;
          if (bHubMatch !== aHubMatch) return bHubMatch - aHubMatch;

          const coordsA = a.currentLocation?.coordinates || a.address?.location?.coordinates || [85.8245, 20.2961];
          const coordsB = b.currentLocation?.coordinates || b.address?.location?.coordinates || [85.8245, 20.2961];
          return calculateDistanceKm(coordsA, hubCoords) - calculateDistanceKm(coordsB, hubCoords);
        });

        // Filter out drivers already assigned to different buyers' orders at this hub
        const eligibleHubAgent = hubAgents.find(d => satisfiesPayloadCapacity(d) && !isLastMileExcluded(d))
                              || hubAgents.find(d => !isLastMileExcluded(d))
                              || hubAgents.find(satisfiesPayloadCapacity)
                              || hubAgents[0];
        assignCandidate(eligibleHubAgent);
      }
    }

    // Priority 2: Proximity Search (Closest online driver by GPS coordinates with payload capacity check)
    if (!candidateDriver) {
      const activeAgents = await DeliveryAgent.find({
        currentStatus: activeStatusQuery,
      }).populate('userId');

      if (activeAgents.length > 0) {
        const eligibleAgents = activeAgents.filter(satisfiesPayloadCapacity);
        const poolToUse = eligibleAgents.length > 0 ? eligibleAgents : activeAgents;

        poolToUse.sort((a, b) => {
          const coordsA = a.currentLocation?.coordinates || a.address?.location?.coordinates || [85.8245, 20.2961];
          const coordsB = b.currentLocation?.coordinates || b.address?.location?.coordinates || [85.8245, 20.2961];
          return calculateDistanceKm(coordsA, hubCoords) - calculateDistanceKm(coordsB, hubCoords);
        });

        const selectedAgent = poolToUse.find(d => !isLastMileExcluded(d)) || poolToUse[0];
        assignCandidate(selectedAgent);
      }
    }

    // Priority 3: Any registered DeliveryAgent doc in MongoDB
    if (!candidateDriver) {
      const activeAgents = await DeliveryAgent.find({ currentStatus: activeStatusQuery }).populate('userId').catch(() => null);
      if (activeAgents && activeAgents.length > 0) {
        const anyAgent = activeAgents.find(d => !isLastMileExcluded(d)) || activeAgents[0];
        assignCandidate(anyAgent);
      } else {
        selectedUser = await User.findOne({ role: { $in: ['transporter', 'transporter_partner', 'delivery_agent', 'driver'] } }).catch(() => null);
      }
    }

    if (!candidateDriver && !selectedUser) {
      console.warn('⚠️ Hybrid Auto-Assign Notice: No active driver found in database.');
      order.lastMileDeliveryAgent = null;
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

    // Update driver currentStatus to on_trip
    try {
      if (candidateDriver) {
        candidateDriver.currentStatus = 'on_trip';
        await candidateDriver.save();
      } else if (selectedUser) {
        await DeliveryAgent.updateOne({ userId: selectedUser._id }, { $set: { currentStatus: 'on_trip' } });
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
