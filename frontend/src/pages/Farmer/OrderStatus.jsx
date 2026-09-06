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
  AlertCircle
} from 'lucide-react';
import IndianRupee from '../../components/icons/IndianRupee';
import { farmerTranslations } from '../../utils/farmerTranslations';
import { apiFetch } from '../../utils/apiClient';

export default function OrderStatus() {
  const context = useOutletContext() || {};
  const lang = context.lang || 'en';
  const t = context.t || farmerTranslations[lang] || farmerTranslations.en;

  // Seller Incoming Orders State (Pure Authentic Database Orders)
  const [orders, setOrders] = useState([]);

  const [activeTab, setActiveTab] = useState('placed'); // Default to 'placed' (pending review)
  const [searchQuery, setSearchQuery] = useState('');
  const [declineModalOrder, setDeclineModalOrder] = useState(null);
  const [declineReason, setDeclineReason] = useState('Crop harvest delay');
  const [isProcessing, setIsProcessing] = useState(false);

  // Sync real-time seller orders strictly from backend API
  useEffect(() => {
    async function loadSellerOrders() {
      try {
        const res = await apiFetch('/api/orders/seller');
        if (res.ok) {
          const data = await res.json();
          if (data.orders && Array.isArray(data.orders)) {
            const apiOrders = data.orders.map((item) => {
              const status = item.orderStatus || item.status || 'placed';
              return {
                ...item,
                status,
                cancelledBy: item.cancelledBy || (item.cancellationReason?.toLowerCase().includes('buyer') ? 'buyer' : 'seller')
              };
            });
            setOrders(apiOrders);
          }
        }
      } catch (err) {
        console.warn('Backend seller orders fetch warning:', err.message);
      }
    }
    loadSellerOrders();
  }, []);

  // Handle Accept Order Request
  const handleAcceptOrder = async (orderId) => {
    if (!orderId) return;
    setIsProcessing(true);
    let isSuccess = false;
    try {
      const res = await apiFetch(`/api/orders/${orderId}/accept`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' }
      });
      if (res.ok) {
        isSuccess = true;
      } else {
        const errData = await res.json().catch(() => ({}));
        console.warn('Accept order API failed:', errData.message);
        alert(errData.message || 'Failed to accept order. Please try again.');
      }
    } catch (err) {
      console.warn('Accept order API warning:', err.message);
      alert('Network error while accepting order. Please check connection.');
    }

    if (isSuccess) {
      setOrders((prev) =>
        prev.map((order) => {
          if (order.orderId === orderId || order._id === orderId) {
            const updatedItems = (order.items || []).map((i) => ({
              ...i,
              itemStatus: 'accepted_by_seller'
            }));
            const remainingPending = updatedItems.filter(i => i.itemStatus === 'placed');
            const newOrdStatus = remainingPending.length === 0 ? 'order_confirmed' : 'partially_accepted';
            return {
              ...order,
              status: newOrdStatus,
              orderStatus: newOrdStatus,
              items: updatedItems,
              statusLabel: newOrdStatus === 'order_confirmed' ? 'Order Confirmed (Harvest Loading)' : 'Partially Accepted',
              statusLabelHi: newOrdStatus === 'order_confirmed' ? 'ऑर्डर स्वीकृत (फसल लोडिंग जारी)' : 'आंशिक रूप से स्वीकृत'
            };
          }
          return order;
        })
      );
      // Auto-switch to Confirmed tab so farmer sees the confirmed order card immediately
      setActiveTab('accepted');

      // Sync local farmer crops cache stock deduction
      try {
        const savedCrops = localStorage.getItem('khetsetu_farmer_crops');
        if (savedCrops) {
          const parsedCrops = JSON.parse(savedCrops);
          if (Array.isArray(parsedCrops)) {
            const acceptedOrder = orders.find(o => o.orderId === orderId || o._id === orderId);
            if (acceptedOrder && Array.isArray(acceptedOrder.items)) {
              let updatedCrops = [...parsedCrops];
              acceptedOrder.items.forEach(item => {
                const qtyToDeduct = Number(item.quantity) || 1;
                const itemCropName = (item.cropName || '').toLowerCase();
                
                updatedCrops = updatedCrops.map(crop => {
                  const cName = (crop.name || '').toLowerCase();
                  if (cName && (cName.includes(itemCropName) || itemCropName.includes(cName) || String(crop.id) === String(item.cropListingId))) {
                    const currentQty = crop.availableQuantity !== undefined ? crop.availableQuantity : (crop.totalQuantity || 0);
                    const newQty = Math.max(0, currentQty - qtyToDeduct);
                    return {
                      ...crop,
                      totalQuantity: newQty,
                      availableQuantity: newQty,
                      status: newQty === 0 ? 'sold_out' : crop.status
                    };
                  }
                  return crop;
                }).filter(c => c.status !== 'sold_out' && (c.availableQuantity > 0 || c.totalQuantity > 0));
              });
              localStorage.setItem('khetsetu_farmer_crops', JSON.stringify(updatedCrops));
            }
          }
        }
      } catch (e) {
        console.warn('Local crops stock sync notice:', e);
      }
    }

    setIsProcessing(false);
  };

  // Handle Decline Order Request
  const handleDeclineOrder = async (orderId) => {
    if (!orderId) return;
    setIsProcessing(true);
    let isSuccess = false;
    try {
      const res = await apiFetch(`/api/orders/${orderId}/decline`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ reason: declineReason })
      });
      if (res.ok) {
        isSuccess = true;
      } else {
        const errData = await res.json().catch(() => ({}));
        alert(errData.message || 'Failed to decline order. Please try again.');
      }
    } catch (err) {
      console.warn('Decline order API warning:', err.message);
    }

    if (isSuccess) {
      setOrders((prev) =>
        prev.map((order) => {
          if (order.orderId === orderId || order._id === orderId) {
            const updatedItems = (order.items || []).map((i) => ({
              ...i,
              itemStatus: 'declined_by_seller',
              declineReason
            }));
            const acceptedInOrder = updatedItems.filter(i => i.itemStatus !== 'declined_by_seller' && i.itemStatus !== 'placed');
            const pendingInOrder = updatedItems.filter(i => i.itemStatus === 'placed');
            const isAllResponded = pendingInOrder.length === 0;
            const finalStatus = isAllResponded ? (acceptedInOrder.length > 0 ? 'order_confirmed' : 'cancelled') : 'partially_accepted';

            return {
              ...order,
              status: finalStatus,
              orderStatus: finalStatus,
              items: updatedItems,
              cancelledBy: finalStatus === 'cancelled' ? 'seller' : undefined,
              statusLabel: finalStatus === 'cancelled' ? 'Order Declined by Farmer (Refunded)' : (finalStatus === 'order_confirmed' ? 'Order Confirmed (Item Declined)' : 'Partially Accepted'),
              statusLabelHi: finalStatus === 'cancelled' ? 'किसान द्वारा अस्वीकृत (रिफंडित)' : (finalStatus === 'order_confirmed' ? 'ऑर्डर स्वीकृत (आइटम अस्वीकृत)' : 'आंशिक स्वीकृत'),
              cancellationReason: declineReason
            };
          }
          return order;
        })
      );
      setActiveTab('declined');
    }

    setIsProcessing(false);
    setDeclineModalOrder(null);
  };

  // Handle Order Status Progression (Logistics Stages)
  const handleUpdateStatus = async (orderId, newStatus) => {
    setIsProcessing(true);
    try {
      await apiFetch(`/api/orders/${orderId}/status`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ status: newStatus })
      });
    } catch (err) {
      console.warn('Status update error:', err.message);
    }

    setOrders((prev) =>
      prev.map((order) => {
        if (order.orderId === orderId || order._id === orderId) {
          return {
            ...order,
            status: newStatus,
            orderStatus: newStatus
          };
        }
        return order;
      })
    );
    setIsProcessing(false);
  };

  // Helper to normalize status string
  const getOrdStatus = (o) => o.status || o.orderStatus || 'placed';

  // Helper to check if an order is pending review for this farmer
  const isOrderPendingReview = (order) => {
    const st = getOrdStatus(order);
    if (st === 'cancelled' || st === 'delivered' || st === 'completed') return false;
    if (st === 'placed') return true;
    if (Array.isArray(order.items) && order.items.length > 0) {
      return order.items.some((i) => (i.itemStatus || 'placed') === 'placed');
    }
    return false;
  };

  // Filtered Orders
  const filteredOrders = useMemo(() => {
    return orders.filter((order) => {
      const st = getOrdStatus(order);
      const isPending = isOrderPendingReview(order);

      if (activeTab === 'placed' && !isPending) return false;
      if (activeTab === 'accepted' && (isPending || !['seller_accepted', 'partially_accepted', 'order_confirmed', 'origin_hub_received', 'quality_approved'].includes(st))) return false;
      if (activeTab === 'transit' && !['in_transit', 'inter_hub_transit'].includes(st)) return false;
      if (activeTab === 'delivered' && !['delivered', 'completed'].includes(st)) return false;
      if (activeTab === 'declined' && st !== 'cancelled') return false;

      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase();
        const matchesId = (order.orderId || '').toLowerCase().includes(q);
        const matchesCrop = (order.item?.cropName || '').toLowerCase().includes(q);
        const matchesBuyer = (order.buyer?.name || '').toLowerCase().includes(q);
        if (!matchesId && !matchesCrop && !matchesBuyer) return false;
      }
      return true;
    });
  }, [orders, activeTab, searchQuery]);

  const tabs = [
    { id: 'placed', label: lang === 'hi' ? 'नये ऑर्डर अनुरोध (स्वीकृति प्रतीक्षित)' : 'Pending Review', count: orders.filter((o) => isOrderPendingReview(o)).length },
    { id: 'accepted', label: lang === 'hi' ? 'किसान स्वीकृत (लोडिंग जारी)' : 'Confirmed & Packing', count: orders.filter((o) => !isOrderPendingReview(o) && ['seller_accepted', 'partially_accepted', 'order_confirmed', 'origin_hub_received', 'quality_approved'].includes(getOrdStatus(o))).length },
    { id: 'transit', label: lang === 'hi' ? 'अंतर-हब परिवहन' : 'In Inter-Hub Transit', count: orders.filter((o) => ['in_transit', 'inter_hub_transit'].includes(getOrdStatus(o))).length },
    { id: 'delivered', label: lang === 'hi' ? 'डिलीवर व संपन्न' : 'Delivered & Paid', count: orders.filter((o) => ['delivered', 'completed'].includes(getOrdStatus(o))).length },
    { id: 'declined', label: lang === 'hi' ? 'अस्वीकृत / रद्द' : 'Declined / Cancelled', count: orders.filter((o) => getOrdStatus(o) === 'cancelled').length }
  ];

  return (
    <div className="space-y-6 pb-16 font-sans text-slate-800">
      {/* Header Banner */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2.5">
            <h1 className="text-xl sm:text-2xl font-extrabold text-slate-900 tracking-tight">
              {lang === 'hi' ? 'प्राप्त ऑर्डर अनुरोध' : 'Incoming Produce Orders'}
            </h1>
            <span className="text-xs font-bold text-amber-900 bg-amber-100 px-2.5 py-0.5 rounded-full border border-amber-200">
              {orders.filter((o) => getOrdStatus(o) === 'placed').length} {lang === 'hi' ? 'नये अनुरोध' : 'New Requests'}
            </span>
          </div>
          <p className="text-xs text-slate-500 font-medium mt-0.5">
            {lang === 'hi' ? 'व्यापारियों से प्राप्त फसल खरीद अनुरोधों की पुष्टि करें और हब प्रेषण प्रबंधित करें' : 'Review procurement requests from verified mandi dealers, accept batches, and manage hub dispatch'}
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

      {/* Tabs */}
      <div className="flex items-center gap-1.5 overflow-x-auto pb-1 max-w-full text-xs font-semibold custom-scrollbar border-b border-slate-200/80">
        {tabs.map((tab) => {
          const isActive = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              onClick={() => setActiveTab(tab.id)}
              className={`px-3.5 py-2 rounded-t-xl transition-all whitespace-nowrap flex items-center gap-1.5 cursor-pointer border-b-2 ${
                isActive
                  ? 'border-emerald-700 text-emerald-800 font-extrabold bg-white shadow-2xs'
                  : 'border-transparent text-slate-600 hover:text-slate-900 hover:bg-slate-100/70'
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

      {/* Orders List Stack */}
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
              : 'There are no order requests matching your selected tab.'}
          </p>
        </div>
      ) : (
        <div className="space-y-4">
          {filteredOrders.map((order) => {
            const ordStatus = getOrdStatus(order);
            const itemsList = (order.items && order.items.length > 0) ? order.items : [order.item];

            const hasPendingItems = itemsList.some((i) => (i.itemStatus || 'placed') === 'placed') && ordStatus !== 'cancelled';
            const hasAcceptedItems = itemsList.some((i) => i.itemStatus === 'accepted_by_seller');
            const allItemsAccepted = itemsList.length > 0 && itemsList.every((i) => i.itemStatus === 'accepted_by_seller');

            const isPendingReview = hasPendingItems;
            const isAccepted = (allItemsAccepted || ['seller_accepted', 'order_confirmed', 'origin_hub_received', 'quality_approved', 'in_transit', 'delivered'].includes(ordStatus)) && !hasPendingItems;
            const isPartiallyAccepted = (ordStatus === 'partially_accepted' || hasAcceptedItems) && hasPendingItems;
            const isDeclined = ordStatus === 'cancelled' || (itemsList.length > 0 && itemsList.every((i) => i.itemStatus === 'declined_by_seller'));

            const isBuyerCancelled = (ordStatus === 'cancelled') && (order.cancelledBy === 'buyer' || (order.cancellationReason && order.cancellationReason.toLowerCase().includes('buyer')));
            const isSystemCancelled = (ordStatus === 'cancelled') && (order.cancelledBy === 'system' || (order.cancellationReason && order.cancellationReason.toLowerCase().includes('system')));

            const formattedDate = order.createdAt && !isNaN(new Date(order.createdAt).getTime())
              ? new Date(order.createdAt).toLocaleDateString('en-IN', {
                  day: 'numeric',
                  month: 'short',
                  year: 'numeric'
                })
              : 'Recently Requested';

            return (
              <div
                key={order.orderId || order._id}
                className={`bg-white rounded-2xl border transition-all overflow-hidden ${
                  isPendingReview ? 'border-amber-300 shadow-md ring-2 ring-amber-100' : 'border-slate-200 shadow-2xs'
                }`}
              >
                {/* Amazon-style Card Header */}
                <div className="bg-slate-50/90 border-b border-slate-200/80 px-4 py-3 sm:px-6 flex flex-wrap items-center justify-between gap-y-2 gap-x-4 text-xs">
                  <div className="flex flex-wrap items-center gap-x-6 gap-y-1">
                    <div>
                      <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block">
                        {lang === 'hi' ? 'अनुरोध तिथि' : 'Requested On'}
                      </span>
                      <span className="font-bold text-slate-800">{formattedDate}</span>
                    </div>

                    <div>
                      <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block">
                        {lang === 'hi' ? 'किसान फसल कुल मूल्य' : 'Produce Subtotal'}
                      </span>
                      <span className="font-black text-emerald-900 text-sm">
                        ₹{(order.costs?.cropSubtotal || order.totalFarmersSubtotal || 0).toLocaleString('en-IN')}
                      </span>
                    </div>

                    <div>
                      <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block">
                        {lang === 'hi' ? 'खरीदार विवरण' : 'Buyer Details'}
                      </span>
                      {(() => {
                        const buyerObj = typeof order.buyerId === 'object' ? order.buyerId : (order.buyer || {});
                        const bName = order.buyer?.name || buyerObj.companyName || buyerObj.fullName || buyerObj.name || order.buyerName || 'Registered Mandi Dealer';
                        const bRole = order.buyerRole || buyerObj.role || order.buyer?.role || 'industrial_buyer';

                        return (
                          <div className="space-y-0.5">
                            <span className="font-bold text-slate-800 truncate max-w-[180px] block" title={bName}>
                              {bName}
                            </span>
                            <span className="text-[10px] font-extrabold text-blue-600 block">
                              {bRole === 'industrial_buyer'
                                ? (lang === 'hi' ? 'औद्योगिक खरीदार' : 'Industrial Buyer')
                                : (lang === 'hi' ? 'व्यक्तिगत खरीदार' : 'Individual Buyer')}
                            </span>
                          </div>
                        );
                      })()}
                    </div>
                  </div>

                  <div className="flex items-center gap-3">
                    <div className="text-right">
                      <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block">Order #</span>
                      <span className="font-mono font-bold text-slate-800 text-xs">{order.orderId}</span>
                    </div>

                    <span
                      className={`px-2.5 py-0.5 rounded-full text-[10px] font-extrabold uppercase border ${
                        isPendingReview
                          ? 'bg-amber-100 text-amber-900 border-amber-300'
                          : isAccepted
                            ? 'bg-emerald-100 text-emerald-900 border-emerald-300'
                            : isPartiallyAccepted
                              ? 'bg-blue-100 text-blue-900 border-blue-300'
                              : isBuyerCancelled
                                ? 'bg-amber-100 text-amber-900 border-amber-300'
                                : isSystemCancelled
                                  ? 'bg-slate-100 text-slate-800 border-slate-300'
                                  : 'bg-red-100 text-red-900 border-red-300'
                      }`}
                    >
                      {isPendingReview
                        ? (lang === 'hi' ? 'स्वीकृति प्रतीक्षित' : 'Action Required')
                        : isAccepted
                          ? (lang === 'hi' ? 'किसान द्वारा स्वीकृत' : 'Farmer Confirmed')
                          : isPartiallyAccepted
                            ? (lang === 'hi' ? 'आंशिक स्वीकृत (अन्य किसान लंबित)' : 'Item Accepted (Waiting for Other Sellers)')
                            : isBuyerCancelled
                              ? (lang === 'hi' ? 'खरीदार द्वारा रद्द' : 'Cancelled by Buyer')
                              : isSystemCancelled
                                ? (lang === 'hi' ? 'सिस्टम द्वारा रद्द' : 'Cancelled by System')
                                : (lang === 'hi' ? 'किसान द्वारा अस्वीकृत' : 'Declined by Farmer')}
                    </span>
                  </div>
                </div>

                {/* Card Body */}
                <div className="p-4 sm:p-6 space-y-4">
                  {/* Items List */}
                  <div className="space-y-3">
                    {itemsList.map((item, itemIdx) => {
                      const cropListingObj = item?.cropListingId && typeof item.cropListingId === 'object' ? item.cropListingId : null;
                      const cropName = cropListingObj?.cropName || item?.cropName || item?.name || 'Fresh Produce';
                      const cropNameHi = item?.cropNameHi || cropName;
                      const variety = cropListingObj?.variety || item?.variety || 'Grade A';
                      const img = (cropListingObj?.images && cropListingObj.images.length > 0)
                        ? cropListingObj.images[0]
                        : (item?.coverImage || item?.image || 'https://images.unsplash.com/photo-1592924357228-91a4daadcfea?auto=format&fit=crop&w=800&q=80');
                      const qty = item?.quantity || 1;
                      const unit = item?.unit || 'quintal';
                      const price = item?.pricePerUnit || item?.listedPricePerUnit || 0;
                      const subtotal = qty * price;
                      const originHub = item?.originHub || order.seller?.originHub || 'Central Mandi Hub';

                      return (
                        <div
                          key={itemIdx}
                          className="p-3.5 rounded-2xl bg-slate-50/80 border border-slate-200/90 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4"
                        >
                          <div className="flex items-center gap-3.5 min-w-0 flex-1">
                            <img
                              src={img}
                              alt={cropName}
                              onError={(e) => {
                                e.currentTarget.src = 'https://images.unsplash.com/photo-1592924357228-91a4daadcfea?auto=format&fit=crop&w=800&q=80';
                              }}
                              className="w-14 h-14 sm:w-16 sm:h-16 rounded-xl object-cover border border-slate-200 shrink-0"
                            />

                            <div className="space-y-0.5 min-w-0 flex-1">
                              <h4 className="font-extrabold text-xs sm:text-sm text-slate-900 truncate">
                                {lang === 'hi' ? cropNameHi : cropName}
                              </h4>
                              <p className="text-xs text-slate-500 font-semibold truncate">
                                {variety} • <strong className="text-slate-800">{qty} {unit === 'kg' ? 'kg' : 'Qtl'}</strong> @ ₹{price.toLocaleString('en-IN')}/{unit === 'kg' ? 'kg' : 'Qtl'}
                              </p>
                              <div className="flex items-center gap-2 text-[11px] text-slate-500 pt-0.5">
                                <Warehouse className="w-3.5 h-3.5 text-emerald-600" />
                                <span>{lang === 'hi' ? 'हब पिकअप:' : 'Pickup Hub:'} <strong className="text-slate-700">{originHub}</strong></span>
                              </div>
                            </div>
                          </div>

                          <div className="shrink-0 text-right space-y-1">
                            <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block">
                              {lang === 'hi' ? 'कुल भुगतान' : 'Farmer Payout'}
                            </span>
                            <span className="font-black text-sm text-emerald-800 block">
                              ₹{subtotal.toLocaleString('en-IN')}
                            </span>
                            {item?.itemStatus === 'accepted_by_seller' && (
                              <span className="inline-block px-2 py-0.5 rounded text-[10px] font-extrabold uppercase bg-emerald-100 text-emerald-900 border border-emerald-200">
                                {lang === 'hi' ? 'स्वीकृत' : 'Item Accepted'}
                              </span>
                            )}
                            {item?.itemStatus === 'declined_by_seller' && (
                              <span className="inline-block px-2 py-0.5 rounded text-[10px] font-extrabold uppercase bg-red-100 text-red-900 border border-red-200">
                                {lang === 'hi' ? 'अस्वीकृत (स्टॉक पुनर्स्थापित)' : 'Declined & Stock Restored'}
                              </span>
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>

                  {/* Actions for Farmer when Order Request is Pending Review */}
                  {isPendingReview && (
                    <div className="pt-3 border-t border-slate-100 flex flex-col sm:flex-row items-center justify-between gap-3 bg-amber-50/60 p-3.5 rounded-2xl border border-amber-200/80">
                      <div className="flex items-start gap-2.5">
                        <AlertCircle className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" />
                        <p className="text-xs text-amber-900 font-medium leading-relaxed">
                          {lang === 'hi'
                            ? 'व्यापारी ने यह ऑर्डर दर्ज किया है। कृपया फसल लोडिंग और प्रेषण शुरू करने के लिए पुष्टि करें।'
                            : 'Mandi dealer has placed this procurement request. Confirm batch availability to initiate loading and regional hub dispatch.'}
                        </p>
                      </div>

                      <div className="flex items-center gap-2 w-full sm:w-auto shrink-0">
                        <button
                          type="button"
                          disabled={isProcessing}
                          onClick={() => setDeclineModalOrder(order)}
                          className="flex-1 sm:flex-none py-2.5 px-4 rounded-xl border border-red-200 text-red-700 hover:bg-red-100 font-bold text-xs transition-colors cursor-pointer"
                        >
                          {lang === 'hi' ? 'अस्वीकृत करें' : 'Decline Request'}
                        </button>
                        <button
                          type="button"
                          disabled={isProcessing}
                          onClick={() => handleAcceptOrder(order.orderId || order._id)}
                          className="flex-1 sm:flex-none py-2.5 px-5 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white font-extrabold text-xs shadow-sm transition-all flex items-center justify-center gap-1.5 cursor-pointer"
                        >
                          <Check className="w-4 h-4" />
                          <span>{lang === 'hi' ? 'ऑर्डर स्वीकार करें' : 'Accept Order Request'}</span>
                        </button>
                      </div>
                    </div>
                  )}

                  {(isAccepted || (isPartiallyAccepted && hasAcceptedItems)) && (
                    <div className="p-3.5 rounded-2xl bg-emerald-50/90 border border-emerald-200 text-xs text-emerald-950 font-bold space-y-2">
                      <div className="flex items-center gap-2">
                        <CheckCircle2 className="w-4 h-4 text-emerald-700 shrink-0" />
                        <span>
                          {lang === 'hi'
                            ? 'आपकी फसल का बैच स्वीकृत हो चुका है। फसल को क्षेत्रीय मंडी हब में भेजने की तैयारी करें।'
                            : 'Your produce batch confirmed. Harvest loading initiated and scheduled for regional mandi transit.'}
                        </span>
                      </div>

                      {/* Read-Only Logistics Progress Indicator for Farmer */}
                      <div className="pt-2 border-t border-emerald-200/80 flex items-center justify-between flex-wrap gap-2 text-[11px]">
                        <span className="text-emerald-800 font-bold">
                          {lang === 'hi' ? 'वर्तमान स्थिति:' : 'Logistics Status:'} <strong className="uppercase font-black text-emerald-950">{ordStatus}</strong>
                        </span>

                        {['seller_accepted', 'partially_accepted'].includes(ordStatus) && (
                          <div className="flex items-center gap-2">
                            <span className="px-2.5 py-1 rounded-lg text-emerald-900 bg-emerald-100/90 border border-emerald-200 font-extrabold flex items-center gap-1.5">
                              <Truck className="w-3.5 h-3.5 text-emerald-700" />
                              <span>{lang === 'hi' ? 'फसल प्रेषण व हब पिकअप निर्धारित' : 'Produce Batch Confirmed • Mandi Hub Pickup Scheduled'}</span>
                            </span>
                            <button
                              type="button"
                              disabled={isProcessing}
                              onClick={() => setDeclineModalOrder(order)}
                              className="px-2.5 py-1 rounded-lg border border-red-200 text-red-700 hover:bg-red-50 font-bold text-[10px] transition-colors cursor-pointer"
                            >
                              {lang === 'hi' ? 'अस्वीकृत करें' : 'Decline Request'}
                            </button>
                          </div>
                        )}

                        {['origin_hub_received', 'quality_approved'].includes(ordStatus) && (
                          <span className="px-2.5 py-1 rounded-lg text-emerald-950 bg-emerald-100 border border-emerald-300 font-extrabold flex items-center gap-1.5">
                            <Warehouse className="w-3.5 h-3.5 text-emerald-700" />
                            <span>{lang === 'hi' ? 'क्षेत्रीय मंडी हब में प्राप्त • गुणवत्ता जाँच स्वीकृत' : 'Received at Regional Mandi Hub • Quality Assay Approved'}</span>
                          </span>
                        )}

                        {['in_transit', 'inter_hub_transit'].includes(ordStatus) && (
                          <span className="px-2.5 py-1 rounded-lg text-blue-900 bg-blue-100 border border-blue-200 font-extrabold flex items-center gap-1.5">
                            <Truck className="w-3.5 h-3.5 text-blue-700" />
                            <span>{lang === 'hi' ? 'अंतर-हब फ्रेट परिवहन जारी' : 'In Inter-Hub Freight Transit to Buyer Mandi Hub'}</span>
                          </span>
                        )}

                        {['delivered', 'completed'].includes(ordStatus) && (
                          <span className="px-2.5 py-1 rounded-lg text-emerald-950 bg-emerald-100 border border-emerald-300 font-extrabold flex items-center gap-1.5">
                            <CheckCircle2 className="w-3.5 h-3.5 text-emerald-700" />
                            <span>{lang === 'hi' ? 'व्यापारी को सुपुर्द • एस्क्रो राशि खाते में जारी' : 'Delivered to Mandi Dealer • Escrow Payout Released'}</span>
                          </span>
                        )}
                      </div>
                    </div>
                  )}

                  {isBuyerCancelled ? (
                    <div className="p-3.5 rounded-2xl bg-amber-50/90 border border-amber-200 text-xs text-amber-950 font-bold flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <AlertCircle className="w-4 h-4 text-amber-700 shrink-0" />
                        <span>
                          {lang === 'hi'
                            ? 'यह ऑर्डर व्यापारी/ग्राहक द्वारा रद्द कर दिया गया है (Cancelled by Buyer)।'
                            : '⚠️ Order Cancelled by Buyer (Refund Processed).'}
                        </span>
                      </div>
                      <span className="px-2.5 py-0.5 rounded-full text-[10px] font-extrabold uppercase bg-amber-100 text-amber-900 border border-amber-300 shrink-0">
                        {lang === 'hi' ? 'ग्राहक द्वारा रद्द' : 'Cancelled by Buyer'}
                      </span>
                    </div>
                  ) : isSystemCancelled ? (
                    <div className="p-3.5 rounded-2xl bg-slate-100 border border-slate-300 text-xs text-slate-800 font-bold flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <Clock className="w-4 h-4 text-slate-600 shrink-0" />
                        <span>
                          {lang === 'hi'
                            ? 'यह ऑर्डर 24 घंटे की समय सीमा में पुष्टि न होने के कारण सिस्टम द्वारा स्वतः रद्द कर दिया गया है।'
                            : '⏱️ Cancelled by System (24h Confirmation Timeout Expiry).'}
                        </span>
                      </div>
                      <span className="px-2.5 py-0.5 rounded-full text-[10px] font-extrabold uppercase bg-slate-200 text-slate-800 border border-slate-300 shrink-0">
                        {lang === 'hi' ? 'सिस्टम समय-सीमा समाप्त' : 'Cancelled by System'}
                      </span>
                    </div>
                  ) : isDeclined && (
                    <div className="p-3.5 rounded-2xl bg-red-50/90 border border-red-200 text-xs text-red-950 font-bold flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <XCircle className="w-4 h-4 text-red-700 shrink-0" />
                        <span>
                          {lang === 'hi'
                            ? 'यह ऑर्डर किसान द्वारा अस्वीकृत कर दिया गया है। स्टॉक पुनः उपलब्ध है।'
                            : 'Order Declined by Farmer (Stock Restored).'}
                        </span>
                      </div>
                      <span className="px-2.5 py-0.5 rounded-full text-[10px] font-extrabold uppercase bg-red-100 text-red-900 border border-red-300 shrink-0">
                        {lang === 'hi' ? 'किसान द्वारा अस्वीकृत' : 'Declined by Farmer'}
                      </span>
                    </div>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Decline Order Modal */}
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
              <h3 className="font-extrabold text-base text-slate-900">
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
                ? 'यदि आप इस फसल बैच को प्रदान करने में असमर्थ हैं, तो रद्दीकरण का कारण चुनें। व्यापारी को 100% रिफंड वापस मिल जाएगा।'
                : 'If you are unable to fulfill this harvest batch, select a reason. The mandi dealer will be issued a 100% immediate refund.'}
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
    </div>
  );
}
