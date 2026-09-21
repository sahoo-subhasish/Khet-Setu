import React, { useState, useEffect, useMemo } from 'react';
import { useOutletContext, useNavigate } from 'react-router-dom';
import {
  ClipboardList,
  CheckCircle2,
  Clock,
  Truck,
  Warehouse,
  ShieldCheck,
  FileText,
  Phone,
  Store,
  ChevronRight,
  Package,
  Calendar,
  MapPin,
  X,
  XCircle,
  Download,
  Search,
  RotateCcw,
  Tag,
  Building,
  User,
  ArrowRight,
  Star,
  RefreshCw
} from 'lucide-react';
import IndianRupee from '../../components/icons/IndianRupee';
import { resolveSellerName, resolveOriginHub, resolveHubAddress, sanitizeOrder } from '../../utils/sellerHubResolver';
import { apiFetch } from '../../utils/apiClient';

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
// Comprehensive Order & Item Status Weight Map for Live Dispatch Tracking Progression
const STATUS_WEIGHT_MAP = {
  placed: 0,
  pending_seller_confirmations: 0,
  seller_accepted: 1,
  accepted_by_seller: 1,
  ready_for_dispatch: 1.5,
  awaiting_driver_assignment: 1.5,
  driver_en_route_to_farm: 1.8,
  order_confirmed: 1,
  partially_accepted: 1,
  dispatched_by_farmer: 2,
  collecting_at_farm: 2,
  collecting_at_origin_hubs: 2,
  origin_hub_received: 3,
  received_at_origin_hub: 3,
  quality_approved: 4,
  dest_qc_approved: 4,
  in_transit: 5,
  inter_hub_transit: 5,
  in_transit_to_dest_hub: 5,
  consolidating_at_dest_hub: 5,
  received_at_dest_hub: 5,
  ready_for_last_mile: 5,
  out_for_delivery: 5,
  delivered: 6,
  delivered_to_buyer: 6,
  completed: 6,
};

export function computeOrderProgressWeight(masterStatus = 'placed', items = []) {
  if (masterStatus === 'cancelled') return -1;
  if (masterStatus === 'pending_seller_confirmations') return 0;

  if (Array.isArray(items) && items.length > 0) {
    const activeItems = items.filter(i => i && i.itemStatus !== 'declined_by_seller');
    if (activeItems.length === 0) return -1;

    const hasUnconfirmed = activeItems.some(i => i.itemStatus === 'placed' || !i.itemStatus);
    if (hasUnconfirmed) {
      return 0;
    }

    // Minimum progress weight across active items
    const minWeight = Math.min(...activeItems.map(i => STATUS_WEIGHT_MAP[i.itemStatus] ?? 0));
    return minWeight;
  }

  return STATUS_WEIGHT_MAP[masterStatus] ?? 0;
}

export function getMultiHubProgressMetrics(items = []) {
  if (!Array.isArray(items) || items.length === 0) return null;
  const activeItems = items.filter(i => i && i.itemStatus !== 'declined_by_seller');
  if (activeItems.length === 0) return null;

  const total = activeItems.length;
  const inTransitCount = activeItems.filter(i =>
    ['in_transit', 'inter_hub_transit', 'in_transit_to_dest_hub', 'out_for_delivery'].includes(i?.itemStatus)
  ).length;

  const qcPassedCount = activeItems.filter(i =>
    ['quality_approved', 'dest_qc_approved', 'ready_for_last_mile', 'out_for_delivery', 'delivered', 'delivered_to_buyer', 'completed'].includes(i?.itemStatus)
  ).length;

  return {
    total,
    inTransitCount,
    qcPassedCount,
    isPartialTransit: inTransitCount > 0 && inTransitCount < total,
    isPartialQc: qcPassedCount > 0 && qcPassedCount < total
  };
}

export default function DealerOrders() {
  const context = useOutletContext() || {};
  const lang = context.lang || 'en';
  const t = context.t || dealerTranslations[lang] || dealerTranslations.en;
  const navigate = useNavigate();

  // Orders State (loaded strictly from real user orders in localStorage & backend API)
  const [orders, setOrders] = useState(() => {
    try {
      const saved = localStorage.getItem('khetsetu_dealer_orders');
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed)) return parsed.map(sanitizeOrder);
      }
    } catch (e) {
      console.warn('Failed to load dealer orders:', e);
    }
    return [];
  });

  // Sync real-time orders from backend API
  useEffect(() => {
    async function loadBackendOrders() {
      try {
        const res = await apiFetch('/api/orders');
        if (res.ok) {
          const data = await res.json();
          if (data.orders && Array.isArray(data.orders)) {
            const apiOrders = data.orders.map((o) => {
              const item0 = (o.items && o.items[0]) || {};
              const cropListing = item0.cropListingId || {};
              const firstCropName = item0.cropName || cropListing.cropName || 'Fresh Produce';
              const firstCropNameHi = item0.cropNameHi || cropListing.cropNameHi || firstCropName;
              const firstVariety = item0.variety || cropListing.variety || 'Grade A';
              const firstImg = item0.coverImage || cropListing.coverImage || (cropListing.images && cropListing.images[0]) || 'https://images.unsplash.com/photo-1592924357228-91a4daadcfea?auto=format&fit=crop&w=800&q=80';
              const firstPrice = item0.listedPricePerUnit || cropListing.pricePerUnit || 0;
              const firstQty = item0.quantity || 1;
              const firstUnit = item0.unit || cropListing.unit || 'quintal';

              const extraCount = (o.items && o.items.length > 1) ? o.items.length - 1 : 0;
              const cropDisplayName = extraCount > 0 ? `${firstCropName} (+${extraCount} more items)` : firstCropName;
              const cropDisplayNameHi = extraCount > 0 ? `${firstCropNameHi} (+${extraCount} अधिक)` : firstCropNameHi;

              const subtotal = o.totalFarmersSubtotal !== undefined ? o.totalFarmersSubtotal : (firstPrice * firstQty);
              const hubFee = o.originHubsFee !== undefined && o.originHubsFee > 0
                ? o.originHubsFee
                : Math.round(
                    (o.items && o.items.length > 0 ? o.items : [item0]).reduce(
                      (acc, it) => acc + (it.quantity || 1) * ((it.unit || '').toLowerCase().trim() === 'kg' ? 0.35 : 35),
                      0
                    )
                  );

              const logFee = o.interHubTransportFee !== undefined && o.interHubTransportFee > 0
                ? o.interHubTransportFee
                : Math.round(
                    (o.items && o.items.length > 0 ? o.items : [item0]).reduce(
                      (acc, it) => acc + (it.quantity || 1) * ((it.unit || '').toLowerCase().trim() === 'kg' ? 0.95 : 95),
                      0
                    )
                  );

              const platFee = o.platformFee !== undefined ? o.platformFee : ((o.items && o.items.length > 0) || (o.items && o.items.length === undefined) ? 9 : 0);
              const taxFee = Math.round(subtotal * 0.025);
              const totalAmt = o.grandTotal || (subtotal + hubFee + logFee + taxFee + platFee);

              const listingSellerObj = (typeof cropListing.sellerId === 'object' ? cropListing.sellerId : {}) || (typeof item0.sellerId === 'object' ? item0.sellerId : {});
              const listingHubObj = typeof item0.originHubId === 'object' ? item0.originHubId : {};

              const rawSellerName = item0.sellerName || listingSellerObj.companyName || listingSellerObj.fullName || listingSellerObj.name || o.seller?.name;
              const rawOriginHub = item0.originHub || listingHubObj.hubName || (listingHubObj.address?.district ? `${listingHubObj.address.district} Regional Mandi Hub` : null) || o.seller?.originHub;

              const maxWeight = computeOrderProgressWeight(o.orderStatus || 'placed', o.items || []);

              let effectiveStatus = o.orderStatus || 'placed';
              if (effectiveStatus === 'cancelled') {
                effectiveStatus = 'cancelled';
              } else if (maxWeight >= 6) {
                effectiveStatus = 'delivered';
              } else if (maxWeight >= 5) {
                effectiveStatus = 'in_transit';
              } else if (maxWeight >= 4) {
                effectiveStatus = 'quality_approved';
              } else if (maxWeight >= 3) {
                effectiveStatus = 'origin_hub_received';
              } else if (maxWeight >= 1) {
                effectiveStatus = 'seller_accepted';
              }

              const metrics = getMultiHubProgressMetrics(o.items || []);

              const statusLabel = effectiveStatus === 'cancelled'
                ? 'Order Cancelled'
                : (metrics && metrics.isPartialTransit)
                  ? `🚛 Partial Freight Transit (${metrics.inTransitCount} of ${metrics.total} items en route)`
                  : maxWeight >= 6
                    ? 'Delivered & Escrow Settled'
                    : maxWeight >= 5
                      ? 'In Inter-Hub Freight Transit'
                      : maxWeight >= 4
                        ? 'Hub Quality Testing Passed'
                        : maxWeight >= 3
                          ? 'Received at Regional Mandi Hub'
                          : maxWeight >= 1
                            ? 'Farmer Confirmed (Harvest Loading)'
                            : 'Order Placed (Pending Farmer Confirmation)';

              const statusLabelHi = effectiveStatus === 'cancelled'
                ? 'ऑर्डर रद्द'
                : (metrics && metrics.isPartialTransit)
                  ? `🚛 आंशिक परिवहन (${metrics.total} में से ${metrics.inTransitCount} रास्ते में)`
                  : maxWeight >= 6
                    ? 'डिलीवर व संपन्न'
                    : maxWeight >= 5
                      ? 'रास्ते में (अंतर-हब परिवहन)'
                      : maxWeight >= 4
                        ? 'हब गुणवत्ता जांच उत्तीर्ण'
                        : maxWeight >= 3
                          ? 'क्षेत्रीय मंडी हब प्राप्त'
                          : maxWeight >= 1
                            ? 'किसान स्वीकृत (लोडिंग जारी)'
                            : 'ऑर्डर दर्ज (किसान पुष्टि प्रतीक्षित)';

              const st = o.statusTimestamps || {};
              const formatTS = (dtVal, fallbackLabel = 'Pending') => {
                if (!dtVal) return fallbackLabel;
                const d = new Date(dtVal);
                if (isNaN(d.getTime())) return fallbackLabel;
                return d.toLocaleString('en-IN', {
                  day: 'numeric',
                  month: 'short',
                  year: 'numeric',
                  hour: '2-digit',
                  minute: '2-digit',
                  hour12: true
                });
              };

              const formattedCreatedDate = formatTS(st.placedAt || o.createdAt, 'Just now');

              const trackingTimeline = [
                {
                  step: 'placed',
                  title: 'Order Placed',
                  desc: 'Order registered on KhetSetu network',
                  timestamp: formattedCreatedDate,
                  completed: maxWeight >= 0,
                  current: maxWeight === 0
                },
                {
                  step: 'seller_accepted',
                  title: 'Farmer Confirmed',
                  desc: 'Harvest prep & farmgate loading',
                  timestamp: formatTS(st.sellerAcceptedAt, maxWeight >= 1 ? 'Approved' : 'Pending Confirmation'),
                  completed: maxWeight >= 1,
                  current: maxWeight === 1 || maxWeight === 2
                },
                {
                  step: 'origin_hub_received',
                  title: 'Origin Hub Received',
                  desc: 'Arrived & scanned at origin mandi hub',
                  timestamp: formatTS(st.originHubReceivedAt, maxWeight >= 3 ? 'Hub Scanned' : 'Pending Arrival'),
                  completed: maxWeight >= 3,
                  current: maxWeight === 3
                },
                {
                  step: 'quality_approved',
                  title: 'Quality Grade Approved',
                  desc: 'Moisture, purity & lab quality tested',
                  timestamp: formatTS(st.qualityApprovedAt, maxWeight >= 4 ? 'Grade Approved' : 'Pending Testing'),
                  completed: maxWeight >= 4,
                  current: maxWeight === 4
                },
                {
                  step: 'in_transit',
                  title: 'Inter-Hub Transit',
                  desc: 'Freight carrier in transit between hubs',
                  timestamp: formatTS(st.interHubDispatchedAt, maxWeight >= 5 ? 'In Transit' : 'Pending Transit'),
                  completed: maxWeight >= 5,
                  current: maxWeight === 5
                },
                {
                  step: 'delivered',
                  title: 'Delivered & Verified',
                  desc: 'Final last-mile delivery & open box inspection',
                  timestamp: formatTS(st.deliveredAt || o.deliveredAt, maxWeight >= 6 ? 'Delivered' : 'Pending Delivery'),
                  completed: maxWeight >= 6,
                  current: maxWeight >= 6
                }
              ];

              const isLastMileClaimed = Boolean(o.lastMileDeliveryAgent?.agentName);
              const rawDriverName = o.lastMileDeliveryAgent?.agentName || o.logistics?.driverName || o.driver?.name;
              const isDriverAssigned = isLastMileClaimed || (Boolean(rawDriverName) && !rawDriverName.startsWith('Awaiting'));

              const driverInfo = isDriverAssigned ? {
                name: o.lastMileDeliveryAgent?.agentName || o.logistics?.driverName || o.driver?.name || 'Mandi Logistics Driver',
                vehicleNumber: o.lastMileDeliveryAgent?.vehicleNumber || o.logistics?.vehicleNumber || o.driver?.vehicleNumber || 'Assigned Mandi Vehicle',
                vehicleType: o.lastMileDeliveryAgent?.vehicleType || o.logistics?.vehicleType || o.driver?.vehicleType || 'Covered Freight Truck (10 Ton)',
                phone: o.lastMileDeliveryAgent?.agentPhone || o.logistics?.driverPhone || o.driver?.phone || 'Contact via Hub'
              } : (
                maxWeight >= 1 && maxWeight < 6 ? {
                  name: 'Direct System Transporter Assigned',
                  vehicleNumber: 'Auto-Assigned Mandi Fleet',
                  vehicleType: 'Mandi Network Carrier',
                  phone: 'Direct Driver Assignment Active'
                } : null
              );

              return sanitizeOrder({
                orderId: o.orderId || `ORD-KS-${(o._id || Date.now()).toString().slice(-6)}`,
                _id: o._id,
                destinationHubId: o.destinationHubId,
                destinationHub: o.destinationHubId,
                createdAt: o.createdAt || new Date().toISOString(),
                status: effectiveStatus,
                cancelledBy: o.cancelledBy,
                cancellationReason: o.cancellationReason,
                statusLabel,
                statusLabelHi,
                driver: driverInfo,
                deliveryOtp: o.deliveryOtp || generateRandomOtp(o.orderId || o._id, 'delivery'),
                destHubDropOtp: o.destHubDropOtp || generateRandomOtp(o.orderId || o._id, 'hub_drop'),
                farmPickupOtp: o.farmPickupOtp || generateRandomOtp(o.orderId || o._id, 'farm'),
                seller: {
                  name: resolveSellerName(rawSellerName, firstCropName),
                  role: item0.sellerRole || 'farmer',
                  originHub: resolveOriginHub(rawOriginHub, firstCropName),
                  originHubCode: 'HUB-01'
                },
                buyer: {
                  name: (() => {
                    const buyerObj = typeof o.buyerId === 'object' ? o.buyerId : (o.buyer || {});
                    let userProfile = null;
                    try {
                      const rawProf = localStorage.getItem('khetsetu_user_profile');
                      if (rawProf) userProfile = JSON.parse(rawProf);
                    } catch (e) {}
                    return o.buyer?.name 
                      || buyerObj.companyName 
                      || buyerObj.fullName 
                      || buyerObj.name 
                      || userProfile?.companyName 
                      || userProfile?.fullName 
                      || userProfile?.name 
                      || 'Registered Dealer';
                  })(),
                  role: o.buyerRole || (typeof o.buyerId === 'object' ? o.buyerId?.role : null) || 'industrial_buyer',
                  deliveryAddress: typeof o.deliveryLocation === 'string' ? o.deliveryLocation : (o.deliveryLocation?.addressLine || 'Central Mandi Hub')
                },
                items: o.items || [],
                item: {
                  cropId: item0.cropListingId || 'crop-1',
                  cropName: cropDisplayName,
                  cropNameHi: cropDisplayNameHi,
                  variety: firstVariety,
                  image: firstImg,
                  quantity: firstQty,
                  unit: firstUnit,
                  pricePerUnit: firstPrice,
                  qualityGrade: 'Grade A Verified'
                },
                costs: {
                  cropSubtotal: subtotal,
                  hubHandlingFee: hubFee,
                  logisticsFee: logFee,
                  platformFee: 9,
                  tax: taxFee,
                  totalAmount: totalAmt
                },
                trackingTimeline,
                hasReviewed: Boolean(o.hasReviewed) || Boolean(o.userRating),
                userRating: o.userRating,
                userReview: o.userReview,
                driverRating: o.driverRating,
                driverComment: o.driverComment,
                itemReviewsData: o.itemReviewsData
              });
            });

            // Set real database orders directly. If DB has 0 orders, history is empty.
            setOrders(apiOrders);
            try {
              localStorage.setItem('khetsetu_dealer_orders', JSON.stringify(apiOrders));
            } catch (e) {}
          }
        }
      } catch (err) {
        console.warn('Backend orders fetch fallback:', err.message);
      }
    }

    loadBackendOrders();
  }, []);

  const [activeTab, setActiveTab] = useState('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedTrackingOrder, setSelectedTrackingOrder] = useState(null);
  const [invoiceModalOrder, setInvoiceModalOrder] = useState(null);
  const [selectedOrderDetails, setSelectedOrderDetails] = useState(null);

  // Cancellation States
  const [cancelModalOrder, setCancelModalOrder] = useState(null);
  const [cancelReason, setCancelReason] = useState('Ordered by mistake');
  const [isCancelling, setIsCancelling] = useState(false);

  // Rating & Review States (Supports Individual Crop Item Ratings & Driver Ratings)
  const [reviewModalOrder, setReviewModalOrder] = useState(null);
  const [itemRatings, setItemRatings] = useState({});
  const [itemComments, setItemComments] = useState({});
  const [driverRating, setDriverRating] = useState(5);
  const [driverComment, setDriverComment] = useState('');
  const [isSubmittingReview, setIsSubmittingReview] = useState(false);
  const [reviewSuccessMsg, setReviewSuccessMsg] = useState('');
  const [retryingOrderId, setRetryingOrderId] = useState(null);

  const handleRetryDriverSearch = async (targetId) => {
    if (!targetId) return;
    setRetryingOrderId(targetId);
    try {
      const res = await apiFetch(`/api/orders/${targetId}/retry-driver`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' }
      });
      const data = await res.json().catch(() => ({}));
      if (data.success && data.order) {
        alert(data.message || '✅ Active driver found in MongoDB and assigned to order!');
        setOrders((prev) => prev.map((o) => (o._id === data.order._id || o.orderId === data.order.orderId ? data.order : o)));
      } else {
        alert(data.message || '⚠️ No active available driver found in MongoDB right now. All drivers are currently on trip. Please try searching again in a few minutes.');
      }
    } catch (err) {
      alert(`⚠️ Search failed: ${err.message}`);
    } finally {
      setRetryingOrderId(null);
    }
  };

  const getItemReviewKey = (it, idx) => {
    if (!it) return `item-${idx}`;
    if (it._id) return String(it._id);
    if (typeof it.cropListingId === 'object' && it.cropListingId !== null) {
      return String(it.cropListingId._id || it.cropListingId.id || `item-${idx}`);
    }
    if (it.cropListingId) return String(it.cropListingId);
    if (it.cropId) return String(it.cropId);
    return `item-${idx}`;
  };

  const handleOpenReviewModal = (order) => {
    setReviewModalOrder(order);
    const itemsList = (Array.isArray(order.items) && order.items.length > 0) ? order.items : [order.item];
    const initialRatings = {};
    const initialComments = {};

    itemsList.forEach((it, idx) => {
      const key = getItemReviewKey(it, idx);
      initialRatings[key] = it?.rating || order.userRating || 5;
      initialComments[key] = it?.comment || order.userReview || '';
    });

    setItemRatings(initialRatings);
    setItemComments(initialComments);
    setDriverRating(order.driverRating || 5);
    setDriverComment(order.driverComment || '');
    setReviewSuccessMsg('');
  };

  const handleSubmitReview = async (e) => {
    if (e) e.preventDefault();
    if (!reviewModalOrder) return;
    setIsSubmittingReview(true);

    const targetOrderId = reviewModalOrder._id || reviewModalOrder.orderId;
    const itemsList = (Array.isArray(reviewModalOrder.items) && reviewModalOrder.items.length > 0) ? reviewModalOrder.items : [reviewModalOrder.item];

    const itemReviewsPayload = itemsList.map((it, idx) => {
      const key = getItemReviewKey(it, idx);
      const rawListingId = typeof it?.cropListingId === 'object' ? (it?.cropListingId?._id || it?.cropListingId?.id) : (it?.cropListingId || it?.cropId);
      return {
        orderItemId: it?._id,
        cropListingId: rawListingId,
        rating: itemRatings[key] || 5,
        comment: itemComments[key] || ''
      };
    });

    const firstRating = itemReviewsPayload[0]?.rating || 5;
    const firstComment = itemReviewsPayload[0]?.comment || '';
    const resolvedDriverId = reviewModalOrder.lastMileDeliveryAgent?.agentId || reviewModalOrder.driver?.agentId;

    let successText = lang === 'hi' ? 'आपकी सभी फसलों और वाहन चालक के लिए रेटिंग व समीक्षा दर्ज की गई!' : 'Thank you! Item and driver ratings & reviews submitted successfully.';

    try {
      const res = await apiFetch('/api/reviews', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          orderId: targetOrderId,
          itemReviews: itemReviewsPayload,
          rating: firstRating,
          comment: firstComment,
          driverRating: driverRating,
          driverComment: driverComment,
          driverId: resolvedDriverId,
        }),
      });

      if (!res.ok) {
        const errData = await res.json().catch(() => ({}));
        console.warn('Review submission backend notice:', errData);
      }
    } catch (err) {
      console.warn('Review submission network notice:', err.message);
    }

    setReviewSuccessMsg(successText);

    setOrders((prev) => {
      const updated = prev.map((o) => {
        if (o.orderId === reviewModalOrder.orderId || o._id === targetOrderId) {
          return {
            ...o,
            hasReviewed: true,
            userRating: firstRating,
            userReview: firstComment,
            driverRating,
            driverComment,
            itemReviewsData: itemReviewsPayload
          };
        }
        return o;
      });
      try {
        localStorage.setItem('khetsetu_dealer_orders', JSON.stringify(updated));
      } catch (err) {}
      return updated;
    });

    setTimeout(() => {
      setReviewModalOrder(null);
      setReviewSuccessMsg('');
      setIsSubmittingReview(false);
    }, 1500);
  };

  // Tiered Partial Refund Calculator helper
  const getRefundTierInfo = (status) => {
    const st = (status || 'placed').toLowerCase();
    if (['placed', 'pending_seller_confirmations'].includes(st)) {
      return {
        pct: 100,
        feePct: 0,
        badge: '100% Free Cancellation',
        badgeHi: '100% निःशुल्क रद्दीकरण',
        label: 'Pending Farmer Confirmation',
        labelHi: 'किसान स्वीकृति प्रतीक्षित',
        desc: 'The farmer has not accepted this order yet. You get a full 100% instant refund with zero cancellation charges.',
        descHi: 'किसान ने अभी तक इस ऑर्डर को स्वीकार नहीं किया है। आपको बिना किसी शुल्क के पूरा 100% रिफंड वापस मिलेगा।'
      };
    }
    if (['seller_accepted', 'order_confirmed'].includes(st)) {
      return {
        pct: 85,
        feePct: 15,
        badge: '85% Refund (15% Cancellation Fee)',
        badgeHi: '85% रिफंड (15% रद्दीकरण शुल्क)',
        label: 'Farmer Confirmed & Packing',
        labelHi: 'किसान स्वीकृत एवं लोडिंग जारी',
        desc: 'Farmer has confirmed harvest loading. A 15% cancellation fee is deducted to cover farmer labor and crate packing.',
        descHi: 'किसान द्वारा फसल स्वीकृति हो चुकी है। लोडिंग और पैकिंग श्रम हेतु 15% कटौती के बाद 85% रिफंड मिलेगा।'
      };
    }
    if (['origin_hub_received', 'quality_approved', 'collecting_at_origin_hubs'].includes(st)) {
      return {
        pct: 70,
        feePct: 30,
        badge: '70% Refund (30% Warehouse & Lab Fee)',
        badgeHi: '70% रिफंड (30% लैब व भंडारण शुल्क)',
        label: 'Hub Quality Testing & Storage',
        labelHi: 'मंडी हब गुणवत्ता जांच व भंडारण',
        desc: 'Produce has arrived at origin mandi hub. A 30% fee is deducted to cover quality lab testing, moisture check, and warehouse handling.',
        descHi: 'उपज मंडी हब में पहुंच चुकी है। प्रयोगशाला जांच और गोदाम प्रबंधन हेतु 30% कटौती के बाद 70% रिफंड मिलेगा।'
      };
    }
    if (['in_transit', 'inter_hub_transit', 'consolidating_at_dest_hub', 'out_for_delivery'].includes(st)) {
      return {
        pct: 50,
        feePct: 50,
        badge: '50% Refund (50% Transport Freight Fee)',
        badgeHi: '50% रिफंड (50% परिवहन भाड़ा शुल्क)',
        label: 'In Freight Inter-Hub Transit',
        labelHi: 'अंतर-हब परिवहन में जारी',
        desc: 'Produce is in transit on interstate trucks. A 50% fee is deducted to cover carrier freight, fuel, and driver dispatch.',
        descHi: 'फसल ट्रक से परिवहन में है। मालभाड़ा और परिवहन खर्च हेतु 50% कटौती के बाद 50% रिफंड मिलेगा।'
      };
    }
    return {
      pct: 0,
      feePct: 100,
      badge: 'Non-Refundable',
      badgeHi: 'गैर-रिफंडेबल',
      label: 'Order Delivered',
      labelHi: 'ऑर्डर डिलीवर',
      desc: 'Delivered orders cannot be cancelled. You may raise a quality dispute ticket.',
      descHi: 'डिलीवर हो चुके ऑर्डर रद्द नहीं किए जा सकते। आप गुणवत्ता विवाद दर्ज कर सकते हैं।'
    };
  };

  // Tiered Cancellation Handler (Supports 100%, 85%, 70%, 50% refunds)
  const handleConfirmCancel = async (orderId) => {
    if (!orderId) return;
    setIsCancelling(true);

    let apiResData = null;
    try {
      const res = await apiFetch(`/api/orders/${orderId}/cancel`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ reason: cancelReason })
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || data.success === false) {
        alert(data.message || '❌ Failed to cancel order in database. Action aborted.');
        setIsCancelling(false);
        return;
      }
      apiResData = data;
    } catch (err) {
      alert(`❌ Database connection error: ${err.message}`);
      setIsCancelling(false);
      return;
    }

    setOrders((prev) => {
      const updated = prev.map((order) => {
        if (order.orderId === orderId || order._id === orderId) {
          const ordStatus = order.status || order.orderStatus || 'placed';
          const tier = getRefundTierInfo(ordStatus);
          const totalVal = order.costs?.totalAmount || order.grandTotal || (order.costs?.cropSubtotal || 0) + 139;
          const refPct = apiResData?.refundPercentage ?? tier.pct;
          const refAmt = apiResData?.refundAmount ?? Math.round((totalVal * refPct) / 100);
          const feeAmt = apiResData?.cancellationFee ?? Math.max(0, totalVal - refAmt);

          return {
            ...order,
            status: 'cancelled',
            orderStatus: 'cancelled',
            cancelledBy: 'buyer',
            refundPercentage: refPct,
            refundAmount: refAmt,
            cancellationFee: feeAmt,
            statusLabel: `Order Cancelled (${refPct}% Refunded - ₹${refAmt.toLocaleString('en-IN')})`,
            statusLabelHi: `ऑर्डर रद्द (${refPct}% रिफंड - ₹${refAmt.toLocaleString('en-IN')})`,
            cancellationReason: cancelReason
          };
        }
        return order;
      });
      try {
        localStorage.setItem('khetsetu_dealer_orders', JSON.stringify(updated));
      } catch (e) {}
      return updated;
    });

    setIsCancelling(false);
    setCancelModalOrder(null);
  };



  // Filtered Orders calculation (Status tab + Search Query)
  const filteredOrders = useMemo(() => {
    return orders.filter((order) => {
      const st = order.status || order.orderStatus || 'placed';
      const hasAcc = (Array.isArray(order.items) && order.items.some(i => i.itemStatus === 'accepted_by_seller' || i.itemStatus === 'quality_approved' || i.itemStatus === 'received_at_origin_hub')) || (order.item?.itemStatus === 'accepted_by_seller');
      // 1. Tab Status Filter
      if (activeTab === 'placed' && (st !== 'placed' || hasAcc)) return false;
      if (activeTab === 'testing' && !['seller_accepted', 'partially_accepted', 'order_confirmed', 'origin_hub_received', 'quality_approved'].includes(st) && !hasAcc) return false;
      if (activeTab === 'transit' && !['in_transit', 'inter_hub_transit'].includes(st)) return false;
      if (activeTab === 'delivered' && !['delivered', 'completed'].includes(st)) return false;
      if (activeTab === 'cancelled' && st !== 'cancelled') return false;

      // 2. Search Query Filter
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase();
        const matchesId = (order.orderId || '').toLowerCase().includes(q);
        const matchesCrop = (order.item?.cropName || '').toLowerCase().includes(q);
        const matchesCropHi = (order.item?.cropNameHi || '').toLowerCase().includes(q);
        const matchesSeller = (order.seller?.name || '').toLowerCase().includes(q);
        const matchesHub = (order.seller?.originHub || '').toLowerCase().includes(q);
        if (!matchesId && !matchesCrop && !matchesCropHi && !matchesSeller && !matchesHub) {
          return false;
        }
      }
      return true;
    });
  }, [orders, activeTab, searchQuery]);

  // Tab definitions
  const tabs = [
    { id: 'all', label: lang === 'hi' ? 'सभी ऑर्डर्स' : 'All Orders', count: orders.length },
    { id: 'placed', label: lang === 'hi' ? 'पुष्टि प्रतीक्षित (निःशुल्क रद्द)' : 'Pending Confirmation', count: orders.filter((o) => {
        const st = o.status || o.orderStatus || 'placed';
        const hasAcc = (Array.isArray(o.items) && o.items.some(i => i.itemStatus === 'accepted_by_seller' || i.itemStatus === 'quality_approved')) || (o.item?.itemStatus === 'accepted_by_seller');
        return st === 'placed' && !hasAcc;
      }).length
    },
    { id: 'transit', label: lang === 'hi' ? 'रास्ते में (In-Transit)' : 'In Transit', count: orders.filter((o) => ['in_transit', 'inter_hub_transit'].includes(o.status || o.orderStatus)).length },
    { id: 'testing', label: lang === 'hi' ? 'हब परीक्षण' : 'Hub Quality Testing', count: orders.filter((o) => {
        const st = o.status || o.orderStatus || 'placed';
        const hasAcc = (Array.isArray(o.items) && o.items.some(i => i.itemStatus === 'accepted_by_seller' || i.itemStatus === 'quality_approved' || i.itemStatus === 'received_at_origin_hub')) || (o.item?.itemStatus === 'accepted_by_seller');
        return ['seller_accepted', 'partially_accepted', 'order_confirmed', 'origin_hub_received', 'quality_approved'].includes(st) || hasAcc;
      }).length
    },
    { id: 'delivered', label: lang === 'hi' ? 'डिलीवर व संपन्न' : 'Delivered & Settled', count: orders.filter((o) => ['delivered', 'completed'].includes(o.status || o.orderStatus)).length },
    { id: 'cancelled', label: lang === 'hi' ? 'रद्द ऑर्डर्स' : 'Cancelled', count: orders.filter((o) => (o.status || o.orderStatus) === 'cancelled').length }
  ];

  return (
    <div className="space-y-5 pb-16 font-sans text-slate-800">
      {/* ========================================================================= */}
      {/* TOP HEADER: TITLE & SEARCH (AMAZON / FLIPKART STYLE)                      */}
      {/* ========================================================================= */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2.5">
            <h1 className="text-xl sm:text-2xl font-extrabold text-slate-900 tracking-tight">
              {lang === 'hi' ? 'आपके ऑर्डर्स' : 'Your Orders'}
            </h1>
            <span className="text-xs font-bold text-slate-500 bg-slate-100 px-2.5 py-0.5 rounded-full">
              {orders.length} {lang === 'hi' ? 'ऑर्डर्स' : 'Orders'}
            </span>
          </div>
          <p className="text-xs text-slate-500 font-medium mt-0.5">
            {lang === 'hi' ? 'अपने सभी कृषि उपज प्रेषण और रसीदों को ट्रैक करें' : 'Track live agricultural dispatches, view invoices, and manage deliveries'}
          </p>
        </div>

        {/* Search Bar */}
        <div className="relative w-full sm:w-80 md:w-96">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder={lang === 'hi' ? 'ऑर्डर आईडी, फसल या विक्रेता खोजें...' : 'Search all orders by crop, seller, ID...'}
            className="w-full pl-9 pr-8 py-2 text-xs bg-white border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-emerald-500/30 focus:border-emerald-500 text-slate-800 placeholder:text-slate-400 shadow-2xs font-medium"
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
      </div>

      {/* ========================================================================= */}
      {/* FILTER TABS (CLEAN PILLS)                                                 */}
      {/* ========================================================================= */}
      <div className="flex items-center gap-1.5 overflow-x-auto pb-1 max-w-full text-xs font-semibold custom-scrollbar border-b border-slate-200/80">
        {tabs.map((tab) => {
          const isActive = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              onClick={() => setActiveTab(tab.id)}
              className={`px-3.5 py-2 rounded-t-xl transition-all whitespace-nowrap flex items-center gap-1.5 cursor-pointer text-xs border-b-2 ${
                isActive
                  ? 'border-emerald-700 text-emerald-800 font-bold bg-white shadow-2xs'
                  : 'border-transparent text-slate-600 hover:text-slate-900 hover:bg-slate-100/70 font-medium'
              }`}
            >
              <span>{tab.label}</span>
              <span
                className={`text-[10px] px-1.5 py-0.2 rounded-full font-extrabold ${
                  isActive ? 'bg-emerald-100 text-emerald-900' : 'bg-slate-100 text-slate-500'
                }`}
              >
                {tab.count}
              </span>
            </button>
          );
        })}
      </div>

      {/* ========================================================================= */}
      {/* ORDERS LIST (AMAZON / FLIPKART STYLE CARD STACK)                          */}
      {/* ========================================================================= */}
      {filteredOrders.length === 0 ? (
        <div className="bg-white rounded-2xl border border-slate-200 p-12 text-center max-w-md mx-auto space-y-3">
          <div className="w-14 h-14 rounded-full bg-emerald-50 text-emerald-700 flex items-center justify-center mx-auto">
            <ClipboardList className="w-7 h-7" />
          </div>
          <h3 className="text-sm font-bold text-slate-900">
            {lang === 'hi' ? 'कोई मेल खाता ऑर्डर नहीं मिला' : 'No matching orders found'}
          </h3>
          <p className="text-xs text-slate-500">
            {lang === 'hi'
              ? 'कृपया अपनी खोज या फ़िल्टर बदलकर पुनः प्रयास करें।'
              : 'Try changing your search term or select another filter tab.'}
          </p>
          <div className="pt-2 flex justify-center gap-2">
            {(searchQuery || activeTab !== 'all') && (
              <button
                onClick={() => {
                  setSearchQuery('');
                  setActiveTab('all');
                }}
                className="px-4 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold transition-colors cursor-pointer"
              >
                {lang === 'hi' ? 'फ़िल्टर साफ़ करें' : 'Clear Filters'}
              </button>
            )}
            <button
              onClick={() => navigate('/dealer/products')}
              className="px-4 py-2 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-bold transition-colors cursor-pointer flex items-center gap-1.5"
            >
              <Store className="w-3.5 h-3.5" />
              <span>{lang === 'hi' ? 'मंडी उत्पाद देखें' : 'Browse Marketplace'}</span>
            </button>
          </div>
        </div>
      ) : (
        <div className="space-y-4">
          {filteredOrders.map((order) => {
            const ordSt = order.status || order.orderStatus || 'placed';
            const orderItemsList = (Array.isArray(order.items) && order.items.length > 0) ? order.items : [order.item];
            const pendingItemsList = orderItemsList.filter(i => (i?.itemStatus === 'placed' || !i?.itemStatus) && !['seller_accepted', 'order_confirmed', 'partially_accepted', 'origin_hub_received', 'quality_approved', 'in_transit', 'delivered', 'completed'].includes(ordSt));
            const acceptedItemsList = orderItemsList.filter(i => i?.itemStatus === 'accepted_by_seller' || i?.itemStatus === 'quality_approved' || i?.itemStatus === 'received_at_origin_hub' || i?.itemStatus === 'in_transit_to_dest_hub' || i?.itemStatus === 'delivered_to_buyer' || (i?.itemStatus !== 'declined_by_seller' && ['seller_accepted', 'order_confirmed', 'partially_accepted', 'origin_hub_received', 'quality_approved', 'in_transit', 'delivered', 'completed'].includes(ordSt)));
            const isAllAnswered = pendingItemsList.length === 0;

            const orderMaxW = computeOrderProgressWeight(ordSt, order.items || []);

            const isDelivered = ordSt !== 'cancelled' && orderMaxW >= 6;
            const isInTransit = ordSt !== 'cancelled' && orderMaxW === 5;
            const isHubReceived = ordSt !== 'cancelled' && (orderMaxW === 3 || orderMaxW === 4);
            const isConfirmed = ordSt !== 'cancelled' && orderMaxW >= 1;
            const isPartiallyConfirmed = ordSt !== 'cancelled' && !isConfirmed && acceptedItemsList.length > 0;
            const isPendingConfirmation = ordSt !== 'cancelled' && !isConfirmed && !isPartiallyConfirmed;

            const formattedDate = order.createdAt && !isNaN(new Date(order.createdAt).getTime())
              ? new Date(order.createdAt).toLocaleDateString('en-IN', {
                  day: 'numeric',
                  month: 'short',
                  year: 'numeric'
                })
              : 'Recently Placed';

            // 1. ALL ITEMS (Full Order calculation when originally placed)
            const allItemsSub = orderItemsList.reduce((acc, i) => acc + (i?.cropSubtotal || ((i?.quantity || 1) * (i?.pricePerUnit || i?.listedPricePerUnit || 0)) || 0), 0);
            const allItemsHubFee = Math.round(orderItemsList.reduce((sum, item) => sum + (Number(item?.quantity) || 1) * (item?.unit === 'kg' ? 0.35 : 35), 0));
            const allItemsLogistics = Math.round(orderItemsList.reduce((sum, item) => sum + (Number(item?.quantity) || 1) * (item?.unit === 'kg' ? 0.95 : 95), 0));
            const allItemsTax = Math.round(allItemsSub * 0.025);
            const calculatedFullTotal = orderItemsList.length > 0 ? (allItemsSub + allItemsHubFee + allItemsLogistics + allItemsTax + 9) : 0;

            const originalTotal = (order.costs?.totalAmount && order.costs.totalAmount >= allItemsSub)
              ? order.costs.totalAmount
              : (order.grandTotal && order.grandTotal >= allItemsSub && !orderItemsList.some(i => i?.itemStatus === 'declined_by_seller'))
              ? order.grandTotal
              : calculatedFullTotal;

            // 2. ACCEPTED ITEMS (Post-Farmer Confirmation)
            const hasDeclined = orderItemsList.some(i => i?.itemStatus === 'declined_by_seller');
            const acceptedItems = orderItemsList.filter(i => i?.itemStatus !== 'declined_by_seller');

            const acceptedSub = acceptedItems.reduce((acc, i) => acc + (i?.cropSubtotal || ((i?.quantity || 1) * (i?.pricePerUnit || i?.listedPricePerUnit || 0)) || 0), 0);
            const acceptedHubFee = Math.round(acceptedItems.reduce((sum, item) => sum + (Number(item?.quantity) || 1) * (item?.unit === 'kg' ? 0.35 : 35), 0));
            const acceptedLogistics = Math.round(acceptedItems.reduce((sum, item) => sum + (Number(item?.quantity) || 1) * (item?.unit === 'kg' ? 0.95 : 95), 0));
            const acceptedTax = Math.round(acceptedSub * 0.025);
            const adjustedTotal = acceptedItems.length > 0 ? (acceptedSub + acceptedHubFee + acceptedLogistics + acceptedTax + 9) : 0;
            const refundDiff = hasDeclined ? Math.max(0, originalTotal - adjustedTotal) : 0;

            return (
              <div
                key={order.orderId}
                className="bg-white rounded-2xl border border-slate-200/90 shadow-2xs hover:shadow-xs transition-all overflow-hidden"
              >
                {/* ------------------------------------------------------------- */}
                {/* 1. AMAZON-STYLE TOP STRIP HEADER                              */}
                {/* ------------------------------------------------------------- */}
                <div className="bg-slate-50/90 border-b border-slate-200/80 px-4 py-3 sm:px-6 flex flex-wrap items-center justify-between gap-y-2 gap-x-4 text-xs">
                  {/* Left Metadata Columns */}
                  <div className="flex flex-wrap items-center gap-x-6 gap-y-1">
                    <div>
                      <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block">
                        {lang === 'hi' ? 'ऑर्डर की तिथि' : 'Order Placed'}
                      </span>
                      <span className="font-bold text-slate-800 text-xs sm:text-[13px]">{formattedDate}</span>
                    </div>

                    <div>
                      <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block">
                        {lang === 'hi' ? 'कुल राशि' : 'Total'}
                      </span>
                      <div className="flex items-baseline gap-1">
                        <span className="font-black text-slate-900 text-xs sm:text-[13px]">
                          ₹{(hasDeclined ? adjustedTotal : originalTotal).toLocaleString('en-IN')}
                        </span>
                        {hasDeclined && refundDiff > 0 && (
                          <span className="text-[10px] font-extrabold text-emerald-700 block">
                            (₹{refundDiff.toLocaleString('en-IN')} {lang === 'hi' ? 'रिफंड' : 'Refunded'})
                          </span>
                        )}
                      </div>
                    </div>

                    <div className="hidden sm:block">
                      <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block">
                        {lang === 'hi' ? 'डिलीवरी गंतव्य' : 'Ship To'}
                      </span>
                      <span className="font-semibold text-slate-700 text-xs truncate max-w-[200px] block" title={order.buyer?.deliveryAddress}>
                        {order.buyer?.name || 'Registered Mandi Hub'}
                      </span>
                    </div>
                  </div>

                  {/* Right Order Number & View Details Link */}
                  <div className="flex items-center gap-3 self-end sm:self-auto">
                    <div className="text-right">
                      <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block">
                        {lang === 'hi' ? 'ऑर्डर क्र.' : 'Order #'}
                      </span>
                      <span className="font-mono font-bold text-slate-800 text-xs">{order.orderId}</span>
                    </div>

                    <div className="border-l border-slate-200 pl-3 flex items-center gap-2">
                      <button
                        onClick={() => setSelectedOrderDetails(order)}
                        className="text-xs font-bold text-emerald-700 hover:text-emerald-800 hover:underline cursor-pointer flex items-center gap-1"
                      >
                        <Package className="w-3.5 h-3.5" />
                        <span>{lang === 'hi' ? 'विवरण देखें' : 'View Details'}</span>
                      </button>
                    </div>
                  </div>
                </div>

                {/* ------------------------------------------------------------- */}
                {/* 2. ORDER CARD BODY (PRODUCE ITEMS LIST & ACTIONS)              */}
                {/* ------------------------------------------------------------- */}
                <div className="p-4 sm:p-6 space-y-4">
                  {/* Status Banner */}
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                        {ordSt === 'cancelled' ? (
                          <div className="w-2.5 h-2.5 rounded-full bg-red-600" />
                        ) : isDelivered ? (
                          <div className="w-2.5 h-2.5 rounded-full bg-emerald-600" />
                        ) : isInTransit ? (
                          <div className="w-2.5 h-2.5 rounded-full bg-blue-600 animate-pulse" />
                        ) : isHubReceived ? (
                          <div className="w-2.5 h-2.5 rounded-full bg-purple-600 animate-pulse" />
                        ) : isConfirmed ? (
                          <div className="w-2.5 h-2.5 rounded-full bg-emerald-500" />
                        ) : (
                          <div className="w-2.5 h-2.5 rounded-full bg-amber-500" />
                        )}
                        <h3 className="font-black text-sm sm:text-base text-slate-900">
                          {ordSt === 'cancelled'
                            ? (order.cancelledBy === 'buyer'
                              ? (lang === 'hi' ? 'ग्राहक द्वारा रद्द किया गया (रिफंड जारी)' : 'Cancelled by Buyer (Refund Processed)')
                              : order.cancelledBy === 'system'
                              ? (lang === 'hi' ? 'सिस्टम द्वारा रद्द (24 घंटे समय-सीमा समाप्त)' : 'Cancelled by System (24h Confirmation Timeout Expiry)')
                              : (lang === 'hi' ? 'किसान द्वारा अस्वीकृत (रिफंडित)' : 'Declined by Farmer (Stock Restored)'))
                            : isDelivered
                            ? (lang === 'hi' ? 'सफलतापूर्वक डिलीवर हुआ' : 'Delivered & Verified')
                            : isInTransit
                            ? (lang === 'hi' ? 'अंतर-हब परिवहन में (रास्ते में)' : 'In Inter-Hub Transit — Arriving Soon')
                            : isHubReceived
                            ? (lang === 'hi' ? 'क्षेत्रीय मंडी हब में प्राप्त व गुणवत्ता परीक्षित' : 'Received at Regional Mandi Hub')
                            : isConfirmed
                            ? (lang === 'hi' ? 'ऑर्डर स्वीकृत - किसान पुष्टि पूर्ण' : 'Order Confirmed — Seller Responses Complete')
                            : isPartiallyConfirmed
                            ? (lang === 'hi' ? 'आंशिक रूप से स्वीकृत (शेष पुष्टि प्रतीक्षित)' : 'Partially Confirmed (Waiting for Remaining Farmers)')
                            : (lang === 'hi' ? 'ऑर्डर दर्ज - किसान पुष्टि प्रतीक्षित' : 'Order Placed — Pending Farmer Confirmation')}
                        </h3>
                      </div>

                      <span
                        className={`px-2.5 py-0.5 rounded-full text-[10px] font-extrabold uppercase tracking-wide border ${
                          ordSt === 'cancelled'
                            ? (order.cancelledBy === 'system' ? 'bg-slate-100 text-slate-800 border-slate-300' : 'bg-red-50 text-red-800 border-red-200')
                            : isDelivered
                            ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                            : isInTransit
                            ? 'bg-blue-50 text-blue-800 border-blue-200'
                            : isHubReceived
                            ? 'bg-purple-50 text-purple-800 border-purple-200'
                            : isConfirmed
                            ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                            : isPartiallyConfirmed
                            ? 'bg-amber-50 text-amber-900 border-amber-300'
                            : 'bg-amber-50 text-amber-800 border-amber-200'
                        }`}
                      >
                        {ordSt === 'cancelled'
                          ? (order.cancelledBy === 'buyer'
                            ? (lang === 'hi' ? 'ग्राहक द्वारा रद्द' : 'Cancelled by Buyer')
                            : order.cancelledBy === 'system'
                            ? (lang === 'hi' ? 'सिस्टम समय-सीमा समाप्त' : 'Cancelled by System')
                            : (lang === 'hi' ? 'किसान द्वारा अस्वीकृत' : 'Declined by Farmer'))
                          : isDelivered
                          ? (lang === 'hi' ? 'डिलीवर हुआ' : 'Delivered')
                          : isInTransit
                          ? (lang === 'hi' ? 'परिवहन में' : 'In Freight Transit')
                          : isHubReceived
                          ? (lang === 'hi' ? 'मंडी हब में प्राप्त' : 'Mandi Hub Received')
                          : isConfirmed
                          ? (lang === 'hi' ? 'ऑर्डर स्वीकृत' : 'Order Confirmed')
                          : isPartiallyConfirmed
                          ? (lang === 'hi' ? 'आंशिक स्वीकृत' : 'Partially Confirmed')
                          : (lang === 'hi' ? 'ऑर्डर दर्ज' : 'Placed')}
                      </span>
                    </div>

                    {/* Partial Refund Processed Alert Banner */}
                    {hasDeclined && refundDiff > 0 && (
                      <div className="p-3 sm:p-3.5 rounded-2xl bg-amber-50/90 border border-amber-300/80 text-amber-950 flex items-start sm:items-center justify-between gap-3 shadow-2xs">
                        <div className="flex items-center gap-2.5 min-w-0">
                          <div className="w-8 h-8 rounded-xl bg-amber-100 text-amber-800 flex items-center justify-center shrink-0">
                            <RotateCcw className="w-4 h-4 text-amber-700" />
                          </div>
                          <div className="min-w-0">
                            <p className="font-extrabold text-xs text-amber-950 flex items-center gap-1.5">
                              <span>{lang === 'hi' ? 'मूल्य समायोजन एवं आंशिक रिफंड जमा' : 'Price Adjusted & Escrow Refund Issued'}</span>
                            </p>
                            <p className="text-[11px] text-amber-800 font-medium truncate">
                              {lang === 'hi'
                                ? `किसान द्वारा आइटम अस्वीकृत होने से कम हुए ₹${refundDiff.toLocaleString('en-IN')} की अंतर राशि आपके एस्क्रो बैलेंस में स्वतः रिफंड कर दी गई है।`
                                : `One or more produce items were declined by sellers. ₹${refundDiff.toLocaleString('en-IN')} difference refunded to your Escrow wallet.`}
                            </p>
                          </div>
                        </div>
                        <span className="px-2.5 py-1 rounded-xl bg-emerald-100 text-emerald-900 font-black text-xs shrink-0 border border-emerald-300/80 flex items-center gap-1 shadow-2xs">
                          + ₹{refundDiff.toLocaleString('en-IN')} {lang === 'hi' ? 'रिफंड' : 'Refunded'}
                        </span>
                      </div>
                    )}

                    {/* NO DRIVER AVAILABLE BANNER & RETRY BUTTON */}
                    {(order.driverSearchStatus === 'no_driver_available' || (!order.driver && !order.lastMileDeliveryAgent && ['order_confirmed', 'confirmed_and_packing', 'driver_en_route_to_farm', 'ready_for_dispatch'].includes(ordSt))) && ordSt !== 'cancelled' && (
                      <div className="p-3 sm:p-3.5 rounded-2xl bg-amber-50 border border-amber-300 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 text-xs shadow-2xs">
                        <div className="flex items-center gap-2.5">
                          <div className="w-8 h-8 rounded-xl bg-amber-100 text-amber-800 flex items-center justify-center shrink-0">
                            <Truck className="w-4 h-4 text-amber-700 animate-pulse" />
                          </div>
                          <div>
                            <span className="text-[11px] font-extrabold text-amber-950 block">
                              {lang === 'hi' ? '⚠️ वर्तमान में कोई ट्रांसपोर्टर ड्राइवर उपलब्ध नहीं है' : '⚠️ No Transporter Driver Available Right Now'}
                            </span>
                            <span className="text-[11px] font-medium text-amber-800">
                              {lang === 'hi'
                                ? 'सभी क्षेत्रीय ड्राइवर वर्तमान में ट्रिप पर हैं। 1st-माइल डिलीवरी हब पर पूरा होने पर ड्राइवर स्वतः उपलब्ध हो जाएंगे।'
                                : 'All regional Mandi drivers are currently active on trip. Drivers will become available automatically once 1st-mile deliveries drop off at Mandi Hub.'}
                            </span>
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() => handleRetryDriverSearch(order._id || order.orderId)}
                          disabled={retryingOrderId === (order._id || order.orderId)}
                          className="px-3.5 py-2 rounded-xl bg-amber-600 hover:bg-amber-700 disabled:opacity-50 text-white font-bold text-xs shadow-2xs transition-all shrink-0 cursor-pointer flex items-center gap-1.5"
                        >
                          <RefreshCw className={`w-3.5 h-3.5 ${retryingOrderId === (order._id || order.orderId) ? 'animate-spin' : ''}`} />
                          <span>{retryingOrderId === (order._id || order.orderId) ? (lang === 'hi' ? 'खोज जारी...' : 'Searching...') : (lang === 'hi' ? 'ड्राइवर पुनः खोजें' : 'Search Again for Drivers')}</span>
                        </button>
                      </div>
                    )}

                    {/* BUYER GATE HANDOVER OTP BANNER FOR IN-TRANSIT / PICKED UP ORDERS */}
                    {(isInTransit || isHubReceived || ordSt === 'out_for_delivery' || orderMaxW >= 2) && ordSt !== 'cancelled' && !isDelivered && (
                      <div className="p-3.5 rounded-2xl bg-gradient-to-r from-amber-500/15 via-amber-500/10 to-purple-500/10 border border-amber-400/50 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs shadow-2xs">
                        <div className="flex items-center gap-2.5">
                          <div className="w-8 h-8 rounded-xl bg-amber-100 text-amber-800 flex items-center justify-center shrink-0">
                            <Tag className="w-4 h-4 text-amber-700" />
                          </div>
                          <div>
                            <span className="text-[10px] font-black uppercase tracking-wider text-amber-900 block">
                              {lang === 'hi' ? '🔑 अंतिम डिलीवरी हैंडओवर सुरक्षा ओटीपी (ड्राइवर को दें)' : '🔑 Delivery Handover Security OTP (Give to Driver)'}
                            </span>
                            <span className="text-[11px] font-semibold text-slate-700">
                              {order.driver && !order.driver.name?.startsWith('Awaiting')
                                ? (lang === 'hi' ? `चालक: ${order.driver.name} (${order.driver.vehicleNumber}) - फोन: ${order.driver.phone}` : `Carrier Driver: ${order.driver.name} (${order.driver.vehicleNumber}) - Tel: ${order.driver.phone}`)
                                : (lang === 'hi' ? 'गेट पर डिलीवरी चालक आने पर यह कोड साझा करें:' : 'Share this 4-digit code with the delivery driver at your gate:')}
                            </span>
                          </div>
                        </div>
                        <span className="font-mono text-base font-black bg-amber-200/90 border border-amber-300 px-3 py-1 rounded-lg text-amber-950 tracking-widest shadow-2xs shrink-0">
                          {order.deliveryOtp || order.destHubDropOtp || generateRandomOtp(order.orderId || order._id, 'delivery')}
                        </span>
                      </div>
                    )}

                    {/* Multi-Item Produce List & Action Column */}
                    <div className="flex flex-col lg:flex-row items-start justify-between gap-5">
                      {/* Left: All Produce Items in Order */}
                      <div className="space-y-3 flex-1 min-w-0 w-full">
                        {((order.items && order.items.length > 0) ? order.items : [order.item]).map((item, itemIdx) => {
                          const itemCropName = item?.cropName || item?.name || 'Fresh Produce';
                          const itemCropNameHi = item?.cropNameHi || itemCropName;
                          const itemVariety = item?.variety || 'Grade A Standard';
                          const itemImg = item?.coverImage || item?.image || 'https://images.unsplash.com/photo-1592924357228-91a4daadcfea?auto=format&fit=crop&w=800&q=80';
                          const itemQty = item?.quantity || 1;
                          const itemUnit = item?.unit || 'quintal';
                          const itemPrice = item?.pricePerUnit || item?.listedPricePerUnit || 0;
                          const itemSellerObj = (typeof item?.sellerId === 'object' && item?.sellerId) ? item.sellerId : {};
                          const itemHubObj = (typeof item?.originHubId === 'object' && item?.originHubId) ? item.originHubId : {};

                          const itemSellerRaw = item?.sellerName || itemSellerObj.companyName || itemSellerObj.fullName || itemSellerObj.name || order.seller?.name;
                          const itemHubRaw = item?.originHub || itemHubObj.hubName || order.seller?.originHub;

                          const itemSeller = itemSellerRaw && itemSellerRaw !== 'Verified Seller' && itemSellerRaw !== 'Verified Farmer' && itemSellerRaw !== 'Farmer Owner'
                            ? itemSellerRaw
                            : resolveSellerName(itemSellerRaw, itemCropName);

                          const itemHub = itemHubRaw && itemHubRaw !== 'Local Hub' && itemHubRaw !== 'Central Hub' && itemHubRaw !== 'Central Mandi Hub'
                            ? itemHubRaw
                            : resolveOriginHub(itemHubRaw, itemCropName);
                          
                          const rawItemSt = item?.itemStatus || 'placed';
                          const isDeclinedItem = rawItemSt === 'declined_by_seller' || ordSt === 'cancelled';
                          const isDispatchedOrInTransit = ['dispatched_by_farmer', 'in_transit_to_dest_hub', 'in_transit', 'inter_hub_transit'].includes(rawItemSt);
                          const isAcceptedItem = ['accepted_by_seller', 'awaiting_driver_assignment'].includes(rawItemSt);
                          const isOriginReceived = ['origin_hub_received', 'received_at_origin_hub', 'quality_approved'].includes(rawItemSt);
                          const isDeliveredItem = ['delivered_to_buyer', 'delivered', 'completed'].includes(rawItemSt);

                          return (
                            <div
                              key={itemIdx}
                              className="p-3.5 rounded-2xl bg-slate-50/80 border border-slate-200/90 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 transition-all hover:bg-slate-50"
                            >
                              <div className="flex items-center gap-3.5 min-w-0 flex-1">
                                <img
                                  src={itemImg}
                                  alt={itemCropName}
                                  onError={(e) => {
                                    e.currentTarget.src = 'https://images.unsplash.com/photo-1592924357228-91a4daadcfea?auto=format&fit=crop&w=800&q=80';
                                  }}
                                  className="w-14 h-14 sm:w-16 sm:h-16 rounded-xl object-cover border border-slate-200 shrink-0 shadow-2xs"
                                />

                                <div className="space-y-0.5 min-w-0 flex-1">
                                  <h4 className="font-extrabold text-xs sm:text-sm text-slate-900 truncate">
                                    {lang === 'hi' ? itemCropNameHi : itemCropName}
                                  </h4>
                                  <p className="text-[11px] text-slate-500 font-semibold truncate">
                                    {itemVariety} • <strong className="text-slate-800">{itemQty} {itemUnit === 'kg' ? 'kg' : 'Qtl'}</strong> @ ₹{itemPrice.toLocaleString('en-IN')}/{itemUnit === 'kg' ? 'kg' : 'Qtl'}
                                  </p>
                                  <div className="flex items-center gap-2 text-[11px] text-slate-500 flex-wrap pt-0.5">
                                    <span>{lang === 'hi' ? 'मालिक/किसान:' : 'Owner:'} <strong className="text-slate-900">{itemSeller}</strong></span>
                                    <span>•</span>
                                    <span>{lang === 'hi' ? 'हब:' : 'Hub:'} <strong className="text-purple-900 font-bold">{itemHub}</strong></span>
                                    <span className="text-[10px] text-slate-500 font-medium font-mono">({resolveHubAddress(itemHub, itemCropName, itemHubObj)})</span>
                                  </div>
                                </div>
                              </div>

                              {/* Item Status Tag */}
                              <div className="shrink-0 flex items-center gap-2">
                                {isDeclinedItem ? (
                                  <span className="px-2.5 py-1 rounded-lg text-[10px] font-black uppercase bg-red-100 text-red-800 border border-red-200 flex items-center gap-1">
                                    <XCircle className="w-3.5 h-3.5 text-red-700" />
                                    <span>
                                      {order.cancelledBy === 'buyer'
                                        ? (lang === 'hi' ? 'ग्राहक द्वारा रद्द (रिफंड)' : 'Cancelled by Buyer (Refunded)')
                                        : order.cancelledBy === 'system'
                                        ? (lang === 'hi' ? 'सिस्टम समय-सीमा समाप्त (रिफंड)' : 'Cancelled by System (24h Timeout)')
                                        : (lang === 'hi' ? 'किसान द्वारा अस्वीकृत (रिफंड)' : 'Declined by Farmer (Refunded)')}
                                    </span>
                                  </span>
                                ) : isDispatchedOrInTransit ? (
                                  <span className="px-2.5 py-1 rounded-lg text-[10px] font-black uppercase bg-blue-100 text-blue-900 border border-blue-200 flex items-center gap-1">
                                    <Truck className="w-3.5 h-3.5 text-blue-700" />
                                    <span>{lang === 'hi' ? 'अंतर-हब परिवहन में' : 'Dispatched / In Transit'}</span>
                                  </span>
                                ) : isOriginReceived ? (
                                  <span className="px-2.5 py-1 rounded-lg text-[10px] font-black uppercase bg-teal-100 text-teal-900 border border-teal-200 flex items-center gap-1">
                                    <Warehouse className="w-3.5 h-3.5 text-teal-700" />
                                    <span>{lang === 'hi' ? 'मंडी हब प्राप्त' : 'Received at Hub'}</span>
                                  </span>
                                ) : isDeliveredItem ? (
                                  <span className="px-2.5 py-1 rounded-lg text-[10px] font-black uppercase bg-purple-100 text-purple-900 border border-purple-200 flex items-center gap-1">
                                    <CheckCircle2 className="w-3.5 h-3.5 text-purple-700" />
                                    <span>{lang === 'hi' ? 'डिलीवर किया गया' : 'Delivered'}</span>
                                  </span>
                                ) : isAcceptedItem ? (
                                  <span className="px-2.5 py-1 rounded-lg text-[10px] font-black uppercase bg-emerald-100 text-emerald-900 border border-emerald-200 flex items-center gap-1">
                                    <CheckCircle2 className="w-3.5 h-3.5 text-emerald-700" />
                                    <span>{lang === 'hi' ? 'किसान द्वारा स्वीकृत' : 'Farmer Approved'}</span>
                                  </span>
                                ) : (
                                  <span className="px-2.5 py-1 rounded-lg text-[10px] font-black uppercase bg-amber-100 text-amber-900 border border-amber-200 flex items-center gap-1">
                                    <Clock className="w-3.5 h-3.5 text-amber-700" />
                                    <span>{lang === 'hi' ? 'पुष्टि प्रतीक्षित' : 'Pending Farmer Approval'}</span>
                                  </span>
                                )}
                              </div>
                            </div>
                          );
                      })}
                    </div>

                    {/* Right: Action Column */}
                    <div className="w-full lg:w-48 flex flex-row lg:flex-col gap-2 shrink-0 border-t lg:border-t-0 pt-3 lg:pt-0 border-slate-100">
                      <button
                        type="button"
                        onClick={() => setSelectedOrderDetails(order)}
                        className="flex-1 lg:w-full py-2.5 px-3.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-white font-bold text-xs shadow-2xs transition-all flex items-center justify-center gap-1.5 cursor-pointer"
                      >
                        <Package className="w-3.5 h-3.5" />
                        <span>{lang === 'hi' ? 'सभी सामान देखें' : 'View Order Items'}</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => setSelectedTrackingOrder(order)}
                        className="flex-1 lg:w-full py-2 px-3.5 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white font-bold text-xs shadow-2xs transition-all flex items-center justify-center gap-1.5 cursor-pointer"
                      >
                        <Truck className="w-3.5 h-3.5" />
                        <span>{lang === 'hi' ? 'डिस्पैच स्थिति' : 'Track Status'}</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => setInvoiceModalOrder(order)}
                        className="flex-1 lg:w-full py-2 px-3.5 rounded-xl bg-white hover:bg-slate-50 text-slate-700 hover:text-slate-900 border border-slate-200 font-bold text-xs transition-all shadow-2xs flex items-center justify-center gap-1.5 cursor-pointer"
                      >
                        <FileText className="w-3.5 h-3.5 text-slate-500" />
                        <span>{lang === 'hi' ? 'मंडी रसीद' : 'Mandi Invoice'}</span>
                      </button>

                      {/* Rate & Review Button for Delivered Orders */}
                      {isDelivered && (
                        <button
                          type="button"
                          onClick={() => handleOpenReviewModal(order)}
                          className="flex-1 lg:w-full py-2 px-3.5 rounded-xl bg-amber-50 hover:bg-amber-100 text-amber-900 border border-amber-300/80 font-bold text-xs shadow-2xs transition-all flex items-center justify-center gap-1.5 cursor-pointer"
                        >
                          <Star className="w-3.5 h-3.5 fill-amber-400 text-amber-500" />
                          <span>{order.hasReviewed ? (lang === 'hi' ? 'समीक्षा देखें' : 'View Review') : (lang === 'hi' ? 'रेटिंग व समीक्षा दें' : 'Rate & Review')}</span>
                        </button>
                      )}

                      {/* Cancel Order Button: Tiered refund based on order stage */}
                      {!['delivered', 'completed', 'cancelled', 'delivered_to_buyer'].includes(order.status) && (() => {
                        const refTier = getRefundTierInfo(order.status);
                        return (
                          <button
                            type="button"
                            onClick={() => setCancelModalOrder(order)}
                            className={`flex-1 lg:w-full py-2 px-3 rounded-xl font-bold text-xs transition-all flex items-center justify-center gap-1 cursor-pointer ${
                              refTier.pct === 100
                                ? 'bg-red-50 hover:bg-red-100 text-red-700 hover:text-red-800 border border-red-200/90'
                                : 'bg-amber-50 hover:bg-amber-100 text-amber-800 hover:text-amber-900 border border-amber-200/90'
                            }`}
                          >
                            <X className="w-3.5 h-3.5" />
                            <span>{lang === 'hi'
                              ? (refTier.pct === 100 ? 'रद्द करें (निःशुल्क)' : `रद्द करें (${refTier.pct}% रिफंड)`)
                              : (refTier.pct === 100 ? 'Cancel Order (Free)' : `Cancel (${refTier.pct}% Refund)`)}
                            </span>
                          </button>
                        );
                      })()}

                      {order.status === 'cancelled' && (
                        <div className="w-full py-1.5 px-2 rounded-xl bg-red-50 text-red-800 text-[11px] font-extrabold text-center border border-red-200/60">
                          {lang === 'hi'
                            ? `ऑर्डर रद्द (${order.refundPercentage || 100}% रिफंड${order.refundAmount ? ` — ₹${Number(order.refundAmount).toLocaleString('en-IN')}` : ''})`
                            : `Order Cancelled (${order.refundPercentage || 100}% Refund${order.refundAmount ? ` — ₹${Number(order.refundAmount).toLocaleString('en-IN')}` : ''})`}
                        </div>
                      )}
                    </div>
                  </div>

                  {/* ----------------------------------------------------------- */}
                  {/* 3. COMPACT 4-STEP DISPATCH PROGRESS BAR                     */}
                  {/* ----------------------------------------------------------- */}
                  <div className="pt-3 border-t border-slate-100">
                    <div className="grid grid-cols-4 gap-2 text-center text-[10px] sm:text-[11px] font-bold">
                      <div className={orderMaxW >= 0 ? 'text-emerald-800 font-extrabold' : 'text-slate-400'}>
                        {lang === 'hi' ? '1. ऑर्डर दर्ज' : '1. Placed'}
                      </div>
                      <div className={orderMaxW >= 1 ? 'text-emerald-800 font-extrabold' : 'text-slate-400'}>
                        {lang === 'hi' ? '2. हब पुष्टि' : '2. Confirmed'}
                      </div>
                      <div className={orderMaxW >= 5 ? 'text-emerald-800 font-extrabold' : 'text-slate-400'}>
                        {lang === 'hi' ? '3. रास्ते में' : '3. In-Transit'}
                      </div>
                      <div className={orderMaxW >= 6 ? 'text-emerald-800 font-extrabold' : 'text-slate-400'}>
                        {lang === 'hi' ? '4. डिलीवर' : '4. Delivered'}
                      </div>
                    </div>

                    {/* Stepper Line */}
                    <div className="w-full bg-slate-100 h-1.5 rounded-full overflow-hidden flex mt-1.5">
                      <div
                        className={`h-full transition-all duration-500 ${
                          orderMaxW >= 6
                            ? 'w-full bg-emerald-600'
                            : orderMaxW >= 5
                              ? 'w-3/4 bg-blue-600'
                              : orderMaxW >= 1
                                ? 'w-1/2 bg-emerald-500'
                                : 'w-1/4 bg-amber-500'
                        }`}
                      />
                    </div>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* ========================================================================= */}
      {/* MODAL 1: LIVE DISPATCH TRACKING MODAL                                     */}
      {/* ========================================================================= */}
      {selectedTrackingOrder && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs animate-in fade-in duration-200">
          <div className="bg-white rounded-3xl max-w-lg w-full max-h-[90vh] overflow-y-auto custom-scrollbar shadow-2xl border border-slate-200 p-6 space-y-5 animate-in zoom-in-95 duration-200">
            {/* Modal Header */}
            <div className="flex items-center justify-between pb-3 border-b border-slate-100">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-emerald-50 text-emerald-700 flex items-center justify-center font-bold">
                  <Truck className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="font-extrabold text-base text-slate-900">
                    {lang === 'hi' ? 'लाइव डिस्पैच ट्रैकिंग' : 'Live Dispatch Tracking'}
                  </h3>
                  <p className="text-xs font-mono text-slate-500">{selectedTrackingOrder.orderId}</p>
                </div>
              </div>

              <button
                onClick={() => setSelectedTrackingOrder(null)}
                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 transition-colors cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Produce Summary */}
            <div className="p-3.5 rounded-2xl bg-emerald-50/70 border border-emerald-200 text-xs flex justify-between items-center">
              <div>
                <p className="font-extrabold text-slate-900 text-sm">
                  {lang === 'hi' ? selectedTrackingOrder.item?.cropNameHi || selectedTrackingOrder.item?.cropName : selectedTrackingOrder.item?.cropName}
                </p>
                <p className="text-slate-600">
                  {selectedTrackingOrder.item?.quantity} Quintals • {selectedTrackingOrder.seller?.originHub}
                </p>
              </div>
              <span className="font-black text-emerald-800 text-sm">
                ₹{(selectedTrackingOrder.costs?.totalAmount || 0).toLocaleString('en-IN')}
              </span>
            </div>

            {/* Step-by-Step Vertical Timeline */}
            <div className="space-y-4 pl-2">
              {selectedTrackingOrder.trackingTimeline.map((step, idx) => {
                const isCompleted = step.completed;
                const isCurrent = step.current;

                return (
                  <div key={idx} className="relative flex items-start gap-4">
                    {/* Vertical Connecting Line */}
                    {idx < selectedTrackingOrder.trackingTimeline.length - 1 && (
                      <div
                        className={`absolute left-3.5 top-7 bottom-0 w-0.5 -translate-x-1/2 ${
                          isCompleted ? 'bg-emerald-600' : 'bg-slate-200'
                        }`}
                      />
                    )}

                    {/* Step Icon */}
                    <div
                      className={`w-7 h-7 rounded-full shrink-0 flex items-center justify-center text-xs font-bold z-10 ${
                        isCompleted
                          ? 'bg-emerald-600 text-white shadow-xs'
                          : isCurrent
                            ? 'bg-blue-600 text-white ring-4 ring-blue-100'
                            : 'bg-slate-100 text-slate-400 border border-slate-300'
                      }`}
                    >
                      {isCompleted ? <CheckCircle2 className="w-4 h-4" /> : idx + 1}
                    </div>

                    {/* Step Details */}
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center justify-between">
                        <p className={`text-xs font-bold leading-tight ${isCompleted ? 'text-slate-900' : 'text-slate-500'}`}>
                          {step.title}
                        </p>
                        <span className="text-[10px] text-slate-400 font-medium">{step.timestamp}</span>
                      </div>
                      <p className="text-[11px] text-slate-500 mt-0.5">{step.desc}</p>
                    </div>
                  </div>
                );
              })}
            </div>

            {/* Carrier / Driver Card if In-Transit */}
            {selectedTrackingOrder.driver && (
              <div className="p-3.5 rounded-2xl bg-slate-50 border border-slate-200 text-xs space-y-2">
                <p className="font-extrabold text-slate-800 flex items-center gap-1.5">
                  <Truck className="w-3.5 h-3.5 text-emerald-600" />
                  <span>{lang === 'hi' ? 'आवंटित मंडी लॉजिस्टिक्स वाहक' : 'Assigned Mandi Logistics Carrier'}</span>
                </p>
                <div className="flex justify-between text-slate-600">
                  <span>{lang === 'hi' ? 'चालक:' : 'Driver:'}</span>
                  <span className="font-bold text-slate-900">{selectedTrackingOrder.driver.name}</span>
                </div>
                <div className="flex justify-between text-slate-600">
                  <span>{lang === 'hi' ? 'वाहन क्र.:' : 'Vehicle:'}</span>
                  <span className="font-mono font-bold text-slate-900">{selectedTrackingOrder.driver.vehicleNumber}</span>
                </div>
                <div className="flex justify-between text-slate-600">
                  <span>{lang === 'hi' ? 'वाहन प्रकार:' : 'Type:'}</span>
                  <span className="font-medium text-slate-800">{selectedTrackingOrder.driver.vehicleType}</span>
                </div>
              </div>
            )}

            <button
              type="button"
              onClick={() => setSelectedTrackingOrder(null)}
              className="w-full py-2.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold text-xs transition-colors cursor-pointer"
            >
              {lang === 'hi' ? 'बंद करें' : 'Close Tracking Window'}
            </button>
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* MODAL 2: MANDI INVOICE / RECEIPT MODAL                                    */}
      {/* ========================================================================= */}
      {invoiceModalOrder && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs animate-in fade-in duration-200">
          <div className="bg-white rounded-3xl max-w-lg w-full shadow-2xl border border-slate-200 p-6 space-y-5 animate-in zoom-in-95 duration-200">
            {/* Header */}
            <div className="flex items-center justify-between pb-3 border-b border-slate-100">
              <div className="flex items-center gap-2">
                <div className="w-8 h-8 rounded-lg bg-emerald-100 text-emerald-800 flex items-center justify-center font-bold">
                  <FileText className="w-4 h-4" />
                </div>
                <div>
                  <h3 className="font-extrabold text-sm text-slate-900">
                    {lang === 'hi' ? 'मंडी खरीद रसीद' : 'Mandi Procurement Receipt'}
                  </h3>
                  <p className="text-[10px] font-mono text-slate-500">{invoiceModalOrder.orderId}</p>
                </div>
              </div>

              <button
                onClick={() => setInvoiceModalOrder(null)}
                className="p-1 rounded-lg text-slate-400 hover:text-slate-700 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Printable Receipt Body */}
            <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200 text-xs space-y-3 font-mono">
              <div className="text-center pb-2 border-b border-dashed border-slate-300">
                <h4 className="font-black text-slate-900 text-sm">KHETSETU AGRO MARKETPLACE</h4>
                <p className="text-[10px] text-slate-500">Government Electronic Mandi Integration</p>
              </div>

              <div className="flex justify-between">
                <span className="text-slate-500">Order ID:</span>
                <span className="font-bold text-slate-800">{invoiceModalOrder.orderId}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">Seller Producer:</span>
                <span className="font-bold text-slate-800">
                  {invoiceModalOrder.item?.sellerName && invoiceModalOrder.item.sellerName !== 'Verified Seller'
                    ? invoiceModalOrder.item.sellerName
                    : invoiceModalOrder.seller?.name && invoiceModalOrder.seller.name !== 'Verified Seller'
                      ? invoiceModalOrder.seller.name
                      : resolveSellerName(invoiceModalOrder.seller?.name, invoiceModalOrder.item?.cropName)}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">Origin Hub:</span>
                <span className="font-bold text-slate-800">
                  {invoiceModalOrder.item?.originHub && invoiceModalOrder.item.originHub !== 'Local Hub'
                    ? invoiceModalOrder.item.originHub
                    : invoiceModalOrder.seller?.originHub && invoiceModalOrder.seller.originHub !== 'Local Hub'
                      ? invoiceModalOrder.seller.originHub
                      : resolveOriginHub(invoiceModalOrder.seller?.originHub, invoiceModalOrder.item?.cropName)}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">Item:</span>
                <span className="font-bold text-slate-800">
                  {invoiceModalOrder.item?.cropName} ({invoiceModalOrder.item?.quantity} Qtl)
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">Base Crop Subtotal:</span>
                <span className="font-bold text-slate-800">
                  ₹{(invoiceModalOrder.costs?.cropSubtotal || 0).toLocaleString('en-IN')}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">Hub Grading & Testing:</span>
                <span className="font-bold text-slate-800">
                  ₹{(invoiceModalOrder.costs?.hubHandlingFee || 0).toLocaleString('en-IN')}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">Transport & Mandi Tax:</span>
                <span className="font-bold text-slate-800">
                  ₹{((invoiceModalOrder.costs?.logisticsFee || 0) + (invoiceModalOrder.costs?.tax || 0)).toLocaleString('en-IN')}
                </span>
              </div>

              <div className="pt-2 border-t border-dashed border-slate-300 flex justify-between font-bold text-sm text-emerald-900">
                <span>TOTAL SETTLED:</span>
                <span>₹{(invoiceModalOrder.costs?.totalAmount || 0).toLocaleString('en-IN')}</span>
              </div>
            </div>

            {/* Actions */}
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => {
                  window.print();
                }}
                className="flex-1 py-2.5 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white font-bold text-xs transition-all flex items-center justify-center gap-2 cursor-pointer"
              >
                <Download className="w-3.5 h-3.5" />
                <span>{lang === 'hi' ? 'रसीद प्रिंट / डाउनलोड करें' : 'Print / Download PDF'}</span>
              </button>
              <button
                type="button"
                onClick={() => setInvoiceModalOrder(null)}
                className="py-2.5 px-4 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold text-xs transition-colors cursor-pointer"
              >
                {lang === 'hi' ? 'बंद करें' : 'Close'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* MODAL 3: FREE ORDER CANCELLATION MODAL                                    */}
      {/* ========================================================================= */}
      {cancelModalOrder && (() => {
        const ordStatus = cancelModalOrder.status || cancelModalOrder.orderStatus || 'placed';
        const tier = getRefundTierInfo(ordStatus);
        const orderTotal = cancelModalOrder.costs?.totalAmount || cancelModalOrder.grandTotal || (cancelModalOrder.costs?.cropSubtotal || 0) + 139;
        const estRefund = Math.round((orderTotal * tier.pct) / 100);
        const estFee = Math.max(0, orderTotal - estRefund);

        return (
          <div 
            onClick={() => setCancelModalOrder(null)}
            className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs animate-in fade-in duration-200 cursor-pointer"
          >
            <div 
              onClick={(e) => e.stopPropagation()}
              className="bg-white rounded-3xl max-w-md w-full p-6 shadow-2xl border border-slate-200 space-y-4 animate-in zoom-in-95 duration-200 cursor-default"
            >
              {/* Modal Header */}
              <div className="flex items-center justify-between border-b border-slate-100 pb-3">
                <div className="flex items-center gap-2.5">
                  <div className="w-9 h-9 rounded-xl bg-red-100 text-red-700 flex items-center justify-center font-bold">
                    <X className="w-5 h-5" />
                  </div>
                  <div>
                    <h3 className="font-extrabold text-base text-slate-900">
                      {lang === 'hi' ? 'ऑर्डर रद्द करें' : 'Cancel Order'}
                    </h3>
                    <p className="text-xs text-slate-500 font-mono">{cancelModalOrder.orderId}</p>
                  </div>
                </div>
                <button
                  onClick={() => setCancelModalOrder(null)}
                  className="p-1 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 cursor-pointer"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              {/* Dynamic Guarantee Banner */}
              <div className={`p-3.5 rounded-2xl border flex items-start gap-3 ${
                tier.pct === 100 ? 'bg-emerald-50 border-emerald-200' : 'bg-amber-50 border-amber-200'
              }`}>
                <ShieldCheck className={`w-5 h-5 shrink-0 mt-0.5 ${
                  tier.pct === 100 ? 'text-emerald-700' : 'text-amber-700'
                }`} />
                <div className="space-y-0.5">
                  <span className={`text-xs font-black uppercase tracking-wider block ${
                    tier.pct === 100 ? 'text-emerald-900' : 'text-amber-900'
                  }`}>
                    {lang === 'hi' ? tier.badgeHi : tier.badge}
                  </span>
                  <p className={`text-xs font-medium leading-relaxed ${
                    tier.pct === 100 ? 'text-emerald-800' : 'text-amber-900'
                  }`}>
                    {lang === 'hi' ? tier.descHi : tier.desc}
                  </p>
                </div>
              </div>

              {/* Financial Calculation Breakdown Box */}
              <div className="p-3.5 rounded-2xl bg-slate-50 border border-slate-200/90 space-y-2 text-xs">
                <div className="flex items-center justify-between text-slate-500 font-medium">
                  <span>{lang === 'hi' ? 'ऑर्डर कुल राशि:' : 'Total Order Amount:'}</span>
                  <span className="font-bold text-slate-800">₹{orderTotal.toLocaleString('en-IN')}</span>
                </div>
                <div className="flex items-center justify-between text-emerald-800 font-extrabold">
                  <span>{lang === 'hi' ? `रिफंड प्रतिशत (${tier.pct}%):` : `Estimated Refund (${tier.pct}%):`}</span>
                  <span>₹{estRefund.toLocaleString('en-IN')}</span>
                </div>
                {tier.feePct > 0 && (
                  <div className="flex items-center justify-between text-red-700 font-medium pt-1 border-t border-slate-200/70">
                    <span>{lang === 'hi' ? `कटौती शुल्क (${tier.feePct}%):` : `Deduction Charge (${tier.feePct}%):`}</span>
                    <span>- ₹{estFee.toLocaleString('en-IN')}</span>
                  </div>
                )}
              </div>

              {/* Reason Selector */}
              <div className="space-y-1.5">
                <label className="text-xs font-bold text-slate-700 block">
                  {lang === 'hi' ? 'रद्दीकरण का कारण:' : 'Reason for Cancellation:'}
                </label>
                <select
                  value={cancelReason}
                  onChange={(e) => setCancelReason(e.target.value)}
                  className="w-full p-2.5 text-xs font-semibold rounded-xl border border-slate-300 bg-slate-50 text-slate-800 outline-none focus:border-emerald-600 cursor-pointer"
                >
                  <option value="Ordered by mistake">{lang === 'hi' ? 'गलती से ऑर्डर हो गया' : 'Ordered by mistake'}</option>
                  <option value="Procurement plan changed">{lang === 'hi' ? 'खरीद योजना बदल गई' : 'Procurement plan changed'}</option>
                  <option value="Found better pricing elsewhere">{lang === 'hi' ? 'बेहतर मूल्य मिला' : 'Found better pricing elsewhere'}</option>
                  <option value="Delivery time delay">{lang === 'hi' ? 'डिलीवरी समय में बदलाव' : 'Delivery time delay'}</option>
                </select>
              </div>

              {/* Modal Actions */}
              <div className="pt-2 flex items-center gap-3">
                <button
                  type="button"
                  onClick={() => setCancelModalOrder(null)}
                  className="flex-1 py-3 px-4 rounded-xl border border-slate-200 text-slate-700 hover:bg-slate-100 font-bold text-xs transition-colors cursor-pointer"
                >
                  {lang === 'hi' ? 'ऑर्डर रखें' : 'Keep Order'}
                </button>
                <button
                  type="button"
                  disabled={isCancelling}
                  onClick={() => handleConfirmCancel(cancelModalOrder.orderId)}
                  className="flex-1 py-3 px-4 rounded-xl bg-red-600 hover:bg-red-700 disabled:bg-slate-300 text-white font-extrabold text-xs shadow-md transition-all cursor-pointer flex items-center justify-center gap-1.5"
                >
                  <span>
                    {isCancelling
                      ? (lang === 'hi' ? 'रद्द हो रहा है...' : 'Cancelling...')
                      : (lang === 'hi' ? `रद्द करें (₹${estRefund.toLocaleString('en-IN')})` : `Cancel (${tier.pct}% Refund)`)}
                  </span>
                </button>
              </div>
            </div>
          </div>
        );
      })()}
      {/* ========================================================================= */}
      {/* MODAL 4: ORDER PRODUCE ITEMS & CONFIRMATION BREAKDOWN MODAL               */}
      {/* ========================================================================= */}
      {selectedOrderDetails && (
        <div
          onClick={() => setSelectedOrderDetails(null)}
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs animate-in fade-in duration-200 cursor-pointer"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="bg-white rounded-3xl max-w-xl w-full max-h-[90vh] overflow-y-auto custom-scrollbar shadow-2xl border border-slate-200 p-6 space-y-5 animate-in zoom-in-95 duration-200 cursor-default"
          >
            {/* Modal Header */}
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-slate-900 text-white flex items-center justify-center font-bold">
                  <Package className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="font-extrabold text-base text-slate-900">
                    {lang === 'hi' ? 'ऑर्डर सामग्री व स्थिति विवरण' : 'Order Produce Items & Status'}
                  </h3>
                  <p className="text-xs text-slate-500 font-mono">{selectedOrderDetails.orderId}</p>
                </div>
              </div>
              <button
                onClick={() => setSelectedOrderDetails(null)}
                className="p-1 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Recipient & Destination Box */}
            <div className="p-3.5 rounded-2xl bg-slate-50 border border-slate-200/80 space-y-1 text-xs">
              <div className="flex justify-between items-center text-slate-500 font-bold uppercase tracking-wider text-[10px]">
                <span>{lang === 'hi' ? 'गंतव्य' : 'Delivery Destination'}</span>
                <span className="text-emerald-800 font-extrabold">{selectedOrderDetails.statusLabel}</span>
              </div>
              <p className="font-bold text-slate-900 text-xs">
                {selectedOrderDetails.buyer?.name || 'Registered Dealer'}
              </p>
              <p className="text-slate-600 leading-relaxed text-xs">
                {selectedOrderDetails.buyer?.deliveryAddress || 'Central Mandi Hub Warehouse'}
              </p>
            </div>

            {/* BUYER FINAL DELIVERY HANDOVER SECURITY OTP PASS BANNER */}
            {(() => {
              const st = (selectedOrderDetails.status || selectedOrderDetails.orderStatus || '').toLowerCase().trim();
              const isOutForDelivery = ['out_for_delivery', 'delivered', 'completed', 'in_transit'].includes(st) || (selectedOrderDetails.maxWeight >= 5);
              const buyerOtp = selectedOrderDetails.deliveryOtp || generateRandomOtp(selectedOrderDetails.orderId || selectedOrderDetails._id, 'delivery');

              if (!isOutForDelivery) return null;

              return (
                <div className="p-4 rounded-2xl bg-amber-500/15 border border-amber-500/40 text-amber-950 space-y-2 shadow-2xs">
                  <div className="flex items-center justify-between">
                    <span className="font-extrabold text-amber-900 text-xs flex items-center gap-1.5 uppercase tracking-wider">
                      <Tag className="w-4 h-4 text-amber-700" />
                      <span>{lang === 'hi' ? 'अंतिम डिलीवरी हैंडओवर सुरक्षा ओटीपी' : 'Final Buyer Delivery Security OTP'}</span>
                    </span>
                    <span className="font-mono text-lg font-black bg-amber-200/90 border border-amber-300 px-3 py-0.5 rounded-lg text-amber-950 tracking-widest shadow-2xs">
                      {buyerOtp}
                    </span>
                  </div>
                  <p className="text-[11px] text-amber-900 font-semibold leading-relaxed">
                    {lang === 'hi'
                      ? '🔑 जब डिलीवरी एजेंट आपके गेट पर पहुंचे, तो ओपन-बॉक्स निरीक्षण के बाद ही यह 4-अंकीय ओटीपी शेयर करें।'
                      : '🔑 Share this 4-digit Delivery OTP with the driver only after verifying produce quality & open-box inspection at your gate.'}
                  </p>
                </div>
              );
            })()}

            {/* Price Adjustment & Escrow Refund Notice Banner */}
            {(() => {
              const modalItemsList = (selectedOrderDetails.items && selectedOrderDetails.items.length > 0)
                ? selectedOrderDetails.items
                : [selectedOrderDetails.item];
              const origTotal = selectedOrderDetails.costs?.totalAmount || selectedOrderDetails.grandTotal || 0;
              const accItems = modalItemsList.filter((i) => i.itemStatus !== 'declined_by_seller');
              const hasDec = modalItemsList.some((i) => i.itemStatus === 'declined_by_seller');
              const accSub = accItems.reduce((sum, item) => sum + (item.cropSubtotal || (Number(item.quantity) || 1) * (item.pricePerUnit || item.listedPricePerUnit || 0)), 0);
              const accHub = Math.round(accItems.reduce((sum, item) => sum + (Number(item.quantity) || 1) * (item.unit === 'kg' ? 0.35 : 35), 0));
              const accLog = Math.round(accItems.reduce((sum, item) => sum + (Number(item.quantity) || 1) * (item.unit === 'kg' ? 0.95 : 95), 0));
              const accTax = Math.round(accSub * 0.025);
              const adjTotal = accItems.length > 0 ? (accSub + accHub + accLog + accTax + 9) : 0;
              const diffRefund = hasDec ? Math.max(0, origTotal - adjTotal) : 0;

              if (!hasDec || diffRefund <= 0) return null;

              return (
                <div className="p-3.5 rounded-2xl bg-amber-50 border border-amber-300/80 text-amber-950 flex items-start gap-3 shadow-2xs">
                  <div className="w-8 h-8 rounded-xl bg-amber-100 text-amber-800 flex items-center justify-center shrink-0 mt-0.5">
                    <RotateCcw className="w-4 h-4 text-amber-700" />
                  </div>
                  <div className="space-y-0.5 text-xs">
                    <h5 className="font-extrabold text-amber-950 text-xs">
                      {lang === 'hi' ? 'मूल्य समायोजन एवं रिफंड सूचना' : 'Price Adjustment & Escrow Refund Notice'}
                    </h5>
                    <p className="text-amber-900 leading-relaxed font-medium">
                      {lang === 'hi'
                        ? `किसान द्वारा कुछ फसलें अस्वीकृत होने के कारण इस ऑर्डर का कुल देय मूल्य कम हो गया है। ₹${diffRefund.toLocaleString('en-IN')} की अंतर राशि आपके एस्क्रो खाते में स्वतः रिफंड कर दी गई है।`
                        : `Because one or more produce items were declined by farmers, your final payable order total was reduced. The price difference of ₹${diffRefund.toLocaleString('en-IN')} has been automatically refunded to your Escrow wallet.`}
                    </p>
                  </div>
                </div>
              );
            })()}

            {/* Items List Header */}
            <div className="space-y-2">
              <h4 className="font-black text-xs uppercase tracking-wider text-slate-500">
                {lang === 'hi' ? 'फसल प्रेषण सूची (Produce Batch Breakdown)' : 'Produce Batch Breakdown'}
              </h4>

              <div className="space-y-3">
                {(() => {
                  const orderItemsList = (selectedOrderDetails.items && selectedOrderDetails.items.length > 0)
                    ? selectedOrderDetails.items
                    : [selectedOrderDetails.item];

                  return orderItemsList.map((item, idx) => {
                    const cropName = item?.cropName || item?.name || 'Fresh Produce';
                    const cropNameHi = item?.cropNameHi || cropName;
                    const variety = item?.variety || 'Grade A Standard';
                    const image = item?.coverImage || item?.image || 'https://images.unsplash.com/photo-1592924357228-91a4daadcfea?auto=format&fit=crop&w=800&q=80';
                    const qty = item?.quantity || 1;
                    const unit = item?.unit || 'quintal';
                    const price = item?.pricePerUnit || item?.listedPricePerUnit || 0;
                    const subtotal = qty * price;
                    const itemSellerObj = typeof item?.sellerId === 'object' && item?.sellerId ? item.sellerId : {};
                    const itemHubObj = typeof item?.originHubId === 'object' && item?.originHubId ? item.originHubId : {};
                    const sellerRaw = item?.sellerName || itemSellerObj.companyName || itemSellerObj.fullName || itemSellerObj.name || selectedOrderDetails.seller?.name;
                    const hubRaw = item?.originHub || itemHubObj.hubName || selectedOrderDetails.seller?.originHub;

                    const seller = sellerRaw && sellerRaw !== 'Verified Seller' && sellerRaw !== 'Verified Farmer' && sellerRaw !== 'Farmer Owner'
                      ? sellerRaw
                      : resolveSellerName(sellerRaw, cropName);

                    const hub = hubRaw && hubRaw !== 'Local Hub' && hubRaw !== 'Central Hub' && hubRaw !== 'Central Mandi Hub'
                      ? hubRaw
                      : resolveOriginHub(hubRaw, cropName);

                    const rawItemSt = item?.itemStatus;
                    const isItemDeclined = rawItemSt === 'declined_by_seller' || selectedOrderDetails.status === 'cancelled';
                    const isItemAccepted = rawItemSt === 'accepted_by_seller' || rawItemSt === 'quality_approved' || rawItemSt === 'received_at_origin_hub' || rawItemSt === 'in_transit_to_dest_hub' || rawItemSt === 'delivered_to_buyer';
                    const isItemPending = !isItemDeclined && !isItemAccepted;

                    return (
                      <div
                        key={idx}
                        className={`p-4 rounded-2xl border shadow-2xs space-y-3 ${
                          isItemDeclined
                            ? 'bg-red-50/50 border-red-200'
                            : isItemAccepted
                            ? 'bg-white border-slate-200'
                            : 'bg-amber-50/40 border-amber-200/80'
                        }`}
                      >
                        <div className="flex items-start gap-4">
                          <img
                            src={image}
                            alt={cropName}
                            onError={(e) => {
                              e.currentTarget.src = 'https://images.unsplash.com/photo-1592924357228-91a4daadcfea?auto=format&fit=crop&w=800&q=80';
                            }}
                            className="w-16 h-16 sm:w-20 sm:h-20 rounded-xl object-cover border border-slate-200 shrink-0"
                          />

                          <div className="space-y-1 flex-1 min-w-0">
                            <div className="flex items-start justify-between gap-2">
                              <h5 className="font-extrabold text-sm text-slate-900">
                                {lang === 'hi' ? cropNameHi : cropName}
                              </h5>
                              <span className={`font-black text-sm ${isItemDeclined ? 'line-through text-slate-400' : 'text-emerald-800'}`}>
                                ₹{subtotal.toLocaleString('en-IN')}
                              </span>
                            </div>

                            <p className="text-xs text-slate-500 font-medium">
                              {variety} • {qty} {unit === 'kg' ? 'kg' : 'quintal'} @ ₹{price.toLocaleString('en-IN')}/{unit === 'kg' ? 'kg' : 'Qtl'}
                            </p>

                            <div className="flex items-center gap-2 text-xs text-slate-500 pt-0.5 flex-wrap">
                              <User className="w-3.5 h-3.5 text-emerald-700" />
                              <span>{lang === 'hi' ? 'मालिक/किसान:' : 'Owner:'} <strong className="text-slate-900">{seller}</strong></span>
                              <span>•</span>
                              <Warehouse className="w-3.5 h-3.5 text-purple-700" />
                              <span>Assigned Hub: <strong className="text-purple-900 font-extrabold">{hub}</strong></span>
                            </div>
                            <div className="text-[11px] text-slate-500 flex items-center gap-1 font-medium pt-0.5">
                              <MapPin className="w-3 h-3 text-emerald-600 shrink-0" />
                              <span>Hub Address: <strong className="text-slate-700">{resolveHubAddress(hub, cropName, itemHubObj)}</strong></span>
                            </div>
                          </div>
                        </div>

                        {/* Status Tag */}
                        <div className="pt-2 border-t border-slate-100 flex items-center justify-between text-xs">
                          <span className="text-slate-500 font-bold">
                            {lang === 'hi' ? 'पुष्टि स्थिति:' : 'Confirmation Status:'}
                          </span>
                          {isItemDeclined ? (
                            <span className="px-2.5 py-0.5 rounded-lg text-[10px] font-black uppercase bg-red-100 text-red-800 border border-red-200 flex items-center gap-1">
                              <XCircle className="w-3.5 h-3.5 text-red-700" />
                              <span>
                                {selectedOrderDetails.status === 'cancelled'
                                  ? (lang === 'hi' ? 'ऑर्डर रद्द (रिफंडेड)' : 'Order Cancelled (100% Refunded)')
                                  : (lang === 'hi' ? 'किसान द्वारा अस्वीकृत (राशि रिफंडेड)' : 'Farmer Declined (Amount Refunded)')}
                              </span>
                            </span>
                          ) : isItemAccepted ? (
                            <span className="px-2.5 py-0.5 rounded-lg text-[10px] font-black uppercase bg-emerald-100 text-emerald-900 border border-emerald-200 flex items-center gap-1">
                              <CheckCircle2 className="w-3.5 h-3.5 text-emerald-700" />
                              <span>{lang === 'hi' ? 'किसान द्वारा स्वीकृत व लॉक' : 'Farmer Approved & Locked'}</span>
                            </span>
                          ) : (
                            <span className="px-2.5 py-0.5 rounded-lg text-[10px] font-black uppercase bg-amber-100 text-amber-900 border border-amber-200 flex items-center gap-1">
                              <Clock className="w-3.5 h-3.5 text-amber-700" />
                              <span>{lang === 'hi' ? 'किसान पुष्टि प्रतीक्षित (निःशुल्क रद्द)' : 'Pending Farmer Confirmation (Free Cancel)'}</span>
                            </span>
                          )}
                        </div>
                      </div>
                    );
                  });
                })()}
              </div>
            </div>

            {/* Financial Summary & Difference Refund Calculation */}
            {(() => {
              const orderItemsList = (selectedOrderDetails.items && selectedOrderDetails.items.length > 0)
                ? selectedOrderDetails.items
                : [selectedOrderDetails.item];

              // All Items (Initial Full Order)
              const allCropSubtotal = orderItemsList.reduce((sum, item) => sum + (item.cropSubtotal || (Number(item.quantity) || 1) * (item.pricePerUnit || item.listedPricePerUnit || 0)), 0);
              const allHubFee = Math.round(orderItemsList.reduce((sum, item) => sum + (Number(item.quantity) || 1) * (item.unit === 'kg' ? 0.35 : 35), 0));
              const allLogisticsFee = Math.round(orderItemsList.reduce((sum, item) => sum + (Number(item.quantity) || 1) * (item.unit === 'kg' ? 0.95 : 95), 0));
              const allTax = Math.round(allCropSubtotal * 0.025);
              const calculatedFullTotal = orderItemsList.length > 0 ? (allCropSubtotal + allHubFee + allLogisticsFee + allTax + 9) : 0;

              const originalPaidTotal = (selectedOrderDetails.costs?.totalAmount && selectedOrderDetails.costs.totalAmount >= allCropSubtotal)
                ? selectedOrderDetails.costs.totalAmount
                : (selectedOrderDetails.grandTotal && selectedOrderDetails.grandTotal >= allCropSubtotal && !orderItemsList.some(i => i.itemStatus === 'declined_by_seller'))
                ? selectedOrderDetails.grandTotal
                : calculatedFullTotal;

              // Accepted Items (Adjusted Post-Refusal)
              const acceptedItemsList = orderItemsList.filter((i) => i.itemStatus !== 'declined_by_seller');
              const declinedItemsList = orderItemsList.filter((i) => i.itemStatus === 'declined_by_seller');
              const hasDeclinedItems = declinedItemsList.length > 0;

              const acceptedCropSubtotal = acceptedItemsList.reduce((sum, item) => {
                const p = item.pricePerUnit || item.listedPricePerUnit || 0;
                const q = Number(item.quantity) || 1;
                return sum + (item.cropSubtotal || q * p);
              }, 0);

              const acceptedHubFee = Math.round(acceptedItemsList.reduce((sum, item) => sum + (Number(item.quantity) || 1) * (item.unit === 'kg' ? 0.35 : 35), 0));
              const acceptedLogistics = Math.round(acceptedItemsList.reduce((sum, item) => sum + (Number(item.quantity) || 1) * (item.unit === 'kg' ? 0.95 : 95), 0));
              const acceptedTax = Math.round(acceptedCropSubtotal * 0.025);
              const newAdjustedTotal = acceptedItemsList.length > 0
                ? (acceptedCropSubtotal + acceptedHubFee + acceptedLogistics + acceptedTax + 9)
                : 0;

              const differenceRefund = hasDeclinedItems
                ? Math.max(0, originalPaidTotal - newAdjustedTotal)
                : 0;

              return (
                <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200/90 space-y-2.5 text-xs">
                  <div className="flex justify-between items-center pb-2 border-b border-slate-200 font-black text-slate-900 text-xs uppercase tracking-wide">
                    <span>{lang === 'hi' ? 'मूल्य निर्धारण व पारदर्शी जोड़' : 'Transparent Cost Addition & Breakdown'}</span>
                    <span className="text-[10px] font-bold text-slate-500 font-mono">
                      {hasDeclinedItems ? (lang === 'hi' ? '[संशोधित रिफंड]' : '[Post-Refusal Adjusted]') : (lang === 'hi' ? '[पूर्ण विवरण]' : '[Full Details]')}
                    </span>
                  </div>

                  {/* Original Paid Amount if items were declined */}
                  {hasDeclinedItems && (
                    <div className="flex justify-between text-slate-500 pb-1 border-b border-dashed border-slate-200">
                      <span>{lang === 'hi' ? 'मूल भुगतान (डीलर द्वारा दिया गया):' : 'Original Amount Paid (Initial Payment):'}</span>
                      <span className="font-bold text-slate-700">₹{originalPaidTotal.toLocaleString('en-IN')}</span>
                    </div>
                  )}

                  {/* Produce Subtotal */}
                  <div className="flex justify-between text-slate-700">
                    <span className="flex items-center gap-1 font-medium">
                      <span>{hasDeclinedItems ? (lang === 'hi' ? '1. स्वीकृत फसलों का कुल मूल्य:' : '1. Approved Produce Subtotal:') : (lang === 'hi' ? '1. फसलों का कुल मूल्य:' : '1. Produce Subtotal:')}</span>
                      {hasDeclinedItems && (
                        <span className="text-[10px] bg-red-100 text-red-700 px-1.5 py-0.5 rounded-md font-bold">
                          {declinedItemsList.length} {lang === 'hi' ? 'अस्वीकृत आइटम छोड़े गए' : 'declined item(s) excluded'}
                        </span>
                      )}
                    </span>
                    <span className="font-bold text-slate-900">₹{acceptedCropSubtotal.toLocaleString('en-IN')}</span>
                  </div>

                  {/* Hub Fee */}
                  <div className="flex justify-between text-slate-600">
                    <span>{lang === 'hi' ? '2. हब गुणवत्ता परीक्षण व हैंडलिंग:' : '2. Quality Inspection & Hub Fee:'}</span>
                    <span className="font-semibold text-slate-800">+ ₹{acceptedHubFee.toLocaleString('en-IN')}</span>
                  </div>

                  {/* Logistics */}
                  <div className="flex justify-between text-slate-600">
                    <span>{lang === 'hi' ? '3. माल ढुलाई व परिवहन शुल्क:' : '3. Freight & Logistics Shipping:'}</span>
                    <span className="font-semibold text-slate-800">+ ₹{acceptedLogistics.toLocaleString('en-IN')}</span>
                  </div>

                  {/* Mandi Tax */}
                  <div className="flex justify-between text-slate-600">
                    <span>{lang === 'hi' ? '4. सरकारी मंडी टैक्स (2.5%):' : '4. Mandi Tax & Cess (2.5%):'}</span>
                    <span className="font-semibold text-slate-800">+ ₹{acceptedTax.toLocaleString('en-IN')}</span>
                  </div>

                  {/* Platform Governance Fee */}
                  <div className="flex justify-between text-slate-600">
                    <span>{lang === 'hi' ? '5. प्लेटफ़ॉर्म व एस्क्रो सुरक्षा शुल्क:' : '5. Platform Governance Fee:'}</span>
                    <span className="font-semibold text-slate-800">+ ₹9</span>
                  </div>

                  {/* Total Addition Summary Line */}
                  <div className="pt-2.5 border-t border-slate-300 flex justify-between font-black text-sm text-slate-900 bg-emerald-50/80 p-2.5 rounded-xl border border-emerald-200">
                    <span>
                      {hasDeclinedItems
                        ? (lang === 'hi' ? 'अंतिम संशोधित देय कुल (1+2+3+4+5):' : 'New Payable Total (1+2+3+4+5):')
                        : (lang === 'hi' ? 'कुल भुगतेय राशि (1+2+3+4+5):' : 'Grand Total Payable (1+2+3+4+5):')}
                    </span>
                    <span className="text-emerald-900 font-black text-base">
                      ₹{(hasDeclinedItems ? newAdjustedTotal : originalPaidTotal).toLocaleString('en-IN')}
                    </span>
                  </div>

                  {/* Refund Difference Callout */}
                  {hasDeclinedItems && differenceRefund > 0 && (
                    <div className="mt-2.5 p-3 rounded-xl bg-emerald-100/90 border border-emerald-300 flex items-center justify-between text-xs">
                      <div className="flex items-center gap-2 text-emerald-950 font-extrabold">
                        <RotateCcw className="w-4 h-4 text-emerald-700 shrink-0" />
                        <div>
                          <p className="font-black text-xs text-emerald-950">
                            {lang === 'hi' ? 'एस्क्रो वॉलेट में स्वतः रिफंडित राशि:' : 'Escrow Wallet Refund Processed:'}
                          </p>
                          <p className="text-[10px] text-emerald-800 font-medium">
                            {lang === 'hi'
                              ? `(मूल भुगतान ₹${originalPaidTotal.toLocaleString('en-IN')} - नया देय ₹${newAdjustedTotal.toLocaleString('en-IN')})`
                              : `(Original Paid ₹${originalPaidTotal.toLocaleString('en-IN')} - New Payable ₹${newAdjustedTotal.toLocaleString('en-IN')})`}
                          </p>
                        </div>
                      </div>
                      <span className="font-black text-emerald-900 text-sm shrink-0 bg-white px-2.5 py-1 rounded-lg border border-emerald-300 shadow-2xs">
                        + ₹{differenceRefund.toLocaleString('en-IN')}
                      </span>
                    </div>
                  )}
                </div>
              );
            })()}

            {/* Modal Actions */}
            <div className="flex gap-2.5 pt-1">
              {!['delivered', 'completed', 'cancelled'].includes(selectedOrderDetails.status) && (
                <button
                  type="button"
                  onClick={() => {
                    const target = selectedOrderDetails;
                    setSelectedOrderDetails(null);
                    setCancelModalOrder(target);
                  }}
                  className="flex-1 py-3 px-4 rounded-xl bg-red-50 hover:bg-red-100 text-red-700 border border-red-200 font-extrabold text-xs transition-colors cursor-pointer flex items-center justify-center gap-1.5"
                >
                  <X className="w-4 h-4 text-red-600" />
                  <span>
                    {selectedOrderDetails.status === 'placed'
                      ? (lang === 'hi' ? 'ऑर्डर रद्द करें (निःशुल्क)' : 'Cancel Order (Free)')
                      : (lang === 'hi' ? 'ऑर्डर रद्द करें (आंशिक रिफंड)' : 'Cancel Order (Partial Refund)')}
                  </span>
                </button>
              )}
              <button
                type="button"
                onClick={() => setSelectedOrderDetails(null)}
                className="flex-1 py-3 px-4 rounded-xl bg-slate-900 hover:bg-slate-800 text-white font-extrabold text-xs transition-all cursor-pointer"
              >
                {lang === 'hi' ? 'बंद करें' : 'Close Details'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* 5-STAR RATING & WRITTEN REVIEW MODAL                                     */}
      {/* ========================================================================= */}
      {reviewModalOrder && (
        <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-xs z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl max-w-md w-full p-6 space-y-5 shadow-2xl border border-slate-100 animate-in fade-in zoom-in duration-200">
            {/* Header */}
            <div className="flex items-center justify-between pb-3 border-b border-slate-100">
              <div className="flex items-center gap-2">
                <div className="w-10 h-10 rounded-2xl bg-amber-50 text-amber-600 flex items-center justify-center">
                  <Star className="w-5 h-5 fill-amber-400 text-amber-500" />
                </div>
                <div>
                  <h3 className="font-extrabold text-base text-slate-900">
                    {lang === 'hi' ? 'फसल गुणवत्ता रेटिंग व समीक्षा' : 'Rate & Review Order'}
                  </h3>
                  <p className="text-[11px] text-slate-500 font-medium">
                    Order #{reviewModalOrder.orderId}
                  </p>
                </div>
              </div>
              <button
                onClick={() => setReviewModalOrder(null)}
                className="w-8 h-8 rounded-full bg-slate-100 hover:bg-slate-200 text-slate-500 flex items-center justify-center cursor-pointer transition-colors"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Success Message Banner */}
            {reviewSuccessMsg ? (
              <div className="p-4 rounded-2xl bg-emerald-50 border border-emerald-200 text-center space-y-2">
                <CheckCircle2 className="w-8 h-8 text-emerald-600 mx-auto" />
                <p className="font-extrabold text-xs text-emerald-900">
                  {reviewSuccessMsg}
                </p>
              </div>
            ) : (
              <form onSubmit={handleSubmitReview} className="space-y-4">
                <div className="text-xs text-slate-500 font-medium">
                  {lang === 'hi'
                    ? 'कृपया इस ऑर्डर की प्रत्येक फसल सामग्री के लिए अलग-अलग रेटिंग व टिप्पणी प्रदान करें:'
                    : 'Please rate & review each crop item individually:'}
                </div>

                {/* INDIVIDUAL CROP ITEM REVIEW CARDS */}
                <div className="space-y-3 max-h-[50vh] overflow-y-auto pr-1 custom-scrollbar">
                  {((Array.isArray(reviewModalOrder.items) && reviewModalOrder.items.length > 0) ? reviewModalOrder.items : [reviewModalOrder.item]).map((item, idx) => {
                    const itemKey = getItemReviewKey(item, idx);
                    const curRating = itemRatings[itemKey] || 5;
                    const curComment = itemComments[itemKey] || '';
                    const itemCropName = item?.cropName || reviewModalOrder.cropName || 'Fresh Produce';
                    const itemCropNameHi = item?.cropNameHi || itemCropName;
                    const itemSeller = item?.sellerName || reviewModalOrder.seller?.name || 'Verified Farmer';
                    const itemQty = item?.quantity || reviewModalOrder.quantity || 100;
                    const itemUnit = item?.unit || reviewModalOrder.unit || 'quintal';
                    const itemImg = item?.coverImage || 'https://images.unsplash.com/photo-1592924357228-91a4daadcfea?auto=format&fit=crop&w=800&q=80';

                    return (
                      <div key={itemKey} className="p-3.5 rounded-2xl bg-amber-50/50 border border-amber-200/80 space-y-2.5">
                        <div className="flex items-center justify-between gap-3">
                          <div className="flex items-center gap-2.5 min-w-0">
                            <img
                              src={itemImg}
                              alt={itemCropName}
                              className="w-10 h-10 rounded-xl object-cover border border-amber-200 shrink-0 shadow-2xs"
                            />
                            <div className="min-w-0">
                              <h5 className="font-extrabold text-xs text-slate-900 truncate">
                                {lang === 'hi' ? itemCropNameHi : itemCropName}
                              </h5>
                              <p className="text-[10px] text-slate-500 font-semibold truncate">
                                {itemQty} {itemUnit === 'kg' ? 'kg' : 'Qtl'} • {lang === 'hi' ? 'किसान:' : 'Farmer:'} <strong className="text-slate-700">{itemSeller}</strong>
                              </p>
                            </div>
                          </div>

                          {/* 5 STAR RATING BAR FOR THIS ITEM */}
                          <div className="flex items-center gap-1 shrink-0">
                            {[1, 2, 3, 4, 5].map((star) => (
                              <button
                                key={star}
                                type="button"
                                onClick={() => setItemRatings((prev) => ({ ...prev, [itemKey]: star }))}
                                className="p-0.5 transition-transform hover:scale-125 focus:outline-none cursor-pointer"
                              >
                                <Star
                                  className={`w-5 h-5 transition-colors ${
                                    star <= curRating
                                      ? 'fill-amber-400 text-amber-500 filter drop-shadow-xs'
                                      : 'fill-slate-100 text-slate-300'
                                  }`}
                                />
                              </button>
                            ))}
                          </div>
                        </div>

                        {/* INDIVIDUAL WRITTEN COMMENT TEXT AREA */}
                        <textarea
                          rows={2}
                          value={curComment}
                          onChange={(e) => setItemComments((prev) => ({ ...prev, [itemKey]: e.target.value }))}
                          placeholder={
                            lang === 'hi'
                              ? `${itemCropName} (किसान ${itemSeller}) के लिए ताज़गी व गुणवत्ता टिप्पणी लिखें...`
                              : `Write individual review for ${itemCropName} (Farmer: ${itemSeller})...`
                          }
                          className="w-full p-2.5 text-xs bg-white border border-amber-300/80 rounded-xl focus:ring-2 focus:ring-amber-500/30 focus:border-amber-500 outline-none font-medium text-slate-800 placeholder:text-slate-400"
                        />
                      </div>
                    );
                  })}
                </div>

                {/* DRIVER RATING SECTION */}
                <div className="p-3.5 rounded-2xl bg-blue-50/70 border border-blue-200/80 space-y-2.5">
                  <div className="flex items-center justify-between gap-3">
                    <div className="flex items-center gap-2">
                      <div className="w-8 h-8 rounded-xl bg-blue-100 text-blue-700 flex items-center justify-center font-bold">
                        <Truck className="w-4 h-4 text-blue-700" />
                      </div>
                      <div>
                        <h5 className="font-extrabold text-xs text-slate-900">
                          {lang === 'hi' ? 'परिवहन चालक रेटिंग' : 'Delivery Driver Rating'}
                        </h5>
                        <p className="text-[10px] text-slate-500 font-semibold truncate">
                          {reviewModalOrder.driver?.name || 'Mandi Logistics Driver'} ({reviewModalOrder.driver?.vehicleNumber || 'Assigned Carrier'})
                        </p>
                      </div>
                    </div>

                    {/* Driver Star Rating Selector */}
                    <div className="flex items-center gap-1 shrink-0">
                      {[1, 2, 3, 4, 5].map((star) => (
                        <button
                          key={star}
                          type="button"
                          onClick={() => setDriverRating(star)}
                          className="p-0.5 transition-transform hover:scale-125 focus:outline-none cursor-pointer"
                        >
                          <Star
                            className={`w-5 h-5 transition-colors ${
                              star <= driverRating
                                ? 'fill-amber-400 text-amber-500 filter drop-shadow-xs'
                                : 'fill-slate-100 text-slate-300'
                            }`}
                          />
                        </button>
                      ))}
                    </div>
                  </div>

                  <textarea
                    rows={2}
                    value={driverComment}
                    onChange={(e) => setDriverComment(e.target.value)}
                    placeholder={
                      lang === 'hi'
                        ? 'चालक के व्यवहार व समय पर डिलीवरी की समीक्षा लिखें...'
                        : 'Rate driver delivery speed, punctuality & safety...'
                    }
                    className="w-full p-2.5 text-xs bg-white border border-blue-300/80 rounded-xl focus:ring-2 focus:ring-blue-500/30 focus:border-blue-500 outline-none font-medium text-slate-800 placeholder:text-slate-400"
                  />
                </div>

                {/* Modal Buttons */}
                <div className="flex gap-2.5 pt-2">
                  <button
                    type="button"
                    onClick={() => setReviewModalOrder(null)}
                    className="flex-1 py-2.5 px-4 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold text-xs transition-colors cursor-pointer"
                  >
                    {lang === 'hi' ? 'रद्द करें' : 'Cancel'}
                  </button>
                  <button
                    type="submit"
                    disabled={isSubmittingReview}
                    className="flex-1 py-2.5 px-4 rounded-xl bg-amber-500 hover:bg-amber-600 text-white font-extrabold text-xs shadow-md transition-all flex items-center justify-center gap-1.5 cursor-pointer"
                  >
                    <Star className="w-4 h-4 fill-white" />
                    <span>
                      {isSubmittingReview
                        ? (lang === 'hi' ? 'जमा हो रहा है...' : 'Submitting...')
                        : (lang === 'hi' ? 'समीक्षा जमा करें' : 'Submit Review')}
                    </span>
                  </button>
                </div>
              </form>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
