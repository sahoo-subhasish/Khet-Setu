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
async function autoAssignHybridTransporter(orderOrId) {
  try {
    let order = typeof orderOrId === 'object' && orderOrId._id ? orderOrId : await Order.findById(orderOrId);
    if (!order) return null;

    // Strict Guard: Do NOT assign delivery driver if order is pending seller confirmations or has pending placed items
    const pendingItemsCount = Array.isArray(order.items)
      ? order.items.filter(i => i.itemStatus === 'placed' || !i.itemStatus).length
      : 0;

    if (order.orderStatus === 'pending_seller_confirmations' || pendingItemsCount > 0) {
      console.log(`⏳ [Hybrid Auto-Assign] Order ${order.orderId} is pending seller confirmations (${pendingItemsCount} pending item(s)). Skipping driver assignment.`);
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
            fullName: tu.companyName || tu.fullName || tu.name || 'surjit singh',
            phone: tu.phone || '9999999992',
            drivingLicenseNumber: 'DL-OD-2026-9042',
            aadhaarNumber: '7391-4820-9102',
            vehicleDetails: { vehicleType: 'pickup_van', vehicleNumber: tu.vehicleNumber || 'OD 02 AB 1234', payloadCapacityKg: 1500 },
            currentStatus: 'available'
          }).catch(() => null);
        } else {
          // Keep existing profile document hydrated if missing key fields
          let updatedNeeded = false;
          if (!existingAgent.fullName) { existingAgent.fullName = tu.companyName || tu.fullName || tu.name || 'surjit singh'; updatedNeeded = true; }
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
          name: agentDoc.fullName || 'surjit singh',
          fullName: agentDoc.fullName || 'surjit singh',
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

    // Priority 0: Re-assign Previous Leg Driver (Driver who brought produce to this Hub for this order if currently available)
    const previousDriverIds = new Set();
    if (Array.isArray(order.items)) {
      order.items.forEach(it => {
        if (it.assignedDriver?.agentId) previousDriverIds.add(it.assignedDriver.agentId.toString());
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
        $or: [
          ...(targetHubId ? [{ assignedHub: targetHubId }] : []),
          { assignedHub: null },
          { assignedHub: { $exists: false } },
          ...(hubDistrict ? [{ 'address.district': new RegExp(`^${hubDistrict}$`, 'i') }] : [])
        ]
      }).populate('userId');

      if (hubAgents.length > 0) {
        // Sort drivers: Hub-linked first, district matching second, unlinked third, then by proximity
        hubAgents.sort((a, b) => {
          const aHubMatch = targetHubId && a.assignedHub && a.assignedHub.toString() === targetHubId.toString() ? 2 : (hubDistrict && a.address?.district?.toLowerCase() === hubDistrict ? 1 : 0);
          const bHubMatch = targetHubId && b.assignedHub && b.assignedHub.toString() === targetHubId.toString() ? 2 : (hubDistrict && b.address?.district?.toLowerCase() === hubDistrict ? 1 : 0);
          if (bHubMatch !== aHubMatch) return bHubMatch - aHubMatch;

          const coordsA = a.currentLocation?.coordinates || a.address?.location?.coordinates || [85.8245, 20.2961];
          const coordsB = b.currentLocation?.coordinates || b.address?.location?.coordinates || [85.8245, 20.2961];
          return calculateDistanceKm(coordsA, hubCoords) - calculateDistanceKm(coordsB, hubCoords);
        });

        const eligibleHubAgent = hubAgents.find(satisfiesPayloadCapacity) || hubAgents[0];
        assignCandidate(eligibleHubAgent);
      }
    }

    // Priority 2: Proximity Search (Closest online driver by GPS coordinates with payload capacity check)
    if (!candidateDriver) {
      const activeAgents = await DeliveryAgent.find({
        currentStatus: activeStatusQuery,
      }).populate('userId');

      if (activeAgents.length > 0) {
        // Filter agents satisfying cargo weight requirement first
        const eligibleAgents = activeAgents.filter(satisfiesPayloadCapacity);
        const poolToUse = eligibleAgents.length > 0 ? eligibleAgents : activeAgents;

        // Sort drivers by distance to Hub coordinates
        poolToUse.sort((a, b) => {
          const coordsA = a.currentLocation?.coordinates || a.address?.location?.coordinates || [85.8245, 20.2961];
          const coordsB = b.currentLocation?.coordinates || b.address?.location?.coordinates || [85.8245, 20.2961];
          return calculateDistanceKm(coordsA, hubCoords) - calculateDistanceKm(coordsB, hubCoords);
        });

        assignCandidate(poolToUse[0]);
      }
    }

    // Priority 3: Any registered DeliveryAgent doc in MongoDB
    if (!candidateDriver) {
      const anyAgent = await DeliveryAgent.findOne({ currentStatus: activeStatusQuery }).populate('userId').catch(() => null);
      if (anyAgent) {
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

    const driverName = (candidateDriver?.fullName || selectedUser?.fullName || selectedUser?.companyName || selectedUser?.name || 'surjit singh').trim();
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
      // Regenerate last mile pickup OTP if in last mile stage
      if (['ready_for_last_mile', 'out_for_delivery'].includes(order.orderStatus)) {
        order.lastMilePickupOtp = Math.floor(100000 + Math.random() * 900000).toString();
        order.markModified('lastMilePickupOtp');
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

    // Assign lastMileDeliveryAgent ONLY when order has reached or passed Hub QC Approval stage
    const activeItems = (order.items || []).filter(i => i && i.itemStatus !== 'declined_by_seller');
    const isAllItemsQcApproved = activeItems.length > 0 && activeItems.every(i => ['dest_qc_approved', 'quality_approved', 'ready_for_last_mile', 'out_for_delivery', 'delivered_to_buyer', 'delivered'].includes(i.itemStatus));
    const isReadyForLastMileStage = ['ready_for_last_mile', 'out_for_delivery', 'dest_qc_approved', 'quality_approved'].includes(order.orderStatus) || isAllItemsQcApproved;

    if (isReadyForLastMileStage) {
      if (order.orderStatus === 'consolidating_at_dest_hub' || isAllItemsQcApproved) {
        order.orderStatus = 'ready_for_last_mile';
      }
      order.lastMileDeliveryAgent = {
        agentId: selectedUser?._id || candidateDriver?.userId || candidateDriver?._id,
        agentName: driverName,
        agentPhone: driverPhone,
        vehicleNumber: vehicleNumber,
        assignedAt: new Date(),
      };
    } else {
      order.lastMileDeliveryAgent = null;
    }

    if (Array.isArray(order.items)) {
      order.items.forEach((it, idx) => {
        if (!it.assignedDriver || !it.assignedDriver.agentName || isDriverReassigned) {
          it.assignedDriver = {
            agentId: selectedUser?._id || candidateDriver?.userId || candidateDriver?._id,
            agentName: driverName,
            agentPhone: driverPhone,
            vehicleNumber: vehicleNumber,
            assignedAt: new Date(),
          };
        }
        // Ensure distinct 4-digit pickup OTP per farmer item (regenerate on reassignment if not verified)
        if (!it.pickupOtp || (isDriverReassigned && !it.driverPickupOtpVerified)) {
          it.pickupOtp = (Math.floor(1000 + Math.random() * 9000)).toString();
        }
        if (isReadyForLastMileStage && ['dest_qc_approved', 'quality_approved', 'received_at_dest_hub'].includes(it.itemStatus)) {
          it.itemStatus = 'ready_for_last_mile';
        }
      });
      order.markModified('items');
    }

    if (!order.orderStatus || order.orderStatus === 'placed') {
      order.orderStatus = 'order_confirmed';
    }

    order.markModified('lastMileDeliveryAgent');
    order.markModified('orderStatus');
    await order.save();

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
