import React, { useState, useEffect, useMemo } from 'react';
import { useOutletContext } from 'react-router-dom';
import {
  ClipboardList,
  CheckCircle2,
  Clock,
  Truck,
  Warehouse,
  ShieldCheck,
  Package,
  X,
  XCircle,
  Search,
  User,
  Building,
  Check,
  AlertCircle,
  ExternalLink,
  Printer,
  ChevronRight,
  ArrowRight,
  Sparkles,
  Phone,
  MapPin,
  Calendar,
  Layers,
  FileText,
  BadgePercent,
  RefreshCw,
  Key
} from 'lucide-react';
import IndianRupee from '../../components/icons/IndianRupee';
import { farmerTranslations } from '../../utils/farmerTranslations';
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

export default function OrderStatus() {
  const context = useOutletContext() || {};
  const lang = context.lang || 'en';
  const t = context.t || farmerTranslations[lang] || farmerTranslations.en;

  // Retrieve user session info from localStorage if present
  let profileData = null;
  try {
    const raw = localStorage.getItem('khetsetu_user_profile');
    if (raw) profileData = JSON.parse(raw);
  } catch (e) {}

  const isFpo = profileData?.frontendRole === 'fpo' || profileData?.role === 'fpo' || profileData?.user?.role === 'fpo';

  const [orders, setOrders] = useState(() => {
    try {
      const saved = localStorage.getItem('khetsetu_seller_orders_cache');
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed) && parsed.length > 0) {
          return parsed.filter(ord => {
            const itemsList = Array.isArray(ord.items) ? ord.items : (ord.item ? [ord.item] : []);
            return itemsList.some(it => isMyItem(it, itemsList));
          });
        }
      }
    } catch (e) {}
    return [];
  });

  const [activeTab, setActiveTab] = useState('all'); // 'all', 'placed', 'accepted', 'transit', 'delivered', 'declined'
  const [searchQuery, setSearchQuery] = useState('');
  const [isProcessing, setIsProcessing] = useState(false);
  const [lastRefreshed, setLastRefreshed] = useState(Date.now());

  // Modal States
  const [declineModalOrder, setDeclineModalOrder] = useState(null);
  const [declineReason, setDeclineReason] = useState('Crop harvest delay');
  const [trackingModalOrder, setTrackingModalOrder] = useState(null);
  const [challanModalOrder, setChallanModalOrder] = useState(null);
  const [farmerDispatchModalOrder, setFarmerDispatchModalOrder] = useState(null);

  const currentUserId = profileData?._id || profileData?.user?._id || profileData?.id || profileData?.userId || profileData?.user?.userId;
  const rawCurrentName = (typeof profileData?.companyName === 'string' && profileData.companyName) ||
    (typeof profileData?.fullName === 'string' && profileData.fullName) ||
    (typeof profileData?.name === 'string' && profileData.name) ||
    (typeof profileData?.user?.name === 'string' && profileData.user.name) ||
    '';
  const currentUserName = rawCurrentName.toLowerCase();

  const isMyItem = (item, orderItems = []) => {
    if (!item) return false;
    const itemSellerId = item.sellerId?._id ? item.sellerId._id.toString() : (item.sellerId ? item.sellerId.toString() : null);
    const cropSellerId = item.cropListingId?.sellerId?._id ? item.cropListingId.sellerId._id.toString() : (item.cropListingId?.sellerId ? item.cropListingId.sellerId.toString() : null);
    const itemSellerName = (typeof item.sellerName === 'string' ? item.sellerName : '').toLowerCase();

    // 1. Strict Seller ID Matching
    if (currentUserId) {
      const curIdStr = currentUserId.toString();
      if (itemSellerId) return itemSellerId === curIdStr;
      if (cropSellerId) return cropSellerId === curIdStr;
    }

    // 2. Strict Seller Name Matching
    if (currentUserName && itemSellerName) {
      const isGenericName = ['verified seller', 'farmer owner', 'venkatesh agro farms & collective', 'farmer producer', 'farmer collective'].includes(itemSellerName);
      if (!isGenericName && (itemSellerName.includes(currentUserName) || currentUserName.includes(itemSellerName))) {
        return true;
      }
    }

    return false;
  };

  // Sync real-time seller orders from backend API while preserving local status updates
  const loadSellerOrders = async () => {
    try {
      const res = await apiFetch('/api/orders/seller');
      if (res.ok) {
        const data = await res.json();
        if (data.orders && Array.isArray(data.orders)) {
          let cachedMap = {};
          try {
            const cachedStr = localStorage.getItem('khetsetu_seller_orders_cache');
            if (cachedStr) {
              const cachedArr = JSON.parse(cachedStr);
              if (Array.isArray(cachedArr)) {
                cachedArr.forEach((c) => {
                  const id = c.orderId || c._id;
                  if (id) cachedMap[id] = c;
                });
              }
            }
          } catch (e) {}

          const ITEM_STATUS_WEIGHTS = {
            placed: 0,
            accepted_by_seller: 1,
            ready_for_dispatch: 1.5,
            awaiting_driver_assignment: 1.5,
            driver_en_route_to_farm: 1.8,
            dispatched_by_farmer: 2,
            collecting_at_farm: 2,
            received_at_origin_hub: 3,
            quality_approved: 4,
            in_transit_to_dest_hub: 5,
            received_at_dest_hub: 6,
            out_for_delivery: 7,
            delivered_to_buyer: 8
          };

          const apiOrders = data.orders.map((item) => {
            const id = item.orderId || item._id;
            const cached = cachedMap[id];
            let status = item.orderStatus || item.status || 'placed';

            const rawItems = Array.isArray(item.items) && item.items.length > 0
              ? item.items
              : (item.item ? [item.item] : []);

            const mergedItems = rawItems.map((it) => {
              const resolvedItemStatus = it.itemStatus || 'placed';
              return { ...it, itemStatus: resolvedItemStatus };
            });

            return {
              ...item,
              items: mergedItems,
              status,
              orderStatus: status,
              cancelledBy: item.cancelledBy || (item.cancellationReason?.toLowerCase().includes('buyer') ? 'buyer' : 'seller')
            };
          });

          const myFilteredOrders = apiOrders.filter((ord) => {
            const rawItems = Array.isArray(ord.items) && ord.items.length > 0 ? ord.items : (ord.item ? [ord.item] : []);
            return rawItems.some((it) => isMyItem(it, rawItems));
          });

          const finalSellerOrders = (apiOrders && apiOrders.length > 0) ? apiOrders : myFilteredOrders;

          // Set API orders directly to reflect real database state and remove deleted/unauthorized orders
          setOrders(finalSellerOrders);
          try {
            localStorage.setItem('khetsetu_seller_orders_cache', JSON.stringify(finalSellerOrders));
          } catch (e) {}
        }
      }
    } catch (err) {
      console.warn('Backend seller orders fetch notice:', err.message);
    }
  };

  useEffect(() => {
    loadSellerOrders();
    const interval = setInterval(loadSellerOrders, 10000);
    return () => clearInterval(interval);
  }, [lastRefreshed]);

  // Handle Accept Order Request (Item-Scoped)
  const handleAcceptOrder = async (orderId, targetItemId = null) => {
    if (!orderId) return;
    setIsProcessing(true);

    try {
      const res = await apiFetch(`/api/orders/${orderId}/accept`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ itemId: targetItemId })
      });

      const resData = await res.json().catch(() => ({}));
      if (!res.ok || resData.success === false) {
        const msg = resData.message || (lang === 'hi' ? '❌ डेटाबेस में ऑर्डर की पुष्टि सहेजने में विफल। प्रक्रिया रोक दी गई।' : '❌ Failed to save order acceptance in database. Action aborted.');
        showToast(msg, 'error');
        setIsProcessing(false);
        return;
      }
    } catch (err) {
      showToast(`❌ Database network error: ${err.message}`, 'error');
      setIsProcessing(false);
      return;
    }

    setOrders((prev) => {
      const updated = prev.map((order) => {
        if (order.orderId === orderId || order._id === orderId) {
          const updatedItems = (order.items || []).map((i) => {
            const itemIdMatches = targetItemId ? (i._id === targetItemId || i.id === targetItemId) : isMyItem(i, order.items);
            if (itemIdMatches) {
              return { ...i, itemStatus: 'accepted_by_seller' };
            }
            return i;
          });

          const acceptedCount = updatedItems.filter(i => ['accepted_by_seller', 'quality_approved', 'received_at_origin_hub', 'in_transit_to_dest_hub', 'delivered_to_buyer'].includes(i.itemStatus)).length;
          const pendingCount = updatedItems.filter(i => i.itemStatus === 'placed' || !i.itemStatus).length;
          const declinedCount = updatedItems.filter(i => i.itemStatus === 'declined_by_seller').length;

          let newOrderStatus = 'partially_accepted';
          if (pendingCount === 0 && acceptedCount > 0) {
            newOrderStatus = 'order_confirmed';
          } else if (pendingCount > 0 && acceptedCount > 0) {
            newOrderStatus = 'partially_accepted';
          } else if (declinedCount === updatedItems.length) {
            newOrderStatus = 'cancelled';
          } else {
            newOrderStatus = 'pending_seller_confirmations';
          }

          return {
            ...order,
            status: newOrderStatus,
            orderStatus: newOrderStatus,
            items: updatedItems,
            statusLabel: newOrderStatus === 'order_confirmed' ? 'Order Confirmed (All Owners Accepted)' : 'Item Accepted (Awaiting Other Owners)',
            statusLabelHi: newOrderStatus === 'order_confirmed' ? 'ऑर्डर स्वीकृत (सभी किसान पुष्ट)' : 'फसल स्वीकृत (अन्य किसान स्वीकृति प्रतीक्षित)'
          };
        }
        return order;
      });
      try {
        localStorage.setItem('khetsetu_seller_orders_cache', JSON.stringify(updated));
      } catch (e) {}
      return updated;
    });

    setActiveTab('accepted');
    setIsProcessing(false);
  };

  // Handle Decline Order Request (Item-Scoped)
  const handleDeclineOrder = async (orderId, targetItemId = null) => {
    if (!orderId) return;
    setIsProcessing(true);

    try {
      const res = await apiFetch(`/api/orders/${orderId}/decline`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ reason: declineReason, itemId: targetItemId })
      });

      const resData = await res.json().catch(() => ({}));
      if (!res.ok || resData.success === false) {
        const msg = resData.message || (lang === 'hi' ? '❌ डेटाबेस में अस्वीकृति सहेजने में विफल। प्रक्रिया रोक दी गई।' : '❌ Failed to decline order in database. Action aborted.');
        showToast(msg, 'error');
        setIsProcessing(false);
        return;
      }
    } catch (err) {
      showToast(`❌ Database network error: ${err.message}`, 'error');
      setIsProcessing(false);
      return;
    }

    setOrders((prev) => {
      const updated = prev.map((order) => {
        if (order.orderId === orderId || order._id === orderId) {
          const updatedItems = (order.items || []).map((i) => {
            const itemIdMatches = targetItemId ? (i._id === targetItemId || i.id === targetItemId) : isMyItem(i, order.items);
            if (itemIdMatches) {
              return { ...i, itemStatus: 'declined_by_seller', declineReason };
            }
            return i;
          });

          const acceptedCount = updatedItems.filter(i => ['accepted_by_seller', 'quality_approved', 'received_at_origin_hub', 'in_transit_to_dest_hub', 'delivered_to_buyer'].includes(i.itemStatus)).length;
          const pendingCount = updatedItems.filter(i => i.itemStatus === 'placed' || !i.itemStatus).length;
          const declinedCount = updatedItems.filter(i => i.itemStatus === 'declined_by_seller').length;

          let newOrderStatus = 'partially_accepted';
          if (declinedCount === updatedItems.length) {
            newOrderStatus = 'cancelled';
          } else if (pendingCount === 0 && acceptedCount > 0) {
            newOrderStatus = 'order_confirmed';
          } else if (acceptedCount > 0) {
            newOrderStatus = 'partially_accepted';
          }

          return {
            ...order,
            status: newOrderStatus,
            orderStatus: newOrderStatus,
            items: updatedItems,
            cancelledBy: newOrderStatus === 'cancelled' ? 'seller' : undefined,
            cancellationReason: newOrderStatus === 'cancelled' ? declineReason : undefined,
            statusLabel: newOrderStatus === 'cancelled' ? 'Order Cancelled' : 'Item Declined (Stock Restored)',
            statusLabelHi: newOrderStatus === 'cancelled' ? 'ऑर्डर रद्द' : 'फसल अस्वीकृत'
          };
        }
        return order;
      });
      try {
        localStorage.setItem('khetsetu_seller_orders_cache', JSON.stringify(updated));
      } catch (e) {}
      return updated;
    });

    setActiveTab('declined');
    setIsProcessing(false);
    setDeclineModalOrder(null);
  };

  // Handle Farmer Consignment Ready for Dispatch (Broadcast to Transporters)
  const handleFarmerDispatchOrder = async (targetOrder, targetItem = null) => {
    if (!targetOrder) return;
    setIsProcessing(true);

    const itemsList = (targetOrder.items && targetOrder.items.length > 0) ? targetOrder.items : [];
    const myItems = itemsList.filter(i => isMyItem(i, itemsList));
    const targetItems = targetItem
      ? [targetItem]
      : (myItems.length > 0 ? myItems : (itemsList.length === 1 ? itemsList : []));

    if (targetItems.length === 0) {
      showToast(
        lang === 'hi'
          ? '⚠️ इस ऑर्डर में आपकी कोई फसल प्रेषण हेतु उपलब्ध नहीं है।'
          : '⚠️ No items owned by you were found in this order for dispatch.',
        'error'
      );
      setIsProcessing(false);
      return;
    }

    const targetItemId = targetItems.length > 0 ? (targetItems[0]._id || targetItems[0].id || targetItems[0].cropName) : null;
    const targetItemIds = targetItems.map(i => (i._id || i.id || i.cropName)).filter(Boolean);

    try {
      const targetId = targetOrder.orderId || targetOrder._id;
      const res = await apiFetch(`/api/orders/${targetId}/status`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          status: 'awaiting_driver_assignment',
          itemId: targetItemId,
          itemIds: targetItemIds
        })
      });

      const resData = await res.json().catch(() => ({}));

      if (!res.ok || resData.success === false) {
        const msg = resData.message || (lang === 'hi' ? '❌ प्रेषण स्थिति डेटाबेस में सहेजने में विफल। प्रक्रिया रोक दी गई।' : '❌ Failed to save ready for dispatch status in database. Action aborted.');
        showToast(msg, 'error');
        setIsProcessing(false);
        return;
      }

      showToast(
        lang === 'hi'
          ? '📡 प्रेषण हेतु तैयार! निकटतम लॉजिस्टिक्स ट्रांसपोर्टर को पिकअप अलर्ट भेज दिया गया है।'
          : '📡 Consignment marked Ready for Dispatch! Pickup broadcasted to nearby transporters.',
        'success'
      );
    } catch (err) {
      showToast(`❌ Database network error: ${err.message}`, 'error');
      setIsProcessing(false);
      return;
    }

    setOrders((prev) => {
      const updated = prev.map((o) => {
        if (o.orderId === targetOrder.orderId || o._id === targetOrder._id) {
          const oItems = (o.items || []);
          const oMyItems = oItems.filter(i => isMyItem(i, oItems));
          const oTargetItems = targetItem
            ? [targetItem]
            : (oMyItems.length > 0 ? oMyItems : (oItems.length === 1 ? oItems : []));
          const targetIdsSet = new Set(oTargetItems.map(i => (i._id || i.id)?.toString()).filter(Boolean));

          const updatedItems = oItems.map((i) => {
            const idStr = (i._id || i.id)?.toString();
            if (idStr && targetIdsSet.has(idStr)) {
              return { ...i, itemStatus: 'awaiting_driver_assignment' };
            }
            return i;
          });

          const activeItems = updatedItems.filter(i => i.itemStatus !== 'declined_by_seller');
          const allDispatched = activeItems.length > 0 && activeItems.every(i => ['awaiting_driver_assignment', 'dispatched_by_farmer', 'origin_hub_received', 'quality_approved', 'in_transit', 'delivered'].includes(i.itemStatus));

          return {
            ...o,
            status: allDispatched ? 'awaiting_driver_assignment' : o.status,
            orderStatus: allDispatched ? 'awaiting_driver_assignment' : o.orderStatus,
            items: updatedItems
          };
        }
        return o;
      });
      try {
        localStorage.setItem('khetsetu_seller_orders_cache', JSON.stringify(updated));
      } catch (e) {}
      return updated;
    });

    setFarmerDispatchModalOrder(null);
    setIsProcessing(false);
    setActiveTab('transit');
  };

  // Helper to check if logged-in farmer's specific items have been dispatched
  const isMyItemsDispatched = (order) => {
    if (!order) return false;
    const itemsList = (order.items && order.items.length > 0) ? order.items : (order.item ? [order.item] : []);
    
    const explicitMyItems = itemsList.filter(i => isMyItem(i, itemsList));
    const targetItems = explicitMyItems.length > 0 ? explicitMyItems : itemsList;
    const activeItems = targetItems.filter(i => i && i.itemStatus !== 'declined_by_seller');
    if (activeItems.length === 0) return false;

    return activeItems.every(i => ['dispatched_by_farmer', 'collecting_at_farm', 'collecting_at_origin_hubs', 'origin_hub_received', 'quality_approved', 'in_transit', 'inter_hub_transit', 'out_for_delivery', 'delivered', 'completed'].includes(i?.itemStatus));
  };

  const ITEM_PROGRESSION_MAP = {
    declined_by_seller: -1,
    placed: 0,
    accepted_by_seller: 1,
    ready_for_dispatch: 1.5,
    awaiting_driver_assignment: 1.5,
    driver_en_route_to_farm: 1.8,
    dispatched_by_farmer: 2,
    collecting_at_farm: 2,
    collecting_at_origin_hubs: 2,
    received_at_origin_hub: 3,
    origin_hub_received: 3,
    quality_approved: 4,
    in_transit_to_dest_hub: 5,
    inter_hub_transit: 5,
    in_transit: 5,
    received_at_dest_hub: 6,
    consolidating_at_dest_hub: 6,
    out_for_delivery: 7,
    delivered_to_buyer: 8,
    delivered: 8,
    completed: 8
  };

  const isDispatchedOrTransit = (order) => {
    if (!order) return false;
    if (isMyItemsDispatched(order)) return true;
    return false;
  };

  // Status helper - evaluates most progressed status strictly for logged-in farmer's items
  const getOrdStatus = (o) => {
    if (!o) return 'placed';

    const itemsList = Array.isArray(o.items) ? o.items : (o.item ? [o.item] : []);
    const myItems = itemsList.filter(i => isMyItem(i, itemsList));
    const targetItems = myItems.length > 0 ? myItems : itemsList;
    const activeItems = targetItems.filter(i => i && i.itemStatus !== 'declined_by_seller');

    if (targetItems.length > 0 && activeItems.length === 0) {
      return 'cancelled';
    }

    if (activeItems.length > 0) {
      const minWeight = Math.min(
        ...activeItems.map(i => ITEM_PROGRESSION_MAP[i.itemStatus] ?? 0)
      );

      switch (minWeight) {
        case 0: return 'placed';
        case 1: return 'order_confirmed';
        case 2: return 'dispatched_by_farmer';
        case 3: return 'origin_hub_received';
        case 4: return 'quality_approved';
        case 5:
        case 6: return 'inter_hub_transit';
        case 7: return 'out_for_delivery';
        case 8: return 'delivered';
        default: break;
      }
    }

    const st = o.orderStatus || o.status || 'placed';
    return st;
  };

  // Helper to check if an order is pending review for THIS farmer
  const isOrderPendingReview = (order) => {
    const st = getOrdStatus(order);
    if (['cancelled', 'delivered', 'completed'].includes(st)) {
      return false;
    }
    const itemsList = (order.items && order.items.length > 0) ? order.items : (order.item ? [order.item] : []);
    if (itemsList.length > 0) {
      const myItems = itemsList.filter(i => isMyItem(i, itemsList));
      const targetItems = myItems.length > 0 ? myItems : (itemsList.length === 1 ? itemsList : []);
      return targetItems.some((i) => i && (i.itemStatus === 'placed' || !i.itemStatus));
    }
    return st === 'placed' || st === 'pending_seller_confirmations';
  };

  // Filtered Orders
  const filteredOrders = useMemo(() => {
    return orders.filter((order) => {
      const st = getOrdStatus(order);
      const isPending = isOrderPendingReview(order);
      const isDispatched = isDispatchedOrTransit(order);

      if (activeTab === 'placed' && !isPending) return false;
      if (activeTab === 'accepted' && (isPending || isDispatched || ['delivered', 'completed', 'cancelled'].includes(st))) return false;
      if (activeTab === 'transit' && (!isDispatched || ['delivered', 'completed', 'cancelled'].includes(st))) return false;
      if (activeTab === 'delivered' && !['delivered', 'completed'].includes(st)) return false;
      if (activeTab === 'declined' && st !== 'cancelled') return false;

      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase();
        const matchesId = (order.orderId || '').toLowerCase().includes(q);
        const matchesCrop = (order.items || []).some(i => (i.cropName || '').toLowerCase().includes(q));
        const matchesBuyer = (order.buyer?.name || order.buyer?.companyName || '').toLowerCase().includes(q);
        if (!matchesId && !matchesCrop && !matchesBuyer) return false;
      }
      return true;
    });
  }, [orders, activeTab, searchQuery]);

  // Executive KPI Aggregations
  const pendingOrders = orders.filter((o) => isOrderPendingReview(o));
  const confirmedOrders = orders.filter((o) => !isOrderPendingReview(o) && !isDispatchedOrTransit(o) && !['delivered', 'completed', 'cancelled'].includes(getOrdStatus(o)));
  const transitOrders = orders.filter((o) => isDispatchedOrTransit(o) && !['delivered', 'completed', 'cancelled'].includes(getOrdStatus(o)));
  const deliveredOrders = orders.filter((o) => ['delivered', 'completed'].includes(getOrdStatus(o)));

  const totalPendingValue = pendingOrders.reduce((acc, o) => acc + (o.totalFarmersSubtotal || 0), 0);
  const totalSettledEarnings = deliveredOrders.reduce((acc, o) => acc + (o.totalFarmersSubtotal || 0), 0);

  const tabs = [
    {
      id: 'all',
      label: lang === 'hi' ? 'सभी ऑर्डर्स' : 'All Orders',
      count: orders.length
    },
    {
      id: 'placed',
      label: lang === 'hi' ? 'स्वीकृति प्रतीक्षित' : 'Pending Review',
      count: pendingOrders.length,
      urgent: pendingOrders.length > 0
    },
    {
      id: 'accepted',
      label: lang === 'hi' ? 'पुष्ट एवं लोडिंग' : 'Confirmed & Packing',
      count: confirmedOrders.length
    },
    {
      id: 'transit',
      label: lang === 'hi' ? 'अंतर-हब परिवहन' : 'In Transit',
      count: transitOrders.length
    },
    {
      id: 'delivered',
      label: lang === 'hi' ? 'सुपुर्द व संपन्न' : 'Delivered & Settled',
      count: deliveredOrders.length
    },
    {
      id: 'declined',
      label: lang === 'hi' ? 'अस्वीकृत / रद्द' : 'Declined / Cancelled',
      count: orders.filter((o) => getOrdStatus(o) === 'cancelled').length
    }
  ];

  return (
    <div className="space-y-6 pb-20 font-sans text-slate-800">
      {/* ========================================================================= */}
      {/* 1. EXECUTIVE KPI SUMMARY CARDS */}
      {/* ========================================================================= */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {/* KPI 1: Pending Order Requests */}
        <div className="bg-white rounded-2xl border border-amber-200/90 p-4 sm:p-5 shadow-xs flex items-center justify-between relative overflow-hidden group">
          <div className="space-y-1">
            <span className="text-[11px] font-extrabold uppercase tracking-wider text-amber-700 flex items-center gap-1.5">
              <Clock className="w-3.5 h-3.5" />
              <span>{lang === 'hi' ? 'स्वीकृति प्रतीक्षित' : 'Action Required'}</span>
            </span>
            <div className="flex items-baseline gap-2">
              <span className="text-2xl sm:text-3xl font-black text-slate-900 tracking-tight">
                {pendingOrders.length}
              </span>
              <span className="text-xs font-semibold text-slate-500">
                {lang === 'hi' ? 'नए अनुरोध' : 'Requests'}
              </span>
            </div>
            <p className="text-[11px] text-amber-800 font-bold">
              ₹{totalPendingValue.toLocaleString('en-IN')} {lang === 'hi' ? 'संभावित भुगतान' : 'Estimated Value'}
            </p>
          </div>
          <div className="w-12 h-12 rounded-xl bg-amber-50 text-amber-600 flex items-center justify-center shrink-0 border border-amber-200/80">
            <AlertCircle className="w-6 h-6 animate-pulse" />
          </div>
        </div>

        {/* KPI 2: Confirmed for Packing */}
        <div className="bg-white rounded-2xl border border-slate-200/90 p-4 sm:p-5 shadow-xs flex items-center justify-between">
          <div className="space-y-1">
            <span className="text-[11px] font-extrabold uppercase tracking-wider text-slate-500 flex items-center gap-1.5">
              <Package className="w-3.5 h-3.5 text-emerald-600" />
              <span>{lang === 'hi' ? 'फसल लोडिंग जारी' : 'Confirmed & Packing'}</span>
            </span>
            <div className="flex items-baseline gap-2">
              <span className="text-2xl sm:text-3xl font-black text-slate-900 tracking-tight">
                {confirmedOrders.length}
              </span>
              <span className="text-xs font-semibold text-slate-500">
                {lang === 'hi' ? 'बैच' : 'Batches'}
              </span>
            </div>
            <p className="text-[11px] text-slate-500 font-medium">
              {lang === 'hi' ? 'मंडी हब प्रेषण हेतु तैयार' : 'Scheduled for Hub Pickup'}
            </p>
          </div>
          <div className="w-12 h-12 rounded-xl bg-emerald-50 text-emerald-700 flex items-center justify-center shrink-0 border border-emerald-100">
            <CheckCircle2 className="w-6 h-6" />
          </div>
        </div>

        {/* KPI 3: In-Transit Consignments */}
        <div className="bg-white rounded-2xl border border-slate-200/90 p-4 sm:p-5 shadow-xs flex items-center justify-between">
          <div className="space-y-1">
            <span className="text-[11px] font-extrabold uppercase tracking-wider text-slate-500 flex items-center gap-1.5">
              <Truck className="w-3.5 h-3.5 text-blue-600" />
              <span>{lang === 'hi' ? 'अंतर-हब परिवहन' : 'In Inter-Hub Transit'}</span>
            </span>
            <div className="flex items-baseline gap-2">
              <span className="text-2xl sm:text-3xl font-black text-slate-900 tracking-tight">
                {transitOrders.length}
              </span>
              <span className="text-xs font-semibold text-slate-500">
                {lang === 'hi' ? 'गाड़ियाँ' : 'Vehicles'}
              </span>
            </div>
            <p className="text-[11px] text-slate-500 font-medium">
              {lang === 'hi' ? 'जीपीएस ट्रैकिंग सक्रिय' : 'Live GPS Monitored'}
            </p>
          </div>
          <div className="w-12 h-12 rounded-xl bg-blue-50 text-blue-700 flex items-center justify-center shrink-0 border border-blue-100">
            <Truck className="w-6 h-6" />
          </div>
        </div>

        {/* KPI 4: Escrow Settled Earnings */}
        <div className="bg-white rounded-2xl border border-emerald-200/90 p-4 sm:p-5 shadow-xs flex items-center justify-between bg-gradient-to-br from-emerald-50/40 to-white">
          <div className="space-y-1">
            <span className="text-[11px] font-extrabold uppercase tracking-wider text-emerald-800 flex items-center gap-1.5">
              <ShieldCheck className="w-3.5 h-3.5 text-emerald-600" />
              <span>{lang === 'hi' ? 'खाते में प्राप्त राशि' : 'Escrow Settled'}</span>
            </span>
            <div className="flex items-baseline gap-1">
              <span className="text-2xl sm:text-3xl font-black text-emerald-950 tracking-tight flex items-center">
                <IndianRupee className="w-5 h-5 inline" />
                {totalSettledEarnings.toLocaleString('en-IN')}
              </span>
            </div>
            <p className="text-[11px] text-emerald-700 font-bold">
              {lang === 'hi' ? '100% बैंक खाते में सीधे जमा' : 'Direct Bank Disbursement'}
            </p>
          </div>
          <div className="w-12 h-12 rounded-xl bg-emerald-600 text-white flex items-center justify-center shrink-0 shadow-xs">
            <ShieldCheck className="w-6 h-6" />
          </div>
        </div>
      </div>

      {/* ========================================================================= */}
      {/* 2. HEADER BANNER & SEARCH BAR */}
      {/* ========================================================================= */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2.5 flex-wrap">
            <h1 className="text-xl sm:text-2xl font-black text-slate-900 tracking-tight">
              {lang === 'hi' ? 'प्राप्त फसल खरीद अनुरोध' : 'Incoming Produce Orders'}
            </h1>
            <span className="text-xs font-bold text-emerald-800 bg-emerald-50 px-2.5 py-0.5 rounded-full border border-emerald-200 shadow-2xs">
              {isFpo ? (lang === 'hi' ? 'एफ.पी.ओ. प्रेषण हब' : 'FPO Collective Dispatch') : (lang === 'hi' ? 'सत्यापित किसान पोर्टल' : 'Verified Farmer Portal')}
            </span>
            <button
              onClick={() => {
                setIsProcessing(true);
                loadSellerOrders().finally(() => setIsProcessing(false));
              }}
              className="p-1 rounded-lg text-slate-400 hover:text-slate-600 transition-colors cursor-pointer"
              title="Refresh Orders"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${isProcessing ? 'animate-spin text-emerald-600' : ''}`} />
            </button>
          </div>
          <p className="text-xs text-slate-500 font-medium mt-0.5">
            {lang === 'hi'
              ? 'व्यापारियों से प्राप्त फसल खरीद अनुरोधों की पुष्टि करें, मंडी प्रेषण पास बनाएं और एस्क्रो भुगतान ट्रैक करें।'
              : 'Review wholesale purchase requests from verified mandi dealers, issue dispatch passes, and track guaranteed bank settlements.'}
          </p>
        </div>

        {/* Search Bar */}
        <div className="relative w-full sm:w-80">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder={lang === 'hi' ? 'ऑर्डर आईडी, फसल या व्यापारी खोजें...' : 'Search by order #, crop, dealer...'}
            className="w-full pl-9 pr-8 py-2 text-xs bg-white border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-emerald-500/30 focus:border-emerald-500 text-slate-800 placeholder:text-slate-400 font-medium shadow-2xs"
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
      {/* 3. TABS NAVIGATION */}
      {/* ========================================================================= */}
      <div className="flex items-center gap-1.5 overflow-x-auto pb-1 max-w-full text-xs font-semibold custom-scrollbar border-b border-slate-200/80">
        {tabs.map((tab) => {
          const isActive = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              onClick={() => setActiveTab(tab.id)}
              className={`px-3.5 py-2.5 rounded-t-xl transition-all whitespace-nowrap flex items-center gap-2 cursor-pointer border-b-2 font-bold ${
                isActive
                  ? 'border-emerald-700 text-emerald-800 bg-white shadow-2xs'
                  : 'border-transparent text-slate-600 hover:text-slate-900 hover:bg-slate-100/70'
              }`}
            >
              <span>{tab.label}</span>
              <span
                className={`text-[10px] px-1.5 py-0.2 rounded-full font-black ${
                  tab.urgent
                    ? 'bg-amber-500 text-white animate-pulse'
                    : isActive
                      ? 'bg-emerald-100 text-emerald-900'
                      : 'bg-slate-100 text-slate-500'
                }`}
              >
                {tab.count}
              </span>
            </button>
          );
        })}
      </div>

      {/* ========================================================================= */}
      {/* 4. ORDERS LISTING STACK */}
      {/* ========================================================================= */}
      {filteredOrders.length === 0 ? (
        <div className="bg-white rounded-2xl border border-slate-200 p-12 text-center max-w-md mx-auto space-y-3">
          <div className="w-14 h-14 rounded-full bg-emerald-50 text-emerald-700 flex items-center justify-center mx-auto">
            <ClipboardList className="w-7 h-7" />
          </div>
          <h3 className="text-sm font-bold text-slate-900">
            {lang === 'hi' ? 'कोई ऑर्डर अनुरोध नहीं मिला' : 'No order requests found'}
          </h3>
          <p className="text-xs text-slate-500">
            {lang === 'hi'
              ? 'वर्तमान में इस फ़िल्टर में कोई ऑर्डर उपलब्ध नहीं है।'
              : 'There are no procurement requests matching your selected filter tab.'}
          </p>
        </div>
      ) : (
        <div className="space-y-4">
          {filteredOrders.map((order) => {
            const ordStatus = getOrdStatus(order);
            const rawItemsList = (order.items && order.items.length > 0) ? order.items : (order.item ? [order.item] : []);
            const myItems = rawItemsList.filter(i => isMyItem(i, rawItemsList));
            const itemsList = myItems.length > 0 ? myItems : (rawItemsList.length === 1 ? rawItemsList : []);
            const farmerPayoutSubtotal = itemsList.reduce((sum, i) => sum + (i.cropSubtotal || (i.quantity * (i.listedPricePerUnit || i.pricePerUnit || 0)) || 0), 0);

            const isPending = isOrderPendingReview(order);
            const isOriginHubReceived = ordStatus === 'origin_hub_received';
            const isQualityApproved = ordStatus === 'quality_approved';
            const isInterHubTransit = ordStatus === 'inter_hub_transit' || ordStatus === 'in_transit';
            const isOutForDelivery = ordStatus === 'out_for_delivery';
            const isAccepted = ['seller_accepted', 'partially_accepted', 'order_confirmed', 'dispatched_by_farmer'].includes(ordStatus) && !isPending;
            const isTransit = isInterHubTransit || isOutForDelivery || isOriginHubReceived || isQualityApproved;
            const isDelivered = ['delivered', 'completed'].includes(ordStatus);
            const isCancelled = ordStatus === 'cancelled';

            const buyerName = order.buyer?.companyName || order.buyer?.name || order.buyerName || 'Verified Mandi Dealer';
            const buyerRole = order.buyerRole || order.buyer?.role || 'industrial_buyer';

            const formattedDate = order.createdAt && !isNaN(new Date(order.createdAt).getTime())
              ? new Date(order.createdAt).toLocaleDateString('en-IN', {
                  day: 'numeric',
                  month: 'short',
                  year: 'numeric'
                })
              : 'Today';

            return (
              <div
                key={order.orderId || order._id}
                className={`bg-white rounded-2xl border transition-all overflow-hidden ${
                  isPending
                    ? 'border-amber-300 shadow-md ring-2 ring-amber-100/70'
                    : 'border-slate-200 shadow-2xs hover:shadow-xs'
                }`}
              >
                {/* Amazon/Hub-style Card Header */}
                <div className="bg-slate-50/90 border-b border-slate-200/80 px-4 py-3 sm:px-6 flex flex-wrap items-center justify-between gap-y-2 gap-x-4 text-xs">
                  <div className="flex flex-wrap items-center gap-x-6 gap-y-1">
                    <div>
                      <span className="text-[10px] font-extrabold text-slate-400 uppercase tracking-wider block">
                        {lang === 'hi' ? 'अनुरोध तिथि' : 'Requested Date'}
                      </span>
                      <span className="font-bold text-slate-800">{formattedDate}</span>
                    </div>

                    <div>
                      <span className="text-[10px] font-extrabold text-slate-400 uppercase tracking-wider block">
                        {lang === 'hi' ? 'किसान कुल भुगतान (100%)' : 'Farmer Payout Subtotal'}
                      </span>
                      <span className="font-black text-emerald-950 text-sm flex items-center">
                        <IndianRupee className="w-3.5 h-3.5 inline" />
                        {farmerPayoutSubtotal.toLocaleString('en-IN')}
                      </span>
                    </div>

                    <div>
                      <span className="text-[10px] font-extrabold text-slate-400 uppercase tracking-wider block">
                        {lang === 'hi' ? 'खरीदार विवरण' : 'Procuring Dealer'}
                      </span>
                      <div className="flex items-center gap-1.5">
                        <span className="font-bold text-slate-800 truncate max-w-[170px]" title={buyerName}>
                          {buyerName}
                        </span>
                        <span className="text-[9px] font-black text-blue-700 bg-blue-50 px-1.5 py-0.2 rounded border border-blue-200">
                          {buyerRole === 'industrial_buyer' ? 'Industrial' : 'Retail'}
                        </span>
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center gap-3">
                    <div className="text-right">
                      <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block">Order ID</span>
                      <span className="font-mono font-bold text-slate-800 text-xs">{order.orderId}</span>
                    </div>

                    {/* Dynamic Status Tag */}
                    <span
                      className={`px-3 py-1 rounded-full text-[10px] font-black uppercase tracking-wide border flex items-center gap-1.5 ${
                        isPending
                          ? 'bg-amber-100 text-amber-900 border-amber-300 animate-pulse'
                          : isOriginHubReceived
                            ? 'bg-teal-100 text-teal-900 border-teal-300'
                            : isQualityApproved
                              ? 'bg-indigo-100 text-indigo-900 border-indigo-300'
                              : isInterHubTransit
                                ? 'bg-blue-100 text-blue-900 border-blue-300'
                                : isOutForDelivery
                                  ? 'bg-purple-100 text-purple-900 border-purple-300'
                                  : isAccepted
                                    ? 'bg-emerald-100 text-emerald-900 border-emerald-300'
                                    : isDelivered
                                      ? 'bg-emerald-600 text-white border-emerald-700 shadow-2xs'
                                      : 'bg-red-100 text-red-900 border-red-300'
                      }`}
                    >
                      <span className={`w-1.5 h-1.5 rounded-full ${
                        isPending
                          ? 'bg-amber-600'
                          : isOriginHubReceived
                            ? 'bg-teal-600'
                            : isQualityApproved
                              ? 'bg-indigo-600'
                              : isInterHubTransit
                                ? 'bg-blue-600'
                                : isOutForDelivery
                                  ? 'bg-purple-600'
                                  : isAccepted
                                    ? 'bg-emerald-600'
                                    : isDelivered
                                      ? 'bg-white'
                                      : 'bg-red-600'
                      }`} />
                      <span>
                        {isPending
                          ? (lang === 'hi' ? 'स्वीकृति प्रतीक्षित' : 'Action Required')
                          : isOriginHubReceived
                            ? (lang === 'hi' ? 'हब पर प्राप्त' : 'Origin Hub Received')
                            : isQualityApproved
                              ? (lang === 'hi' ? 'गुणवत्ता स्वीकृत' : 'Quality Approved')
                              : isInterHubTransit
                                ? (lang === 'hi' ? 'इंटर-हब प्रेषित' : 'Inter-Hub Transit')
                                : isOutForDelivery
                                  ? (lang === 'hi' ? 'डिलीवरी हेतु रवाना' : 'Out for Delivery')
                                  : isAccepted
                                    ? (lang === 'hi' ? 'पुष्ट एवं लोडिंग जारी' : 'Confirmed & Packing')
                                    : isDelivered
                                      ? (lang === 'hi' ? 'सुपुर्द व एस्क्रो संपन्न' : 'Delivered & Paid')
                                      : (lang === 'hi' ? 'रद्द / अस्वीकृत' : 'Cancelled')}
                      </span>
                    </span>
                  </div>
                </div>

                {/* Card Body */}
                <div className="p-4 sm:p-6 space-y-4">
                  {/* Consignment Produce Summary Bar */}
                  <div className="flex items-center justify-between gap-2 p-3 bg-emerald-50/70 rounded-xl border border-emerald-200/80 text-xs font-bold text-emerald-950">
                    <div className="flex items-center gap-2">
                      <Package className="w-4 h-4 text-emerald-700 shrink-0" />
                      <span>
                        {lang === 'hi'
                          ? `इस डिलीवरी माल में ${itemsList.length} फसल बैच शामिल हैं:`
                          : `Delivery Consignment Produce Info (${itemsList.length} ${itemsList.length === 1 ? 'Produce Batch' : 'Produce Batches'}):`}
                      </span>
                    </div>
                    <span className="bg-emerald-100 text-emerald-900 px-2.5 py-0.5 rounded-full font-extrabold text-[11px]">
                      {itemsList.reduce((sum, i) => sum + (Number(i?.quantity) || 1), 0)} {itemsList[0]?.unit === 'kg' ? 'kg Total' : 'Quintals Total'}
                    </span>
                  </div>

                  {/* Items List */}
                  <div className="space-y-3">
                    {itemsList.map((item, itemIdx) => {
                      const cropName = item?.cropName || 'Fresh Produce';
                      const cropNameHi = item?.cropNameHi || cropName;
                      const variety = item?.variety || 'Grade A';
                      const img = item?.coverImage || item?.image || 'https://images.unsplash.com/photo-1592924357228-91a4daadcfea?auto=format&fit=crop&w=800&q=80';
                      const qty = item?.quantity || 1;
                      const unit = item?.unit || 'quintal';
                      const price = item?.pricePerUnit || item?.listedPricePerUnit || 0;
                      const subtotal = item?.cropSubtotal || (qty * price);
                      
                      const rawPickup = item?.pickupAddress || item?.farmerAddress || item?.farmerLocation || item?.sellerId?.address || item?.sellerLocation || order?.pickupAddress || order?.farmerAddress;
                      let pickupAddressStr = '';
                      if (typeof rawPickup === 'string' && rawPickup.trim() && !rawPickup.toLowerCase().includes('agro logistics') && !rawPickup.toLowerCase().includes('central mandi hub')) {
                        pickupAddressStr = rawPickup.trim();
                      } else if (rawPickup && typeof rawPickup === 'object') {
                        pickupAddressStr = [rawPickup.village || rawPickup.taluka || rawPickup.addressLine || rawPickup.street, rawPickup.district || rawPickup.city, rawPickup.state].filter(Boolean).join(', ');
                      }
                      if (!pickupAddressStr) {
                        pickupAddressStr = 'Farmer Farm Location';
                      }

                      const assignedHubObj = order?.destinationHubId;
                      let assignedHubName = '';
                      if (typeof assignedHubObj === 'object' && assignedHubObj?.hubName) {
                        assignedHubName = assignedHubObj.hubName;
                      } else if (typeof item?.originHub === 'string' && item.originHub.trim()) {
                        assignedHubName = item.originHub.trim();
                      }
                      if (!assignedHubName) {
                        assignedHubName = 'Bhubaneswar Central Mandi Hub';
                      }

                      return (
                        <div
                          key={itemIdx}
                          className="p-4 rounded-2xl bg-slate-50/80 border border-slate-200/90 space-y-3"
                        >
                          {/* Top Row: Crop Details & Guaranteed Payout */}
                          <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
                            <div className="flex items-center gap-4 min-w-0 flex-1">
                              <img
                                src={img}
                                alt={cropName}
                                onError={(e) => {
                                  e.currentTarget.src = 'https://images.unsplash.com/photo-1592924357228-91a4daadcfea?auto=format&fit=crop&w=800&q=80';
                                }}
                                className="w-16 h-16 sm:w-18 sm:h-18 rounded-2xl object-cover border border-slate-200 shadow-2xs shrink-0"
                              />

                              <div className="space-y-1 min-w-0 flex-1">
                                <div className="flex items-center gap-2 flex-wrap">
                                  <h4 className="font-extrabold text-sm text-slate-900 truncate">
                                    {lang === 'hi' ? cropNameHi : cropName}
                                  </h4>
                                  <span className="text-[10px] font-bold text-slate-600 bg-white px-2 py-0.5 rounded-md border border-slate-200">
                                    {variety}
                                  </span>
                                  {item.sellerName && (
                                    <span className="text-[10px] font-bold text-emerald-800 bg-emerald-50 px-2 py-0.5 rounded-md border border-emerald-200">
                                      🧑‍🌾 {item.sellerName}
                                    </span>
                                  )}
                                </div>

                                <p className="text-xs text-slate-600 font-semibold">
                                  <strong className="text-slate-900">{qty} {unit === 'kg' ? 'kg' : 'Quintals'}</strong> @ ₹{price.toLocaleString('en-IN')}/{unit === 'kg' ? 'kg' : 'Qtl'}
                                </p>

                                <div className="flex items-center gap-3 text-[11px] text-slate-500 pt-0.5 flex-wrap">
                                  <span className="flex items-center gap-1">
                                    <MapPin className="w-3.5 h-3.5 text-emerald-600" />
                                    <span>{lang === 'hi' ? 'पिकअप स्थान:' : 'Pickup:'} <strong>{pickupAddressStr}</strong></span>
                                  </span>
                                  <span className="text-slate-300">|</span>
                                  <span className="flex items-center gap-1">
                                    <Warehouse className="w-3.5 h-3.5 text-blue-600" />
                                    <span>{lang === 'hi' ? 'गंतव्य हब:' : 'Destination Hub:'} <strong>{assignedHubName}</strong></span>
                                  </span>
                                </div>
                              </div>
                            </div>

                            <div className="shrink-0 text-right space-y-1 border-t sm:border-t-0 pt-2 sm:pt-0 w-full sm:w-auto flex sm:flex-col items-center justify-between sm:items-end">
                              <span className="text-[10px] font-extrabold text-slate-400 uppercase tracking-wider block">
                                {lang === 'hi' ? 'किसान शुद्ध भुगतान' : 'Guaranteed Payout'}
                              </span>
                              <span className="font-black text-base text-emerald-950 block">
                                ₹{subtotal.toLocaleString('en-IN')}
                              </span>
                              <span className="text-[10px] text-emerald-700 font-bold bg-emerald-50 px-2 py-0.5 rounded border border-emerald-200 inline-block">
                                {lang === 'hi' ? 'शून्य कमीशन' : '0% Commission'}
                              </span>
                            </div>
                          </div>

                          {/* Bottom Row: Item-Scoped Batch Status & Action Control Bar */}
                          <div className="pt-3 border-t border-slate-200/80 flex flex-wrap items-center justify-between gap-2">
                            <div className="flex items-center gap-2">
                              <span className="text-[11px] font-bold text-slate-500">{lang === 'hi' ? 'बैच स्थिति:' : 'Batch Status:'}</span>
                              <span className={`text-[10px] font-extrabold px-2.5 py-0.5 rounded-full border ${
                                ['delivered', 'delivered_to_buyer', 'completed'].includes(item.itemStatus)
                                  ? 'bg-emerald-600 text-white border-emerald-700'
                                  : item.itemStatus === 'out_for_delivery'
                                    ? 'bg-purple-100 text-purple-900 border-purple-300'
                                    : ['in_transit_to_dest_hub', 'inter_hub_transit', 'inter_hub_in_transit', 'in_transit', 'received_at_dest_hub', 'consolidating_at_dest_hub', 'dispatched_from_origin_hub', 'dest_qc_approved', 'ready_for_last_mile'].includes(item.itemStatus)
                                      ? 'bg-blue-100 text-blue-900 border-blue-300'
                                      : ['quality_approved', 'quality_testing', 'qc_completed'].includes(item.itemStatus)
                                        ? 'bg-indigo-100 text-indigo-900 border-indigo-300'
                                        : ['received_at_origin_hub', 'origin_hub_received', 'arrived_at_origin_hub', 'arrived_at_dest_hub_gate'].includes(item.itemStatus)
                                          ? 'bg-teal-100 text-teal-900 border-teal-300'
                                          : ['dispatched_by_farmer', 'driver_en_route_to_hub', 'in_transit_to_hub', 'collecting_at_origin_hubs'].includes(item.itemStatus)
                                            ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                                            : ['driver_en_route_to_farm', 'collecting_at_farm'].includes(item.itemStatus)
                                              ? 'bg-sky-100 text-sky-900 border-sky-300'
                                              : ['ready_for_dispatch', 'awaiting_driver_assignment'].includes(item.itemStatus)
                                                ? 'bg-amber-100 text-amber-900 border-amber-300'
                                                : ['accepted_by_seller', 'order_confirmed', 'partially_accepted'].includes(item.itemStatus)
                                                  ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                                                  : ['declined_by_seller', 'cancelled'].includes(item.itemStatus)
                                                    ? 'bg-red-50 text-red-800 border-red-200'
                                                    : 'bg-amber-50 text-amber-800 border-amber-200'
                              }`}>
                                {['delivered', 'delivered_to_buyer', 'completed'].includes(item.itemStatus)
                                  ? (lang === 'hi' ? '✅ डिलीवर्ड व एस्क्रो संपन्न' : '✅ Delivered & Settled')
                                  : item.itemStatus === 'out_for_delivery'
                                    ? (lang === 'hi' ? '🚚 डिलीवरी हेतु रवाना' : '🚚 Out for Delivery')
                                    : ['in_transit_to_dest_hub', 'inter_hub_transit', 'inter_hub_in_transit', 'in_transit', 'received_at_dest_hub', 'consolidating_at_dest_hub', 'dispatched_from_origin_hub', 'dest_qc_approved', 'ready_for_last_mile'].includes(item.itemStatus)
                                      ? (lang === 'hi' ? '🚛 इंटर-हब प्रेषित' : '🚛 Inter-Hub Transit')
                                      : ['quality_approved', 'quality_testing', 'qc_completed'].includes(item.itemStatus)
                                        ? (lang === 'hi' ? '🔬 गुणवत्ता स्वीकृत' : '🔬 Quality Approved')
                                        : ['received_at_origin_hub', 'origin_hub_received', 'arrived_at_origin_hub', 'arrived_at_dest_hub_gate'].includes(item.itemStatus)
                                          ? (lang === 'hi' ? '🏢 हब पर प्राप्त' : '🏢 Origin Hub Received')
                                          : ['dispatched_by_farmer', 'driver_en_route_to_hub', 'in_transit_to_hub', 'collecting_at_origin_hubs'].includes(item.itemStatus)
                                            ? (lang === 'hi' ? '🚚 पिकअप पुष्ट — हब हेतु रवाना' : '🚚 Picked Up / Confirmed & In Transit')
                                            : ['driver_en_route_to_farm', 'collecting_at_farm'].includes(item.itemStatus)
                                              ? (lang === 'hi' ? '🚚 ड्राइवर पिकअप हेतु रवाना' : '🚚 Driver En-Route to Farm')
                                              : ['ready_for_dispatch', 'awaiting_driver_assignment'].includes(item.itemStatus)
                                                ? (lang === 'hi' ? '📡 ड्राइवर खोज जारी...' : '📡 Ready for Dispatch (Awaiting Driver)')
                                                : ['accepted_by_seller', 'order_confirmed', 'partially_accepted'].includes(item.itemStatus)
                                                  ? (lang === 'hi' ? '✅ पुष्ट व लोडिंग' : '✅ Confirmed & Packing')
                                                  : ['declined_by_seller', 'cancelled'].includes(item.itemStatus)
                                                    ? (lang === 'hi' ? '❌ अस्वीकृत' : '❌ Declined')
                                                    : (lang === 'hi' ? '⏳ स्वीकृति प्रतीक्षित' : '⏳ Awaiting Farmer Review')}
                              </span>
                            </div>

                            {/* Item Action Controls - Only Active if Logged-in Farmer Owns THIS Particular Item */}
                            {isMyItem(item, order.items) ? (
                              <div className="flex items-center gap-2">
                                {(item.itemStatus === 'placed' || !item.itemStatus) && (
                                  <>
                                    <button
                                      type="button"
                                      disabled={isProcessing}
                                      onClick={() => {
                                        setDeclineReason('');
                                        setDeclineModalOrder(order);
                                      }}
                                      className="py-1 px-2.5 rounded-lg border border-red-200 text-red-700 hover:bg-red-50 font-bold text-[11px] cursor-pointer transition-colors"
                                    >
                                      {lang === 'hi' ? 'अस्वीकृत' : 'Decline Batch'}
                                    </button>
                                    <button
                                      type="button"
                                      disabled={isProcessing}
                                      onClick={() => handleAcceptOrder(order.orderId || order._id, item._id || item.id)}
                                      className="py-1 px-3 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white font-extrabold text-[11px] shadow-2xs cursor-pointer transition-all flex items-center gap-1"
                                    >
                                      <Check className="w-3.5 h-3.5" />
                                      <span>{lang === 'hi' ? 'स्वीकार करें' : 'Accept Batch'}</span>
                                    </button>
                                  </>
                                )}

                                {item.itemStatus === 'accepted_by_seller' && (
                                  <button
                                    type="button"
                                    disabled={isProcessing}
                                    onClick={() => handleFarmerDispatchOrder(order, item)}
                                    className="py-1 px-3 rounded-lg bg-emerald-700 hover:bg-emerald-800 active:scale-95 text-white font-extrabold text-[11px] flex items-center gap-1.5 transition-all shadow-2xs cursor-pointer"
                                    title="Mark produce batch as ready for driver pickup broadcast"
                                  >
                                    <Truck className="w-3.5 h-3.5 text-white" />
                                    <span>{lang === 'hi' ? 'प्रेषण हेतु तैयार' : 'Ready for Dispatch'}</span>
                                  </button>
                                )}

                                {item.itemStatus === 'awaiting_driver_assignment' && (
                                  <span className="py-1 px-2.5 rounded-lg bg-amber-50 text-amber-800 font-extrabold text-[11px] flex items-center gap-1 border border-amber-200">
                                    <Clock className="w-3.5 h-3.5 text-amber-600 animate-spin" />
                                    <span>
                                      {order.lastMileDeliveryAgent?.agentName
                                        ? (lang === 'hi' ? `🚚 ड्राइवर: ${order.lastMileDeliveryAgent.agentName}` : `🚚 Driver: ${order.lastMileDeliveryAgent.agentName}`)
                                        : (lang === 'hi' ? '📡 ड्राइवर खोज जारी...' : '📡 Searching Transporters...')}
                                    </span>
                                  </span>
                                )}

                                {['dispatched_by_farmer', 'collecting_at_farm', 'origin_hub_received', 'received_at_origin_hub', 'quality_approved', 'in_transit_to_dest_hub', 'inter_hub_transit', 'in_transit', 'received_at_dest_hub', 'out_for_delivery', 'delivered_to_buyer', 'delivered', 'completed'].includes(item.itemStatus) && (
                                  <span className="py-1 px-2.5 rounded-lg bg-emerald-50 text-emerald-800 font-extrabold text-[11px] flex items-center gap-1 border border-emerald-200">
                                    <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
                                    <span>{item.itemStatus === 'dispatched_by_farmer' ? (lang === 'hi' ? '🚚 पिकअप पुष्ट — हब हेतु रवाना' : '🚚 Picked Up / Confirmed & In Transit') : (lang === 'hi' ? 'हब हेतु प्रेषित' : 'Dispatched to Hub')}</span>
                                  </span>
                                )}
                              </div>
                            ) : (
                              <span className="text-[11px] font-bold text-slate-500 bg-slate-100 px-2.5 py-1 rounded-lg border border-slate-200">
                                🧑‍🌾 Owner: {item.sellerName || 'Co-Farmer'} ({item.itemStatus || 'Pending'})
                              </span>
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>

                  {/* ACTION BAR: PENDING REVIEW (Accept vs Decline with 24h Countdown) */}
                  {isPending && (
                    <div className="p-4 rounded-2xl bg-gradient-to-r from-amber-50/90 via-amber-50/60 to-white border border-amber-200/90 flex flex-col sm:flex-row items-center justify-between gap-3">
                      <div className="flex items-start gap-3">
                        <div className="w-8 h-8 rounded-xl bg-amber-100 text-amber-800 flex items-center justify-center shrink-0 mt-0.5">
                          <Clock className="w-4 h-4" />
                        </div>
                        <div>
                          <h5 className="text-xs font-black text-amber-950">
                            {lang === 'hi' ? 'फसल उपलब्धता की पुष्टि आवश्यक' : 'Dealer Procurement Awaiting Farmer Acceptance'}
                          </h5>
                          <p className="text-[11px] text-amber-900/80 leading-relaxed">
                            {lang === 'hi'
                              ? 'व्यापारी का भुगतान गंतव्य मंडी एस्क्रो खाते में सुरक्षित है। फसल लोडिंग आरंभ करने के लिए स्वीकार करें।'
                              : 'Dealer funds are locked in Mandi Escrow. Confirm stock availability to schedule regional hub collection.'}
                          </p>
                        </div>
                      </div>

                      <div className="flex items-center gap-2.5 w-full sm:w-auto shrink-0 flex-wrap">
                        <button
                          type="button"
                          disabled={true}
                          className="py-2.5 px-3 rounded-xl bg-slate-100 text-slate-400 font-bold text-xs flex items-center gap-1.5 border border-slate-200 opacity-60 cursor-not-allowed select-none"
                          title="Accept order first to enable hub dispatch"
                        >
                          <Truck className="w-3.5 h-3.5" />
                          <span>{lang === 'hi' ? 'प्रेषण (स्वीकृति आवश्यक)' : 'Dispatch (Accept First)'}</span>
                        </button>
                        <button
                          type="button"
                          disabled={isProcessing}
                          onClick={() => {
                            setDeclineReason('');
                            setDeclineModalOrder(order);
                          }}
                          className="flex-1 sm:flex-none py-2.5 px-4 rounded-xl border border-red-200 text-red-700 hover:bg-red-50 font-bold text-xs transition-colors cursor-pointer"
                        >
                          {lang === 'hi' ? 'अस्वीकृत करें' : 'Decline'}
                        </button>
                        <button
                          type="button"
                          disabled={isProcessing}
                          onClick={() => {
                            const targetMyItems = (order.items || []).filter(i => isMyItem(i, order.items));
                            const firstMyItemId = targetMyItems[0]?._id || targetMyItems[0]?.id || null;
                            handleAcceptOrder(order.orderId || order._id, firstMyItemId);
                          }}
                          className="flex-1 sm:flex-none py-2.5 px-5 rounded-xl bg-emerald-700 hover:bg-emerald-800 active:scale-[0.98] text-white font-extrabold text-xs shadow-md shadow-emerald-700/20 transition-all flex items-center justify-center gap-1.5 cursor-pointer"
                        >
                          <Check className="w-4 h-4" />
                          <span>{lang === 'hi' ? 'ऑर्डर स्वीकार करें' : 'Accept Order'}</span>
                        </button>
                      </div>
                    </div>
                  )}

                  {/* ACTION BAR: CONFIRMED & ACTIVE ORDERS (Delivery Agent Details & Pickup Security Pass) */}
                  {!isPending && !isCancelled && (
                    <div className="space-y-3">
                      {/* LAST-MILE OUT FOR DELIVERY BANNER WITH RECEIVING OTP */}
                      {isOutForDelivery && (
                        <div className="p-4 rounded-2xl bg-gradient-to-r from-purple-900 via-slate-900 to-indigo-950 text-white shadow-md space-y-3 border border-purple-700/80">
                          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-purple-800/60 pb-3">
                            <div className="flex items-center gap-3">
                              <div className="w-10 h-10 rounded-xl bg-purple-500/20 border border-purple-400/30 text-purple-300 flex items-center justify-center shrink-0">
                                <Truck className="w-5 h-5 text-purple-300" />
                              </div>
                              <div>
                                <span className="text-[10px] font-black uppercase tracking-wider text-purple-300 block">
                                  {lang === 'hi' ? '🚚 अंतिम मील डिलीवरी - गंतव्य रवाना' : '🚚 Out for Delivery — Last Mile Agent Assigned'}
                                </span>
                                <h5 className="text-sm font-extrabold text-white">
                                  {order.lastMileDeliveryAgent?.agentName || order.items?.[0]?.assignedDriver?.agentName || order.logistics?.driverName || 'KhetSetu Certified Transporter'}
                                  <span className="text-xs font-semibold text-purple-300 ml-2">
                                    (Assigned Delivery Agent)
                                  </span>
                                </h5>
                              </div>
                            </div>

                            <a
                              href={`tel:${order.lastMileDeliveryAgent?.agentPhone || order.items?.[0]?.assignedDriver?.agentPhone || order.logistics?.driverPhone || '+91 98120 77112'}`}
                              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-purple-400 hover:bg-purple-300 text-slate-950 font-extrabold text-xs transition-all shadow-xs cursor-pointer shrink-0"
                            >
                              <Phone className="w-3.5 h-3.5" />
                              <span>{order.lastMileDeliveryAgent?.agentPhone || order.items?.[0]?.assignedDriver?.agentPhone || order.logistics?.driverPhone || '+91 98120 77112'}</span>
                            </a>
                          </div>

                          <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
                            <div className="bg-purple-950/70 p-3.5 rounded-xl border border-purple-800/50 space-y-1">
                              <div className="text-[10px] font-bold text-purple-300 uppercase">
                                {lang === 'hi' ? 'डिलीवरी वाहन एवं एजेंट' : 'Delivery Vehicle & Agent Info'}
                              </div>
                              <div className="font-bold text-white">
                                Vehicle #: {order.lastMileDeliveryAgent?.vehicleNumber || order.items?.[0]?.assignedDriver?.vehicleNumber || order.logistics?.vehicleNumber || 'OD-02-KS-9042'}
                              </div>
                              <div className="text-[11px] text-purple-200">
                                {lang === 'hi' ? 'स्थिति: ग्राहक डिलीवरी हेतु रास्ते में' : 'Status: En route to buyer delivery location'}
                              </div>
                            </div>

                            <div className="bg-amber-500/20 p-3.5 rounded-xl border border-amber-500/40 space-y-1">
                              <div className="text-[10px] font-black text-amber-300 uppercase tracking-wider flex items-center gap-1">
                                <Key className="w-3.5 h-3.5 text-amber-400" />
                                <span>{lang === 'hi' ? 'प्राप्ति पुष्टि ओटीपी (Buyer Receiving OTP)' : 'Buyer Receiving Handover OTP'}</span>
                              </div>
                              <div className="font-mono text-2xl font-black text-amber-300 tracking-widest">
                                {order.deliveryOtp || order.logistics?.hubDeliveryOtp || generateRandomOtp(order._id || order.id || order.orderId, 'delivery')}
                              </div>
                              <div className="text-[10px] text-amber-200/90 font-medium">
                                {lang === 'hi'
                                  ? 'खरीदार द्वारा माल प्राप्त करते समय सत्यापन हेतु'
                                  : 'Share with delivery agent / buyer upon produce handover'}
                              </div>
                            </div>
                          </div>
                        </div>
                      )}

                      {/* ASSIGNED DELIVERY AGENT & PICKUP OTP CARD */}
                      {(() => {
                        const rawDriverName = order.lastMileDeliveryAgent?.agentName || order.items?.[0]?.assignedDriver?.agentName;
                        const rawDriverPhone = order.lastMileDeliveryAgent?.agentPhone || order.items?.[0]?.assignedDriver?.agentPhone;
                        const rawVehicleNumber = order.lastMileDeliveryAgent?.vehicleNumber || order.items?.[0]?.assignedDriver?.vehicleNumber;

                        const hasRealDriver = Boolean(rawDriverName && !['System Assigned Transporter', 'Awaiting Driver Assignment', 'System Direct Driver Assignment Active'].includes(rawDriverName));

                        const resolvedDriverName = hasRealDriver ? rawDriverName : (lang === 'hi' ? 'कोई ट्रांसपोर्टर आवंटित नहीं (खोज जारी)' : 'No Transporter Assigned Yet');
                        const resolvedDriverPhone = hasRealDriver ? rawDriverPhone : null;
                        const resolvedVehicleNumber = hasRealDriver ? rawVehicleNumber : (lang === 'hi' ? 'अभी तक आवंटित नहीं' : 'Not Assigned Yet');
                        const estPickupText = hasRealDriver
                          ? (lang === 'hi' ? 'आज, निर्धारित समय (ड्राइवर रवाना)' : 'Today, Scheduled (Driver En-Route)')
                          : (lang === 'hi' ? 'ड्राइवर आवंटन लंबित (खोज जारी)' : 'Pending Transporter Assignment');

                        return (
                          <div className="p-4 rounded-2xl bg-gradient-to-r from-emerald-900 via-slate-900 to-emerald-950 text-white shadow-md space-y-3 border border-emerald-800/80">
                            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-emerald-800/60 pb-3">
                              <div className="flex items-center gap-3">
                                <div className="w-10 h-10 rounded-xl bg-emerald-500/20 border border-emerald-400/30 text-emerald-300 flex items-center justify-center shrink-0">
                                  <Truck className="w-5 h-5" />
                                </div>
                                <div>
                                  <span className="text-[10px] font-black uppercase tracking-wider text-emerald-400 block">
                                    {hasRealDriver
                                      ? (lang === 'hi' ? 'आवंटित लॉजिस्टिक्स एजेंट विवरण' : 'Assigned Logistics Transporter Driver')
                                      : (lang === 'hi' ? 'ट्रांसपोर्टर स्थिति' : 'Transporter Assignment Status')}
                                  </span>
                                  <h5 className="text-sm font-extrabold text-white">
                                    {resolvedDriverName}
                                    <span className="text-xs font-semibold text-emerald-300 ml-2">
                                      ({hasRealDriver ? (lang === 'hi' ? 'ड्राइवर आवंटित' : 'Assigned') : (lang === 'hi' ? 'खोज जारी' : 'Searching Active Drivers...')})
                                    </span>
                                  </h5>
                                </div>
                              </div>

                              {/* Clickable Driver Phone Action */}
                              {resolvedDriverPhone ? (
                                <a
                                  href={`tel:${resolvedDriverPhone}`}
                                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-extrabold text-xs transition-all shadow-xs cursor-pointer shrink-0"
                                >
                                  <Phone className="w-3.5 h-3.5" />
                                  <span>{resolvedDriverPhone}</span>
                                </a>
                              ) : (
                                <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-emerald-500/20 text-emerald-300 font-bold text-xs border border-emerald-400/30 shrink-0">
                                  <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400" />
                                  <span>{lang === 'hi' ? 'सक्रिय ट्रांसपोर्टर खोज जारी' : 'Searching Active Drivers'}</span>
                                </span>
                              )}
                            </div>

                            {/* Shared Freight Route Banner */}
                            <div className="bg-emerald-500/15 text-emerald-300 text-[11px] font-bold px-3 py-2 rounded-xl border border-emerald-400/25 flex items-center justify-between gap-2 flex-wrap">
                              <div className="flex items-center gap-1.5">
                                <Truck className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                                <span>
                                  {hasRealDriver
                                    ? (lang === 'hi'
                                        ? `साझा मालभाड़ा पिकअप — ड्राइवर ${resolvedDriverName} द्वारा वाहन (${resolvedVehicleNumber}) से पिकअप किया जा रहा है`
                                        : `Assigned Pickup Agent ${resolvedDriverName} — Vehicle ${resolvedVehicleNumber} (En-Route to Farm)`)
                                    : (lang === 'hi'
                                        ? 'सक्रिय ट्रांसपोर्टरों की खोज जारी है। ड्राइवर आवंटित होते ही जानकारी यहाँ दिखाई देगी।'
                                        : 'Searching for active transporters. Driver details will populate automatically upon assignment.')}
                                </span>
                              </div>
                              <span className="font-mono text-amber-300 font-black text-[10px] bg-emerald-950 px-2.5 py-0.5 rounded-md border border-emerald-700">
                                Farm Pickup OTP: {order.farmPickupOtp || order.pickupOtp || order.logistics?.pickupOtp || order.items?.[0]?.pickupOtp || generateRandomOtp(order._id || order.id, 'farm')}
                              </span>
                            </div>

                            <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
                              {/* Vehicle Details */}
                              <div className="bg-emerald-950/60 p-3.5 rounded-xl border border-emerald-800/50 space-y-1">
                                <div className="text-[10px] font-bold text-emerald-400 uppercase">
                                  {lang === 'hi' ? 'वाहन एवं लोडिंग शेड्यूल' : 'Vehicle & Logistics Schedule'}
                                </div>
                                <div className="font-bold text-white flex items-center gap-2">
                                  <span>Vehicle #: {resolvedVehicleNumber}</span>
                                </div>
                                <div className="text-[11px] text-emerald-200">
                                  Est. Pickup: {estPickupText}
                                </div>
                                <div className="text-[10px] text-emerald-300/90 font-medium truncate pt-1 border-t border-emerald-800/40">
                                  📍 {lang === 'hi' ? 'फार्म पिकअप पता: ' : 'Farm Pickup Location: '}
                                  <span className="text-white font-semibold">{order.farmerAddress || order.items?.[0]?.farmerAddress || 'Farmer Farm Site, Rural Agricultural Zone'}</span>
                                </div>
                              </div>

                              {/* Farmer Farm Pickup Handover OTP PIN Pass (Only OTP for Farmer) */}
                              <div className="bg-amber-500/15 p-3.5 rounded-xl border border-amber-500/30 space-y-1">
                                <div className="text-[10px] font-black text-amber-400 uppercase tracking-wider flex items-center gap-1">
                                  <Key className="w-3.5 h-3.5 text-amber-400" />
                                  <span>{lang === 'hi' ? 'किसान फार्म पिकअप ओटीपी' : 'Farm Pickup Handover OTP'}</span>
                                </div>
                                <div className="font-mono text-xl font-black text-amber-300 tracking-widest">
                                  {order.farmPickupOtp || order.pickupOtp || order.logistics?.pickupOtp || order.items?.[0]?.pickupOtp || generateRandomOtp(order._id || order.id, 'farm')}
                                </div>
                                <div className="text-[10px] text-amber-200/90 font-medium">
                                  {lang === 'hi'
                                    ? 'ड्राइवर को केवल फसल लोडिंग के समय दें'
                                    : 'Share only with truck driver upon farm produce loading'}
                                </div>
                              </div>
                            </div>
                          </div>
                        );
                      })()}

                      {/* Interactive Utility Bar */}
                      <div className="p-3.5 rounded-2xl bg-slate-50 border border-slate-200/90 flex flex-wrap items-center justify-between gap-3 text-xs">
                        <div className="text-slate-600 font-bold text-xs flex items-center gap-2">
                          <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                          <span>{lang === 'hi' ? 'ऑर्डर स्वीकृत - लोडिंग एवं मंडी प्रेषण पास सक्रिय' : 'Order Confirmed - Pickup Pass Active'}</span>
                        </div>

                        <div className="flex items-center gap-2 flex-wrap w-full sm:w-auto">
                          <span className="py-1.5 px-3 rounded-xl bg-emerald-100 text-emerald-900 font-extrabold text-xs flex items-center gap-1.5 border border-emerald-300 shadow-2xs">
                            <Truck className="w-3.5 h-3.5 text-emerald-700" />
                            <span>{lang === 'hi' ? 'ड्राइवर फार्म हेतु रवाना' : 'Transporter Assigned & En-Route'}</span>
                          </span>

                          <button
                            onClick={() => setChallanModalOrder(order)}
                            className="py-2 px-3 rounded-xl border border-slate-300 hover:border-slate-400 bg-white text-slate-700 font-bold text-xs flex items-center gap-1.5 transition-all shadow-2xs hover:bg-slate-50 cursor-pointer"
                            title="Generate Mandi Dispatch Challan"
                          >
                            <FileText className="w-3.5 h-3.5 text-slate-600" />
                            <span>{lang === 'hi' ? 'मंडी प्रेषण चालान' : 'Dispatch Pass'}</span>
                          </button>

                          <button
                            onClick={() => setTrackingModalOrder(order)}
                            className="py-2 px-3.5 rounded-xl border border-emerald-200 bg-emerald-50 hover:bg-emerald-100 text-emerald-900 font-extrabold text-xs flex items-center gap-1.5 transition-all shadow-2xs cursor-pointer"
                            title="View Live Logistics Timeline"
                          >
                            <Truck className="w-3.5 h-3.5 text-emerald-700" />
                            <span>{lang === 'hi' ? 'ट्रैकिंग स्थिति' : 'Track Order'}</span>
                          </button>
                        </div>
                      </div>
                    </div>
                  )}

                  {/* CANCELLED / DECLINED BANNER */}
                  {isCancelled && (
                    <div className="p-3.5 rounded-2xl bg-red-50/90 border border-red-200 text-xs text-red-950 font-bold flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <XCircle className="w-4 h-4 text-red-700 shrink-0" />
                        <span>
                          {lang === 'hi'
                            ? `ऑर्डर अस्वीकृत/रद्द: ${order.cancellationReason || 'स्टॉक अनुपलब्ध'}`
                            : `Order Cancelled: ${order.cancellationReason || 'Declined by seller'}`}
                        </span>
                      </div>
                      <span className="px-2.5 py-0.5 rounded-full text-[10px] font-black uppercase bg-red-100 text-red-900 border border-red-300 shrink-0">
                        {lang === 'hi' ? 'रद्द' : 'Cancelled'}
                      </span>
                    </div>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* ========================================================================= */}
      {/* 5. MODAL 1: DECLINE ORDER MODAL */}
      {/* ========================================================================= */}
      {declineModalOrder && (
        <div
          onClick={() => setDeclineModalOrder(null)}
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs animate-in fade-in duration-200 cursor-pointer"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="bg-white rounded-3xl max-w-md w-full p-6 shadow-2xl border border-slate-200 space-y-4 cursor-default"
          >
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <h3 className="font-black text-base text-slate-900">
                {lang === 'hi' ? 'ऑर्डर अनुरोध अस्वीकृत करें' : 'Decline Order Request'}
              </h3>
              <button
                onClick={() => setDeclineModalOrder(null)}
                className="p-1 rounded-lg text-slate-400 hover:text-slate-700 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <p className="text-xs text-slate-600 leading-relaxed">
              {lang === 'hi'
                ? 'यदि आप इस फसल बैच को प्रदान करने में असमर्थ हैं, तो रद्दीकरण का कारण चुनें। व्यापारी को 100% रिफंड जारी किया जाएगा और फसल पुनः स्टॉक में बहाल कर दी जाएगी।'
                : 'If you are unable to fulfill this harvest batch, select a reason. The mandi dealer will be issued a 100% refund and stock will be restored.'}
            </p>

            <div className="space-y-1.5">
              <label className="text-xs font-bold text-slate-700 block">
                {lang === 'hi' ? 'अस्वीकृति का कारण:' : 'Reason for Declining:'}
              </label>
              <select
                value={declineReason}
                onChange={(e) => setDeclineReason(e.target.value)}
                className="w-full p-2.5 text-xs font-semibold rounded-xl border border-slate-300 bg-slate-50 text-slate-800 outline-none focus:border-emerald-600 cursor-pointer"
              >
                <option value="Crop harvest delay">{lang === 'hi' ? 'कटाई में देरी' : 'Crop harvest delay'}</option>
                <option value="Insufficient stock available">{lang === 'hi' ? 'अपर्याप्त स्टॉक' : 'Insufficient stock available'}</option>
                <option value="Quality testing required">{lang === 'hi' ? 'गुणवत्ता जांच लंबित' : 'Quality testing required'}</option>
                <option value="Logistics pickup mismatch">{lang === 'hi' ? 'लॉजिस्टिक्स पिकअप समस्या' : 'Logistics pickup mismatch'}</option>
              </select>
            </div>

            <div className="pt-2 flex items-center gap-3">
              <button
                type="button"
                onClick={() => setDeclineModalOrder(null)}
                className="flex-1 py-3 px-4 rounded-xl border border-slate-200 text-slate-700 hover:bg-slate-100 font-bold text-xs transition-colors cursor-pointer"
              >
                {lang === 'hi' ? 'वापस जाएँ' : 'Go Back'}
              </button>
              <button
                type="button"
                disabled={isProcessing}
                onClick={() => handleDeclineOrder(declineModalOrder.orderId || declineModalOrder._id)}
                className="flex-1 py-3 px-4 rounded-xl bg-red-600 hover:bg-red-700 disabled:bg-slate-300 text-white font-extrabold text-xs shadow-md transition-all cursor-pointer flex items-center justify-center gap-1.5"
              >
                <span>{isProcessing ? 'प्रक्रिया जारी...' : (lang === 'hi' ? 'अस्वीकृत करें (रिफंड)' : 'Confirm Decline')}</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* 6. MODAL 2: LIVE CONSIGNMENT TRACKING TIMELINE MODAL */}
      {/* ========================================================================= */}
      {trackingModalOrder && (
        <div
          onClick={() => setTrackingModalOrder(null)}
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs animate-in fade-in duration-200 cursor-pointer"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="bg-white rounded-3xl max-w-lg w-full p-6 shadow-2xl border border-slate-200 space-y-5 cursor-default max-h-[90vh] overflow-y-auto custom-scrollbar"
          >
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div>
                <h3 className="font-black text-base text-slate-900">
                  {lang === 'hi' ? 'लॉजिस्टिक्स ट्रैकिंग टाइमलाइन' : 'Consignment Tracking Timeline'}
                </h3>
                <span className="text-[11px] font-mono text-slate-500 font-bold">
                  Order #{trackingModalOrder.orderId}
                </span>
              </div>
              <button
                onClick={() => setTrackingModalOrder(null)}
                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Stepped Timeline */}
            <div className="space-y-4 relative pl-6 border-l-2 border-slate-200 ml-3">
              {(() => {
                const st = trackingModalOrder.statusTimestamps || {};
                const formatTs = (dateVal) => {
                  if (!dateVal) return null;
                  const d = new Date(dateVal);
                  if (isNaN(d.getTime())) return null;
                  return d.toLocaleString('en-IN', {
                    day: 'numeric',
                    month: 'short',
                    year: 'numeric',
                    hour: '2-digit',
                    minute: '2-digit',
                    hour12: true
                  });
                };

                const steps = [
                  {
                    stage: 'placed',
                    title: lang === 'hi' ? 'ऑर्डर पंजीकृत व एस्क्रो लॉक' : 'Order Registered & Escrow Locked',
                    desc: lang === 'hi' ? 'व्यापारी ने गंतव्य मंडी एस्क्रो खाते में राशि जमा की।' : 'Buyer deposited full payment into destination mandi escrow account.',
                    completed: true,
                    timestamp: formatTs(st.placedAt || trackingModalOrder.createdAt)
                  },
                  {
                    stage: 'seller_accepted',
                    title: lang === 'hi' ? 'किसान द्वारा पुष्ट व प्रेषित' : 'Farmer Confirmed & Dispatched',
                    desc: lang === 'hi' ? 'खेत से फसल की लोडिंग व मूल मंडी हब हेतु प्रेषण।' : 'Stock confirmed and dispatched to regional origin mandi hub.',
                    completed: ['order_confirmed', 'seller_accepted', 'dispatched_by_farmer', 'origin_hub_received', 'quality_approved', 'inter_hub_transit', 'in_transit', 'out_for_delivery', 'delivered'].includes(getOrdStatus(trackingModalOrder)),
                    timestamp: formatTs(st.sellerAcceptedAt)
                  },
                  {
                    stage: 'origin_hub_received',
                    title: lang === 'hi' ? 'मूल हब पर प्राप्त' : 'Origin Hub Received',
                    desc: lang === 'hi' ? 'मूल मंडी हब पर फसल की प्राप्ति एवं धर्मकांटा तौल।' : 'Items received at origin hub & weight verified.',
                    completed: ['origin_hub_received', 'quality_approved', 'inter_hub_transit', 'in_transit', 'out_for_delivery', 'delivered'].includes(getOrdStatus(trackingModalOrder)),
                    timestamp: formatTs(st.originHubReceivedAt)
                  },
                  {
                    stage: 'quality_approved',
                    title: lang === 'hi' ? 'गुणवत्ता स्वीकृत' : 'Quality Approved',
                    desc: lang === 'hi' ? 'प्रयोगशाला जांच में गुणवत्ता एवं ग्रेडिंग स्वीकृत।' : 'Quality grade assay and lab parameters approved.',
                    completed: ['quality_approved', 'inter_hub_transit', 'in_transit', 'out_for_delivery', 'delivered'].includes(getOrdStatus(trackingModalOrder)),
                    timestamp: formatTs(st.qualityApprovedAt)
                  },
                  {
                    stage: 'inter_hub_transit',
                    title: lang === 'hi' ? 'इंटर-हब प्रेषित' : 'Inter-Hub Transit',
                    desc: lang === 'hi' ? 'मूल हब से प्रेषित, अंतर-हब परिवहन जारी।' : 'Dispatched from origin hub towards destination hub.',
                    completed: ['inter_hub_transit', 'in_transit', 'out_for_delivery', 'delivered'].includes(getOrdStatus(trackingModalOrder)),
                    timestamp: formatTs(st.interHubDispatchedAt)
                  },
                  {
                    stage: 'out_for_delivery',
                    title: lang === 'hi' ? 'डिलीवरी हेतु रवाना' : 'Out for Delivery',
                    desc: lang === 'hi' ? 'अंतिम हब (लास्ट माइल हब) से खरीदार के पते हेतु निकला।' : 'Dispatched from Last Mile Hub to buyer destination.',
                    completed: ['out_for_delivery', 'delivered'].includes(getOrdStatus(trackingModalOrder)),
                    timestamp: formatTs(st.outForDeliveryAt)
                  },
                  {
                    stage: 'delivered',
                    title: lang === 'hi' ? 'डिलीवर्ड व संपन्न' : 'Delivered & Settled',
                    desc: lang === 'hi' ? 'खरीदार द्वारा ओटीपी सत्यापन संपन्न, राशि बैंक खाते में हस्तांतरित।' : 'Delivery verified by buyer OTP; escrow released to farmer.',
                    completed: getOrdStatus(trackingModalOrder) === 'delivered',
                    timestamp: formatTs(st.deliveredAt || trackingModalOrder.deliveredAt)
                  }
                ];

                return steps.map((step, idx) => (
                  <div key={idx} className="relative group">
                    <div
                      className={`absolute -left-[31px] top-0.5 w-5 h-5 rounded-full border-2 flex items-center justify-center ${
                        step.completed
                          ? 'bg-emerald-600 border-emerald-600 text-white'
                          : 'bg-white border-slate-300 text-slate-300'
                      }`}
                    >
                      {step.completed ? <Check className="w-3 h-3" /> : <div className="w-1.5 h-1.5 rounded-full bg-slate-300" />}
                    </div>
                    <div>
                      <div className="flex items-center justify-between gap-2">
                        <h4 className={`text-xs font-black ${step.completed ? 'text-slate-900' : 'text-slate-400'}`}>
                          {step.title}
                        </h4>
                        {step.timestamp ? (
                          <span className="text-[10px] text-emerald-800 font-mono font-bold bg-emerald-50 px-1.5 py-0.5 rounded border border-emerald-200">
                            {step.timestamp}
                          </span>
                        ) : (
                          step.completed && (
                            <span className="text-[10px] text-slate-400 font-mono">
                              Completed
                            </span>
                          )
                        )}
                      </div>
                      <p className="text-[11px] text-slate-500 leading-relaxed mt-0.5 font-medium">
                        {step.desc}
                      </p>
                    </div>
                  </div>
                ));
              })()}
            </div>

            {/* Carrier Information Box */}
            <div className="p-3.5 rounded-2xl bg-slate-50 border border-slate-200 text-xs space-y-1.5">
              <span className="text-[10px] font-extrabold uppercase tracking-wider text-slate-400 block">
                {lang === 'hi' ? 'आवंटित वाहन व चालक' : 'Assigned Freight Carrier'}
              </span>
              <div className="flex items-center justify-between text-slate-800 font-bold">
                <span>{trackingModalOrder.logistics?.transporterName || 'KhetSetu Certified Logistics'}</span>
                <span className="font-mono text-emerald-800">{trackingModalOrder.logistics?.vehicleNumber || 'MH-12-AB-9842'}</span>
              </div>
              <div className="flex items-center justify-between text-[11px] text-slate-500">
                <span>Driver Contact:</span>
                <span className="font-bold text-slate-700">{trackingModalOrder.logistics?.driverPhone || '+91 98765 43210'}</span>
              </div>
            </div>

            <button
              type="button"
              onClick={() => setTrackingModalOrder(null)}
              className="w-full py-2.5 rounded-xl bg-slate-900 text-white font-bold text-xs cursor-pointer hover:bg-black transition-colors"
            >
              {lang === 'hi' ? 'बंद करें' : 'Close Timeline'}
            </button>
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* 7. MODAL 3: MANDI DISPATCH CHALLAN / GATE PASS MODAL */}
      {/* ========================================================================= */}
      {challanModalOrder && (
        <div
          onClick={() => setChallanModalOrder(null)}
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs animate-in fade-in duration-200 cursor-pointer"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="bg-white rounded-3xl max-w-lg w-full p-6 shadow-2xl border border-slate-200 space-y-4 cursor-default max-h-[90vh] overflow-y-auto custom-scrollbar"
          >
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div className="flex items-center gap-2">
                <div className="w-8 h-8 rounded-xl bg-emerald-700 text-white flex items-center justify-center font-bold text-xs">
                  KS
                </div>
                <div>
                  <h3 className="font-black text-sm text-slate-900">
                    {lang === 'hi' ? 'मंडी प्रेषण चालान (गेट पास)' : 'Mandi Produce Dispatch Pass'}
                  </h3>
                  <span className="text-[10px] text-slate-400 font-semibold">Form 6 • Certified Agro Movement</span>
                </div>
              </div>
              <button
                onClick={() => setChallanModalOrder(null)}
                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Official Pass Body */}
            <div className="p-4 rounded-2xl border border-slate-300 bg-slate-50/50 space-y-3.5 text-xs">
              <div className="flex items-center justify-between border-b border-slate-200 pb-2">
                <div>
                  <span className="text-[10px] text-slate-400 font-bold block uppercase">Pass / Order #</span>
                  <span className="font-mono font-bold text-slate-900 text-sm">{challanModalOrder.orderId}</span>
                </div>
                <div className="text-right">
                  <span className="text-[10px] text-slate-400 font-bold block uppercase">Issue Date</span>
                  <span className="font-bold text-slate-800">
                    {new Date(challanModalOrder.createdAt).toLocaleDateString('en-IN')}
                  </span>
                </div>
              </div>

              {/* Seller & Buyer Grid */}
              <div className="grid grid-cols-2 gap-3 text-[11px]">
                <div className="p-2.5 rounded-xl bg-white border border-slate-200">
                  <span className="text-[9px] font-extrabold uppercase tracking-wider text-slate-400 block mb-1">
                    Origin (Farmer / FPO)
                  </span>
                  <span className="font-bold text-slate-900 block truncate">
                    {(() => {
                      const rawP = challanModalOrder.items[0]?.pickupAddress || challanModalOrder.items[0]?.farmerAddress || challanModalOrder.farmerAddress;
                      if (typeof rawP === 'string' && rawP.trim() && !rawP.toLowerCase().includes('agro logistics') && !rawP.toLowerCase().includes('central mandi hub')) return rawP.trim();
                      if (rawP && typeof rawP === 'object') return [rawP.village || rawP.taluka || rawP.addressLine, rawP.district, rawP.state].filter(Boolean).join(', ');
                      return 'Farmer Farm Location / Site';
                    })()}
                  </span>
                  <span className="text-slate-500 text-[10px]">KYC Verified Farm Producer</span>
                </div>
                <div className="p-2.5 rounded-xl bg-white border border-slate-200">
                  <span className="text-[9px] font-extrabold uppercase tracking-wider text-slate-400 block mb-1">
                    Destination (Buyer / Hub)
                  </span>
                  <span className="font-bold text-slate-900 block truncate">{challanModalOrder.buyer?.name || 'Mandi Dealer'}</span>
                  <span className="text-slate-500 text-[10px] block truncate">
                    {(() => {
                      const hubObj = challanModalOrder.destinationHubId;
                      if (typeof hubObj === 'object' && hubObj?.hubName) return hubObj.hubName;
                      if (typeof challanModalOrder.items?.[0]?.originHub === 'string' && challanModalOrder.items[0].originHub.trim()) return challanModalOrder.items[0].originHub.trim();
                      return 'Bhubaneswar Central Mandi Hub';
                    })()}
                  </span>
                </div>
              </div>

              {/* Produce Details */}
              <div className="p-3 rounded-xl bg-white border border-slate-200 space-y-1.5">
                <div className="flex justify-between font-bold text-slate-800">
                  <span>{challanModalOrder.items[0]?.cropName}</span>
                  <span>{challanModalOrder.items[0]?.quantity} {challanModalOrder.items[0]?.unit || 'Quintals'}</span>
                </div>
                <div className="flex justify-between text-[11px] text-slate-500">
                  <span>Quality Grade:</span>
                  <span className="font-semibold text-emerald-700">{challanModalOrder.items[0]?.qualityGrade || 'Grade A Assay Verified'}</span>
                </div>
                <div className="flex justify-between text-[11px] text-slate-500">
                  <span>Farmer Agreed Payout:</span>
                  <span className="font-bold text-slate-900">₹{(challanModalOrder.totalFarmersSubtotal || 0).toLocaleString('en-IN')}</span>
                </div>
              </div>

              {/* Transport Gate Pass Stamp */}
              <div className="p-2.5 rounded-xl bg-emerald-50 border border-emerald-200 flex items-center justify-between text-[11px]">
                <div className="flex items-center gap-2">
                  <ShieldCheck className="w-4 h-4 text-emerald-700 shrink-0" />
                  <span className="text-emerald-900 font-bold">
                    {lang === 'hi' ? '100% एस्क्रो भुगतान द्वारा सुरक्षित' : 'Guaranteed by KhetSetu Escrow'}
                  </span>
                </div>
                <span className="font-mono text-[10px] font-bold text-emerald-800 bg-emerald-100 px-1.5 py-0.5 rounded">
                  AUTHENTIC
                </span>
              </div>
            </div>

            {/* Print & Action Buttons */}
            <div className="flex items-center gap-2.5 pt-1">
              <button
                type="button"
                onClick={() => setChallanModalOrder(null)}
                className="flex-1 py-2.5 px-4 rounded-xl border border-slate-200 text-slate-700 hover:bg-slate-100 font-bold text-xs transition-colors cursor-pointer"
              >
                {lang === 'hi' ? 'वापस' : 'Close'}
              </button>
              <button
                type="button"
                onClick={() => window.print()}
                className="flex-1 py-2.5 px-4 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white font-bold text-xs shadow-sm flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <Printer className="w-3.5 h-3.5" />
                <span>{lang === 'hi' ? 'प्रिंट / डाउनलोड' : 'Print Pass'}</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* MODAL: FARMER CONSIGNMENT DISPATCH TO REGIONAL MANDI HUB                  */}
      {/* ========================================================================= */}
      {farmerDispatchModalOrder && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4 animate-in fade-in duration-150">
          <div className="bg-white rounded-2xl max-w-lg w-full p-6 shadow-2xl space-y-5 border border-slate-200 max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div className="flex items-center gap-2.5">
                <div className="p-2 rounded-xl bg-emerald-100 text-emerald-800">
                  <Truck className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-base font-extrabold text-slate-900">
                    {lang === 'hi' ? 'मंडी हब प्रेषण पास एवं डिलीवरी निर्देश' : 'Dispatch Consignment to Regional Hub'}
                  </h3>
                  <span className="text-xs text-slate-400 font-mono">{farmerDispatchModalOrder.orderId}</span>
                </div>
              </div>

              <button
                type="button"
                onClick={() => setFarmerDispatchModalOrder(null)}
                className="p-1 rounded-lg text-slate-400 hover:text-slate-600 hover:bg-slate-100 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="space-y-3 text-xs">
              {/* 1. ORDER PRODUCE ITEMS SUMMARY */}
              <div className="bg-slate-50 p-3.5 rounded-xl border border-slate-200/80 space-y-2">
                <span className="text-slate-400 font-bold uppercase text-[10px] block">Order Crops & Quantity</span>
                {(farmerDispatchModalOrder.items || [farmerDispatchModalOrder.item]).map((it, idx) => (
                  <div key={idx} className="flex items-center justify-between font-bold text-slate-800 border-b border-slate-200/50 pb-1.5 last:border-0 last:pb-0">
                    <span>{lang === 'hi' ? (it?.cropNameHi || it?.cropName) : it?.cropName}</span>
                    <span className="font-extrabold text-slate-900">{it?.quantity} {it?.unit || 'quintal'}</span>
                  </div>
                ))}
                <div className="flex items-center justify-between pt-1 border-t border-slate-200">
                  <span className="text-slate-400 font-bold uppercase text-[10px]">Total Farmer Payout</span>
                  <span className="font-black text-emerald-800 text-sm">
                    ₹{(farmerDispatchModalOrder.totalFarmersSubtotal || 0).toLocaleString('en-IN')}
                  </span>
                </div>
              </div>

              {/* 2. DELIVERY AGENT & LOGISTICS INSTRUCTIONS */}
              <div className="grid grid-cols-2 gap-3">
                <div className="border border-slate-200 p-3 rounded-xl space-y-1">
                  <span className="text-[10px] font-bold text-slate-400 uppercase block">Assigned Transport Driver</span>
                  <div className="font-extrabold text-slate-800">
                    {farmerDispatchModalOrder.lastMileDeliveryAgent?.agentName || farmerDispatchModalOrder.items?.[0]?.assignedDriver?.agentName || farmerDispatchModalOrder.logistics?.driverName || 'KhetSetu Certified Transporter'}
                  </div>
                  <a href={`tel:${farmerDispatchModalOrder.lastMileDeliveryAgent?.agentPhone || farmerDispatchModalOrder.items?.[0]?.assignedDriver?.agentPhone || farmerDispatchModalOrder.logistics?.driverPhone || '+91 98120 77112'}`} className="text-[11px] text-emerald-700 font-bold flex items-center gap-1">
                    <Phone className="w-3 h-3" />
                    <span>{farmerDispatchModalOrder.lastMileDeliveryAgent?.agentPhone || farmerDispatchModalOrder.items?.[0]?.assignedDriver?.agentPhone || farmerDispatchModalOrder.logistics?.driverPhone || '+91 98120 77112'}</span>
                  </a>
                </div>

                <div className="border border-slate-200 p-3 rounded-xl space-y-1">
                  <span className="text-[10px] font-bold text-slate-400 uppercase block">Vehicle / Fleet Truck #</span>
                  <div className="font-extrabold text-slate-800">
                    {farmerDispatchModalOrder.lastMileDeliveryAgent?.vehicleNumber || farmerDispatchModalOrder.items?.[0]?.assignedDriver?.vehicleNumber || farmerDispatchModalOrder.logistics?.vehicleNumber || 'OD-02-KS-9042'}
                  </div>
                  <div className="text-[11px] text-slate-500">
                    {lang === 'hi' ? 'ड्राइवर फार्म के लिए रवाना है' : 'Driver En-Route to Farm'}
                  </div>
                </div>
              </div>

              {/* 3. FARM PICKUP HANDOVER SECURITY OTP PASS */}
              <div className="bg-amber-50 border border-amber-200 p-3.5 rounded-xl space-y-1.5 text-amber-950">
                <div className="flex items-center justify-between">
                  <span className="font-extrabold text-amber-900 text-xs flex items-center gap-1.5">
                    <Key className="w-4 h-4 text-amber-700" />
                    <span>Farm Loading Handover Security OTP</span>
                  </span>
                  <span className="font-mono text-base font-black bg-amber-200/80 px-2.5 py-0.5 rounded text-amber-950">
                    {farmerDispatchModalOrder.farmPickupOtp || farmerDispatchModalOrder.pickupOtp || farmerDispatchModalOrder.logistics?.pickupOtp || farmerDispatchModalOrder.items?.[0]?.pickupOtp || generateRandomOtp(farmerDispatchModalOrder._id || farmerDispatchModalOrder.id || farmerDispatchModalOrder.orderId, 'farm')}
                  </span>
                </div>
                <p className="text-[11px] text-amber-900/90 leading-normal">
                  {lang === 'hi'
                    ? 'फसल को ट्रक में लोड करते समय ड्राइवर को यह 4-अंकीय ओटीपी पिन प्रदान करें।'
                    : 'Give this 4-digit security PIN to the truck driver upon loading produce.'}
                </p>
              </div>

              {/* 4. DESTINATION MANDI HUB */}
              <div className="bg-emerald-50 border border-emerald-200 p-3 rounded-xl space-y-1 text-emerald-950">
                <div className="flex items-center gap-1.5 font-bold text-xs text-emerald-900">
                  <Warehouse className="w-4 h-4 text-emerald-700" />
                  <span>Target Mandi Hub Destination</span>
                </div>
                <div className="text-xs font-extrabold text-emerald-900 pl-5">
                  {(() => {
                    const hubObj = farmerDispatchModalOrder.destinationHubId;
                    if (typeof hubObj === 'object' && hubObj?.hubName) return hubObj.hubName;
                    if (typeof farmerDispatchModalOrder.destinationHub === 'string' && farmerDispatchModalOrder.destinationHub.trim()) return farmerDispatchModalOrder.destinationHub.trim();
                    if (typeof farmerDispatchModalOrder.originHub === 'string' && farmerDispatchModalOrder.originHub.trim()) return farmerDispatchModalOrder.originHub.trim();
                    return 'Bhubaneswar Central Mandi Hub';
                  })()}
                </div>
              </div>
            </div>

            {/* FOOTER ACTIONS */}
            <div className="pt-3 border-t border-slate-100 flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setFarmerDispatchModalOrder(null)}
                className="py-2.5 px-4 rounded-xl border border-slate-200 text-slate-600 font-bold text-xs hover:bg-slate-50 cursor-pointer"
              >
                {lang === 'hi' ? 'रद्द करें' : 'Cancel'}
              </button>

              <button
                type="button"
                disabled={isProcessing || isMyItemsDispatched(farmerDispatchModalOrder)}
                onClick={() => handleFarmerDispatchOrder(farmerDispatchModalOrder)}
                className="py-2.5 px-5 rounded-xl bg-emerald-700 hover:bg-emerald-800 active:scale-95 text-white font-extrabold text-xs transition-all flex items-center gap-2 shadow-md disabled:opacity-50 disabled:cursor-not-allowed disabled:pointer-events-none cursor-pointer"
              >
                <Truck className="w-4 h-4" />
                <span>
                  {isMyItemsDispatched(farmerDispatchModalOrder)
                    ? (lang === 'hi' ? 'ड्राइवर फार्म हेतु रवाना है' : '🚚 Transporter Assigned & En-Route to Farm')
                    : (lang === 'hi' ? 'फसल लोडिंग हेतु तैयार चिन्हित करें' : 'Confirm & View Loading Pass')}
                </span>
              </button>
            </div>
          </div>
        </div>
      )}

    </div>
  );
}
