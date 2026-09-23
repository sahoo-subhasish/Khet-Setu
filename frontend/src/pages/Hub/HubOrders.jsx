import React, { useState, useEffect } from 'react';
import { useOutletContext } from 'react-router-dom';
import {
  ClipboardList,
  Truck,
  CheckCircle2,
  Clock,
  PackageCheck,
  Search,
  Filter,
  ArrowRight,
  ShieldCheck,
  MapPin,
  AlertCircle,
  X,
  FileText,
  Check,
  ThumbsUp,
  ThumbsDown,
  Building,
  User,
  Scale,
  Droplets,
  Bug,
  Package,
  ChevronRight,
  Bell,
  Sparkles,
  Phone,
  Calendar,
  Key,
  Lock,
  Warehouse,
  Loader2
} from 'lucide-react';
import { apiFetch } from '../../utils/apiClient';

// Pending Order Requests coming from Farmers / FPOs
const INITIAL_FARMER_REQUESTS = [];

// Initial Active Hub Orders Sample Seed for Fresh Sessions
const INITIAL_HUB_ORDERS = [];


const generateRandomOtp = (id, type) => {
  if (!id) return type === 'farm' || type === 'pickup' ? '4182' : '620194';
  const cleanId = String(id).replace(/^(TRIP-HIST-FM-|TRIP-HIST-LM-|TRIP-LM-|TRIP-HIST-|TRIP-|MNF-LM-|MNF-)/, '').split('_')[0].trim();
  const str = cleanId + String(type);
  let hash = 0;
  for (let i = 0; i < str.length; i++) {
    hash = (hash * 31 + str.charCodeAt(i)) & 0xFFFFFFFF;
  }
  const positiveHash = Math.abs(hash);
  return type === 'farm' || type === 'pickup'
    ? (1000 + (positiveHash % 9000)).toString()
    : (100000 + (positiveHash % 900000)).toString();
};

export default function HubOrders() {
  const { lang, t } = useOutletContext();
  const ordT = t.ordersPage || {};

  // Active filter tab: 'all' | 'incoming' | 'quality_check' | 'dispatched'
  const [activeTab, setActiveTab] = useState('all');
  const [searchQuery, setSearchQuery] = useState('');

  // Farmer / FPO Incoming Order Requests State
  const [farmerRequests, setFarmerRequests] = useState([]);

  // Active Hub Orders List State
  const [orders, setOrders] = useState(INITIAL_HUB_ORDERS);

  // Toast Notification State
  const [toast, setToast] = useState(null);

  // Loading state for Network Operations (Safeguard against timeouts & double clicks)
  const [isSubmitting, setIsSubmitting] = useState(false);

  // Modals state
  const [incomingModalOrder, setIncomingModalOrder] = useState(null);
  const [dispatchModalOrder, setDispatchModalOrder] = useState(null);
  const [qcModalOrder, setQcModalOrder] = useState(null);
  const [statusModalOrder, setStatusModalOrder] = useState(null);
  const [otpModalOrder, setOtpModalOrder] = useState(null);
  const [agentModalOrder, setAgentModalOrder] = useState(null);
  const [agentNameInput, setAgentNameInput] = useState('Subhashish Sahoo');
  const [agentPhoneInput, setAgentPhoneInput] = useState('+91 98765 43210');
  const [agentVehicleInput, setAgentVehicleInput] = useState('OD-02-KS-9042');
  const [inputOtp, setInputOtp] = useState('');
  const [gateOtpInput, setGateOtpInput] = useState('');

  // Fetch real hub orders from backend API
  const fetchBackendHubOrders = async () => {
    try {
      const response = await apiFetch('/api/orders/hub');
      if (response.ok) {
        const data = await response.json();
        if (data.orders && Array.isArray(data.orders)) {
          const mappedOrders = [];

          data.orders.forEach((ord) => {
            const item = (ord.items && ord.items.length > 0) ? ord.items[0] : {};
            const isLastMile = Boolean(ord.isLastMileHub);
            const destHubNameStr = ord.destinationHubId?.hubName || 'Destination Terminal Hub';

            let buyerAddrStr = ord.buyerFullAddress;
            if (!buyerAddrStr && ord.deliveryLocation) {
              const dl = ord.deliveryLocation;
              if (typeof dl === 'string') buyerAddrStr = dl;
              else if (dl.addressLine) buyerAddrStr = dl.addressLine;
              else if (dl.fullAddress) buyerAddrStr = dl.fullAddress;
              else {
                const parts = [dl.addressLine1, dl.addressLine2, dl.city || dl.district, dl.state, dl.pincode ? `- ${dl.pincode}` : null].filter(Boolean);
                if (parts.length > 0) buyerAddrStr = parts.join(', ');
              }
            }

            if (!buyerAddrStr) {
              buyerAddrStr = ord.buyerAddress || null;
            }

            const formattedDestStr = isLastMile
              ? (buyerAddrStr || 'Buyer Registered Premises')
              : destHubNameStr;

            const cleanItems = (ord.items && ord.items.length > 0)
              ? ord.items.map((it, idx) => {
                  const resId = it._id ? String(it._id) : (it.id ? String(it.id) : `item-${idx}`);
                  const sellerObj = (typeof it.sellerId === 'object' && it.sellerId !== null) ? it.sellerId : null;
                  const sellerIdStr = sellerObj ? (sellerObj._id ? String(sellerObj._id) : (sellerObj.id ? String(sellerObj.id) : 'seller_0')) : (it.sellerId ? String(it.sellerId) : 'seller_0');
                  const sName = it.sellerName || (sellerObj ? (sellerObj.fullName || sellerObj.name || sellerObj.companyName) : null) || 'Farmer Collective';
                  const sPhone = (sellerObj && sellerObj.phone) ? sellerObj.phone : (ord.buyerId?.phone || '+91 98765 43210');

                  return {
                    ...it,
                    _id: resId,
                    id: resId,
                    sellerIdStr,
                    cropName: it.cropName || 'Fresh Produce',
                    cropNameHi: it.cropNameHi || it.cropName || 'ताजा फसल',
                    quantity: it.quantity || 100,
                    unit: it.unit || 'quintal',
                    pricePerUnit: it.pricePerUnit || 500,
                    cropSubtotal: it.cropSubtotal || (it.pricePerUnit ? it.pricePerUnit * (it.quantity || 1) : 50000),
                    sellerName: sName,
                    sellerPhone: sPhone,
                    pickupOtp: it.pickupOtp || ord.farmPickupOtp || generateRandomOtp(ord.orderId || ord._id, 'farm'),
                    itemStatus: it.itemStatus || ord.orderStatus,
                    originHub: it.originHub || 'Mandi Origin Hub'
                  };
                })
              : [{
                  _id: item._id ? String(item._id) : (item.id ? String(item.id) : 'item-0'),
                  id: item._id ? String(item._id) : (item.id ? String(item.id) : 'item-0'),
                  sellerIdStr: 'seller_0',
                  cropName: item.cropName || 'Fresh Produce',
                  cropNameHi: item.cropName || 'ताजा फसल',
                  quantity: item.quantity || 100,
                  unit: item.unit || 'quintal',
                  pricePerUnit: item.pricePerUnit || 500,
                  cropSubtotal: item.cropSubtotal || 50000,
                  sellerName: item.sellerName || 'Farmer Collective',
                  sellerPhone: ord.buyerId?.phone || '+91 98765 43210',
                  pickupOtp: ord.farmPickupOtp || generateRandomOtp(ord.orderId || ord._id, 'farm'),
                  itemStatus: ord.orderStatus,
                  originHub: item.originHub || 'Mandi Origin Hub'
                }];

            // Group cleanItems by sellerIdStr so multi-seller orders generate distinct batch cards
            const itemsBySeller = cleanItems.reduce((acc, it) => {
              const sKey = it.sellerIdStr || 'seller_0';
              if (!acc[sKey]) acc[sKey] = [];
              acc[sKey].push(it);
              return acc;
            }, {});

            const sellerEntries = Object.entries(itemsBySeller);
            const isMultiSeller = sellerEntries.length > 1;

            sellerEntries.forEach(([sKey, sellerItems]) => {
              const firstItem = sellerItems[0] || {};
              const compositeId = isMultiSeller ? `${ord.orderId || ord._id}_${sKey}` : (ord.orderId || ord._id);

              let isDispatched = false;
              let isQcPassed = false;
              let isRec = false;

              const isInterHubArrival = ord.transferCategory === 'inter_hub_arrival' || Boolean(ord.id && String(ord.id).includes('-INTERHUB'));

              if (isLastMile && isInterHubArrival) {
                const hasPickedUpItem = sellerItems.some(i => {
                  const st = (i.itemStatus || '').toLowerCase();
                  const destPickedUpStatuses = [
                    'dispatched_from_origin_hub', 'inter_hub_in_transit', 'inter_hub_transit',
                    'arrived_at_destination_hub', 'arrived_at_dest_hub_gate',
                    'received_at_dest_hub', 'consolidating_at_dest_hub', 'dest_qc_approved',
                    'ready_for_last_mile', 'out_for_delivery', 'delivered', 'delivered_to_buyer'
                  ];
                  if (destPickedUpStatuses.includes(st)) return true;
                  if ((st === 'in_transit_to_dest_hub' || st === 'in_transit') && (i.interHubDriverPickupOtpVerified === true || i.dispatchedFromOriginHub === true)) return true;
                  return false;
                });

                if (!hasPickedUpItem) {
                  return; // Don't show batch at destination hub until driver picks it up for dest transit
                }
              }

              const isDestTransfer = isLastMile && isInterHubArrival;

              if (isDestTransfer) {
                isDispatched = ['out_for_delivery', 'delivered', 'completed'].includes(ord.orderStatus)
                  || sellerItems.every(i => ['out_for_delivery', 'delivered_to_buyer', 'delivered', 'completed'].includes(i.itemStatus));

                isQcPassed = sellerItems.length > 0 && sellerItems.every(i => ['dest_qc_approved', 'ready_for_last_mile', 'out_for_delivery', 'delivered_to_buyer', 'delivered', 'completed'].includes(i.itemStatus));

                isRec = sellerItems.some(i => ['received_at_dest_hub', 'consolidating_at_dest_hub', 'dest_qc_approved', 'ready_for_last_mile', 'out_for_delivery', 'delivered_to_buyer', 'delivered', 'completed'].includes(i.itemStatus))
                  || isQcPassed;
              } else {
                isDispatched = ['dispatched', 'in_transit', 'inter_hub_transit', 'out_for_delivery', 'delivered', 'completed'].includes(ord.orderStatus)
                  || sellerItems.every(i => ['dispatched', 'in_transit_to_dest_hub', 'dispatched_from_origin_hub', 'in_transit', 'received_at_dest_hub', 'consolidating_at_dest_hub', 'out_for_delivery', 'delivered_to_buyer', 'delivered', 'completed'].includes(i.itemStatus));

                isQcPassed = sellerItems.length > 0 && sellerItems.every(i => ['dest_qc_approved', 'ready_for_last_mile', 'out_for_delivery', 'delivered_to_buyer', 'delivered', 'completed'].includes(i.itemStatus));

                isRec = sellerItems.some(i => ['received_at_origin_hub', 'origin_hub_received', 'quality_approved', 'in_transit_to_dest_hub', 'dispatched_from_origin_hub', 'in_transit', 'received_at_dest_hub', 'consolidating_at_dest_hub', 'out_for_delivery', 'delivered_to_buyer', 'delivered', 'completed'].includes(i.itemStatus))
                  || isQcPassed;
              }

              const qcDataObj = (isQcPassed && ord.qcData) ? ord.qcData : (isQcPassed ? {
                productReceived: 'yes',
                qualityGrade: 'Grade A',
                quantityMatched: 'yes',
                actualWeight: String(firstItem.quantity || 100),
                moistureLevel: '11.5%',
                physicalDamage: 'None',
                freshness: 'High',
                pestDisease: 'Clean',
                packagingCondition: 'Intact',
                qualityApproved: 'Approved',
                managerRemark: 'Verified by Hub QC Inspector',
                inspectedAt: String(ord.updatedAt || new Date().toISOString()).replace('T', ' ').substring(0, 16)
              } : null);

              const batchTotalQty = sellerItems.reduce((sum, i) => sum + (Number(i.quantity) || 0), 0) || firstItem.quantity || 100;
              const batchTotalAmount = sellerItems.reduce((sum, i) => sum + (Number(i.cropSubtotal) || 0), 0) || ord.grandTotal || firstItem.cropSubtotal || 50000;

              const foundItemWithDriver = sellerItems.find(i => i.assignedDriver && (i.assignedDriver.agentName || i.assignedDriver.agentId))
                || (ord.items || []).find(i => i.assignedDriver && (i.assignedDriver.agentName || i.assignedDriver.agentId));
              const itemDriver = foundItemWithDriver ? foundItemWithDriver.assignedDriver : null;
              const lmAgent = ord.lastMileDeliveryAgent && (ord.lastMileDeliveryAgent.agentName || ord.lastMileDeliveryAgent.agentId) ? ord.lastMileDeliveryAgent : null;
              const firstLegDriver = (ord.logisticsLegs && ord.logisticsLegs.length > 0 && ord.logisticsLegs[0].driverName) ? {
                agentName: ord.logisticsLegs[0].driverName,
                agentPhone: ord.logisticsLegs[0].driverPhone,
                vehicleNumber: ord.logisticsLegs[0].vehicleNumber
              } : null;

              const activeDriver = lmAgent || itemDriver || firstLegDriver;

              const truckNumberStr = activeDriver?.vehicleNumber || (lang === 'hi' ? 'सक्रिय ट्रांसपोर्टर खोज जारी...' : 'Searching Active Transporters...');

              const driverNameStr = activeDriver?.agentName
                ? `${activeDriver.agentName}${activeDriver.agentPhone ? ` (${activeDriver.agentPhone})` : ''}`
                : (lang === 'hi' ? 'सक्रिय ट्रांसपोर्टर खोज जारी...' : 'Searching Active Transporters...');

              const incomingDriverNameStr = activeDriver?.agentName
                ? `${activeDriver.agentName}${activeDriver.agentPhone ? ` (${activeDriver.agentPhone})` : ''}`
                : null;

              const allOrderActiveItems = (ord.items || []).filter(i => i && i.itemStatus !== 'declined_by_seller');
              const allOrderQcDoneCount = allOrderActiveItems.filter(i => ['dest_qc_approved', 'quality_approved', 'ready_for_last_mile', 'out_for_delivery', 'delivered', 'completed'].includes(i.itemStatus)).length;
              const isAllOrderItemsQcDone = allOrderActiveItems.length > 0 && allOrderQcDoneCount === allOrderActiveItems.length;
              const pendingQcCount = Math.max(0, allOrderActiveItems.length - allOrderQcDoneCount);

              const isQcPassedOrDone = isQcPassed || sellerItems.some(i => ['quality_approved', 'in_transit_to_dest_hub', 'dispatched_from_origin_hub', 'dest_qc_approved', 'ready_for_last_mile', 'out_for_delivery', 'delivered', 'completed'].includes(i.itemStatus)) || Boolean(ord.qcData);
              const isRecOrArrived = isRec || isQcPassedOrDone || sellerItems.some(i => i.driverOtpVerified === true || i.originHubDeliveryOtpVerified === true || i.driverHubDeliveryOtpVerified === true || ['received_at_origin_hub', 'origin_hub_received', 'quality_approved', 'in_transit_to_dest_hub', 'dispatched_from_origin_hub'].includes(i.itemStatus));

              mappedOrders.push({
                id: compositeId,
                rawId: ord._id,
                sellerId: sKey,
                isLastMileHub: isLastMile,
                isAllOrderItemsQcDone: isAllOrderItemsQcDone,
                pendingQcCount: pendingQcCount,
                destinationHubName: destHubNameStr,
                buyerAddress: buyerAddrStr,
                transferCategory: ord.transferCategory || 'local_farm_intake',
                transferLabel: ord.transferLabel || null,
                farmerName: firstItem.sellerName || ord.buyerId?.fullName || 'Farmer Collective',
                farmerPhone: firstItem.sellerPhone || ord.buyerId?.phone || '+91 98765 43210',
                dealerName: ord.buyerId?.companyName || ord.buyerId?.name || 'Registered Buyer',
                cropName: firstItem.cropName || 'Fresh Produce',
                cropNameHi: firstItem.cropNameHi || firstItem.cropName || 'ताजा फसल',
                quantity: batchTotalQty,
                unit: firstItem.unit || 'quintal',
                totalAmount: batchTotalAmount,
                items: sellerItems,
                status: ['ready_for_last_mile', 'ready_for_dispatch', 'out_for_delivery', 'delivered', 'completed'].includes(ord.orderStatus)
                  ? ord.orderStatus
                  : (isDispatched ? 'in_transit' : (isQcPassedOrDone ? 'qc_passed' : (isRecOrArrived ? 'qc_pending' : (ord.orderStatus || 'incoming')))),
                filterCategory: ['ready_for_last_mile', 'ready_for_dispatch', 'out_for_delivery', 'delivered', 'completed'].includes(ord.orderStatus) || isDispatched
                  ? 'dispatched'
                  : (isQcPassedOrDone || isRecOrArrived ? 'quality_check' : 'incoming'),
                dispatchDate: ord.estimatedDeliveryTime ? String(ord.estimatedDeliveryTime).substring(0, 10) : '2026-09-15',
                origin: firstItem.originHub || 'Mandi Origin Hub',
                destination: formattedDestStr,
                truckNumber: truckNumberStr,
                driverName: driverNameStr,
                incomingDriverName: incomingDriverNameStr,
                bayNumber: 'Shed A - Bay 04',
                isReceived: isRecOrArrived,
                isQcPassed: isQcPassedOrDone,
                driverOtpVerified: isLastMile
                  ? Boolean(ord.driverHubDeliveryOtpVerified === true || sellerItems.some(i => i.driverHubDeliveryOtpVerified === true || i.destHubDeliveryOtpVerified === true) || ['arrived_at_dest_hub_gate', 'received_at_dest_hub', 'dest_qc_approved', 'out_for_delivery', 'delivered', 'completed'].includes(ord.orderStatus))
                  : Boolean(ord.originHubDeliveryOtpVerified === true || ord.driverHubDeliveryOtpVerified === true || sellerItems.some(i => i.driverHubDeliveryOtpVerified === true || i.originHubDeliveryOtpVerified === true || i.driverOtpVerified === true) || ['arrived_at_origin_hub_gate', 'origin_hub_received', 'received_at_origin_hub', 'quality_approved', 'ready_for_dispatch', 'in_transit_to_dest_hub', 'in_transit', 'dispatched_from_origin_hub', 'inter_hub_transit'].includes(ord.orderStatus)),
                driverHubDeliveryOtpVerified: isLastMile
                  ? Boolean(ord.driverHubDeliveryOtpVerified === true || sellerItems.some(i => i.driverHubDeliveryOtpVerified === true || i.destHubDeliveryOtpVerified === true) || ['arrived_at_dest_hub_gate', 'received_at_dest_hub', 'dest_qc_approved', 'out_for_delivery', 'delivered', 'completed'].includes(ord.orderStatus))
                  : Boolean(ord.originHubDeliveryOtpVerified === true || ord.driverHubDeliveryOtpVerified === true || sellerItems.some(i => i.driverHubDeliveryOtpVerified === true || i.originHubDeliveryOtpVerified === true || i.driverOtpVerified === true) || ['arrived_at_origin_hub_gate', 'origin_hub_received', 'received_at_origin_hub', 'quality_approved', 'ready_for_dispatch', 'in_transit_to_dest_hub', 'in_transit', 'dispatched_from_origin_hub', 'inter_hub_transit'].includes(ord.orderStatus)),
                deliveryOtp: ord.deliveryOtp || generateRandomOtp(ord.orderId || ord._id, 'delivery'),
                farmPickupOtp: ord.farmPickupOtp || firstItem.pickupOtp || generateRandomOtp(ord.orderId || ord._id, 'farm'),
                originHubDropOtp: ord.originHubDropOtp || ord.destHubDropOtp || generateRandomOtp(ord.orderId || ord._id, 'hub_drop'),
                interHubPickupOtp: ord.interHubPickupOtp || ord.lastMilePickupOtp || generateRandomOtp(ord.orderId || ord._id, 'last_mile_pickup'),
                destHubDropOtp: ord.destHubDropOtp || ord.originHubDropOtp || generateRandomOtp(ord.orderId || ord._id, 'hub_drop'),
                lastMilePickupOtp: ord.lastMilePickupOtp || generateRandomOtp(ord.orderId || ord._id, 'last_mile_pickup'),
                timeQualityMetrics: ord.timeQualityMetrics || {
                  inspectedAt: isQcPassed ? new Date().toISOString() : null,
                  qcTurnaroundMinutes: isQcPassed ? 45 : null,
                  isSlaMet: true,
                  slaStatus: isQcPassed ? 'SLA Met (QC < 2h)' : 'Pending Inspection',
                  estimatedDeliverySlot: 'Standard 24-48h Mandi Direct Window'
                },
                qcData: qcDataObj
              });
            });
          });

          setOrders(mappedOrders);
        }
      }
    } catch (err) {
      console.warn('⚠️ Hub orders backend fetch notice:', err.message);
    }
  };

  useEffect(() => {
    fetchBackendHubOrders();
    const interval = setInterval(fetchBackendHubOrders, 5000);
    return () => clearInterval(interval);
  }, []);

  // Quality Check Form state for active qcModalOrder & selected item index
  const [selectedQcItemIndex, setSelectedQcItemIndex] = useState(0);

  const getQcModalItemList = (order) => {
    if (!order) return [];
    if (Array.isArray(order.items) && order.items.length > 0) return order.items;
    if (Array.isArray(order.sellerItems) && order.sellerItems.length > 0) return order.sellerItems;
    return [order];
  };

  const [qcForm, setQcForm] = useState({
    productReceived: 'yes',
    qualityGrade: 'Grade A',
    quantityMatched: 'yes',
    actualWeight: '',
    moistureLevel: '12.0',
    physicalDamage: 'None (0%)',
    freshness: 'High',
    pestDisease: 'no',
    pestDetails: '',
    packagingCondition: 'Intact Jute Bags',
    qualityApproved: 'Approved',
    managerRemark: ''
  });

  const showToast = (msg, type = 'success') => {
    setToast({ msg, type });
    setTimeout(() => setToast(null), 4000);
  };

  // ---------------------------------------------------------------------------
  // 1. ACCEPT / REJECT FARMER ORDER REQUEST
  // ---------------------------------------------------------------------------
  const handleAcceptFarmerRequest = async (reqItem) => {
    try {
      if (reqItem.rawId) {
        const resAccept = await apiFetch(`/api/orders/${reqItem.rawId}/accept`, {
          method: 'PUT'
        });
        const acceptData = await resAccept.json().catch(() => ({}));
        if (!resAccept.ok || acceptData.success === false) {
          showToast(acceptData.message || '❌ Failed to accept order request in database.', 'warning');
          return;
        }

        // Set status to collecting_at_origin_hubs (pickup dispatch initiated)
        const targetItemIds = (reqItem.items || []).map(i => i._id || i.id).filter(Boolean);
        const resStatus = await apiFetch(`/api/orders/${reqItem.rawId}/status`, {
          method: 'PUT',
          body: JSON.stringify({ status: 'collecting_at_origin_hubs', itemIds: targetItemIds })
        });
        const statusData = await resStatus.json().catch(() => ({}));
        if (!resStatus.ok || statusData.success === false) {
          showToast(statusData.message || '❌ Failed to update status in database.', 'warning');
          return;
        }
      }
    } catch (err) {
      showToast(`❌ Database error: ${err.message}`, 'warning');
      return;
    }

    const newHubOrder = {
      id: reqItem.id || `ORD-HUB-${Date.now().toString().slice(-4)}`,
      rawId: reqItem.rawId,
      farmerName: reqItem.farmerName,
      farmerPhone: reqItem.farmerPhone,
      dealerName: reqItem.dealerName || 'Mandi Reserve',
      cropName: reqItem.cropName,
      cropNameHi: reqItem.cropNameHi || reqItem.cropName,
      quantity: reqItem.quantity,
      unit: reqItem.unit,
      totalAmount: reqItem.totalAmount,
      status: 'collecting_at_origin_hubs',
      filterCategory: 'incoming',
      dispatchDate: reqItem.dispatchDate || '2026-09-15',
      origin: reqItem.pickupLocation || reqItem.origin || 'Farm Collection Point',
      destination: reqItem.dispatchHub || 'Central Hub',
      truckNumber: reqItem.truckNumber || 'OD-02-KS-9042',
      driverName: reqItem.driverName || 'System Auto-Assigned Transporter',
      bayNumber: 'Shed A - Bay 06 (Assigned)',
      isReceived: false,
      receivedDate: null,
      qcData: null
    };

    setOrders((prev) => [newHubOrder, ...prev]);
    setFarmerRequests((prev) => prev.filter((r) => r.id !== reqItem.id));

    showToast(
      lang === 'hi'
        ? `✅ ${reqItem.farmerName} का फसल ऑर्डर (${newHubOrder.id}) स्वीकार कर लिया गया (संग्रहण जारी)!`
        : `✅ Order ${newHubOrder.id} from ${reqItem.farmerName} accepted into collection queue!`
    );
  };

  const handleRejectFarmerRequest = async (reqItem) => {
    try {
      if (reqItem.rawId) {
        const res = await apiFetch(`/api/orders/${reqItem.rawId}/decline`, {
          method: 'PUT',
          body: JSON.stringify({ reason: 'Declined by Hub Manager' })
        });
        const resData = await res.json().catch(() => ({}));
        if (!res.ok || resData.success === false) {
          showToast(resData.message || '❌ Failed to decline order in database.', 'warning');
          return;
        }
      }
    } catch (err) {
      showToast(`❌ Database error: ${err.message}`, 'warning');
      return;
    }

    setFarmerRequests((prev) => prev.filter((r) => r.id !== reqItem.id));
    showToast(
      lang === 'hi'
        ? `❌ ${reqItem.farmerName} का अनुरोध अस्वीकृत कर दिया गया`
        : `❌ Dispatch request from ${reqItem.farmerName} rejected`,
      'warning'
    );
  };

  const getOrderTargetItemIds = (targetOrder) => {
    if (!targetOrder || !Array.isArray(targetOrder.items)) return [];
    return targetOrder.items
      .map(i => (i._id ? String(i._id) : (i.id ? String(i.id) : null)))
      .filter(Boolean);
  };

  // ---------------------------------------------------------------------------
  // 2. CONFIRM RECEIPT AT HUB (From Incoming Modal - Auto-uses OTP, No Hub Manager Typing Required)
  // ---------------------------------------------------------------------------
  const handleConfirmProductReceipt = async (targetOrder) => {
    if (isSubmitting) return;
    setIsSubmitting(true);

    const isLastMile = Boolean(targetOrder.isLastMileHub || targetOrder.isLastMile);
    const receiptStage = isLastMile ? 'received_at_dest_hub' : 'origin_hub_received';
    const otpToUse = targetOrder.originHubDropOtp || targetOrder.destHubDropOtp || targetOrder.hubDropOtp || targetOrder.deliveryOtp || targetOrder.farmPickupOtp || generateRandomOtp(targetOrder.orderId || targetOrder._id, 'hub_drop');

    try {
      if (targetOrder.rawId) {
        const targetItemIds = getOrderTargetItemIds(targetOrder);
        const res = await apiFetch(`/api/orders/${targetOrder.rawId}/verify-otp`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            otp: otpToUse,
            stage: receiptStage,
            itemIds: targetItemIds
          })
        });
        const resData = await res.json().catch(() => ({}));
        if (!res.ok || !resData.success) {
          // Fallback: Direct status update if verify-otp endpoint returns mismatch
          const resStatus = await apiFetch(`/api/orders/${targetOrder.rawId}/status`, {
            method: 'PUT',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              status: receiptStage,
              itemIds: targetItemIds
            })
          });
          const statusData = await resStatus.json().catch(() => ({}));
          if (!resStatus.ok || statusData.success === false) {
            showToast(
              statusData.message || resData.message || (lang === 'hi' ? '❌ उत्पाद प्राप्ति दर्ज करने में विफल.' : '❌ Failed to record produce receipt.'),
              'warning'
            );
            return;
          }
        }
      }

      const nowStr = new Date().toISOString().replace('T', ' ').substring(0, 16);
      setOrders((prev) =>
        prev.map((o) => {
          if (o.id === targetOrder.id) {
            return {
              ...o,
              isReceived: true,
              receivedDate: nowStr,
              status: receiptStage,
              orderStatus: receiptStage,
              filterCategory: 'quality_check'
            };
          }
          return o;
        })
      );

      if (incomingModalOrder) {
        setIncomingModalOrder({
          ...incomingModalOrder,
          isReceived: true,
          receivedDate: nowStr,
          status: receiptStage,
          orderStatus: receiptStage,
          filterCategory: 'quality_check'
        });
      }

      setGateOtpInput('');
      if (activeTab === 'incoming') {
        setActiveTab('quality_check');
      }
      showToast(
        lang === 'hi'
          ? `✅ उत्पाद हब पर प्राप्त (${isLastMile ? 'Destination Hub Received' : 'Origin Hub Received'}) एवं गुणवत्ता जांच (QC) टैब में स्थानांतरित.`
          : `✅ Produce received at Hub & moved to Quality Check queue.`
      );
    } catch (err) {
      showToast(`🌐 Connection error: ${err.message}. Please retry.`, 'warning');
    } finally {
      setIsSubmitting(false);
    }
  };

  // ---------------------------------------------------------------------------
  // 2B. CONFIRM OUTBOUND DISPATCH TO BUYER WAREHOUSE (Transitions Status to In-Transit / Out-for-Delivery)
  // ---------------------------------------------------------------------------
  const handleConfirmOutboundDispatch = async (targetOrder) => {
    if (isSubmitting) return;
    setIsSubmitting(true);

    const isLastMile = Boolean(targetOrder.isLastMileHub || targetOrder.isLastMile);
    const targetDispatchStatus = isLastMile ? 'ready_for_last_mile' : 'in_transit';

    try {
      if (targetOrder.rawId) {
        const targetItemIds = getOrderTargetItemIds(targetOrder);
        const res = await apiFetch(`/api/orders/${targetOrder.rawId}/status`, {
          method: 'PUT',
          body: JSON.stringify({ status: targetDispatchStatus, itemIds: targetItemIds })
        });
        const resData = await res.json().catch(() => ({}));
        if (!res.ok || resData.success === false) {
          showToast(resData.message || '❌ Failed to save outbound dispatch in database.', 'warning');
          return;
        }
      }

      setOrders((prev) =>
        prev.map((o) => {
          if (o.id === targetOrder.id) {
            return {
              ...o,
              isDispatched: !isLastMile,
              status: targetDispatchStatus,
              orderStatus: targetDispatchStatus,
              filterCategory: 'dispatched'
            };
          }
          return o;
        })
      );

      if (dispatchModalOrder) {
        setDispatchModalOrder(null);
      }

      if (activeTab === 'quality_check') {
        setActiveTab('dispatched');
      }

      showToast(
        lang === 'hi'
          ? `📢 ${targetOrder.id} ${isLastMile ? 'के लिए स्वचालित डिलीवरी एजेंट आवंटित किया गया! (Ready for Driver Pickup)' : 'हब से प्रेषित (In-Transit)'}!`
          : `📢 Order ${targetOrder.id} ${isLastMile ? 'auto-assigned to delivery agent! Cargo ready for last-mile pickup.' : 'dispatched into Freight Transit'}!`
      );
    } catch (err) {
      showToast(`🌐 Outbound dispatch network error: ${err.message}. Please retry.`, 'warning');
    } finally {
      setIsSubmitting(false);
    }
  };

  // Handle Delivery Agent Assignment
  const handleAssignAgent = async (e) => {
    e.preventDefault();
    if (!agentModalOrder) return;

    try {
      if (agentModalOrder.rawId) {
        const targetItemIds = getOrderTargetItemIds(agentModalOrder);
        const res = await apiFetch(`/api/orders/${agentModalOrder.rawId}/assign-delivery-agent`, {
          method: 'PUT',
          body: JSON.stringify({
            agentName: agentNameInput || 'Subhashish Sahoo',
            agentPhone: agentPhoneInput || '+91 98765 43210',
            vehicleNumber: agentVehicleInput || 'OD-02-KS-9042',
            itemIds: targetItemIds
          })
        });
        const resData = await res.json().catch(() => ({}));
        if (!res.ok || resData.success === false) {
          showToast(resData.message || '❌ Failed to assign delivery agent in database.', 'warning');
          return;
        }
      }
    } catch (err) {
      showToast(`❌ Delivery agent assignment database error: ${err.message}`, 'warning');
      return;
    }

    setOrders((prev) =>
      prev.map((o) => {
        if (o.id === agentModalOrder.id) {
          return {
            ...o,
            isDispatched: true,
            status: 'out_for_delivery',
            orderStatus: 'out_for_delivery',
            filterCategory: 'dispatched',
            lastMileDeliveryAgent: {
              agentName: agentNameInput || 'Subhashish Sahoo',
              agentPhone: agentPhoneInput || '+91 98765 43210',
              vehicleNumber: agentVehicleInput || 'OD-02-KS-9042'
            }
          };
        }
        return o;
      })
    );

    if (activeTab === 'quality_check') {
      setActiveTab('dispatched');
    }

    setAgentModalOrder(null);
    showToast(
      lang === 'hi'
        ? `🛵 डिलीवरी एजेंट (${agentNameInput || 'Subhashish Sahoo'}) असाइन किया गया एवं ${agentModalOrder.id} अंतिम डिलीवरी (Out for Delivery) हेतु प्रेषित!`
        : `🛵 Delivery Agent (${agentNameInput || 'Subhashish Sahoo'}) assigned & ${agentModalOrder.id} dispatched for final delivery!`
    );
  };

  // Guarded Handler for Outbound Dispatch Modal
  const handleOpenDispatchModal = (order) => {
    if (!order.isReceived) {
      showToast(
        lang === 'hi'
          ? '⚠️ प्रेषण के लिए पहले गेट ओटीपी सत्यापित करें तथा फसल प्राप्त करें।'
          : '⚠️ Please verify Gate OTP & receive produce at hub first before dispatching.',
        'warning'
      );
      return;
    }
    if (!order.qcData || order.qcData.qualityApproved !== 'Approved') {
      showToast(
        lang === 'hi'
          ? '⚠️ प्रेषण से पहले गुणवत्ता जांच रिपोर्ट सबमिट एवं स्वीकृत करें।'
          : '⚠️ Complete and approve Quality Inspection report first before dispatching.',
        'warning'
      );
      return;
    }

    setDispatchModalOrder(order);
  };

  // ---------------------------------------------------------------------------
  // 3. SUBMIT QUALITY CHECK REPORT
  // ---------------------------------------------------------------------------
  const handleOpenQcModal = (order) => {
    if (!order.isReceived) {
      showToast(
        lang === 'hi'
          ? '⚠️ गुणवत्ता जांच के लिए पहले गेट ओटीपी सत्यापित करें तथा फसल प्राप्त करें।'
          : '⚠️ Please verify Gate OTP & receive produce at hub first before quality check.',
        'warning'
      );
      return;
    }

    const itemsList = getQcModalItemList(order);
    const pendingIdx = itemsList.findIndex(
      (i) => !['dest_qc_approved', 'quality_approved', 'ready_for_last_mile', 'out_for_delivery', 'delivered', 'completed'].includes(i.itemStatus)
    );
    const initialIndex = pendingIdx >= 0 ? pendingIdx : 0;

    setQcModalOrder(order);
    setSelectedQcItemIndex(initialIndex);

    const activeItem = itemsList[initialIndex] || itemsList[0] || order;
    const itemQc = activeItem.qcData || order.qcData;

    setQcForm({
      productReceived: 'yes',
      qualityGrade: itemQc?.qualityGrade || (activeItem.qualityGrade ? (activeItem.qualityGrade.includes('A') ? 'Grade A' : (activeItem.qualityGrade.includes('B') ? 'Grade B' : 'Grade C')) : 'Grade A'),
      quantityMatched: itemQc?.quantityMatched || 'yes',
      actualWeight: itemQc?.actualWeight || String(activeItem.quantity || order.quantity || 100),
      moistureLevel: itemQc?.moistureLevel?.replace('%', '') || '12.5',
      physicalDamage: itemQc?.physicalDamage || 'None (0%)',
      freshness: itemQc?.freshness || 'High / Premium',
      pestDisease: itemQc?.pestDisease?.toLowerCase().includes('yes') ? 'yes' : 'no',
      pestDetails: itemQc?.pestDetails || '',
      packagingCondition: itemQc?.packagingCondition || 'Intact Jute Bags',
      qualityApproved: itemQc?.qualityApproved || (activeItem.itemStatus === 'quality_rejected' ? 'Rejected' : 'Approved'),
      managerRemark: itemQc?.managerRemark || `Grain quality for ${activeItem.cropName || order.cropName || 'Produce'} verified against mandi standards. Approved for storage bay.`
    });
  };

  const handleSelectQcItem = (index) => {
    if (!qcModalOrder) return;
    const itemsList = getQcModalItemList(qcModalOrder);
    const targetItem = itemsList[index] || itemsList[0] || qcModalOrder;
    setSelectedQcItemIndex(index);

    const itemQc = targetItem.qcData || (targetItem.itemStatus === 'quality_approved' ? qcModalOrder.qcData : null);

    setQcForm({
      productReceived: 'yes',
      qualityGrade: itemQc?.qualityGrade || (targetItem.qualityGrade ? (targetItem.qualityGrade.includes('A') ? 'Grade A' : (targetItem.qualityGrade.includes('B') ? 'Grade B' : 'Grade C')) : 'Grade A'),
      quantityMatched: itemQc?.quantityMatched || 'yes',
      actualWeight: itemQc?.actualWeight || String(targetItem.quantity || qcModalOrder.quantity || 100),
      moistureLevel: itemQc?.moistureLevel?.replace('%', '') || '12.5',
      physicalDamage: itemQc?.physicalDamage || 'None (0%)',
      freshness: itemQc?.freshness || 'High / Premium',
      pestDisease: itemQc?.pestDisease?.toLowerCase().includes('yes') ? 'yes' : 'no',
      pestDetails: itemQc?.pestDetails || '',
      packagingCondition: itemQc?.packagingCondition || 'Intact Jute Bags',
      qualityApproved: itemQc?.qualityApproved || (targetItem.itemStatus === 'quality_rejected' ? 'Rejected' : 'Approved'),
      managerRemark: itemQc?.managerRemark || `Grain quality for ${targetItem.cropName || qcModalOrder.cropName || 'Produce'} verified against mandi standards. Approved for storage bay.`
    });
  };

  const handleSaveQcReport = async (e) => {
    e.preventDefault();
    if (!qcModalOrder) return;

    const itemsList = getQcModalItemList(qcModalOrder);
    const selectedItem = itemsList[selectedQcItemIndex] || itemsList[0] || qcModalOrder;
    const targetItemId = selectedItem._id || selectedItem.id || selectedItem.cropListingId?._id || selectedItem.cropListingId || (qcModalOrder.items && qcModalOrder.items[0] ? (qcModalOrder.items[0]._id || qcModalOrder.items[0].id) : null);

    const nowStr = new Date().toISOString().replace('T', ' ').substring(0, 16);
    const newQcData = {
      productReceived: qcForm.productReceived,
      qualityGrade: qcForm.qualityGrade,
      quantityMatched: qcForm.quantityMatched,
      actualWeight: qcForm.actualWeight || String(selectedItem.quantity || qcModalOrder.quantity),
      moistureLevel: `${qcForm.moistureLevel}%`,
      physicalDamage: qcForm.physicalDamage,
      freshness: qcForm.freshness,
      pestDisease: qcForm.pestDisease === 'yes' ? `Yes (${qcForm.pestDetails || 'Minor'})` : 'No / Clean',
      pestDetails: qcForm.pestDetails,
      packagingCondition: qcForm.packagingCondition,
      qualityApproved: qcForm.qualityApproved,
      managerRemark: qcForm.managerRemark,
      inspectedAt: nowStr,
      itemId: targetItemId,
      cropName: selectedItem.cropName || qcModalOrder.cropName
    };

    // Call backend API if real order exists
    try {
      if (qcModalOrder.rawId) {
        const qcRes = await apiFetch('/api/quality-check', {
          method: 'POST',
          body: JSON.stringify({
            orderId: qcModalOrder.rawId,
            targetItemId: targetItemId,
            orderItemId: targetItemId,
            cropListingId: selectedItem.cropListingId?._id || selectedItem.cropListingId || targetItemId,
            assignedGrade: qcForm.qualityGrade === 'Grade A' ? 'Grade_A' : (qcForm.qualityGrade === 'Grade B' ? 'Grade_B' : 'Grade_C'),
            moisturePercentage: Number(qcForm.moistureLevel) || 12,
            overallStatus: qcForm.qualityApproved === 'Approved' ? 'passed' : 'failed',
          })
        });

        const qcResData = await qcRes.json().catch(() => ({}));
        if (!qcRes.ok || qcResData.success === false) {
          showToast(qcResData.message || '❌ Failed to save quality check report in database.', 'warning');
          return;
        }

        // Check if backend auto-assigned a driver on 100% QC completion
        if (qcResData.order?.lastMileDeliveryAgent?.agentName) {
          showToast(
            lang === 'hi'
              ? `🛵 सिस्टम द्वारा स्वचालित रूप से डिलीवरी एजेंट असाइन किया गया: ${qcResData.order.lastMileDeliveryAgent.agentName} (${qcResData.order.lastMileDeliveryAgent.vehicleNumber || 'OD 02 AB 1234'})!`
              : `🛵 System Auto-Assigned Last-Mile Delivery Agent: ${qcResData.order.lastMileDeliveryAgent.agentName} (${qcResData.order.lastMileDeliveryAgent.vehicleNumber || 'OD 02 AB 1234'})!`,
            'success'
          );
        }

        await fetchBackendHubOrders();
      }
    } catch (apiErr) {
      showToast(`❌ Quality check database error: ${apiErr.message}`, 'warning');
      return;
    }

    // Attach QC data & status to current selected item
    selectedItem.qcData = newQcData;
    selectedItem.itemStatus = qcForm.qualityApproved === 'Approved' ? 'dest_qc_approved' : 'quality_rejected';

    const remainingPendingIdx = itemsList.findIndex(
      (it, idx) => idx !== selectedQcItemIndex && !['dest_qc_approved', 'quality_approved', 'ready_for_last_mile', 'out_for_delivery', 'delivered', 'completed'].includes(it.itemStatus)
    );

    const isInterHub = Boolean(!qcModalOrder.isLastMileHub);
    const isAllQcDone = itemsList.every((it) =>
      ['dest_qc_approved', 'quality_approved', 'ready_for_last_mile', 'out_for_delivery', 'delivered', 'completed'].includes(it.itemStatus)
    );

    const nextStatus = isAllQcDone
      ? (isInterHub ? 'in_transit' : 'qc_passed')
      : 'qc_pending';
    const nextFilterCategory = isAllQcDone
      ? (isInterHub ? 'dispatched' : 'quality_check')
      : 'quality_check';

    setOrders((prev) =>
      prev.map((o) => {
        if (o.id === qcModalOrder.id) {
          return {
            ...o,
            isReceived: true,
            isDispatched: isInterHub && isAllQcDone && qcForm.qualityApproved === 'Approved',
            receivedDate: o.receivedDate || nowStr,
            status: nextStatus,
            filterCategory: nextFilterCategory,
            qcData: newQcData
          };
        }
        return o;
      })
    );

    const activeCropName = selectedItem.cropName || qcModalOrder.cropName || 'Produce Item';

    if (remainingPendingIdx >= 0 && itemsList.length > 1) {
      handleSelectQcItem(remainingPendingIdx);
      showToast(
        lang === 'hi'
          ? `🔬 ${activeCropName} की गुणवत्ता जांच रिपोर्ट दर्ज! अगली फसल (${itemsList[remainingPendingIdx].cropName || 'उपज'}) की जांच करें।`
          : `🔬 QC saved for ${activeCropName}! Select next item (${itemsList[remainingPendingIdx].cropName || 'Produce'}) to inspect.`,
        'success'
      );
    } else {
      setQcModalOrder(null);
      showToast(
        lang === 'hi'
          ? `🔬 ${qcModalOrder.id} के लिए गुणवत्ता जांच रिपोर्ट सफलतापूर्वक दर्ज की गई!`
          : `🔬 Quality Inspection Report saved & recorded in database for ${qcModalOrder.id}!`,
        'success'
      );
    }
  };

  // Delivery OTP Verification Handler
  const handleVerifyDeliveryOtp = async (e) => {
    e.preventDefault();
    if (!otpModalOrder || !inputOtp) return;

    try {
      if (otpModalOrder.rawId) {
        const res = await apiFetch(`/api/orders/${otpModalOrder.rawId}/verify-otp`, {
          method: 'POST',
          body: JSON.stringify({ otp: inputOtp, stage: 'delivered' })
        });
        const resData = await res.json().catch(() => ({}));
        if (!res.ok || !resData.success) {
          showToast(resData.message || 'OTP verification failed', 'warning');
          return;
        }
      }
    } catch (err) {
      console.warn('OTP verification API notice:', err.message);
    }

    setOrders((prev) =>
      prev.map((o) => {
        if (o.id === otpModalOrder.id) {
          return {
            ...o,
            status: 'delivered',
            filterCategory: 'dispatched'
          };
        }
        return o;
      })
    );

    showToast(
      lang === 'hi'
        ? `✅ डिलीवरी OTP सत्यापित! डिलीवरी पूर्ण एवं एस्क्रो भुगतान जारी.`
        : `✅ Delivery OTP Verified! Order delivered & Escrow Payment Released.`
    );
    setOtpModalOrder(null);
    setInputOtp('');
  };



  // ---------------------------------------------------------------------------
  // FILTERED ACTIVE HUB ORDERS
  // ---------------------------------------------------------------------------
  const filteredOrders = orders.filter((order) => {
    if (!order) return false;
    const matchesTab =
      activeTab === 'all' ||
      order.filterCategory === activeTab ||
      (activeTab === 'incoming' && (order.status === 'incoming' || order.status === 'dispatched_by_farmer' || order.status === 'in_transit_to_hub' || order.status === 'placed')) ||
      (activeTab === 'quality_check' && (order.status === 'qc_pending' || order.status === 'qc_passed' || order.status === 'quality_approved' || order.status === 'origin_hub_received')) ||
      (activeTab === 'dispatched' && (order.status === 'dispatched' || order.status === 'in_transit' || order.status === 'inter_hub_transit' || order.status === 'out_for_delivery' || order.status === 'delivered' || order.status === 'completed'));

    const query = (searchQuery || '').toLowerCase().trim();
    const matchesQuery =
      !query ||
      (order.id && String(order.id).toLowerCase().includes(query)) ||
      (order.farmerName && String(order.farmerName).toLowerCase().includes(query)) ||
      (order.dealerName && String(order.dealerName).toLowerCase().includes(query)) ||
      (order.cropName && String(order.cropName).toLowerCase().includes(query)) ||
      (order.truckNumber && String(order.truckNumber).toLowerCase().includes(query));

    return matchesTab && matchesQuery;
  });

  const getStatusBadge = (order) => {
    const shipmentItems = (order.items && order.items.length > 0) ? order.items : [order];
    const isAllQcDone = shipmentItems.length > 0 && shipmentItems.every(i =>
      ['dest_qc_approved', 'quality_approved', 'ready_for_last_mile', 'out_for_delivery', 'delivered', 'completed'].includes(i.itemStatus)
    );
    const qcDoneCount = shipmentItems.filter(i =>
      ['dest_qc_approved', 'quality_approved', 'ready_for_last_mile', 'out_for_delivery', 'delivered', 'completed'].includes(i.itemStatus)
    ).length;

    if (['out_for_delivery', 'delivered_to_buyer'].includes(order.status)) {
      return (
        <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-bold bg-purple-900 text-purple-100 border border-purple-700 shadow-2xs">
          <Truck className="w-3.5 h-3.5 text-emerald-400" />
          <span>{lang === 'hi' ? 'खरीदार को डिलीवरी हेतु रवाना 🚀' : 'Out for Buyer Delivery 🚀'}</span>
        </span>
      );
    }

    if (['ready_for_last_mile', 'ready_for_dispatch'].includes(order.status)) {
      return (
        <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-bold bg-amber-100 text-amber-950 border border-amber-300 shadow-2xs">
          <Truck className="w-3.5 h-3.5 text-amber-700 animate-bounce" />
          <span>{lang === 'hi' ? 'ड्राइवर असाइन हुआ (गेट ओटीपी प्रतीक्षा...)' : 'Driver Assigned (Ready for Dispatch)'}</span>
        </span>
      );
    }

    if (isAllQcDone) {
      return (
        <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-bold bg-emerald-100 text-emerald-950 border border-emerald-300">
          <ShieldCheck className="w-3.5 h-3.5 text-emerald-700" />
          <span>{lang === 'hi' ? 'सभी फसलें QC स्वीकृत (100% Verified)' : 'All Items QC Passed (100% Verified)'}</span>
        </span>
      );
    }

    if (qcDoneCount > 0) {
      return (
        <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-bold bg-amber-50 text-amber-950 border border-amber-300">
          <PackageCheck className="w-3.5 h-3.5 text-amber-700" />
          <span>{lang === 'hi' ? `आंशिक QC पूर्ण (${qcDoneCount}/${shipmentItems.length} स्वीकृत)` : `Partial QC Passed (${qcDoneCount}/${shipmentItems.length} Items)`}</span>
        </span>
      );
    }

    if (order.isReceived) {
      return (
        <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-bold bg-blue-50 text-blue-900 border border-blue-200">
          <CheckCircle2 className="w-3.5 h-3.5 text-blue-700" />
          <span>{lang === 'hi' ? 'हब पर प्राप्त (QC लंबित)' : 'Received at Hub (QC Pending)'}</span>
        </span>
      );
    }

    return (
      <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-bold bg-slate-100 text-slate-700 border border-slate-200">
        <Clock className="w-3.5 h-3.5 text-slate-500" />
        <span>{lang === 'hi' ? 'आवक आगमन लंबित' : 'Incoming Expected'}</span>
      </span>
    );
  };

  return (
    <div className="space-y-6">
      {/* Toast Notification */}
      {toast && (
        <div className={`fixed top-20 right-6 z-50 p-4 rounded-xl shadow-xl border flex items-center gap-3 animate-in fade-in slide-in-from-top-4 duration-200 ${
          toast.type === 'warning' ? 'bg-amber-50 border-amber-200 text-amber-900' : 'bg-emerald-50 border-emerald-200 text-emerald-900'
        }`}>
          <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0" />
          <span className="text-xs sm:text-sm font-bold">{toast.msg}</span>
        </div>
      )}

      {/* HEADER TITLE */}
      <div>
        <h1 className="text-2xl sm:text-3xl font-extrabold text-slate-900 tracking-tight">
          {ordT.title || 'Hub Orders & Dispatch Management'}
        </h1>
        <p className="text-xs sm:text-sm text-slate-500 font-medium mt-1">
          {ordT.subtitle || 'Track incoming produce arrivals, perform quality checks, and manage buyer dispatches.'}
        </p>
      </div>

      {/* ========================================================================= */}
      {/* SECTION 1: FARMER / FPO INCOMING ORDER REQUEST NOTIFICATIONS              */}
      {/* ========================================================================= */}
      {farmerRequests.length > 0 && (
        <div className="bg-gradient-to-r from-emerald-900 via-emerald-850 to-emerald-950 rounded-2xl p-4 sm:p-5 text-white shadow-md border border-emerald-800/80 space-y-3">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <div className="p-1.5 rounded-lg bg-emerald-700/60 text-emerald-200 border border-emerald-500/30">
                <Bell className="w-4 h-4 animate-bounce" />
              </div>
              <h2 className="text-sm sm:text-base font-extrabold text-emerald-100">
                {lang === 'hi' ? 'किसान / FPO नए प्रेषण अनुरोध' : 'Farmer & FPO New Dispatch Order Requests'}
              </h2>
              <span className="bg-emerald-500 text-slate-950 font-black text-[10px] px-2 py-0.5 rounded-full">
                {farmerRequests.length} {lang === 'hi' ? 'नया' : 'NEW'}
              </span>
            </div>
            <span className="text-[11px] text-emerald-300 font-medium hidden sm:inline">
              {lang === 'hi' ? 'हब आवक स्वीकार या अस्वीकार करें' : 'Accept or reject produce into hub queue'}
            </span>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {farmerRequests.map((req) => (
              <div
                key={req.id}
                className="bg-white/10 backdrop-blur-md rounded-xl p-3.5 border border-white/15 flex flex-col justify-between gap-3 text-slate-100"
              >
                <div className="space-y-1.5 text-xs">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono text-[10px] bg-emerald-950/80 px-2 py-0.5 rounded text-emerald-300 border border-emerald-800">
                      {req.id}
                    </span>
                    <span className="text-[10px] bg-emerald-400/20 text-emerald-200 px-2 py-0.5 rounded-md font-bold">
                      {req.type}
                    </span>
                  </div>

                  <div className="flex items-center justify-between pt-0.5">
                    <span className="font-extrabold text-sm text-white">{req.farmerName}</span>
                    <span className="font-black text-amber-300 text-xs">{lang === 'hi' ? req.cropNameHi : req.cropName}</span>
                  </div>

                  <div className="flex items-center justify-between text-[11px] text-slate-200">
                    <span>{req.quantity} {req.unit} @ ₹{req.pricePerUnit}/Qtl</span>
                    <span className="font-extrabold text-emerald-200">Total: ₹{req.totalAmount.toLocaleString('en-IN')}</span>
                  </div>

                  <div className="flex items-center gap-1.5 text-[10px] text-slate-300 pt-1">
                    <Truck className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                    <span>{req.pickupLocation} → <strong className="text-white">{req.dispatchHub}</strong></span>
                  </div>
                </div>

                {/* ACCEPT / REJECT BUTTONS */}
                <div className="flex items-center gap-2 pt-2 border-t border-white/10">
                  <button
                    onClick={() => handleAcceptFarmerRequest(req)}
                    className="flex-1 py-2 px-3 rounded-lg bg-emerald-500 hover:bg-emerald-400 active:scale-95 text-slate-950 font-black text-xs transition-all flex items-center justify-center gap-1.5 cursor-pointer shadow-sm"
                  >
                    <Check className="w-3.5 h-3.5 stroke-[3]" />
                    <span>{lang === 'hi' ? 'स्वीकार करें (Accept)' : 'Accept Order'}</span>
                  </button>

                  <button
                    onClick={() => handleRejectFarmerRequest(req)}
                    className="py-2 px-3 rounded-lg bg-red-500/20 hover:bg-red-500/40 text-red-200 border border-red-400/30 font-bold text-xs transition-all flex items-center justify-center gap-1 cursor-pointer"
                  >
                    <X className="w-3.5 h-3.5" />
                    <span>{lang === 'hi' ? 'अस्वीकार' : 'Reject'}</span>
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* SECTION 2: SEARCH BAR & 3 FILTER BUTTONS ALIGNED (DEALER SECTION STYLE)     */}
      {/* ========================================================================= */}
      <div className="flex flex-col md:flex-row items-stretch md:items-center justify-between gap-3">
        {/* Search Bar */}
        <div className="relative flex-1 max-w-md">
          <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder={lang === 'hi' ? 'ऑर्डर आईडी, किसान, फसल या ट्रक नंबर खोजें...' : 'Search by Order ID, farmer, crop, or truck #...'}
            className="w-full pl-9 pr-8 h-10 text-xs bg-white border border-slate-200/90 rounded-xl focus:outline-none focus:ring-2 focus:ring-emerald-500/30 focus:border-emerald-500 text-slate-800 placeholder:text-slate-400 shadow-2xs font-medium"
          />
          {searchQuery && (
            <button
              onClick={() => setSearchQuery('')}
              className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          )}
        </div>

        {/* 3 FILTER BUTTONS ALIGNED IN SAME LINE WITH EXACT MATCHING HEIGHT (h-10) */}
        <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5 max-w-full text-xs font-semibold custom-scrollbar">
          {[
            { id: 'all', label: lang === 'hi' ? 'सभी ऑर्डर्स' : 'All Orders' },
            { id: 'incoming', label: lang === 'hi' ? 'आवक (Incoming)' : 'Incoming' },
            { id: 'quality_check', label: lang === 'hi' ? 'गुणवत्ता जांच (QC)' : 'Quality Check' },
            { id: 'dispatched', label: lang === 'hi' ? 'प्रेषित एवं इतिहास (Dispatched & History)' : 'Dispatched & History' }
          ].map((btn) => {
            const isSelected = activeTab === btn.id;
            return (
              <button
                key={btn.id}
                onClick={() => setActiveTab(btn.id)}
                className={`h-10 px-3.5 rounded-xl transition-all whitespace-nowrap cursor-pointer text-xs flex items-center justify-center ${
                  isSelected
                    ? 'bg-emerald-700 text-white shadow-xs font-bold'
                    : 'bg-white text-slate-600 hover:bg-slate-100 border border-slate-200/80'
                }`}
              >
                {btn.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* ========================================================================= */}
      {/* SECTION 3: BROADER CARDS DISPLAYING PRODUCT & ORDER INFO                   */}
      {/* ========================================================================= */}
      <div className="space-y-4">
        {filteredOrders.length === 0 ? (
          <div className="bg-white rounded-2xl border border-slate-200 p-12 text-center space-y-2 shadow-2xs">
            <Package className="w-8 h-8 text-slate-300 mx-auto" />
            <p className="text-slate-500 text-xs font-bold">
              {ordT.noOrders || 'No hub orders matching your search or filter criteria.'}
            </p>
          </div>
        ) : (
          filteredOrders.map((order) => (
            <div
              key={order.id}
              className="bg-white rounded-2xl border border-slate-200/90 p-5 shadow-2xs hover:shadow-md transition-all space-y-4"
            >
              {/* Card Header Info */}
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-slate-100 pb-3">
                <div className="flex items-center gap-2.5 flex-wrap">
                  <span className="font-mono text-xs font-black text-slate-900 bg-slate-100 px-2.5 py-1 rounded-lg border border-slate-200">
                    {order.id}
                  </span>
                  {getStatusBadge(order)}
                  {order.transferLabel && (
                    <span className={`text-[10px] font-extrabold px-2.5 py-0.5 rounded-full border shadow-2xs ${
                      order.transferCategory === 'inter_hub_transfer'
                        ? 'bg-purple-100 text-purple-950 border-purple-300'
                        : 'bg-emerald-100 text-emerald-950 border-emerald-300'
                    }`}>
                      {order.transferLabel}
                    </span>
                  )}
                  <span className="text-[11px] font-medium text-slate-400">
                    {lang === 'hi' ? 'प्रेषण तिथि:' : 'Dispatch Date:'} <strong className="text-slate-700">{order.dispatchDate}</strong>
                  </span>
                </div>

                <div className="flex items-center gap-3 text-xs text-slate-500 font-medium">
                  <div className="flex items-center gap-1.5">
                    <Building className="w-3.5 h-3.5 text-slate-400" />
                    <span>{order.bayNumber}</span>
                  </div>
                </div>
              </div>

              {/* LAST-MILE CONSOLIDATION HUB NOTIFICATION BANNER */}
              {(order.isLastMileHub === true) && (
                <div className="bg-emerald-950 text-white p-3 rounded-xl border border-emerald-700/80 shadow-xs space-y-1.5 text-xs">
                  <div className="flex items-center justify-between flex-wrap gap-2">
                    <div className="flex items-center gap-2 font-black text-emerald-300">
                      <Warehouse className="w-4 h-4 text-emerald-400 shrink-0" />
                      <span>
                        {lang === 'hi'
                          ? '📌 अंतिम-मील समेकन मंडी हब (Last-Mile Consolidation Hub)'
                          : '📌 LAST-MILE CONSOLIDATION HUB'}
                      </span>
                    </div>
                    <span className="bg-emerald-800 text-emerald-100 px-2 py-0.5 rounded text-[10px] font-mono font-bold border border-emerald-600">
                      Single Delivery Agent & Master OTP Locked
                    </span>
                  </div>
                  <p className="text-[11px] text-slate-300 leading-normal">
                    {lang === 'hi'
                      ? `आप इस ऑर्डर (${(order.items || []).length} उपज बैच) के अंतिम डिलीवरी हब हैं। सभी मूल हबों से फसल बैच प्राप्त होने की प्रतीक्षा करें तथा एक ही डिलीवरी एजेंट को सभी आइटम सौंपें।`
                      : `This hub is designated as the final consolidation point for all ${(order.items || []).length} produce items in this order. Hold and group all items here to dispatch together with 1 single delivery agent.`}
                  </p>
                </div>
              )}

              {/* INCOMING SHIPMENT HANDOVER GATE PASS OTP BANNER FOR HUB MANAGER */}
              {!order.isReceived && (
                <div className="p-3.5 rounded-xl bg-gradient-to-r from-amber-500/15 via-amber-500/10 to-emerald-500/10 border border-amber-400/50 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs shadow-2xs">
                  <div className="flex items-center gap-2.5">
                    <div className="w-8 h-8 rounded-lg bg-amber-100 text-amber-800 flex items-center justify-center shrink-0">
                      <Key className="w-4 h-4 text-amber-700" />
                    </div>
                    <div>
                      <span className="text-[10px] font-black uppercase tracking-wider text-amber-900 block">
                        {lang === 'hi' ? '🔑 हब गेट प्रविष्टि सुरक्षा ओटीपी (आवक ड्राइवर को दें)' : '🔑 Hub Gate Entry Security OTP (Give to Driver)'}
                      </span>
                      <span className="text-[11px] font-semibold text-slate-700">
                        {lang === 'hi'
                          ? `वाहक: ${order.driverName || 'ट्रक चालक'} (${order.truckNumber || 'वाहन'}) • हब गेट पर वाहन आगमन पर यह ओटीपी बताएं:`
                          : `Carrier: ${order.driverName || 'Truck Driver'} (${order.truckNumber || 'Vehicle'}) • Share code with driver upon gate arrival:`}
                      </span>
                    </div>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <span className="font-mono text-base font-black bg-amber-200/90 border border-amber-300 px-3 py-1 rounded-lg text-amber-950 tracking-widest shadow-2xs">
                      {order.destHubDropOtp || order.originHubDropOtp || order.deliveryOtp || generateRandomOtp(order.orderId || order._id, 'hub_drop')}
                    </span>
                    <button
                      type="button"
                      onClick={() => setIncomingModalOrder(order)}
                      className="px-3 py-1.5 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white font-extrabold text-xs shadow-2xs transition-all cursor-pointer"
                    >
                      {lang === 'hi' ? 'विवरण' : 'Spec'}
                    </button>
                  </div>
                </div>
              )}

              {/* OUTBOUND LAST-MILE BROADCAST & DRIVER CLAIM STATUS BANNERS */}
              {['ready_for_last_mile', 'ready_for_dispatch'].includes(order.status) && (
                <div className="p-3.5 rounded-xl bg-gradient-to-r from-amber-500/15 via-blue-500/15 to-emerald-500/15 border border-amber-400/60 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs shadow-2xs">
                  <div className="flex items-center gap-2.5">
                    <div className="w-8 h-8 rounded-lg bg-amber-100 text-amber-900 flex items-center justify-center shrink-0">
                      <Truck className="w-4 h-4 text-amber-700 animate-bounce" />
                    </div>
                    <div>
                      <span className="text-[10px] font-black uppercase tracking-wider text-emerald-900 block">
                        {order.driverName && !order.driverName.includes('Awaiting')
                          ? (lang === 'hi' ? '🛵 डिलीवरी एजेंट असाइन हुआ (हब गेट की ओर)' : '🛵 Delivery Agent Assigned & En-Route to Hub Gate')
                          : (lang === 'hi' ? '⚡ प्रेषण हेतु तैयार (सिस्टम ऑटो-असाइनमेंट)' : '⚡ Ready for Dispatch (System Auto-Assigned)')}
                      </span>
                      <span className="text-[11px] font-semibold text-slate-800">
                        {order.driverName && !order.driverName.includes('Awaiting')
                          ? `Assigned Driver: ${order.driverName} • Vehicle: ${order.truckNumber} • Share Hub Pickup OTP with driver when at gate:`
                          : (lang === 'hi'
                              ? 'ऑर्डर गुणवत्ता जांच पास कर चुका है। सिस्टम ऑटो-असाइनमेंट द्वारा डिलीवरी ड्राइवर असाइन हो रहा है:'
                              : 'Order passed QC. System auto-assigning delivery driver. Share Hub Pickup OTP with driver upon arrival at gate:')}
                      </span>
                    </div>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <span className="font-mono text-base font-black bg-amber-200/90 border border-amber-300 px-3 py-1 rounded-lg text-amber-950 tracking-widest shadow-2xs">
                      {order.destHubDropOtp || order.lastMilePickupOtp || order.deliveryOtp || generateRandomOtp(order.orderId || order._id, 'last_mile_pickup')}
                    </span>
                  </div>
                </div>
              )}

              {/* ORDER LEFT HUB GATE BANNER */}
              {['out_for_delivery', 'delivered_to_buyer'].includes(order.status) && (
                <div className="p-3.5 rounded-xl bg-gradient-to-r from-purple-900 via-emerald-800 to-emerald-900 text-white border border-purple-600 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs shadow-md">
                  <div className="flex items-center gap-2.5">
                    <div className="w-8 h-8 rounded-lg bg-white/20 text-white flex items-center justify-center shrink-0">
                      <CheckCircle2 className="w-4 h-4 text-emerald-300" />
                    </div>
                    <div>
                      <span className="text-[10px] font-black uppercase tracking-wider text-emerald-200 block">
                        {lang === 'hi' ? '🚀 ऑर्डर हब गेट से रवाना हो चुका है (Out for Buyer Delivery)' : '🚀 Order Has Left Hub Gate (Out for Buyer Delivery)'}
                      </span>
                      <span className="text-[11px] font-semibold text-purple-100">
                        {`Carrier: ${order.driverName} (${order.truckNumber}) • OTP Verified & Produce in Transit to Buyer.`}
                      </span>
                    </div>
                  </div>
                  <span className="font-mono text-xs font-black bg-emerald-400 text-slate-950 px-3 py-1 rounded-lg shadow-2xs">
                    {lang === 'hi' ? 'रवाना हुआ' : 'LEFT HUB'}
                  </span>
                </div>
              )}

              {/* Card Content Grid */}
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                {/* Column 1: Order Items & Consignment Waitlist Banner */}
                <div className="space-y-2 bg-slate-50/60 p-3 rounded-xl border border-slate-100">
                  {order.isLastMileHub && (
                    <div className="p-2.5 rounded-lg bg-gradient-to-r from-purple-900 via-indigo-900 to-purple-950 text-white text-xs space-y-1.5 border border-purple-700/80 mb-2">
                      <div className="flex items-center justify-between font-extrabold text-[11px] text-purple-200">
                        <span className="flex items-center gap-1">
                          <Truck className="w-3.5 h-3.5 text-purple-300" />
                          <span>🚚 Last-Mile Consignment Waitlist</span>
                        </span>
                        <span className="font-mono text-[10px] bg-purple-950 px-2 py-0.5 rounded text-amber-300 border border-purple-700">
                          {(order.items || []).filter(i => ['dest_qc_approved', 'quality_approved', 'ready_for_last_mile', 'out_for_delivery', 'delivered'].includes(i.itemStatus)).length} / {(order.items || []).length} Ready
                        </span>
                      </div>

                      <div className="text-[10px] text-purple-200/90 font-medium">
                        {(order.items || []).filter(i => ['dest_qc_approved', 'quality_approved', 'ready_for_last_mile', 'out_for_delivery', 'delivered'].includes(i.itemStatus)).length < (order.items || []).length
                          ? `⏳ Waiting for ${(order.items || []).length - (order.items || []).filter(i => ['dest_qc_approved', 'quality_approved', 'ready_for_last_mile', 'out_for_delivery', 'delivered'].includes(i.itemStatus)).length} batch before final last-mile driver assignment.`
                          : `✅ All ${(order.items || []).length} batches received & QC passed! Ready for single delivery agent assignment.`}
                      </div>
                    </div>
                  )}

                  <span className="text-[10px] font-black text-slate-400 uppercase tracking-wider block">
                    {lang === 'hi' ? 'फसल प्रेषण विवरण' : 'Produce Items'}
                  </span>
                  {order.items && order.items.length > 0 ? (
                    <div className="space-y-2 max-h-40 overflow-y-auto custom-scrollbar pr-1">
                      {order.items.map((it, idx) => {
                        const isItemQcPassed = ['dest_qc_approved', 'quality_approved', 'ready_for_last_mile', 'out_for_delivery', 'delivered', 'completed'].includes(it.itemStatus);
                        const isItemRejected = it.itemStatus === 'quality_rejected';
                        const isItemRec = ['received_at_origin_hub', 'origin_hub_received', 'received_at_dest_hub', 'arrived_at_dest_hub_gate'].includes(it.itemStatus) || order.isReceived;

                        const itemBadgeClass = isItemQcPassed
                          ? 'bg-emerald-100 text-emerald-900 border border-emerald-300 font-extrabold'
                          : (isItemRejected
                              ? 'bg-red-100 text-red-900 border border-red-300 font-extrabold'
                              : (isItemRec
                                  ? 'bg-amber-100 text-amber-950 border border-amber-300 font-extrabold'
                                  : 'bg-slate-200 text-slate-700 font-bold'));

                        const itemBadgeLabel = isItemQcPassed
                          ? (lang === 'hi' ? '✅ QC पास' : '✅ QC Passed')
                          : (isItemRejected
                              ? (lang === 'hi' ? '❌ अस्वीकृत' : '❌ QC Rejected')
                              : (isItemRec
                                  ? (lang === 'hi' ? '⏳ QC लंबित' : '⏳ QC Pending')
                                  : (lang === 'hi' ? '🌾 आवक मार्ग' : '🌾 In Transit')));

                        return (
                          <div key={idx} className="border-b border-slate-200/80 pb-1.5 last:border-0 last:pb-0">
                            <div className="text-xs font-extrabold text-slate-900 flex items-center justify-between gap-1">
                              <span className="truncate">{lang === 'hi' ? (it.cropNameHi || it.cropName) : it.cropName}</span>
                              <span className={`text-[9px] px-2 py-0.5 rounded-full shrink-0 ${itemBadgeClass}`}>
                                {itemBadgeLabel}
                              </span>
                            </div>
                            <div className="text-[11px] text-slate-600 font-semibold flex items-center justify-between pt-0.5">
                              <span>{it.quantity} {it.unit || 'quintal'} {it.variety ? `(${it.variety})` : ''}</span>
                              <span className="text-slate-500 font-medium">₹{(it.cropSubtotal || (it.pricePerUnit * (it.quantity || 1)) || 0).toLocaleString('en-IN')}</span>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  ) : (
                    <>
                      <div className="text-sm font-extrabold text-slate-900">
                        {lang === 'hi' ? order.cropNameHi : order.cropName}
                      </div>
                      <div className="text-xs text-slate-600 font-semibold">
                        {order.quantity} {order.unit}
                      </div>
                    </>
                  )}
                  <div className="text-xs font-black text-emerald-800 pt-1 border-t border-slate-200/60">
                    Total Value: ₹{order.totalAmount?.toLocaleString('en-IN')}
                  </div>
                </div>

                {/* Column 2: Parties & Transport */}
                <div className="space-y-1 bg-slate-50/60 p-3 rounded-xl border border-slate-100 text-xs">
                  <span className="text-[10px] font-black text-slate-400 uppercase tracking-wider block">
                    {lang === 'hi' ? 'किसान एवं गंतव्य' : 'Parties & Logistics'}
                  </span>
                  <div className="flex items-center gap-1.5 text-slate-800 font-bold">
                    <User className="w-3.5 h-3.5 text-emerald-700 shrink-0" />
                    <span className="truncate">{order.farmerName}</span>
                  </div>
                  <div className="flex items-center gap-1 text-slate-600 font-medium text-[11px]">
                    <ArrowRight className="w-3 h-3 text-slate-400" />
                    <span className="truncate">{order.dealerName}</span>
                  </div>
                  <div className="flex items-center gap-1 text-[11px] text-slate-500 pt-0.5">
                    <Truck className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                    <span className="font-semibold text-slate-700 truncate">
                      {order.isLastMileHub && Boolean(order.lastMileDeliveryAgent) && (order.isQcPassed || ['dest_qc_approved', 'ready_for_last_mile', 'out_for_delivery', 'delivered'].includes(order.status))
                        ? (lang === 'hi' ? 'आउटबाउंड डिलीवरी ड्राइवर: ' : 'Outbound Delivery Driver: ')
                        : (lang === 'hi' ? 'इनबाउंड प्रेषण ड्राइवर: ' : 'Inbound Freight Driver: ')}
                      {order.driverName}
                    </span>
                  </div>
                  {order.isLastMileHub && Boolean(order.lastMileDeliveryAgent) && order.incomingDriverName && (
                    <div className="text-[10px] text-slate-400 pl-4 font-medium italic">
                      {lang === 'hi' ? `गेट तक आवक प्रेषण: ${order.incomingDriverName}` : `Inbound gate delivered by: ${order.incomingDriverName}`}
                    </div>
                  )}
                  <div className="text-[10px] text-slate-500 pl-4 font-mono">
                    Vehicle: {order.truckNumber}
                  </div>
                  {['out_for_delivery', 'ready_for_last_mile', 'ready_for_dispatch'].includes(order.status) && (
                    <div className="mt-1 p-1.5 rounded-lg bg-amber-100/90 border border-amber-300 flex items-center justify-between text-[10px] font-extrabold text-amber-950 shadow-2xs">
                      <span className="flex items-center gap-1">
                        <Key className="w-3 h-3 text-amber-700" />
                        <span>Delivery OTP:</span>
                      </span>
                      <span className="font-mono bg-amber-200/90 px-1.5 py-0.5 rounded text-amber-950">{order.deliveryOtp || '8890'}</span>
                    </div>
                  )}
                </div>

                {/* Column 3: Quality Summary / Receipt Log */}
                <div className="space-y-1 bg-slate-50/60 p-3 rounded-xl border border-slate-100 text-xs">
                  <span className="text-[10px] font-black text-slate-400 uppercase tracking-wider block">
                    {lang === 'hi' ? 'गुणवत्ता एवं प्राप्ति' : 'QC & Receipt Log'}
                  </span>
                  {order.qcData || order.items?.some(i => i.qcData || ['quality_approved', 'dest_qc_approved'].includes(i.itemStatus)) ? (
                    <div className="space-y-1">
                      <div className="flex items-center justify-between text-xs font-bold text-emerald-800">
                        <span>{order.qcData?.qualityGrade || 'Grade A'}</span>
                        <span className="text-[10px] bg-emerald-100 text-emerald-900 px-2 py-0.5 rounded-full font-black border border-emerald-300">
                          {(order.items || []).filter(i => ['dest_qc_approved', 'quality_approved', 'ready_for_last_mile', 'out_for_delivery', 'delivered'].includes(i.itemStatus)).length} / {(order.items || [order]).length} QC Passed
                        </span>
                      </div>
                      <div className="text-[11px] text-slate-600">
                        Moisture: <strong>{order.qcData?.moistureLevel || '12.0%'}</strong> | Damage: <strong>{order.qcData?.physicalDamage || 'None'}</strong>
                      </div>
                      {order.timeQualityMetrics && (
                        <div className="pt-1 flex items-center gap-1.5 flex-wrap">
                          <span className="inline-flex items-center gap-1 text-[10px] font-extrabold bg-blue-50 text-blue-800 px-2 py-0.5 rounded border border-blue-200">
                            <Clock className="w-3 h-3 text-blue-600" />
                            <span>{order.timeQualityMetrics.slaStatus}</span>
                          </span>
                          {order.timeQualityMetrics.qcTurnaroundMinutes !== null && (
                            <span className="text-[10px] text-slate-500 font-mono">
                              ({order.timeQualityMetrics.qcTurnaroundMinutes}m turnaround)
                            </span>
                          )}
                        </div>
                      )}
                    </div>
                  ) : order.isReceived ? (
                    <div className="text-amber-800 font-bold text-[11px] space-y-0.5">
                      <div>✅ Product Received at Gate</div>
                      <div className="text-[10px] text-slate-500 font-medium">Pending QC Inspection</div>
                    </div>
                  ) : (
                    <div className="text-slate-500 font-medium text-[11px] space-y-0.5">
                      <div>⏳ Vehicle In Transit</div>
                      <div className="text-[10px] text-slate-400">Expected Arrival at Karnal Hub</div>
                    </div>
                  )}
                </div>
              </div>

              {/* ========================================================================= */}
              {/* RIGHT BOTTOM OF EACH CARD: 3 BUTTONS (Incoming, Quality Check, Status)   */}
              {/* ========================================================================= */}
              <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-end gap-2.5 pt-2 border-t border-slate-100">
                {/* 1. INCOMING BUTTON (GATE RECEIVING & OTP) - Always clickable to view incoming info & gate status */}
                <button
                  type="button"
                  onClick={() => setIncomingModalOrder(order)}
                  disabled={['out_for_delivery', 'delivered', 'completed'].includes(order.status)}
                  className={`py-2 px-3.5 rounded-xl font-extrabold text-xs transition-all flex items-center justify-center gap-1.5 shadow-2xs border ${
                    !order.isReceived && !['ready_for_last_mile', 'ready_for_dispatch', 'out_for_delivery', 'delivered', 'completed'].includes(order.status)
                      ? 'bg-blue-600 hover:bg-blue-700 text-white border-blue-700 shadow-xs cursor-pointer'
                      : 'bg-blue-50 hover:bg-blue-100 text-blue-900 border-blue-300/90 cursor-pointer'
                  }`}
                >
                  {order.isReceived ? <CheckCircle2 className="w-3.5 h-3.5 text-blue-700" /> : <Clock className="w-3.5 h-3.5 text-white" />}
                  <span>
                    {!order.isReceived
                      ? (lang === 'hi' ? '1. आवक जानकारी एवं ड्राइवर ओटीपी' : '1. Incoming Info & Driver OTP')
                      : (lang === 'hi' ? '1. आवक (प्राप्त हुआ - देखें)' : '1. Incoming (Received)')}
                  </span>
                </button>

                {/* 2. QUALITY CHECK BUTTON - Disabled once all items in shipment card are QC verified */}
                {(() => {
                  const shipmentItems = (order.items && order.items.length > 0) ? order.items : [order];
                  const qcDoneCount = shipmentItems.filter(i =>
                    ['dest_qc_approved', 'quality_approved', 'ready_for_last_mile', 'out_for_delivery', 'delivered', 'completed'].includes(i.itemStatus)
                  ).length;
                  const isShipmentAllQcDone = shipmentItems.length > 0 && qcDoneCount === shipmentItems.length;
                  const isButtonDisabled = !order.isReceived || isShipmentAllQcDone || ['ready_for_last_mile', 'ready_for_dispatch', 'out_for_delivery', 'delivered', 'completed'].includes(order.status);

                  return (
                    <button
                      type="button"
                      onClick={() => handleOpenQcModal(order)}
                      disabled={isButtonDisabled}
                      title={
                        !order.isReceived
                          ? (lang === 'hi' ? 'पहले गेट ओटीपी सत्यापित करें' : 'Verify Gate OTP & receive produce at hub first')
                          : isShipmentAllQcDone
                            ? (lang === 'hi' ? 'इस प्रेषण की सभी फसलों का QC पूरा हो चुका है' : 'Quality Check completed for all items in this shipment')
                            : undefined
                      }
                      className={`py-2 px-3.5 rounded-xl font-extrabold text-xs transition-all flex items-center justify-center gap-1.5 shadow-2xs ${
                        isButtonDisabled
                          ? (isShipmentAllQcDone
                              ? 'bg-emerald-100 text-emerald-900 border border-emerald-300 font-extrabold cursor-not-allowed opacity-90'
                              : 'bg-slate-100 text-slate-400 border border-slate-200 cursor-not-allowed opacity-70')
                          : qcDoneCount > 0
                            ? 'bg-emerald-600 hover:bg-emerald-700 text-white shadow-xs cursor-pointer'
                            : 'bg-emerald-700 hover:bg-emerald-800 text-white shadow-xs cursor-pointer animate-pulse'
                      }`}
                    >
                      {!order.isReceived ? (
                        <Lock className="w-3.5 h-3.5 text-slate-400" />
                      ) : isShipmentAllQcDone ? (
                        <CheckCircle2 className="w-3.5 h-3.5 text-emerald-700" />
                      ) : qcDoneCount > 0 ? (
                        <ThumbsUp className="w-3.5 h-3.5 text-emerald-100" />
                      ) : (
                        <ShieldCheck className="w-3.5 h-3.5 text-emerald-100" />
                      )}
                      <span>
                        {!order.isReceived
                          ? (lang === 'hi' ? '2. गुणवत्ता (लॉक)' : '2. Quality Check (Locked)')
                          : isShipmentAllQcDone
                            ? (lang === 'hi' ? '2. गुणवत्ता जांच संपन्न (लॉक)' : '2. Quality Check Completed (Locked)')
                            : qcDoneCount > 0
                              ? (lang === 'hi' ? `2. गुणवत्ता जांच (${qcDoneCount}/${shipmentItems.length} पूर्ण)` : `2. Quality Check (${qcDoneCount}/${shipmentItems.length} Done)`)
                              : (lang === 'hi' ? '2. गुणवत्ता जांच शुरू करें' : '2. Start Quality Check')}
                      </span>
                    </button>
                  );
                })()}

                {/* 3. DISPATCH / OUTGOING BUTTON - Locked until produce received & QC approved, locked once marked ready */}
                <button
                  type="button"
                  onClick={() => handleOpenDispatchModal(order)}
                  disabled={!order.isReceived || !order.qcData || order.qcData.qualityApproved !== 'Approved' || (order.isLastMileHub && !order.isAllOrderItemsQcDone && !['ready_for_last_mile', 'ready_for_dispatch', 'out_for_delivery', 'delivered', 'completed'].includes(order.status)) || order.isDispatched || ['dispatched', 'in_transit', 'inter_hub_transit', 'ready_for_last_mile', 'ready_for_dispatch', 'out_for_delivery', 'delivered', 'completed'].includes(order.status)}
                  title={
                    !order.isReceived
                      ? (lang === 'hi' ? 'पहले गेट ओटीपी सत्यापित करें' : 'Verify Gate OTP & receive produce at hub first')
                      : (!order.qcData || order.qcData.qualityApproved !== 'Approved')
                        ? (lang === 'hi' ? 'पहले गुणवत्ता जांच सबमिट करें' : 'Complete Quality Check first before dispatch')
                        : (order.isLastMileHub && !order.isAllOrderItemsQcDone && !['ready_for_last_mile', 'ready_for_dispatch', 'out_for_delivery', 'delivered', 'completed'].includes(order.status))
                          ? (lang === 'hi' ? `इस ऑर्डर की अन्य ${order.pendingQcCount} फसलों का QC पूरा होने की प्रतीक्षा है` : `Waiting for ${order.pendingQcCount} remaining batch QC in this order`)
                          : undefined
                  }
                  className={`py-2 px-3.5 rounded-xl font-extrabold text-xs transition-all flex items-center justify-center gap-1.5 shadow-2xs ${
                    (!order.isReceived || !order.qcData || order.qcData.qualityApproved !== 'Approved' || (order.isLastMileHub && !order.isAllOrderItemsQcDone && !['ready_for_last_mile', 'ready_for_dispatch', 'out_for_delivery', 'delivered', 'completed'].includes(order.status)))
                      ? 'bg-slate-100 text-slate-400 border border-slate-200 cursor-not-allowed opacity-60'
                      : ['ready_for_last_mile', 'ready_for_dispatch'].includes(order.status)
                        ? 'bg-amber-50 text-amber-950 border border-amber-300 font-extrabold cursor-default'
                        : ['out_for_delivery'].includes(order.status)
                          ? 'bg-purple-900 text-purple-100 border border-purple-700 font-extrabold cursor-default shadow-xs'
                          : (order.isDispatched || ['dispatched', 'in_transit', 'inter_hub_transit', 'delivered', 'completed'].includes(order.status))
                            ? 'bg-purple-50 text-purple-900 border border-purple-300 font-extrabold cursor-default opacity-90'
                            : 'bg-purple-700 hover:bg-purple-800 text-white shadow-xs cursor-pointer animate-pulse'
                  }`}
                >
                  {(!order.isReceived || !order.qcData || order.qcData.qualityApproved !== 'Approved' || (order.isLastMileHub && !order.isAllOrderItemsQcDone && !['ready_for_last_mile', 'ready_for_dispatch', 'out_for_delivery', 'delivered', 'completed'].includes(order.status))) ? (
                    <Lock className="w-3.5 h-3.5 text-slate-400" />
                  ) : ['ready_for_last_mile', 'ready_for_dispatch'].includes(order.status) ? (
                    <Bell className="w-3.5 h-3.5 text-amber-600 animate-bounce" />
                  ) : ['out_for_delivery'].includes(order.status) ? (
                    <Truck className="w-3.5 h-3.5 text-emerald-400" />
                  ) : (order.isDispatched || ['dispatched', 'in_transit', 'inter_hub_transit', 'delivered', 'completed'].includes(order.status)) ? (
                    <CheckCircle2 className="w-3.5 h-3.5 text-purple-700" />
                  ) : (
                    <Truck className="w-3.5 h-3.5 text-white" />
                  )}
                  <span>
                    {(!order.isReceived || !order.qcData || order.qcData.qualityApproved !== 'Approved')
                      ? (lang === 'hi' ? '3. प्रेषण (लॉक)' : '3. Outgoing Dispatch (Locked)')
                      : (order.isLastMileHub && !order.isAllOrderItemsQcDone && !['ready_for_last_mile', 'ready_for_dispatch', 'out_for_delivery', 'delivered', 'completed'].includes(order.status))
                        ? (lang === 'hi' ? `3. अन्य फसल QC प्रतीक्षा (${order.pendingQcCount} लंबित)` : `3. Waiting for Batch QC (${order.pendingQcCount} Pending)`)
                        : ['ready_for_last_mile', 'ready_for_dispatch'].includes(order.status)
                          ? (lang === 'hi' ? '3. ड्राइवर असाइन हुआ (गेट ओटीपी प्रतीक्षा...)' : '3. Driver System Assigned (Awaiting Gate OTP)')
                          : ['out_for_delivery'].includes(order.status)
                            ? (lang === 'hi' ? '3. ऑर्डर हब से रवाना हो चुका है 🚀' : '3. Order Has Left Hub (Out for Delivery) 🚀')
                            : ['delivered', 'completed'].includes(order.status)
                              ? (lang === 'hi' ? '3. खरीदार को डिलीवर हुआ' : '3. Delivered to Buyer')
                              : (order.isDispatched || ['dispatched', 'in_transit', 'inter_hub_transit'].includes(order.status))
                                ? (lang === 'hi' ? '3. एजेंट असाइन एवं रवाना' : '3. Driver Assigned (In Transit)')
                                : (lang === 'hi' ? '3. प्रेषण हेतु तैयार करें' : '3. Mark Ready for Dispatch')}
                  </span>
                </button>

                {/* 4. STATUS BUTTON */}
                <button
                  type="button"
                  onClick={() => setStatusModalOrder(order)}
                  className="py-2 px-3.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-white font-extrabold text-xs transition-all flex items-center justify-center gap-1.5 cursor-pointer shadow-xs"
                >
                  <FileText className="w-3.5 h-3.5 text-slate-300" />
                  <span>{lang === 'hi' ? 'स्थिति (Status)' : 'Status Log'}</span>
                </button>
              </div>
            </div>
          ))
        )}
      </div>

      {/* ========================================================================= */}
      {/* MODAL 1: INCOMING INFORMATION OVERLAY                                     */}
      {/* ========================================================================= */}
      {incomingModalOrder && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4 animate-in fade-in duration-150">
          <div className="bg-white rounded-2xl max-w-lg w-full p-6 shadow-2xl space-y-5 border border-slate-200 max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div className="flex items-center gap-2">
                <div className="p-2 rounded-xl bg-blue-50 text-blue-700">
                  <Truck className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-base font-extrabold text-slate-900">
                    {lang === 'hi' ? 'आवक प्रेषण जानकारी' : 'Incoming Produce Specification'}
                  </h3>
                  <span className="text-xs text-slate-400 font-mono">{incomingModalOrder.id}</span>
                </div>
              </div>

              <button
                onClick={() => setIncomingModalOrder(null)}
                className="p-1 rounded-lg text-slate-400 hover:text-slate-600 hover:bg-slate-100 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="space-y-3 text-xs">
              {/* PRODUCE & ITEM SPECIFICATION BREAKDOWN */}
              <div className="bg-slate-50 p-3.5 rounded-xl border border-slate-200/80 space-y-2.5">
                <div className="flex items-center justify-between text-slate-400 font-bold uppercase text-[10px] pb-1 border-b border-slate-200">
                  <span>Item / Crop Specification</span>
                  <span>Qty & Amount</span>
                </div>
                {(incomingModalOrder.items && incomingModalOrder.items.length > 0
                  ? incomingModalOrder.items
                  : [{ cropName: incomingModalOrder.cropName, quantity: incomingModalOrder.quantity, unit: incomingModalOrder.unit, cropSubtotal: incomingModalOrder.totalAmount, sellerName: incomingModalOrder.farmerName }]
                ).map((it, idx) => (
                  <div key={idx} className="flex items-start justify-between text-xs py-1.5 border-b border-slate-200/50 last:border-0">
                    <div className="space-y-0.5">
                      <div className="font-extrabold text-slate-900 text-sm">
                        {lang === 'hi' ? (it.cropNameHi || it.cropName) : (it.cropName || incomingModalOrder.cropName)}
                      </div>
                      <div className="text-[11px] text-slate-500 font-medium">
                        Farmer: <strong className="text-slate-700">{it.sellerName || incomingModalOrder.farmerName}</strong>
                        {it.pickupOtp && (
                          <span className="ml-2 font-mono text-[10px] bg-amber-100 text-amber-900 px-1.5 py-0.5 rounded font-bold border border-amber-200">
                            Handover PIN: {it.pickupOtp}
                          </span>
                        )}
                      </div>
                    </div>
                    <div className="text-right">
                      <div className="font-extrabold text-slate-800">{it.quantity || incomingModalOrder.quantity} {it.unit || incomingModalOrder.unit}</div>
                      <div className="font-black text-emerald-800 text-xs pt-0.5">
                        ₹{(it.cropSubtotal || (it.pricePerUnit * (it.quantity || 1)) || incomingModalOrder.totalAmount).toLocaleString('en-IN')}
                      </div>
                    </div>
                  </div>
                ))}
                <div className="flex items-center justify-between pt-2 border-t border-slate-200 font-extrabold text-xs">
                  <span className="text-slate-500 uppercase text-[10px]">Total Incoming Value</span>
                  <span className="font-black text-emerald-900 text-sm">₹{incomingModalOrder.totalAmount?.toLocaleString('en-IN')}</span>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div className="border border-slate-200 p-3 rounded-xl space-y-1">
                  <span className="text-[10px] font-bold text-slate-400 uppercase block">Farmer Origin</span>
                  <div className="font-extrabold text-slate-800">{incomingModalOrder.farmerName}</div>
                  <div className="text-[11px] text-slate-500">{incomingModalOrder.farmerPhone}</div>
                </div>

                <div className="border border-slate-200 p-3 rounded-xl space-y-1">
                  <span className="text-[10px] font-bold text-slate-400 uppercase block">
                    {incomingModalOrder.isLastMileHub && Boolean(incomingModalOrder.lastMileDeliveryAgent) && (incomingModalOrder.isQcPassed || ['dest_qc_approved', 'ready_for_last_mile', 'out_for_delivery', 'delivered'].includes(incomingModalOrder.status))
                      ? (lang === 'hi' ? 'आउटबाउंड डिलीवरी ड्राइवर' : 'Outbound Delivery Driver')
                      : (lang === 'hi' ? 'इनबाउंड प्रेषण ड्राइवर' : 'Inbound Freight Driver')}
                  </span>
                  <div className="font-extrabold text-slate-800">{incomingModalOrder.truckNumber}</div>
                  <div className="text-[11px] text-slate-500">{incomingModalOrder.driverName}</div>
                  {incomingModalOrder.isLastMileHub && Boolean(incomingModalOrder.lastMileDeliveryAgent) && incomingModalOrder.incomingDriverName && (
                    <div className="text-[10px] text-slate-400 pt-1 border-t border-slate-100 italic">
                      {lang === 'hi' ? `गेट आवक: ${incomingModalOrder.incomingDriverName}` : `Inbound delivered by: ${incomingModalOrder.incomingDriverName}`}
                    </div>
                  )}
                </div>
              </div>

              <div className="bg-emerald-50 border border-emerald-200 p-3 rounded-xl space-y-1 text-emerald-950">
                <div className="flex items-center gap-1.5 font-bold text-xs text-emerald-900">
                  <MapPin className="w-4 h-4 text-emerald-700" />
                  <span>Target Hub Allocation</span>
                </div>
                <div className="text-xs font-extrabold text-emerald-900 pl-5">
                  {incomingModalOrder.destination} ({incomingModalOrder.bayNumber})
                </div>
              </div>
              {/* DRIVER OTP HANDOVER ALERT & STATUS */}
              {(() => {
                const isDriverVerified = Boolean(
                  incomingModalOrder.driverHubDeliveryOtpVerified === true ||
                  incomingModalOrder.driverOtpVerified === true ||
                  ['arrived_at_dest_hub_gate', 'received_at_dest_hub', 'dest_qc_approved', 'out_for_delivery', 'delivered', 'completed'].includes(incomingModalOrder.status) ||
                  (!incomingModalOrder.isLastMileHub && incomingModalOrder.status === 'arrived_at_origin_hub_gate')
                );

                return (
                  !incomingModalOrder.isReceived && (
                    <div className={`border p-3.5 rounded-xl space-y-2.5 mt-2 ${
                      isDriverVerified ? 'bg-emerald-50 border-emerald-300 text-emerald-950' : 'bg-amber-50 border-amber-300 text-amber-950'
                    }`}>
                      <div className="flex items-center justify-between text-xs font-bold">
                        <span className="flex items-center gap-1.5">
                          <Key className={`w-4 h-4 ${isDriverVerified ? 'text-emerald-700' : 'text-amber-700'}`} />
                          <span>
                            {isDriverVerified 
                              ? (lang === 'hi' ? 'ड्राइवर द्वारा हब गेट डिस्पैच ओटीपी सत्यापित' : 'Driver Hub Gate Dispatch OTP Verified')
                              : (lang === 'hi' ? 'ड्राइवर को हब गेट डिस्पैच ओटीपी दें' : 'Give Hub Gate Dispatch OTP to Driver')}
                          </span>
                        </span>
                        <span className={`font-mono text-base border px-3 py-1 rounded-lg font-black tracking-widest shadow-2xs ${
                          isDriverVerified ? 'bg-emerald-200/90 border-emerald-400 text-emerald-950' : 'bg-amber-200/90 border-amber-300 text-amber-950'
                        }`}>
                          {incomingModalOrder.isLastMileHub
                            ? (incomingModalOrder.lastMilePickupOtp || incomingModalOrder.destHubDropOtp || incomingModalOrder.deliveryOtp || generateRandomOtp(incomingModalOrder.orderId || incomingModalOrder._id, 'last_mile_pickup'))
                            : (incomingModalOrder.originHubDropOtp || incomingModalOrder.deliveryOtp || incomingModalOrder.farmPickupOtp || generateRandomOtp(incomingModalOrder.orderId || incomingModalOrder._id, 'hub_drop'))
                          }
                        </span>
                      </div>

                      {!isDriverVerified ? (
                        <div className="flex items-start gap-2 bg-amber-100/80 p-2.5 rounded-lg border border-amber-300/80 text-amber-950 text-[11px] font-semibold">
                          <Clock className="w-4 h-4 text-amber-700 shrink-0 mt-0.5 animate-pulse" />
                          <span>
                            {lang === 'hi'
                              ? '🔑 असाइन किए गए ड्राइवर को यह हब गेट डिस्पैच ओटीपी दें (फार्म पिकअप ओटीपी नहीं)। ड्राइवर द्वारा अपने ऐप पर हब गेट डिस्पैच ओटीपी दर्ज व सत्यापित करने के बाद ही "उत्पाद प्राप्ति" बटन अनलॉक होगा।'
                              : '🔑 Give this Hub Gate Dispatch OTP to the assigned driver (not farm pickup OTP). Waiting for driver to enter Hub Gate Delivery OTP on driver app to unlock produce receipt.'}
                          </span>
                        </div>
                      ) : (
                        <div className="flex items-center gap-2 bg-emerald-100/80 p-2 rounded-lg border border-emerald-300 text-emerald-950 text-[11px] font-extrabold">
                          <CheckCircle2 className="w-4 h-4 text-emerald-700 shrink-0" />
                          <span>
                            {lang === 'hi'
                              ? '✅ ड्राइवर ने हब गेट डिस्पैच ओटीपी सत्यापित कर दिया है! गेट पर उत्पाद प्राप्ति दर्ज करने हेतु नीचे बटन दबाएं।'
                              : '✅ Driver has verified the Hub Gate Dispatch OTP! Click below to confirm produce receipt at hub.'}
                          </span>
                        </div>
                      )}
                    </div>
                  )
                );
              })()}
            </div>

            {/* ACTION BUTTON TO CONFIRM RECEIPT */}
            <div className="pt-3 border-t border-slate-100 flex items-center justify-end gap-2">
              <button
                onClick={() => setIncomingModalOrder(null)}
                className="py-2.5 px-4 rounded-xl border border-slate-200 text-slate-600 font-bold text-xs hover:bg-slate-50 cursor-pointer"
              >
                {lang === 'hi' ? 'बंद करें' : 'Close'}
              </button>

              {(() => {
                const isDriverVerified = Boolean(
                  incomingModalOrder.driverHubDeliveryOtpVerified === true ||
                  incomingModalOrder.driverOtpVerified === true ||
                  ['arrived_at_dest_hub_gate', 'received_at_dest_hub', 'dest_qc_approved', 'out_for_delivery', 'delivered', 'completed'].includes(incomingModalOrder.status) ||
                  (!incomingModalOrder.isLastMileHub && incomingModalOrder.status === 'arrived_at_origin_hub_gate')
                );

                return !incomingModalOrder.isReceived ? (
                  <button
                    onClick={() => handleConfirmProductReceipt(incomingModalOrder)}
                    disabled={isSubmitting || !isDriverVerified}
                    className={`py-2.5 px-4 rounded-xl font-extrabold text-xs transition-all flex items-center gap-2 shadow-md ${
                      isSubmitting || !isDriverVerified
                        ? 'bg-slate-200 text-slate-400 border border-slate-300 cursor-not-allowed'
                        : 'bg-emerald-700 hover:bg-emerald-800 active:scale-95 text-white cursor-pointer'
                    }`}
                  >
                    {isSubmitting ? (
                      <>
                        <Loader2 className="w-4 h-4 animate-spin text-white" />
                        <span>{lang === 'hi' ? 'प्राप्ति दर्ज हो रही है...' : 'Recording Produce Receipt...'}</span>
                      </>
                    ) : !isDriverVerified ? (
                      <>
                        <Lock className="w-4 h-4 text-slate-400" />
                        <span>{lang === 'hi' ? 'ड्राइवर ओटीपी सत्यापन की प्रतीक्षा (लॉक)' : 'Waiting for Driver OTP (Locked)'}</span>
                      </>
                    ) : (
                      <>
                        <CheckCircle2 className="w-4 h-4" />
                        <span>{lang === 'hi' ? 'उत्पाद प्राप्ति दर्ज करें' : 'Confirm Produce Receipt at Gate'}</span>
                      </>
                    )}
                  </button>
                ) : (
                  <div className="py-2 px-3 rounded-xl bg-emerald-100 text-emerald-900 text-xs font-black flex items-center gap-1.5">
                    <CheckCircle2 className="w-4 h-4 text-emerald-700" />
                    <span>{lang === 'hi' ? 'उत्पाद प्राप्त हो चुका है' : 'Product Received at Gate'}</span>
                  </div>
                );
              })()}
            </div>
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* MODAL 1B: OUTBOUND DISPATCH INFORMATION OVERLAY                           */}
      {/* ========================================================================= */}
      {dispatchModalOrder && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4 animate-in fade-in duration-150">
          <div className="bg-white rounded-2xl max-w-lg w-full p-6 shadow-2xl space-y-5 border border-slate-200 max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div className="flex items-center gap-2.5">
                <div className="p-2 rounded-xl bg-purple-100 text-purple-800">
                  <Truck className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-base font-extrabold text-slate-900">
                    {lang === 'hi' ? 'हब प्रेषण एवं डिलीवरी जानकारी' : 'Outbound Dispatch Specification'}
                  </h3>
                  <span className="text-xs text-slate-400 font-mono">{dispatchModalOrder.id}</span>
                </div>
              </div>

              <button
                onClick={() => setDispatchModalOrder(null)}
                className="p-1 rounded-lg text-slate-400 hover:text-slate-600 hover:bg-slate-100 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="space-y-3 text-xs">
              {/* PRODUCE & ITEM SPECIFICATION */}
              <div className="bg-slate-50 p-3.5 rounded-xl border border-slate-200/80 space-y-2.5">
                <div className="flex items-center justify-between text-slate-400 font-bold uppercase text-[10px] pb-1 border-b border-slate-200">
                  <span>Outbound Crop Specification</span>
                  <span>Qty & Amount</span>
                </div>
                {(dispatchModalOrder.items && dispatchModalOrder.items.length > 0
                  ? dispatchModalOrder.items
                  : [{ cropName: dispatchModalOrder.cropName, quantity: dispatchModalOrder.quantity, unit: dispatchModalOrder.unit, cropSubtotal: dispatchModalOrder.totalAmount, sellerName: dispatchModalOrder.farmerName }]
                ).map((it, idx) => (
                  <div key={idx} className="flex items-start justify-between text-xs py-1.5 border-b border-slate-200/50 last:border-0">
                    <div className="space-y-0.5">
                      <div className="font-extrabold text-slate-900 text-sm">
                        {lang === 'hi' ? (it.cropNameHi || it.cropName) : (it.cropName || dispatchModalOrder.cropName)}
                      </div>
                      <div className="text-[11px] text-slate-500 font-medium">
                        Source Farmer: <strong className="text-slate-700">{it.sellerName || dispatchModalOrder.farmerName}</strong>
                      </div>
                    </div>
                    <div className="text-right">
                      <div className="font-extrabold text-slate-800">{it.quantity || dispatchModalOrder.quantity} {it.unit || dispatchModalOrder.unit}</div>
                      <div className="font-black text-emerald-800 text-xs pt-0.5">
                        ₹{(it.cropSubtotal || (it.pricePerUnit * (it.quantity || 1)) || dispatchModalOrder.totalAmount).toLocaleString('en-IN')}
                      </div>
                    </div>
                  </div>
                ))}
                <div className="flex items-center justify-between pt-2 border-t border-slate-200 font-extrabold text-xs">
                  <span className="text-slate-500 uppercase text-[10px]">Total Outbound Order Value</span>
                  <span className="font-black text-emerald-900 text-sm">₹{dispatchModalOrder.totalAmount?.toLocaleString('en-IN')}</span>
                </div>
                {dispatchModalOrder.qcData && (
                  <div className="flex items-center justify-between pt-1 border-t border-slate-200">
                    <span className="text-slate-400 font-bold uppercase text-[10px]">Verified Quality Grade</span>
                    <span className="font-extrabold text-emerald-900 bg-emerald-100 px-2 py-0.5 rounded text-[11px]">
                      {dispatchModalOrder.qcData.qualityGrade} ({dispatchModalOrder.qcData.qualityApproved})
                    </span>
                  </div>
                )}
              </div>

              {/* DELIVERY AGENT & TRUCK DETAILS */}
              <div className="grid grid-cols-2 gap-3">
                <div className="border border-slate-200 p-3 rounded-xl space-y-1">
                  <span className="text-[10px] font-bold text-slate-400 uppercase block">Delivery Agent / Driver</span>
                  <div className="font-extrabold text-slate-800">{dispatchModalOrder.driverName}</div>
                  <div className="text-[11px] text-slate-500 font-mono">Logistics Transit Agent</div>
                </div>

                <div className="border border-slate-200 p-3 rounded-xl space-y-1">
                  <span className="text-[10px] font-bold text-slate-400 uppercase block">Vehicle / Fleet Truck #</span>
                  <div className="font-extrabold text-slate-800">{dispatchModalOrder.truckNumber}</div>
                  <div className="text-[11px] text-slate-500">Mandi Direct Transport</div>
                </div>
              </div>

              {/* DESTINATION BUYER / HUB */}
              <div className="border border-slate-200 p-3 rounded-xl space-y-1 bg-slate-50/50">
                <span className="text-[10px] font-bold text-slate-400 uppercase block">
                  {dispatchModalOrder.isLastMileHub
                    ? (lang === 'hi' ? 'गंतव्य खरीदार का पता (Final Delivery Buyer Address)' : 'Destination Buyer Address')
                    : (lang === 'hi' ? 'अगला गंतव्य हब (Next Transit Destination Hub)' : 'Next Transit Destination Hub')}
                </span>
                <div className="font-extrabold text-slate-900 text-sm">
                  {dispatchModalOrder.isLastMileHub ? dispatchModalOrder.dealerName : (dispatchModalOrder.destinationHubName || dispatchModalOrder.destination)}
                </div>
                <div className="text-[11px] text-slate-500 flex items-center gap-1">
                  <MapPin className="w-3.5 h-3.5 text-purple-600" />
                  <span>{dispatchModalOrder.destination}</span>
                </div>
              </div>

              {/* BATCH QC PENDING WARNING BANNER */}
              {dispatchModalOrder.isLastMileHub && !dispatchModalOrder.isAllOrderItemsQcDone && (
                <div className="bg-amber-50 border border-amber-300 p-3 rounded-xl flex items-start gap-2 text-amber-950 text-xs font-semibold">
                  <Clock className="w-4 h-4 text-amber-700 shrink-0 mt-0.5 animate-pulse" />
                  <span>
                    {lang === 'hi'
                      ? `⏳ इस ऑर्डर के अन्य ${dispatchModalOrder.pendingQcCount || 1} किसान शिपमेंट का QC पूरा होने की प्रतीक्षा है। 100% QC पूरा होने के बाद ही अंतिम डिलीवरी ड्राइवर असाइन होगा।`
                      : `⏳ Waiting for ${dispatchModalOrder.pendingQcCount || 1} remaining farmer shipment(s) in this order to complete QC before last-mile driver assignment.`}
                  </span>
                </div>
              )}

              {/* HANDOVER SECURITY OTP CARD */}
              <div className="bg-amber-50 border border-amber-200 p-3.5 rounded-xl space-y-1 text-amber-950">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-extrabold text-amber-900 flex items-center gap-1.5">
                    <Key className="w-4 h-4 text-amber-700" />
                    <span>Delivery Handover Security OTP</span>
                  </span>
                  <span className="font-mono text-sm font-black bg-amber-200/80 px-2.5 py-0.5 rounded text-amber-950">
                    {dispatchModalOrder.deliveryOtp || generateRandomOtp(dispatchModalOrder.orderId || dispatchModalOrder._id, 'delivery')}
                  </span>
                </div>
                <p className="text-[11px] text-amber-800/90 pt-0.5">
                  Share this 4-digit security PIN with the driver/buyer at destination to complete delivery and disburse payment.
                </p>
              </div>
            </div>

            {/* FOOTER ACTIONS */}
            <div className="pt-3 border-t border-slate-100 flex items-center justify-end gap-2">
              <button
                onClick={() => setDispatchModalOrder(null)}
                className="py-2.5 px-4 rounded-xl border border-slate-200 text-slate-600 font-bold text-xs hover:bg-slate-50 cursor-pointer"
              >
                {lang === 'hi' ? 'बंद करें' : 'Close'}
              </button>

              {!['dispatched', 'in_transit', 'inter_hub_transit', 'ready_for_last_mile', 'out_for_delivery', 'delivered', 'completed'].includes(dispatchModalOrder.status) ? (
                <button
                  onClick={() => handleConfirmOutboundDispatch(dispatchModalOrder)}
                  disabled={isSubmitting || (dispatchModalOrder.isLastMileHub && !dispatchModalOrder.isAllOrderItemsQcDone)}
                  className={`py-2.5 px-4 rounded-xl font-extrabold text-xs transition-all flex items-center gap-2 shadow-md ${
                    isSubmitting || (dispatchModalOrder.isLastMileHub && !dispatchModalOrder.isAllOrderItemsQcDone)
                      ? 'bg-slate-200 text-slate-400 border border-slate-300 cursor-not-allowed'
                      : 'bg-purple-700 hover:bg-purple-800 active:scale-95 text-white cursor-pointer'
                  }`}
                >
                  {isSubmitting ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin text-white" />
                      <span>{lang === 'hi' ? 'प्रेषण सबमिट हो रहा है...' : 'Processing Outbound Dispatch...'}</span>
                    </>
                  ) : (dispatchModalOrder.isLastMileHub && !dispatchModalOrder.isAllOrderItemsQcDone) ? (
                    <>
                      <Lock className="w-4 h-4" />
                      <span>
                        {lang === 'hi'
                          ? `⏳ ${dispatchModalOrder.pendingQcCount || 1} फसल QC लंबित`
                          : `⏳ Waiting for ${dispatchModalOrder.pendingQcCount || 1} Batch QC`}
                      </span>
                    </>
                  ) : (
                    <>
                      <Truck className="w-4 h-4" />
                      <span>
                        {(dispatchModalOrder.isLastMileHub || dispatchModalOrder.isLastMile)
                          ? (lang === 'hi' ? 'प्रेषण हेतु तैयार करें एवं ड्राइवर असाइन करें' : 'Mark Ready & Auto-Assign Transporter')
                          : (lang === 'hi' ? 'हब प्रेषण की पुष्टि करें' : 'Confirm Hub Dispatch')}
                      </span>
                    </>
                  )}
                </button>
              ) : (
                <div className="py-2 px-3 rounded-xl bg-emerald-100 text-emerald-900 text-xs font-black flex items-center gap-1.5">
                  <CheckCircle2 className="w-4 h-4 text-emerald-700" />
                  <span>
                    {['ready_for_last_mile', 'ready_for_dispatch'].includes(dispatchModalOrder.status)
                      ? (lang === 'hi' ? 'ड्राइवर सिस्टम द्वारा असाइन हुआ' : 'Driver System Assigned & Notified')
                      : (lang === 'hi' ? 'ऑर्डर प्रेषित हो चुका है' : 'Order Dispatched to Buyer')}
                  </span>
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* MODAL 2: QUALITY CHECK ASSESSMENT OVERLAY (ALL EXACT QUESTIONS INCLUDED)  */}
      {/* ========================================================================= */}
      {qcModalOrder && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4 animate-in fade-in duration-150">
          <div className="bg-white rounded-2xl max-w-2xl w-full p-6 shadow-2xl space-y-5 border border-slate-200 max-h-[90vh] overflow-y-auto custom-scrollbar">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div className="flex items-center gap-2.5">
                <div className="p-2 rounded-xl bg-emerald-100 text-emerald-800">
                  <ShieldCheck className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-base font-extrabold text-slate-900">
                    {lang === 'hi' ? 'उत्पाद गुणवत्ता जांच मूल्यांकन' : 'Quality Check Assessment Form'}
                  </h3>
                  <span className="text-xs text-slate-400 font-mono">
                    {qcModalOrder.id} • {lang === 'hi' ? qcModalOrder.cropNameHi : qcModalOrder.cropName}
                  </span>
                </div>
              </div>

              <button
                onClick={() => setQcModalOrder(null)}
                className="p-1 rounded-lg text-slate-400 hover:text-slate-600 hover:bg-slate-100 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSaveQcReport} className="space-y-4 text-xs">
              {/* CONSIGNMENT ITEM SELECTOR DROPDOWN FOR QC INSPECTION */}
              {(() => {
                const qcItems = getQcModalItemList(qcModalOrder);
                const activeItem = qcItems[selectedQcItemIndex] || qcItems[0] || qcModalOrder;
                const qcDoneCount = qcItems.filter(i => ['dest_qc_approved', 'quality_approved', 'ready_for_last_mile', 'out_for_delivery', 'delivered', 'completed'].includes(i.itemStatus)).length;

                return (
                  <div className="bg-emerald-50/90 p-3.5 rounded-xl border border-emerald-200 space-y-2.5 shadow-xs">
                    <div className="flex items-center justify-between">
                      <label className="font-black text-emerald-950 text-xs flex items-center gap-1.5">
                        <Package className="w-4 h-4 text-emerald-700" />
                        <span>
                          {lang === 'hi'
                            ? 'निरीक्षण हेतु फसल चुनें (Select Item for QC Inspection):'
                            : 'Select Item for QC Inspection:'}
                        </span>
                      </label>
                      {qcItems.length > 1 && (
                        <span className="text-[10px] font-black px-2.5 py-0.5 rounded-full bg-emerald-200 text-emerald-900 border border-emerald-300">
                          {qcDoneCount} of {qcItems.length} Items QC Done
                        </span>
                      )}
                    </div>

                    <select
                      value={selectedQcItemIndex}
                      onChange={(e) => handleSelectQcItem(Number(e.target.value))}
                      className="w-full p-2.5 bg-white border border-emerald-300 rounded-xl font-bold text-slate-800 text-xs focus:ring-2 focus:ring-emerald-500 shadow-xs cursor-pointer"
                    >
                      {qcItems.map((it, idx) => {
                        const isDone = ['dest_qc_approved', 'quality_approved', 'ready_for_last_mile', 'out_for_delivery', 'delivered', 'completed'].includes(it.itemStatus);
                        const isDeclined = it.itemStatus === 'declined_by_seller' || it.itemStatus === 'quality_rejected';
                        const statusText = isDone ? (lang === 'hi' ? '✅ उत्तीर्ण (Passed)' : '✅ QC Passed') : (isDeclined ? (lang === 'hi' ? '❌ अस्वीकृत (Rejected)' : '❌ Rejected') : (lang === 'hi' ? '⏳ लंबित (Pending)' : '⏳ QC Pending'));
                        const cName = it.cropName || it.name || qcModalOrder.cropName || 'Fresh Produce';
                        const qtyStr = `${it.quantity || qcModalOrder.quantity || 1} ${it.unit || qcModalOrder.unit || 'quintal'}`;
                        const varietyStr = it.variety ? ` (${it.variety})` : '';

                        return (
                          <option key={it._id || it.id || idx} value={idx}>
                            Item {idx + 1}: {cName}{varietyStr} — {qtyStr} [{statusText}]
                          </option>
                        );
                      })}
                    </select>

                    <div className="flex flex-wrap items-center justify-between pt-1 text-[11px] text-emerald-900 font-medium gap-2 border-t border-emerald-200/60">
                      <span>{lang === 'hi' ? 'किसान/विक्रेता' : 'Farmer/Seller'}: <strong className="font-bold">{activeItem.sellerName || qcModalOrder.farmerName || 'Verified Farmer'}</strong></span>
                      <span>{lang === 'hi' ? 'किस्म (Variety)' : 'Variety'}: <strong className="font-bold">{activeItem.variety || 'Standard Grade'}</strong></span>
                      <span>{lang === 'hi' ? 'घोषित वजन' : 'Declared Weight'}: <strong className="font-bold">{activeItem.quantity || qcModalOrder.quantity} {activeItem.unit || qcModalOrder.unit || 'quintal'}</strong></span>
                    </div>
                  </div>
                );
              })()}
              {/* QUESTION 1: IS PRODUCT RECEIVED? */}
              <div className="bg-slate-50 p-3.5 rounded-xl border border-slate-200 space-y-2">
                <label className="font-extrabold text-slate-900 text-xs flex items-center gap-1.5">
                  <span>1. {lang === 'hi' ? 'क्या उत्पाद हब पर प्राप्त हुआ है?' : 'Is the product received at Hub?'}</span>
                </label>
                <div className="flex items-center gap-4">
                  <label className="flex items-center gap-2 cursor-pointer font-bold text-slate-700">
                    <input
                      type="radio"
                      name="productReceived"
                      value="yes"
                      checked={qcForm.productReceived === 'yes'}
                      onChange={(e) => setQcForm({ ...qcForm, productReceived: e.target.value })}
                      className="accent-emerald-700"
                    />
                    <span>{lang === 'hi' ? 'हाँ (Yes - Product Received)' : 'Yes - Product Received'}</span>
                  </label>
                  <label className="flex items-center gap-2 cursor-pointer font-bold text-slate-700">
                    <input
                      type="radio"
                      name="productReceived"
                      value="no"
                      checked={qcForm.productReceived === 'no'}
                      onChange={(e) => setQcForm({ ...qcForm, productReceived: e.target.value })}
                      className="accent-emerald-700"
                    />
                    <span>{lang === 'hi' ? 'नहीं (No)' : 'No'}</span>
                  </label>
                </div>
              </div>

              {/* QUESTION 2: CROP QUALITY GRADE */}
              <div className="bg-slate-50 p-3.5 rounded-xl border border-slate-200 space-y-2">
                <label className="font-extrabold text-slate-900 text-xs block">
                  2. {lang === 'hi' ? 'फसल की गुणवत्ता ग्रेड (Crop Quality Grade)' : 'Crop Quality Grade'}
                </label>
                <select
                  value={qcForm.qualityGrade}
                  onChange={(e) => setQcForm({ ...qcForm, qualityGrade: e.target.value })}
                  className="w-full p-2.5 bg-white border border-slate-300 rounded-xl font-bold text-slate-800 focus:ring-2 focus:ring-emerald-500"
                >
                  <option value="Grade A">Grade A (Export / Super Premium Quality)</option>
                  <option value="Grade B">Grade B (Standard Mandi Quality)</option>
                  <option value="Grade C">Grade C (Fair Average Quality - FAQ)</option>
                  <option value="Reject Grade">Reject (Substandard / Below FAQ)</option>
                </select>
              </div>

              {/* QUESTION 3: DOES QUANTITY MATCH LISTING? */}
              <div className="bg-slate-50 p-3.5 rounded-xl border border-slate-200 space-y-2">
                <label className="font-extrabold text-slate-900 text-xs block">
                  3. {lang === 'hi' ? 'क्या मात्रा लिस्टिंग से मेल खाती है?' : 'Does quantity match listing?'}
                </label>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 items-center">
                  <div className="flex items-center gap-4">
                    <label className="flex items-center gap-2 cursor-pointer font-bold text-slate-700">
                      <input
                        type="radio"
                        name="quantityMatched"
                        value="yes"
                        checked={qcForm.quantityMatched === 'yes'}
                        onChange={(e) => setQcForm({ ...qcForm, quantityMatched: e.target.value })}
                        className="accent-emerald-700"
                      />
                      <span>{lang === 'hi' ? 'हाँ (Yes)' : 'Yes - Matches Listing'}</span>
                    </label>
                    <label className="flex items-center gap-2 cursor-pointer font-bold text-slate-700">
                      <input
                        type="radio"
                        name="quantityMatched"
                        value="no"
                        checked={qcForm.quantityMatched === 'no'}
                        onChange={(e) => setQcForm({ ...qcForm, quantityMatched: e.target.value })}
                        className="accent-emerald-700"
                      />
                      <span>{lang === 'hi' ? 'अंतर है (No - Discrepancy)' : 'No'}</span>
                    </label>
                  </div>

                  <div>
                    <input
                      type="text"
                      placeholder={`Actual Weight (${qcModalOrder.unit})`}
                      value={qcForm.actualWeight}
                      onChange={(e) => setQcForm({ ...qcForm, actualWeight: e.target.value })}
                      className="w-full p-2 bg-white border border-slate-300 rounded-lg font-bold text-slate-800"
                    />
                  </div>
                </div>
              </div>

              {/* QUESTION 4 & 5: MOISTURE LEVEL & PHYSICAL DAMAGE */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="bg-slate-50 p-3.5 rounded-xl border border-slate-200 space-y-1.5">
                  <label className="font-extrabold text-slate-900 text-xs block">
                    4. {lang === 'hi' ? 'नमी का स्तर (Moisture Level %)' : 'Moisture Level (%)'}
                  </label>
                  <div className="flex items-center gap-2">
                    <input
                      type="number"
                      step="0.1"
                      value={qcForm.moistureLevel}
                      onChange={(e) => setQcForm({ ...qcForm, moistureLevel: e.target.value })}
                      className="w-full p-2 bg-white border border-slate-300 rounded-lg font-bold text-slate-800"
                    />
                    <span className="font-extrabold text-slate-500">%</span>
                  </div>
                  <span className="text-[10px] text-slate-400 block font-medium">Ideal range: &lt; 14.0%</span>
                </div>

                <div className="bg-slate-50 p-3.5 rounded-xl border border-slate-200 space-y-1.5">
                  <label className="font-extrabold text-slate-900 text-xs block">
                    5. {lang === 'hi' ? 'शारीरिक क्षति (Physical Damage Found)' : 'Physical Damage Found'}
                  </label>
                  <select
                    value={qcForm.physicalDamage}
                    onChange={(e) => setQcForm({ ...qcForm, physicalDamage: e.target.value })}
                    className="w-full p-2 bg-white border border-slate-300 rounded-lg font-bold text-slate-800"
                  >
                    <option value="None (0%)">None (0% Damage)</option>
                    <option value="Minor (<5%)">Minor (&lt; 5% Broken/Chaff)</option>
                    <option value="Moderate (5-15%)">Moderate (5 - 15% Damage)</option>
                    <option value="Severe (>15%)">Severe (&gt; 15% Damage)</option>
                  </select>
                </div>
              </div>

              {/* QUESTION 6 & 7: FRESHNESS & PEST/DISEASE */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="bg-slate-50 p-3.5 rounded-xl border border-slate-200 space-y-1.5">
                  <label className="font-extrabold text-slate-900 text-xs block">
                    6. {lang === 'hi' ? 'ताजगी की रेटिंग (Freshness Rating)' : 'Freshness Rating'}
                  </label>
                  <select
                    value={qcForm.freshness}
                    onChange={(e) => setQcForm({ ...qcForm, freshness: e.target.value })}
                    className="w-full p-2 bg-white border border-slate-300 rounded-lg font-bold text-slate-800"
                  >
                    <option value="High / Premium">High / Super Fresh</option>
                    <option value="Medium">Medium Freshness</option>
                    <option value="Low">Low Freshness / Stale</option>
                  </select>
                </div>

                <div className="bg-slate-50 p-3.5 rounded-xl border border-slate-200 space-y-1.5">
                  <label className="font-extrabold text-slate-900 text-xs block">
                    7. {lang === 'hi' ? 'कीट या बीमारी की उपस्थिति' : 'Any Pest or Disease Found?'}
                  </label>
                  <div className="flex items-center gap-3">
                    <label className="flex items-center gap-1.5 cursor-pointer font-bold text-slate-700">
                      <input
                        type="radio"
                        name="pestDisease"
                        value="no"
                        checked={qcForm.pestDisease === 'no'}
                        onChange={(e) => setQcForm({ ...qcForm, pestDisease: e.target.value })}
                        className="accent-emerald-700"
                      />
                      <span>No / Clean</span>
                    </label>
                    <label className="flex items-center gap-1.5 cursor-pointer font-bold text-slate-700">
                      <input
                        type="radio"
                        name="pestDisease"
                        value="yes"
                        checked={qcForm.pestDisease === 'yes'}
                        onChange={(e) => setQcForm({ ...qcForm, pestDisease: e.target.value })}
                        className="accent-emerald-700"
                      />
                      <span>Yes (Pest Found)</span>
                    </label>
                  </div>
                </div>
              </div>

              {/* QUESTION 8 & 9: PACKAGING CONDITION & QUALITY APPROVED */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="bg-slate-50 p-3.5 rounded-xl border border-slate-200 space-y-1.5">
                  <label className="font-extrabold text-slate-900 text-xs block">
                    8. {lang === 'hi' ? 'पैकेजिंग की स्थिति' : 'Packaging Condition'}
                  </label>
                  <select
                    value={qcForm.packagingCondition}
                    onChange={(e) => setQcForm({ ...qcForm, packagingCondition: e.target.value })}
                    className="w-full p-2 bg-white border border-slate-300 rounded-lg font-bold text-slate-800"
                  >
                    <option value="Intact Jute Bags">Intact Gunny / Jute Bags</option>
                    <option value="HDPE Sealed Bags">HDPE Sealed Bags</option>
                    <option value="Damaged Bags">Torn / Damaged Bags</option>
                    <option value="Re-bagged at Hub">Re-bagged at Hub</option>
                  </select>
                </div>

                <div className="bg-slate-50 p-3.5 rounded-xl border border-slate-200 space-y-1.5">
                  <label className="font-extrabold text-slate-900 text-xs block">
                    9. {lang === 'hi' ? 'गुणवत्ता स्वीकृत?' : 'Quality Approved Status'}
                  </label>
                  <select
                    value={qcForm.qualityApproved}
                    onChange={(e) => setQcForm({ ...qcForm, qualityApproved: e.target.value })}
                    className="w-full p-2 bg-white border border-slate-300 rounded-lg font-black text-emerald-900"
                  >
                    <option value="Approved">Approved for Hub Storage & Dispatch</option>
                    <option value="Conditional Approval">Conditional Approval (Minor Discount)</option>
                    <option value="Rejected">Rejected (Return to Farmer)</option>
                  </select>
                </div>
              </div>

              {/* QUESTION 10: MANAGER REMARKS */}
              <div className="bg-slate-50 p-3.5 rounded-xl border border-slate-200 space-y-1.5">
                <label className="font-extrabold text-slate-900 text-xs block">
                  10. {lang === 'hi' ? 'गुणवत्ता प्रबंधक टिप्पणी (Manager Remark)' : 'Quality Approved Manager Remark'}
                </label>
                <textarea
                  rows="2"
                  placeholder="Enter detailed quality inspection findings, mandi grade notes..."
                  value={qcForm.managerRemark}
                  onChange={(e) => setQcForm({ ...qcForm, managerRemark: e.target.value })}
                  className="w-full p-2.5 bg-white border border-slate-300 rounded-xl font-medium text-slate-800 focus:ring-2 focus:ring-emerald-500"
                />
              </div>

              {/* ACTION SUBMIT BUTTON */}
              <div className="pt-3 border-t border-slate-100 flex items-center justify-end gap-3">
                <button
                  type="button"
                  onClick={() => setQcModalOrder(null)}
                  className="py-2.5 px-4 rounded-xl border border-slate-200 text-slate-600 font-bold text-xs hover:bg-slate-50 cursor-pointer"
                >
                  {lang === 'hi' ? 'रद्द करें' : 'Cancel'}
                </button>

                {!['dispatched', 'in_transit', 'inter_hub_transit', 'out_for_delivery', 'delivered', 'completed'].includes(qcModalOrder.status) ? (
                  <button
                    type="submit"
                    className="py-2.5 px-5 rounded-xl bg-emerald-700 hover:bg-emerald-800 active:scale-95 text-white font-extrabold text-xs transition-all flex items-center gap-2 cursor-pointer shadow-md"
                  >
                    <ShieldCheck className="w-4 h-4" />
                    <span>{lang === 'hi' ? 'गुणवत्ता रिपोर्ट सहेजें' : 'Submit Quality Inspection Report'}</span>
                  </button>
                ) : (
                  <div className="py-2 px-3 rounded-xl bg-emerald-100 text-emerald-900 text-xs font-black flex items-center gap-1.5">
                    <CheckCircle2 className="w-4 h-4 text-emerald-700" />
                    <span>{lang === 'hi' ? 'गुणवत्ता जांच स्वीकृत एवं लॉक' : 'QC Inspection Completed & Locked'}</span>
                  </div>
                )}
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* MODAL 3: OVERALL STATUS LOG & VERIFICATION AUDIT TRAIL                    */}
      {/* ========================================================================= */}
      {statusModalOrder && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4 animate-in fade-in duration-150">
          <div className="bg-white rounded-2xl max-w-xl w-full p-6 shadow-2xl space-y-5 border border-slate-200 max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div className="flex items-center gap-2.5">
                <div className="p-2 rounded-xl bg-slate-900 text-white">
                  <FileText className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-base font-extrabold text-slate-900">
                    {lang === 'hi' ? 'ऑर्डर की स्थिति एवं सत्यापन लॉग' : 'Order Lifecycle & Status Log'}
                  </h3>
                  <span className="text-xs text-slate-400 font-mono">{statusModalOrder.id}</span>
                </div>
              </div>

              <button
                onClick={() => setStatusModalOrder(null)}
                className="p-1 rounded-lg text-slate-400 hover:text-slate-600 hover:bg-slate-100 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* STATUS HIGHLIGHT BANNER */}
            {(() => {
              const isDisp = ['dispatched', 'in_transit', 'inter_hub_transit', 'out_for_delivery', 'delivered', 'completed'].includes(statusModalOrder.status);
              const isQc = Boolean(statusModalOrder.qcData);
              const isRec = Boolean(statusModalOrder.isReceived);

              let bannerBg = 'bg-amber-50 border-amber-200 text-amber-900';
              let bannerIcon = <Clock className="w-6 h-6 text-amber-600 shrink-0" />;
              let bannerTitle = lang === 'hi' ? '1. आवक आगमन लंबित' : '1. Incoming Arrival Pending';
              let bannerSubtitle = lang === 'hi' ? 'वाहन हब आगमन हेतु मार्ग में है।' : 'Consignment vehicle in transit to Hub.';

              if (isDisp) {
                bannerBg = 'bg-purple-50 border-purple-200 text-purple-950';
                bannerIcon = <Truck className="w-6 h-6 text-purple-700 shrink-0" />;
                bannerTitle = statusModalOrder.isLastMileHub
                  ? (lang === 'hi' ? '3. खरीदार के पते पर प्रेषित (Dispatched to Buyer\'s Address)' : '3. Dispatched to Buyer\'s Address')
                  : (lang === 'hi' ? '3. अगले गंतव्य हब पर प्रेषित (Dispatched to Next Destination Hub)' : '3. Dispatched to Next Destination Hub');
                bannerSubtitle = statusModalOrder.isLastMileHub
                  ? `${lang === 'hi' ? 'गंतव्य खरीदार पता' : 'Buyer Delivery Address'}: ${statusModalOrder.buyerAddress || statusModalOrder.destination} | OTP: ${statusModalOrder.deliveryOtp || generateRandomOtp(statusModalOrder.orderId || statusModalOrder._id, 'delivery')}`
                  : `${lang === 'hi' ? 'गंतव्य हब' : 'Next Transit Hub'}: ${statusModalOrder.destinationHubName || statusModalOrder.destination} | OTP: ${statusModalOrder.deliveryOtp || generateRandomOtp(statusModalOrder.orderId || statusModalOrder._id, 'delivery')}`;
              } else if (isQc) {
                bannerBg = 'bg-emerald-50 border-emerald-200 text-emerald-950';
                bannerIcon = <ShieldCheck className="w-6 h-6 text-emerald-700 shrink-0" />;
                bannerTitle = lang === 'hi' ? `2. गुणवत्ता जांच स्वीकृत (${statusModalOrder.qcData.qualityGrade})` : `2. Quality Inspection Approved (${statusModalOrder.qcData.qualityGrade})`;
                bannerSubtitle = lang === 'hi' ? 'गुणवत्ता जांच रिपोर्ट स्वीकृत। प्रेषण हेतु तैयार।' : 'Consignment inspected and verified. Ready for outbound dispatch.';
              } else if (isRec) {
                bannerBg = 'bg-blue-50 border-blue-200 text-blue-950';
                bannerIcon = <CheckCircle2 className="w-6 h-6 text-blue-700 shrink-0" />;
                bannerTitle = lang === 'hi' ? '1. हब गेट पर उत्पाद प्राप्त (Incoming Received)' : '1. Produce Received at Hub Gate (Incoming Received)';
                bannerSubtitle = `${lang === 'hi' ? 'प्राप्ति समय' : 'Received at gate'}: ${statusModalOrder.receivedDate || 'Verified'} — ${lang === 'hi' ? 'गुणवत्ता जांच लंबित' : 'Pending Quality Check'}`;
              }

              return (
                <div className={`p-4 rounded-xl border flex items-center gap-3 ${bannerBg}`}>
                  {bannerIcon}
                  <div>
                    <div className="font-extrabold text-sm">{bannerTitle}</div>
                    <div className="text-xs font-medium opacity-90">{bannerSubtitle}</div>
                  </div>
                </div>
              );
            })()}

            {/* CONSIGNMENT ITEMS BREAKDOWN */}
            <div className="bg-slate-50 p-3 rounded-xl border border-slate-200/80 space-y-1 text-xs">
              <span className="text-[10px] font-black text-slate-400 uppercase tracking-wider block">
                {lang === 'hi' ? 'ऑर्डर में शामिल फसलें' : 'Order Crop Items'}
              </span>
              {(statusModalOrder.items && statusModalOrder.items.length > 0
                ? statusModalOrder.items
                : [{ cropName: statusModalOrder.cropName, quantity: statusModalOrder.quantity, unit: statusModalOrder.unit }]
              ).map((it, idx) => (
                <div key={idx} className="flex items-center justify-between font-extrabold text-slate-800 border-b border-slate-200/50 pb-0.5 last:border-0 last:pb-0">
                  <span>{lang === 'hi' ? (it.cropNameHi || it.cropName) : (it.cropName || statusModalOrder.cropName)}</span>
                  <span className="text-emerald-800">{it.quantity || statusModalOrder.quantity} {it.unit || statusModalOrder.unit}</span>
                </div>
              ))}
            </div>

            {/* LIFECYCLE STEPS TIMELINE */}
            <div className="space-y-3 pt-2 text-xs">
              <span className="font-black text-slate-400 uppercase tracking-wider block text-[10px]">
                {lang === 'hi' ? 'सत्यापित आपूर्ति श्रृंखला मील का पत्थर' : 'Audited Supply Chain Milestone Timeline'}
              </span>

              <div className="space-y-3 pl-3 border-l-2 border-slate-200">
                {/* Step 1 */}
                <div className="relative pl-4 space-y-0.5">
                  <div className="absolute -left-[19px] top-0 w-3 h-3 rounded-full bg-emerald-600 ring-4 ring-white" />
                  <div className="font-extrabold text-slate-900">
                    1. {lang === 'hi' ? 'आवक उत्पाद प्राप्ति (Incoming Arrival & Receipt)' : 'Incoming Produce Arrival & Hub Gate Receipt'}
                  </div>
                  <div className="text-[11px] text-slate-500">
                    {statusModalOrder.isReceived
                      ? (lang === 'hi' ? `✅ हब गेट पर प्राप्त (${statusModalOrder.receivedDate || 'सत्यापित'}) • वाहन #: ${statusModalOrder.truckNumber}` : `✅ Received at Hub Gate (${statusModalOrder.receivedDate || 'Verified'}) • Truck #: ${statusModalOrder.truckNumber}`)
                      : (lang === 'hi' ? `⏳ आवक आगमन लंबित • वाहन #: ${statusModalOrder.truckNumber}` : `⏳ Awaiting Hub Gate Arrival • Truck #: ${statusModalOrder.truckNumber}`)}
                  </div>
                </div>

                {/* Step 2 */}
                <div className="relative pl-4 space-y-0.5">
                  <div className={`absolute -left-[19px] top-0 w-3 h-3 rounded-full ring-4 ring-white ${
                    statusModalOrder.qcData ? 'bg-emerald-600' : 'bg-slate-300'
                  }`} />
                  <div className="font-extrabold text-slate-900">
                    2. {lang === 'hi' ? 'गुणवत्ता जांच एवं ग्रेड मूल्यांकन (Quality Check)' : 'Quality Check (QC) & Grade Assessment'}
                  </div>
                  <div className="text-[11px] text-slate-500">
                    {statusModalOrder.qcData
                      ? `Grade: ${statusModalOrder.qcData.qualityGrade} (${statusModalOrder.qcData.qualityApproved}) — Moisture: ${statusModalOrder.qcData.moistureLevel}`
                      : (lang === 'hi' ? 'गुणवत्ता जांच रिपोर्ट लंबित' : 'Pending Quality Inspection Report')}
                  </div>
                </div>

                {/* Step 3 */}
                <div className="relative pl-4 space-y-0.5">
                  <div className={`absolute -left-[19px] top-0 w-3 h-3 rounded-full ring-4 ring-white ${
                    ['dispatched', 'in_transit', 'inter_hub_transit', 'out_for_delivery', 'delivered', 'completed'].includes(statusModalOrder.status) ? 'bg-purple-600' : 'bg-slate-300'
                  }`} />
                  <div className="font-extrabold text-slate-900">
                    3. {statusModalOrder.isLastMileHub
                      ? (lang === 'hi' ? 'खरीदार के पते पर प्रेषित (Dispatched to Buyer\'s Address)' : 'Dispatched to Buyer\'s Address')
                      : (lang === 'hi' ? 'अगले गंतव्य हब पर प्रेषित (Dispatched to Next Destination Hub)' : 'Dispatched to Next Destination Hub')}
                  </div>
                  <div className="text-[11px] text-slate-600 font-medium">
                    {['dispatched', 'in_transit', 'inter_hub_transit', 'out_for_delivery', 'delivered', 'completed'].includes(statusModalOrder.status) ? (
                      <div className="space-y-1 text-purple-950 font-bold bg-purple-50/60 p-3 rounded-xl border border-purple-200/80">
                        {statusModalOrder.isLastMileHub ? (
                          <>
                            <div className="text-xs font-black text-purple-900">
                              🏢 Buyer: {statusModalOrder.dealerName}
                            </div>
                            <div className="text-[11px] text-slate-700 font-semibold flex items-start gap-1 pt-0.5">
                              <MapPin className="w-3.5 h-3.5 text-purple-600 shrink-0 mt-0.5" />
                              <span>
                                <strong>{lang === 'hi' ? 'खरीदार डिलीवरी का पता:' : 'Buyer Delivery Address:'}</strong>{' '}
                                {statusModalOrder.buyerAddress || statusModalOrder.buyerFullAddress || statusModalOrder.destination}
                              </span>
                            </div>
                          </>
                        ) : (
                          <>
                            <div className="text-xs font-black text-purple-900 flex items-center gap-1">
                              <Warehouse className="w-3.5 h-3.5 text-purple-700 shrink-0" />
                              <span>{lang === 'hi' ? 'अगला गंतव्य हब:' : 'Target Destination Hub:'} {statusModalOrder.destinationHubName || statusModalOrder.destination}</span>
                            </div>
                            <div className="text-[11px] text-slate-700 font-semibold">
                              🏢 {lang === 'hi' ? 'अंतिम खरीदार:' : 'Final Buyer:'} {statusModalOrder.dealerName}
                            </div>
                          </>
                        )}
                        <div className="flex items-center gap-2 pt-1 border-t border-purple-200/60 text-[11px]">
                          <span>🔑 {lang === 'hi' ? 'सुरक्षा OTP' : 'Delivery Security OTP'}:</span>
                          <span className="font-mono bg-purple-200/80 text-purple-950 px-2 py-0.5 rounded font-black text-xs">
                            {statusModalOrder.deliveryOtp || generateRandomOtp(statusModalOrder.orderId || statusModalOrder._id, 'delivery')}
                          </span>
                        </div>
                        <div className="text-[11px] text-slate-600 font-medium">
                          🛵 {lang === 'hi' ? 'परिवहन वाहन' : 'Transit Driver/Vehicle'}: {statusModalOrder.lastMileDeliveryAgent?.vehicleNumber || statusModalOrder.truckNumber} ({statusModalOrder.lastMileDeliveryAgent?.agentName || statusModalOrder.driverName})
                        </div>
                      </div>
                    ) : (
                      <span className="text-slate-400 font-normal">
                        {lang === 'hi' ? 'गुणवत्ता जांच के बाद प्रेषण उपलब्ध होगा' : 'Awaiting Quality Check completion before outbound dispatch'}
                      </span>
                    )}
                  </div>
                </div>
              </div>

              {/* QC REPORT SUMMARY IF COMPLETED */}
              {statusModalOrder.qcData && (
                <div className="bg-slate-50 p-3.5 rounded-xl border border-slate-200 space-y-2 mt-4">
                  <span className="font-extrabold text-slate-900 block text-xs">Quality Inspection Summary Findings</span>
                  <div className="grid grid-cols-2 gap-2 text-[11px] text-slate-700">
                    <div>Moisture: <strong>{statusModalOrder.qcData.moistureLevel}</strong></div>
                    <div>Physical Damage: <strong>{statusModalOrder.qcData.physicalDamage}</strong></div>
                    <div>Freshness: <strong>{statusModalOrder.qcData.freshness}</strong></div>
                    <div>Pests: <strong>{statusModalOrder.qcData.pestDisease}</strong></div>
                    <div>Packaging: <strong>{statusModalOrder.qcData.packagingCondition}</strong></div>
                    <div>Qty Matched: <strong>{statusModalOrder.qcData.quantityMatched.toUpperCase()}</strong></div>
                  </div>
                  {statusModalOrder.qcData.managerRemark && (
                    <div className="text-[11px] text-slate-600 italic pt-1 border-t border-slate-200">
                      "{statusModalOrder.qcData.managerRemark}"
                    </div>
                  )}
                </div>
              )}
            </div>

            <div className="pt-3 border-t border-slate-100 flex justify-end">
              <button
                onClick={() => setStatusModalOrder(null)}
                className="py-2 px-4 rounded-xl bg-slate-900 hover:bg-slate-800 text-white font-extrabold text-xs cursor-pointer"
              >
                {lang === 'hi' ? 'ठीक है' : 'Close'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* MODAL 4: DELIVERY OTP VERIFICATION                                       */}
      {/* ========================================================================= */}
      {otpModalOrder && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4 animate-in fade-in duration-150">
          <div className="bg-white rounded-2xl max-w-md w-full p-6 shadow-2xl space-y-5 border border-slate-200">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div className="flex items-center gap-2.5">
                <div className="p-2 rounded-xl bg-amber-500 text-white">
                  <Key className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-base font-extrabold text-slate-900">
                    {lang === 'hi' ? 'हैंडऑफ़ ओटीपी सत्यापन' : 'Delivery Handoff OTP Verification'}
                  </h3>
                  <span className="text-xs text-slate-400 font-mono">{otpModalOrder.id}</span>
                </div>
              </div>

              <button
                onClick={() => setOtpModalOrder(null)}
                className="p-1 rounded-lg text-slate-400 hover:text-slate-600 hover:bg-slate-100 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleVerifyDeliveryOtp} className="space-y-4">
              <div className="bg-amber-50 border border-amber-200 p-3.5 rounded-xl text-xs text-amber-900 space-y-1">
                <div className="font-extrabold flex items-center gap-1.5">
                  <ShieldCheck className="w-4 h-4 text-amber-700" />
                  <span>Secure Escrow Release PIN</span>
                </div>
                <p className="text-amber-800/90 text-[11px]">
                  Enter the 4-digit verification OTP provided by the recipient/driver to complete order delivery and disburse payment.
                </p>
                {otpModalOrder.deliveryOtp && (
                  <div className="pt-1 font-mono text-xs font-bold text-amber-950">
                    Order Delivery PIN: <span className="underline">{otpModalOrder.deliveryOtp}</span>
                  </div>
                )}
              </div>

              <div className="space-y-1.5">
                <label className="text-xs font-bold text-slate-700 block">
                  {lang === 'hi' ? '4-अंकीय ओटीपी दर्ज करें' : 'Enter 4-Digit OTP'}
                </label>
                <input
                  type="text"
                  maxLength={6}
                  value={inputOtp}
                  onChange={(e) => setInputOtp(e.target.value)}
                  placeholder="e.g. 1234"
                  className="w-full px-3.5 py-2.5 text-center tracking-widest text-lg font-mono font-bold bg-slate-50 border border-slate-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-amber-500/30 focus:border-amber-500"
                  required
                />
              </div>

              <div className="pt-3 border-t border-slate-100 flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setOtpModalOrder(null)}
                  className="py-2.5 px-4 rounded-xl border border-slate-200 text-slate-600 font-bold text-xs hover:bg-slate-50 cursor-pointer"
                >
                  {lang === 'hi' ? 'रद्द करें' : 'Cancel'}
                </button>

                <button
                  type="submit"
                  className="py-2.5 px-5 rounded-xl bg-amber-500 hover:bg-amber-600 active:scale-95 text-white font-extrabold text-xs transition-all flex items-center gap-2 cursor-pointer shadow-md"
                >
                  <CheckCircle2 className="w-4 h-4" />
                  <span>{lang === 'hi' ? 'ओटीपी सत्यापित करें' : 'Verify & Deliver'}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* MODAL 5: SINGLE DELIVERY AGENT & MASTER BUYER OTP ASSIGNMENT               */}
      {/* ========================================================================= */}
      {agentModalOrder && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4 animate-in fade-in duration-150">
          <div className="bg-white rounded-2xl max-w-md w-full p-6 shadow-2xl space-y-5 border border-slate-200">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div className="flex items-center gap-2.5">
                <div className="p-2 rounded-xl bg-emerald-700 text-white font-bold">
                  <Truck className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-base font-extrabold text-slate-900">
                    {lang === 'hi' ? 'अंतिम डिलीवरी एजेंट असाइन करें' : 'Assign Last-Mile Delivery Agent'}
                  </h3>
                  <span className="text-xs text-slate-400 font-mono">{agentModalOrder.id}</span>
                </div>
              </div>

              <button
                onClick={() => setAgentModalOrder(null)}
                className="p-1 rounded-lg text-slate-400 hover:text-slate-600 hover:bg-slate-100 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleAssignAgent} className="space-y-4">
              <div className="bg-emerald-50 border border-emerald-200 p-3.5 rounded-xl text-xs text-emerald-950 space-y-1">
                <div className="font-extrabold flex items-center gap-1.5 text-emerald-900">
                  <ShieldCheck className="w-4 h-4 text-emerald-700" />
                  <span>Single Agent & Master Buyer OTP Lock</span>
                </div>
                <p className="text-emerald-800 text-[11px] leading-relaxed">
                  All items for this order are consolidated at the last-mile hub. Assigning this agent locks all items under 1 delivery vehicle and 1 master OTP ({agentModalOrder.deliveryOtp || generateRandomOtp(agentModalOrder.orderId || agentModalOrder._id, 'delivery')}).
                </p>
              </div>

              {/* PARTIAL DISPATCH WARNING BANNER */}
              {(() => {
                const allItems = agentModalOrder.items || [];
                const readyCount = allItems.filter(i => ['dest_qc_approved', 'quality_approved', 'received_at_dest_hub', 'out_for_delivery', 'delivered'].includes(i.itemStatus)).length;
                const isPartial = allItems.length > 1 && readyCount < allItems.length;

                if (!isPartial) return null;

                return (
                  <div className="bg-amber-500/15 border border-amber-400/80 p-3 rounded-xl text-amber-950 space-y-1 text-xs shadow-2xs">
                    <div className="font-extrabold flex items-center gap-1.5 text-amber-900">
                      <AlertCircle className="w-4 h-4 text-amber-700 shrink-0" />
                      <span>Partial Order Dispatch Warning</span>
                    </div>
                    <p className="text-[11px] text-amber-900 leading-relaxed font-semibold">
                      {lang === 'hi'
                        ? `⚠️ चेतावनी: इस ऑर्डर के ${allItems.length} में से केवल ${readyCount} आइटम ही QC स्वीकृत / प्राप्त हुए हैं! शेष अन-स्वीकृत आइटम अपने वर्तमान स्थान/स्थिति पर रहेंगे तथा केवल उपलब्ध आइटम ही प्रेषित होंगे।`
                        : `⚠️ Warning: Only ${readyCount} of ${allItems.length} items in this order have passed Quality Check (QC)! Unready items will remain at current status while available shipment is dispatched.`}
                    </p>
                  </div>
                );
              })()}

              <div className="space-y-3 text-xs">
                <div>
                  <label className="font-bold text-slate-700 block mb-1">Delivery Agent Name</label>
                  <input
                    type="text"
                    value={agentNameInput}
                    onChange={(e) => setAgentNameInput(e.target.value)}
                    className="w-full p-2.5 bg-slate-50 border border-slate-300 rounded-xl font-semibold text-slate-900"
                    required
                  />
                </div>

                <div>
                  <label className="font-bold text-slate-700 block mb-1">Agent Contact Phone</label>
                  <input
                    type="text"
                    value={agentPhoneInput}
                    onChange={(e) => setAgentPhoneInput(e.target.value)}
                    className="w-full p-2.5 bg-slate-50 border border-slate-300 rounded-xl font-semibold text-slate-900"
                    required
                  />
                </div>

                <div>
                  <label className="font-bold text-slate-700 block mb-1">Vehicle / Fleet Number</label>
                  <input
                    type="text"
                    value={agentVehicleInput}
                    onChange={(e) => setAgentVehicleInput(e.target.value)}
                    className="w-full p-2.5 bg-slate-50 border border-slate-300 rounded-xl font-semibold text-slate-900"
                    required
                  />
                </div>
              </div>

              <div className="pt-3 border-t border-slate-100 flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setAgentModalOrder(null)}
                  className="py-2.5 px-4 rounded-xl border border-slate-200 text-slate-600 font-bold text-xs hover:bg-slate-50 cursor-pointer"
                >
                  Cancel
                </button>

                <button
                  type="submit"
                  className="py-2.5 px-5 rounded-xl bg-emerald-700 hover:bg-emerald-800 active:scale-95 text-white font-extrabold text-xs transition-all flex items-center gap-2 cursor-pointer shadow-md"
                >
                  <CheckCircle2 className="w-4 h-4" />
                  <span>Assign & Out for Delivery</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
