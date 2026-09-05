import React, { useState, useMemo } from 'react';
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
  Download,
  Search,
  RotateCcw,
  Tag,
  Building,
  User,
  ArrowRight
} from 'lucide-react';
import IndianRupee from '../../components/icons/IndianRupee';
import { dealerTranslations } from '../../utils/dealerTranslations';

// ============================================================================
// DEFAULT SEED ORDERS FOR REALISTIC PROMPT DISPLAY
// ============================================================================
const DEFAULT_DEALER_ORDERS = [
  {
    orderId: 'ORD-KS-892144',
    createdAt: '2026-09-04T14:30:00.000Z',
    status: 'in_transit',
    statusLabel: 'In Inter-Hub Transit',
    statusLabelHi: 'रास्ते में (अंतर-हब परिवहन)',
    deliveryEstimate: 'Estimated delivery by Tomorrow, 04:00 PM',
    deliveryEstimateHi: 'अनुमानित डिलीवरी: कल शाम 4:00 बजे तक',
    seller: {
      name: 'Rameshwar Patidar (Kisan Samriddhi)',
      role: 'farmer',
      originHub: 'Karnal Central Agro Hub',
      originHubCode: 'HUB-KNL-01',
      location: { district: 'Karnal', state: 'Haryana' }
    },
    buyer: {
      name: 'AgroTrade Express Pvt. Ltd.',
      deliveryAddress: 'Plot #42, Industrial Area Phase-2, Okhla, New Delhi - 110020'
    },
    item: {
      cropId: 'basmati-rice',
      cropName: 'Basmati Rice 1121',
      cropNameHi: 'बासमती चावल 1121',
      variety: 'Extra Long Aromatic Grain',
      image: 'https://images.unsplash.com/photo-1586201375761-83865001e31c?auto=format&fit=crop&w=800&q=80',
      category: 'grains',
      quantity: 50,
      unit: 'quintal',
      pricePerUnit: 4850,
      qualityGrade: 'A+ Export Grade'
    },
    costs: {
      cropSubtotal: 242500,
      hubHandlingFee: 1750,
      logisticsFee: 4750,
      tax: 6062,
      totalAmount: 255062
    },
    driver: {
      name: 'Gurmeet Singh',
      phone: '+91 98120 44552',
      vehicleNumber: 'HR-05-AB-4819',
      vehicleType: 'Refrigerated 10-Ton Carrier'
    },
    trackingTimeline: [
      { step: 'placed', title: 'Order Placed', desc: 'Order registered on KhetSetu network', timestamp: '04 Sep, 02:30 PM', completed: true },
      { step: 'seller_accepted', title: 'Farmer Confirmed', desc: 'Harvest ready and loaded', timestamp: '04 Sep, 04:15 PM', completed: true },
      { step: 'origin_hub_received', title: 'Origin Hub Received', desc: 'Received at Karnal Central Agro Hub', timestamp: '04 Sep, 07:00 PM', completed: true },
      { step: 'quality_approved', title: 'Quality Grade Approved', desc: 'Lab test passed (11.8% moisture, Grade A+)', timestamp: '05 Sep, 06:30 AM', completed: true },
      { step: 'in_transit', title: 'Inter-Hub Transit', desc: 'Dispatched via carrier HR-05-AB-4819', timestamp: '05 Sep, 08:45 AM', completed: true, current: true },
      { step: 'delivered', title: 'Delivered & Verified', desc: 'Estimated arrival at Okhla Warehouse', timestamp: '05 Sep, 04:00 PM', completed: false }
    ]
  },
  {
    orderId: 'ORD-KS-881920',
    createdAt: '2026-09-02T10:15:00.000Z',
    status: 'delivered',
    statusLabel: 'Delivered & Escrow Settled',
    statusLabelHi: 'डिलीवर व संपन्न',
    deliveryEstimate: 'Delivered on 03 Sep 2026',
    deliveryEstimateHi: '03 सितंबर 2026 को सफलतापूर्वक डिलीवर',
    seller: {
      name: 'Sehore Kisan Producer Co. (FPO)',
      role: 'fpo',
      originHub: 'Sehore Regional Mandi Hub',
      originHubCode: 'HUB-SEH-03',
      location: { district: 'Sehore', state: 'Madhya Pradesh' }
    },
    buyer: {
      name: 'AgroTrade Express Pvt. Ltd.',
      deliveryAddress: 'Plot #42, Industrial Area Phase-2, Okhla, New Delhi - 110020'
    },
    item: {
      cropId: 'sharbati-wheat',
      cropName: 'Sharbati Gold Wheat',
      cropNameHi: 'शरबती गोल्ड गेहूं',
      variety: 'C-306 Desi Premium',
      image: 'https://images.unsplash.com/photo-1574323347407-f5e1ad6d020b?auto=format&fit=crop&w=800&q=80',
      category: 'grains',
      quantity: 100,
      unit: 'quintal',
      pricePerUnit: 2980,
      qualityGrade: 'A Grade Heavy Grain'
    },
    costs: {
      cropSubtotal: 298000,
      hubHandlingFee: 3500,
      logisticsFee: 9500,
      tax: 7450,
      totalAmount: 318450
    },
    driver: {
      name: 'Rakesh Yadav',
      phone: '+91 94250 88712',
      vehicleNumber: 'MP-04-HE-9104',
      vehicleType: 'Heavy Mandi Truck'
    },
    trackingTimeline: [
      { step: 'placed', title: 'Order Placed', desc: 'Order registered', timestamp: '02 Sep, 10:15 AM', completed: true },
      { step: 'seller_accepted', title: 'FPO Confirmed', desc: 'Confirmed from bulk warehouse', timestamp: '02 Sep, 11:30 AM', completed: true },
      { step: 'origin_hub_received', title: 'Origin Hub Received', desc: 'Arrived at Sehore Hub', timestamp: '02 Sep, 02:00 PM', completed: true },
      { step: 'quality_approved', title: 'Quality Grade Approved', desc: 'Moisture 10.5%, Purity 99.2%', timestamp: '02 Sep, 04:30 PM', completed: true },
      { step: 'in_transit', title: 'Inter-Hub Transit', desc: 'Direct transit to destination hub', timestamp: '03 Sep, 05:00 AM', completed: true },
      { step: 'delivered', title: 'Delivered & Verified', desc: 'Unloaded and receipt acknowledged', timestamp: '03 Sep, 06:15 PM', completed: true, current: true }
    ]
  }
];

export default function DealerOrders() {
  const context = useOutletContext() || {};
  const lang = context.lang || 'en';
  const t = context.t || dealerTranslations[lang] || dealerTranslations.en;
  const navigate = useNavigate();

  // Orders State
  const [orders] = useState(() => {
    try {
      const saved = localStorage.getItem('khetsetu_dealer_orders');
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed) && parsed.length > 0) {
          const map = new Map();
          [...parsed, ...DEFAULT_DEALER_ORDERS].forEach((item) => {
            if (!map.has(item.orderId)) map.set(item.orderId, item);
          });
          return Array.from(map.values());
        }
      }
    } catch (e) {
      console.warn('Failed to load dealer orders:', e);
    }
    return DEFAULT_DEALER_ORDERS;
  });

  const [activeTab, setActiveTab] = useState('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedTrackingOrder, setSelectedTrackingOrder] = useState(null);
  const [invoiceModalOrder, setInvoiceModalOrder] = useState(null);

  // Filtered Orders calculation (Status tab + Search Query)
  const filteredOrders = useMemo(() => {
    return orders.filter((order) => {
      // 1. Tab Status Filter
      if (activeTab === 'placed' && order.status !== 'placed') return false;
      if (activeTab === 'testing' && !['seller_accepted', 'origin_hub_received', 'quality_approved'].includes(order.status)) return false;
      if (activeTab === 'transit' && order.status !== 'in_transit') return false;
      if (activeTab === 'delivered' && order.status !== 'delivered') return false;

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
    { id: 'transit', label: lang === 'hi' ? 'रास्ते में (In-Transit)' : 'In Transit', count: orders.filter((o) => o.status === 'in_transit').length },
    { id: 'placed', label: lang === 'hi' ? 'पुष्टि प्रतीक्षित' : 'Pending Confirmation', count: orders.filter((o) => o.status === 'placed').length },
    { id: 'testing', label: lang === 'hi' ? 'हब परीक्षण' : 'Hub Quality Testing', count: orders.filter((o) => ['seller_accepted', 'origin_hub_received', 'quality_approved'].includes(o.status)).length },
    { id: 'delivered', label: lang === 'hi' ? 'डिलीवर व संपन्न' : 'Delivered & Settled', count: orders.filter((o) => o.status === 'delivered').length }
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
            const isDelivered = order.status === 'delivered';
            const isInTransit = order.status === 'in_transit';
            const isPending = order.status === 'placed';

            const formattedDate = new Date(order.createdAt).toLocaleDateString('en-IN', {
              day: 'numeric',
              month: 'short',
              year: 'numeric'
            });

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
                      <span className="font-black text-slate-900 text-xs sm:text-[13px]">
                        ₹{(order.costs?.totalAmount || 0).toLocaleString('en-IN')}
                      </span>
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

                  {/* Right Order Number & Invoice Link */}
                  <div className="flex items-center gap-3 self-end sm:self-auto">
                    <div className="text-right">
                      <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block">
                        {lang === 'hi' ? 'ऑर्डर क्र.' : 'Order #'}
                      </span>
                      <span className="font-mono font-bold text-slate-800 text-xs">{order.orderId}</span>
                    </div>

                    <div className="border-l border-slate-200 pl-3 hidden sm:block">
                      <button
                        onClick={() => setInvoiceModalOrder(order)}
                        className="text-xs font-bold text-emerald-700 hover:text-emerald-800 hover:underline cursor-pointer flex items-center gap-1"
                      >
                        <FileText className="w-3.5 h-3.5" />
                        <span>{lang === 'hi' ? 'रसीद' : 'Invoice'}</span>
                      </button>
                    </div>
                  </div>
                </div>

                {/* ------------------------------------------------------------- */}
                {/* 2. ORDER CARD BODY (STATUS, IMAGE, DETAILS, BUTTONS)          */}
                {/* ------------------------------------------------------------- */}
                <div className="p-4 sm:p-6 space-y-4">
                  {/* Status Banner */}
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      {isDelivered ? (
                        <div className="w-2.5 h-2.5 rounded-full bg-emerald-600" />
                      ) : isInTransit ? (
                        <div className="w-2.5 h-2.5 rounded-full bg-blue-600 animate-pulse" />
                      ) : (
                        <div className="w-2.5 h-2.5 rounded-full bg-amber-500" />
                      )}
                      <h3 className="font-black text-sm sm:text-base text-slate-900">
                        {isDelivered
                          ? lang === 'hi'
                            ? order.deliveryEstimateHi || 'सफलतापूर्वक डिलीवर हुआ'
                            : order.deliveryEstimate || 'Delivered & Verified'
                          : isInTransit
                            ? lang === 'hi'
                              ? order.deliveryEstimateHi || 'रास्ते में - आगामी 24 घंटे में डिलीवरी'
                              : order.deliveryEstimate || 'In-Transit — Arriving within 24-48 hrs'
                            : lang === 'hi'
                              ? 'ऑर्डर दर्ज हुआ - किसान से पुष्टि की प्रतीक्षा है'
                              : 'Order Placed — Pending Farmer Confirmation'}
                      </h3>
                    </div>

                    <span
                      className={`px-2.5 py-0.5 rounded-full text-[10px] font-extrabold uppercase tracking-wide border ${
                        isDelivered
                          ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                          : isInTransit
                            ? 'bg-blue-50 text-blue-800 border-blue-200'
                            : 'bg-amber-50 text-amber-800 border-amber-200'
                      }`}
                    >
                      {lang === 'hi' ? order.statusLabelHi || order.statusLabel : order.statusLabel}
                    </span>
                  </div>

                  {/* Main Product & Actions Grid */}
                  <div className="flex flex-col lg:flex-row items-start lg:items-center justify-between gap-5">
                    {/* Left: Product Thumbnail & Intelligence */}
                    <div className="flex items-start gap-4 flex-1 min-w-0">
                      <img
                        src={order.item?.image || 'https://images.unsplash.com/photo-1592924357228-91a4daadcfea?auto=format&fit=crop&w=800&q=80'}
                        alt={order.item?.cropName}
                        onError={(e) => {
                          e.currentTarget.src = 'https://images.unsplash.com/photo-1592924357228-91a4daadcfea?auto=format&fit=crop&w=800&q=80';
                        }}
                        className="w-20 h-20 sm:w-24 sm:h-24 rounded-xl object-cover border border-slate-200 shrink-0 shadow-2xs"
                      />

                      <div className="space-y-1.5 min-w-0 flex-1">
                        <h4 className="font-extrabold text-sm sm:text-base text-slate-900 leading-snug truncate">
                          {lang === 'hi' ? order.item?.cropNameHi || order.item?.cropName : order.item?.cropName}
                        </h4>

                        {order.item?.variety && (
                          <p className="text-xs text-slate-500 font-medium flex items-center gap-1 truncate">
                            <Tag className="w-3 h-3 text-slate-400 shrink-0" />
                            <span className="truncate">{order.item?.variety}</span>
                          </p>
                        )}

                        <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-600 font-medium pt-0.5">
                          <span className="font-bold text-slate-900">
                            {order.item?.quantity} {order.item?.unit || 'Quintals'}
                          </span>
                          <span>•</span>
                          <span className="text-emerald-800 font-bold">
                            ₹{order.item?.pricePerUnit?.toLocaleString('en-IN')}/{order.item?.unit || 'Qtl'}
                          </span>
                          {order.item?.qualityGrade && (
                            <>
                              <span>•</span>
                              <span className="px-2 py-0.2 rounded-md bg-emerald-50 text-emerald-900 text-[11px] font-bold border border-emerald-200/60">
                                {order.item?.qualityGrade}
                              </span>
                            </>
                          )}
                        </div>

                        {/* Producer & Origin Mandi Hub */}
                        <div className="pt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-500">
                          <span className="flex items-center gap-1 truncate max-w-[220px]">
                            <User className="w-3 h-3 text-slate-400 shrink-0" />
                            <span className="truncate">
                              {lang === 'hi' ? 'विक्रेता:' : 'Sold by:'} <strong>{order.seller?.name}</strong>
                            </span>
                          </span>

                          <span className="flex items-center gap-1 truncate max-w-[240px]">
                            <Warehouse className="w-3 h-3 text-emerald-600 shrink-0" />
                            <span className="truncate text-emerald-900 font-medium">
                              {order.seller?.originHub}
                            </span>
                          </span>
                        </div>
                      </div>
                    </div>

                    {/* Right: Amazon / Flipkart Style Button Stack */}
                    <div className="w-full lg:w-48 flex flex-row lg:flex-col gap-2 shrink-0 border-t lg:border-t-0 pt-3 lg:pt-0 border-slate-100">
                      <button
                        type="button"
                        onClick={() => setSelectedTrackingOrder(order)}
                        className="flex-1 lg:w-full py-2.5 px-3.5 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white font-bold text-xs shadow-2xs transition-all flex items-center justify-center gap-1.5 cursor-pointer"
                      >
                        <Truck className="w-3.5 h-3.5" />
                        <span>{lang === 'hi' ? 'डिस्पैच ट्रैक करें' : 'Track Dispatch'}</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => setInvoiceModalOrder(order)}
                        className="flex-1 lg:w-full py-2 px-3.5 rounded-xl bg-white hover:bg-slate-50 text-slate-700 hover:text-slate-900 border border-slate-200 font-bold text-xs transition-all shadow-2xs flex items-center justify-center gap-1.5 cursor-pointer"
                      >
                        <FileText className="w-3.5 h-3.5 text-slate-500" />
                        <span>{lang === 'hi' ? 'मंडी रसीद' : 'Mandi Invoice'}</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => navigate('/dealer/products')}
                        className="hidden lg:flex w-full py-1.5 px-3.5 rounded-xl text-slate-500 hover:text-emerald-800 hover:bg-emerald-50 text-xs font-semibold transition-all items-center justify-center gap-1 cursor-pointer"
                      >
                        <span>{lang === 'hi' ? 'फिर से खरीदें' : 'Buy Produce Again'}</span>
                        <ChevronRight className="w-3 h-3" />
                      </button>
                    </div>
                  </div>

                  {/* ----------------------------------------------------------- */}
                  {/* 3. COMPACT 4-STEP DISPATCH PROGRESS BAR                     */}
                  {/* ----------------------------------------------------------- */}
                  <div className="pt-3 border-t border-slate-100">
                    <div className="grid grid-cols-4 gap-2 text-center text-[10px] sm:text-[11px] font-bold">
                      <div className={order.trackingTimeline?.[0]?.completed ? 'text-emerald-800 font-extrabold' : 'text-slate-400'}>
                        {lang === 'hi' ? '1. ऑर्डर दर्ज' : '1. Placed'}
                      </div>
                      <div className={order.trackingTimeline?.[1]?.completed ? 'text-emerald-800 font-extrabold' : 'text-slate-400'}>
                        {lang === 'hi' ? '2. हब पुष्टि' : '2. Confirmed'}
                      </div>
                      <div className={order.trackingTimeline?.[4]?.completed || isInTransit ? 'text-emerald-800 font-extrabold' : 'text-slate-400'}>
                        {lang === 'hi' ? '3. रास्ते में' : '3. In-Transit'}
                      </div>
                      <div className={isDelivered ? 'text-emerald-800 font-extrabold' : 'text-slate-400'}>
                        {lang === 'hi' ? '4. डिलीवर' : '4. Delivered'}
                      </div>
                    </div>

                    {/* Stepper Line */}
                    <div className="w-full bg-slate-100 h-1.5 rounded-full overflow-hidden flex mt-1.5">
                      <div
                        className={`h-full transition-all duration-500 ${
                          isDelivered
                            ? 'w-full bg-emerald-600'
                            : isInTransit
                              ? 'w-3/4 bg-blue-600'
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
                <span className="font-bold text-slate-800">{invoiceModalOrder.seller?.name}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">Origin Hub:</span>
                <span className="font-bold text-slate-800">{invoiceModalOrder.seller?.originHub}</span>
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
    </div>
  );
}
