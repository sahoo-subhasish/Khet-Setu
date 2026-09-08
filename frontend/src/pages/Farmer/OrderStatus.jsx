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
  RefreshCw
} from 'lucide-react';
import IndianRupee from '../../components/icons/IndianRupee';
import { farmerTranslations } from '../../utils/farmerTranslations';
import { apiFetch } from '../../utils/apiClient';

// Authentic initial seeded sample orders for immediate demonstration when MongoDB is fresh
const SAMPLE_SELLER_ORDERS = [
  {
    orderId: 'ORD-2026-9042',
    _id: 'ord_sample_1',
    createdAt: new Date(Date.now() - 3 * 60 * 60 * 1000).toISOString(), // 3 hours ago
    orderStatus: 'placed',
    status: 'placed',
    sellerConfirmationDeadline: new Date(Date.now() + 21 * 60 * 60 * 1000).toISOString(), // 21 hours left
    buyer: {
      name: 'Pooja Agro Processing Ltd.',
      fullName: 'Vikramaditya Rao',
      role: 'industrial_buyer',
      phone: '+91 98450 12345',
      companyName: 'Pooja Agro Processing Ltd.'
    },
    buyerRole: 'industrial_buyer',
    totalFarmersSubtotal: 78500,
    paymentStatus: 'escrowed_at_dest_hub',
    items: [
      {
        cropListingId: 'listing_1',
        cropName: 'Sharbati Wheat (Gold Grade)',
        cropNameHi: 'शरबती गेहूं (गोल्ड ग्रेड)',
        variety: 'MP Sharbati Certified',
        quantity: 30,
        unit: 'quintal',
        listedPricePerUnit: 2610,
        pricePerUnit: 2610,
        cropSubtotal: 78300,
        itemStatus: 'placed',
        coverImage: 'https://images.unsplash.com/photo-1574323347407-f5e1ad6d020b?auto=format&fit=crop&w=800&q=80',
        originHub: 'Indore Regional Mandi Hub (Choithram)',
        destinationHub: 'Pune APMC Central Hub',
        qualityGrade: 'Grade A+ (Moisture 10.5%)'
      }
    ],
    logistics: {
      transporterName: 'Kisan Express Freight Lines',
      vehicleNumber: 'MP-09-GF-3412',
      driverPhone: '+91 94250 87123',
      estimatedPickup: 'Today, 04:30 PM',
      estimatedDelivery: 'Tomorrow, 11:00 AM'
    }
  },
  {
    orderId: 'ORD-2026-8819',
    _id: 'ord_sample_2',
    createdAt: new Date(Date.now() - 26 * 60 * 60 * 1000).toISOString(), // Yesterday
    orderStatus: 'order_confirmed',
    status: 'order_confirmed',
    buyer: {
      name: 'Maha-Mandis Wholesalers Pvt Ltd',
      fullName: 'Rameshwar Patidar',
      role: 'industrial_buyer',
      phone: '+91 98220 54321',
      companyName: 'Maha-Mandis Wholesalers Pvt Ltd'
    },
    buyerRole: 'industrial_buyer',
    totalFarmersSubtotal: 98400,
    paymentStatus: 'escrowed_at_dest_hub',
    items: [
      {
        cropListingId: 'listing_2',
        cropName: 'Nashik Red Onion (Export Quality)',
        cropNameHi: 'नासिक लाल प्याज (निर्यात गुणवत्ता)',
        variety: 'Nashik Red Grade-A',
        quantity: 40,
        unit: 'quintal',
        listedPricePerUnit: 2460,
        pricePerUnit: 2460,
        cropSubtotal: 98400,
        itemStatus: 'accepted_by_seller',
        coverImage: 'https://images.unsplash.com/photo-1618512496248-a07fe83aa8cb?auto=format&fit=crop&w=800&q=80',
        originHub: 'Lasalgaon Mandi Hub (Nashik)',
        destinationHub: 'Vashi Wholesale Terminal (Mumbai)',
        qualityGrade: 'Export Grade (Size 55mm+)'
      }
    ],
    logistics: {
      transporterName: 'Sahyadri Agro Logistics',
      vehicleNumber: 'MH-15-EG-8910',
      driverPhone: '+91 91234 56789',
      estimatedPickup: 'Loading In Progress',
      estimatedDelivery: 'Tomorrow, 08:00 AM'
    }
  },
  {
    orderId: 'ORD-2026-8704',
    _id: 'ord_sample_3',
    createdAt: new Date(Date.now() - 48 * 60 * 60 * 1000).toISOString(),
    orderStatus: 'in_transit',
    status: 'in_transit',
    buyer: {
      name: 'Delhi Grain Merchants Syndicate',
      fullName: 'Sunil Aggarwal',
      role: 'industrial_buyer',
      phone: '+91 98110 99887',
      companyName: 'Delhi Grain Merchants Syndicate'
    },
    buyerRole: 'industrial_buyer',
    totalFarmersSubtotal: 120600,
    paymentStatus: 'escrowed_at_dest_hub',
    items: [
      {
        cropListingId: 'listing_3',
        cropName: 'Basmati Rice (Pusa 1121)',
        cropNameHi: 'बासमती धान (पूसा 1121)',
        variety: 'Extra Long Slender Grain',
        quantity: 30,
        unit: 'quintal',
        listedPricePerUnit: 4020,
        pricePerUnit: 4020,
        cropSubtotal: 120600,
        itemStatus: 'in_transit_to_dest_hub',
        coverImage: 'https://images.unsplash.com/photo-1586201375761-83865001e31c?auto=format&fit=crop&w=800&q=80',
        originHub: 'Karnal Regional Grain Hub',
        destinationHub: 'Azadpur Terminal Mandi (Delhi)',
        qualityGrade: 'Mill-Certified Grade A'
      }
    ],
    logistics: {
      transporterName: 'North-Corridor Express Cargo',
      vehicleNumber: 'HR-05-AB-7721',
      driverPhone: '+91 97290 11223',
      estimatedPickup: 'Dispatched from Origin Hub',
      estimatedDelivery: 'Today, 06:00 PM'
    }
  },
  {
    orderId: 'ORD-2026-8320',
    _id: 'ord_sample_4',
    createdAt: new Date(Date.now() - 5 * 24 * 60 * 60 * 1000).toISOString(),
    orderStatus: 'delivered',
    status: 'delivered',
    buyer: {
      name: 'Malwa Oil Mills Co-operative',
      fullName: 'Dinesh Solanki',
      role: 'industrial_buyer',
      phone: '+91 94255 33445',
      companyName: 'Malwa Oil Mills Co-operative'
    },
    buyerRole: 'industrial_buyer',
    totalFarmersSubtotal: 97800,
    paymentStatus: 'released',
    sellerPayoutTxnId: 'TXN-ESCROW-987421-IN',
    items: [
      {
        cropListingId: 'listing_4',
        cropName: 'Soybean (Yellow Seed)',
        cropNameHi: 'सोयाबीन (पीला बीज)',
        variety: 'JS-9560 Certified High Oil',
        quantity: 20,
        unit: 'quintal',
        listedPricePerUnit: 4890,
        pricePerUnit: 4890,
        cropSubtotal: 97800,
        itemStatus: 'delivered_to_buyer',
        coverImage: 'https://images.unsplash.com/photo-1508747703725-719777637510?auto=format&fit=crop&w=800&q=80',
        originHub: 'Ujjain APMC Hub',
        destinationHub: 'Indore Processing Facility',
        qualityGrade: 'High Oil Content (19.8%)'
      }
    ],
    logistics: {
      transporterName: 'Malwa Fast Freight',
      vehicleNumber: 'MP-13-CA-6543',
      driverPhone: '+91 98260 44556',
      estimatedPickup: 'Completed',
      estimatedDelivery: 'Delivered & Accepted'
    }
  }
];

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

  // Orders State (Initialized with cached or realistic sample fallback, then synced with backend API)
  const [orders, setOrders] = useState(() => {
    try {
      const saved = localStorage.getItem('khetsetu_seller_orders_cache');
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed) && parsed.length > 0) return parsed;
      }
    } catch (e) {}
    return SAMPLE_SELLER_ORDERS;
  });

  const [activeTab, setActiveTab] = useState('placed'); // 'all', 'placed', 'accepted', 'transit', 'delivered', 'declined'
  const [searchQuery, setSearchQuery] = useState('');
  const [isProcessing, setIsProcessing] = useState(false);
  const [lastRefreshed, setLastRefreshed] = useState(Date.now());

  // Modal States
  const [declineModalOrder, setDeclineModalOrder] = useState(null);
  const [declineReason, setDeclineReason] = useState('Crop harvest delay');
  const [trackingModalOrder, setTrackingModalOrder] = useState(null);
  const [challanModalOrder, setChallanModalOrder] = useState(null);

  // Sync real-time seller orders from backend API
  const loadSellerOrders = async () => {
    try {
      const res = await apiFetch('/api/orders/seller');
      if (res.ok) {
        const data = await res.json();
        if (data.orders && Array.isArray(data.orders) && data.orders.length > 0) {
          const apiOrders = data.orders.map((item) => {
            const status = item.orderStatus || item.status || 'placed';
            return {
              ...item,
              status,
              orderStatus: status,
              cancelledBy: item.cancelledBy || (item.cancellationReason?.toLowerCase().includes('buyer') ? 'buyer' : 'seller')
            };
          });
          setOrders(apiOrders);
          try {
            localStorage.setItem('khetsetu_seller_orders_cache', JSON.stringify(apiOrders));
          } catch (e) {}
        }
      }
    } catch (err) {
      console.warn('Backend seller orders fetch notice (using cache/sample fallback):', err.message);
    }
  };

  useEffect(() => {
    loadSellerOrders();
    const interval = setInterval(loadSellerOrders, 10000);
    return () => clearInterval(interval);
  }, [lastRefreshed]);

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
      }
    } catch (err) {
      console.warn('Accept order API offline/demo mode:', err.message);
      isSuccess = true; // Graceful simulation in demo session
    }

    if (isSuccess) {
      setOrders((prev) => {
        const updated = prev.map((order) => {
          if (order.orderId === orderId || order._id === orderId) {
            const updatedItems = (order.items || []).map((i) => ({
              ...i,
              itemStatus: 'accepted_by_seller'
            }));
            return {
              ...order,
              status: 'order_confirmed',
              orderStatus: 'order_confirmed',
              items: updatedItems,
              statusLabel: 'Order Confirmed (Harvest Loading Scheduled)',
              statusLabelHi: 'ऑर्डर स्वीकृत (फसल लोडिंग जारी)'
            };
          }
          return order;
        });
        try {
          localStorage.setItem('khetsetu_seller_orders_cache', JSON.stringify(updated));
        } catch (e) {}
        return updated;
      });

      // Auto-switch to Confirmed tab so farmer sees the confirmed order card immediately
      setActiveTab('accepted');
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
      }
    } catch (err) {
      console.warn('Decline order API offline/demo mode:', err.message);
      isSuccess = true;
    }

    if (isSuccess) {
      setOrders((prev) => {
        const updated = prev.map((order) => {
          if (order.orderId === orderId || order._id === orderId) {
            const updatedItems = (order.items || []).map((i) => ({
              ...i,
              itemStatus: 'declined_by_seller',
              declineReason
            }));
            return {
              ...order,
              status: 'cancelled',
              orderStatus: 'cancelled',
              items: updatedItems,
              cancelledBy: 'seller',
              cancellationReason: declineReason,
              statusLabel: 'Order Declined by Farmer (Stock Restored)',
              statusLabelHi: 'किसान द्वारा अस्वीकृत (स्टॉक पुनर्स्थापित)'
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
    }

    setIsProcessing(false);
    setDeclineModalOrder(null);
  };


  // Status helper
  const getOrdStatus = (o) => o.status || o.orderStatus || 'placed';

  // Helper to check if an order is pending review for this farmer
  const isOrderPendingReview = (order) => {
    const st = getOrdStatus(order);
    if (st === 'cancelled' || st === 'delivered' || st === 'completed') return false;
    if (st === 'placed' || st === 'pending_seller_confirmations') return true;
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
      if (activeTab === 'accepted' && (isPending || !['seller_accepted', 'order_confirmed', 'origin_hub_received', 'quality_approved'].includes(st))) return false;
      if (activeTab === 'transit' && !['in_transit', 'inter_hub_transit'].includes(st)) return false;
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
  const confirmedOrders = orders.filter((o) => !isOrderPendingReview(o) && ['seller_accepted', 'order_confirmed', 'origin_hub_received', 'quality_approved'].includes(getOrdStatus(o)));
  const transitOrders = orders.filter((o) => ['in_transit', 'inter_hub_transit'].includes(getOrdStatus(o)));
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
            const itemsList = (order.items && order.items.length > 0) ? order.items : [order.item];

            const isPending = isOrderPendingReview(order);
            const isAccepted = ['seller_accepted', 'order_confirmed', 'origin_hub_received', 'quality_approved'].includes(ordStatus) && !isPending;
            const isTransit = ['in_transit', 'inter_hub_transit'].includes(ordStatus);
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
                        {(order.totalFarmersSubtotal || 0).toLocaleString('en-IN')}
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
                          : isAccepted
                            ? 'bg-emerald-100 text-emerald-900 border-emerald-300'
                            : isTransit
                              ? 'bg-blue-100 text-blue-900 border-blue-300'
                              : isDelivered
                                ? 'bg-emerald-600 text-white border-emerald-700 shadow-2xs'
                                : 'bg-red-100 text-red-900 border-red-300'
                      }`}
                    >
                      <span className={`w-1.5 h-1.5 rounded-full ${
                        isPending ? 'bg-amber-600' : isAccepted ? 'bg-emerald-600' : isTransit ? 'bg-blue-600' : isDelivered ? 'bg-white' : 'bg-red-600'
                      }`} />
                      <span>
                        {isPending
                          ? (lang === 'hi' ? 'स्वीकृति प्रतीक्षित' : 'Action Required')
                          : isAccepted
                            ? (lang === 'hi' ? 'पुष्ट एवं लोडिंग जारी' : 'Confirmed & Packing')
                            : isTransit
                              ? (lang === 'hi' ? 'अंतर-हब परिवहन' : 'In Transit')
                              : isDelivered
                                ? (lang === 'hi' ? 'सुपुर्द व एस्क्रो संपन्न' : 'Delivered & Paid')
                                : (lang === 'hi' ? 'रद्द / अस्वीकृत' : 'Cancelled')}
                      </span>
                    </span>
                  </div>
                </div>

                {/* Card Body */}
                <div className="p-4 sm:p-6 space-y-4">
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
                      const originHub = item?.originHub || 'Central Mandi Hub';
                      const destinationHub = item?.destinationHub || 'Regional Wholesale Hub';

                      return (
                        <div
                          key={itemIdx}
                          className="p-4 rounded-2xl bg-slate-50/80 border border-slate-200/90 flex flex-col md:flex-row items-start md:items-center justify-between gap-4"
                        >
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
                              </div>

                              <p className="text-xs text-slate-600 font-semibold">
                                <strong className="text-slate-900">{qty} {unit === 'kg' ? 'kg' : 'Quintals'}</strong> @ ₹{price.toLocaleString('en-IN')}/{unit === 'kg' ? 'kg' : 'Qtl'}
                              </p>

                              <div className="flex items-center gap-3 text-[11px] text-slate-500 pt-0.5 flex-wrap">
                                <span className="flex items-center gap-1">
                                  <Warehouse className="w-3.5 h-3.5 text-emerald-600" />
                                  <span>{lang === 'hi' ? 'पिकअप हब:' : 'Pickup Hub:'} <strong>{originHub}</strong></span>
                                </span>
                                <span className="text-slate-300">|</span>
                                <span className="flex items-center gap-1">
                                  <MapPin className="w-3.5 h-3.5 text-blue-600" />
                                  <span>{lang === 'hi' ? 'गंतव्य हब:' : 'Dest Hub:'} <strong>{destinationHub}</strong></span>
                                </span>
                              </div>
                            </div>
                          </div>

                          <div className="shrink-0 text-right space-y-1 border-t md:border-t-0 pt-2 md:pt-0 w-full md:w-auto flex md:flex-col items-center justify-between md:items-end">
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

                      <div className="flex items-center gap-2.5 w-full sm:w-auto shrink-0">
                        <button
                          type="button"
                          disabled={isProcessing}
                          onClick={() => setDeclineModalOrder(order)}
                          className="flex-1 sm:flex-none py-2.5 px-4 rounded-xl border border-red-200 text-red-700 hover:bg-red-50 font-bold text-xs transition-colors cursor-pointer"
                        >
                          {lang === 'hi' ? 'अस्वीकृत करें' : 'Decline'}
                        </button>
                        <button
                          type="button"
                          disabled={isProcessing}
                          onClick={() => handleAcceptOrder(order.orderId || order._id)}
                          className="flex-1 sm:flex-none py-2.5 px-5 rounded-xl bg-emerald-700 hover:bg-emerald-800 active:scale-[0.98] text-white font-extrabold text-xs shadow-md shadow-emerald-700/20 transition-all flex items-center justify-center gap-1.5 cursor-pointer"
                        >
                          <Check className="w-4 h-4" />
                          <span>{lang === 'hi' ? 'ऑर्डर स्वीकार करें' : 'Accept Order'}</span>
                        </button>
                      </div>
                    </div>
                  )}

                  {/* ACTION BAR: CONFIRMED & ACTIVE ORDERS (Track, Dispatch Challan, Update Status) */}
                  {!isPending && !isCancelled && (
                    <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200/90 flex flex-wrap items-center justify-between gap-3 text-xs">
                      {/* Logistics Overview Snippet */}
                      <div className="flex items-center gap-3">
                        <div className="w-8 h-8 rounded-xl bg-emerald-100 text-emerald-800 flex items-center justify-center shrink-0">
                          <Truck className="w-4 h-4" />
                        </div>
                        <div>
                          <span className="font-bold text-slate-800 block">
                            {order.logistics?.transporterName || 'KhetSetu Certified Transit Freight'}
                          </span>
                          <span className="text-[11px] text-slate-500 font-medium">
                            {order.logistics?.vehicleNumber ? `Vehicle: ${order.logistics.vehicleNumber}` : 'Hub Transit Pass Allocated'}
                          </span>
                        </div>
                      </div>

                      {/* Interactive Utility Buttons */}
                      <div className="flex items-center gap-2 flex-wrap w-full sm:w-auto">
                        {/* Dispatch Pass (Challan) Button */}
                        <button
                          onClick={() => setChallanModalOrder(order)}
                          className="py-2 px-3 rounded-xl border border-slate-300 hover:border-slate-400 bg-white text-slate-700 font-bold text-xs flex items-center gap-1.5 transition-all shadow-2xs hover:bg-slate-50 cursor-pointer"
                          title="Generate Mandi Dispatch Challan"
                        >
                          <FileText className="w-3.5 h-3.5 text-slate-600" />
                          <span>{lang === 'hi' ? 'मंडी प्रेषण चालान' : 'Dispatch Pass'}</span>
                        </button>

                        {/* Track Consignment Modal Button */}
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
              {[
                {
                  stage: 'placed',
                  title: lang === 'hi' ? 'ऑर्डर पंजीकृत व एस्क्रो लॉक' : 'Order Registered & Escrow Locked',
                  desc: lang === 'hi' ? 'व्यापारी ने गंतव्य मंडी एस्क्रो खाते में राशि जमा की।' : 'Buyer deposited full payment into destination mandi escrow account.',
                  completed: true
                },
                {
                  stage: 'seller_accepted',
                  title: lang === 'hi' ? 'किसान द्वारा पुष्ट व फसल लोडिंग' : 'Farmer Confirmed & Harvest Packing',
                  desc: lang === 'hi' ? 'खेत से फसल लोडिंग आरंभ व क्षेत्रीय मंडी हब प्रेषण।' : 'Stock reserved; packed for regional origin mandi hub dispatch.',
                  completed: ['order_confirmed', 'seller_accepted', 'origin_hub_received', 'quality_approved', 'in_transit', 'delivered'].includes(getOrdStatus(trackingModalOrder))
                },
                {
                  stage: 'origin_hub_received',
                  title: lang === 'hi' ? 'क्षेत्रीय मंडी हब पर प्राप्त व तौल' : 'Origin Mandi Hub Weighment',
                  desc: lang === 'hi' ? 'डिजिटल धर्मकांटा तौल व प्रारंभिक गुणवत्ता सत्यापन संपन्न।' : 'Verified digital weighment & hub lot intake recording.',
                  completed: ['origin_hub_received', 'quality_approved', 'in_transit', 'delivered'].includes(getOrdStatus(trackingModalOrder))
                },
                {
                  stage: 'quality_approved',
                  title: lang === 'hi' ? 'गुणवत्ता जांच एवं नमी प्रमाणीकरण' : 'Quality Assay & Moisture Certification',
                  desc: lang === 'hi' ? 'प्रयोगशाला जांच में ग्रेड A व नमी मानक स्वीकृत।' : 'Lab inspection approved: Grade A standards and moisture < 12%.',
                  completed: ['quality_approved', 'in_transit', 'delivered'].includes(getOrdStatus(trackingModalOrder))
                },
                {
                  stage: 'in_transit',
                  title: lang === 'hi' ? 'अंतर-हब फ्रेट परिवहन जारी' : 'Inter-Hub Freight Transit',
                  desc: lang === 'hi' ? 'प्रमाणित फ्रेट वाहन द्वारा गंतव्य मंडी हब की ओर अग्रसर।' : 'En route between regional mandi distribution hubs.',
                  completed: ['in_transit', 'delivered'].includes(getOrdStatus(trackingModalOrder))
                },
                {
                  stage: 'delivered',
                  title: lang === 'hi' ? 'व्यापारी को सुपुर्द व एस्क्रो राशि जारी' : 'Delivered to Dealer & Escrow Disbursed',
                  desc: lang === 'hi' ? 'ओपन बॉक्स जांच उपरांत 100% राशि सीधे किसान बैंक खाते में जमा।' : 'Verified delivery; 100% funds released directly to farmer account.',
                  completed: getOrdStatus(trackingModalOrder) === 'delivered'
                }
              ].map((step, idx) => (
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
                    <h4 className={`text-xs font-black ${step.completed ? 'text-slate-900' : 'text-slate-400'}`}>
                      {step.title}
                    </h4>
                    <p className="text-[11px] text-slate-500 leading-relaxed mt-0.5 font-medium">
                      {step.desc}
                    </p>
                  </div>
                </div>
              ))}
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
                  <span className="font-bold text-slate-900 block">{challanModalOrder.items[0]?.originHub || 'Central Mandi Hub'}</span>
                  <span className="text-slate-500 text-[10px]">KYC Verified Farm Producer</span>
                </div>
                <div className="p-2.5 rounded-xl bg-white border border-slate-200">
                  <span className="text-[9px] font-extrabold uppercase tracking-wider text-slate-400 block mb-1">
                    Destination (Buyer)
                  </span>
                  <span className="font-bold text-slate-900 block truncate">{challanModalOrder.buyer?.name || 'Mandi Dealer'}</span>
                  <span className="text-slate-500 text-[10px]">{challanModalOrder.items[0]?.destinationHub || 'Regional Mandi Hub'}</span>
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

    </div>
  );
}
