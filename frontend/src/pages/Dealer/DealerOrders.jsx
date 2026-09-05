import React, { useState, useEffect } from 'react';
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
  Sparkles,
  MapPin,
  X,
  Download,
  AlertCircle,
  ExternalLink,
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
      cropId: 'crop-101',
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
      cropId: 'crop-102',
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
      vehicleType: 'Heavy Truck'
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
  const [orders, setOrders] = useState(() => {
    try {
      const saved = localStorage.getItem('khetsetu_dealer_orders');
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed) && parsed.length > 0) {
          // Merge with default seed orders avoiding duplicate orderIds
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
  const [selectedTrackingOrder, setSelectedTrackingOrder] = useState(null);
  const [invoiceModalOrder, setInvoiceModalOrder] = useState(null);

  // Tab Filtering
  const filteredOrders = orders.filter((order) => {
    if (activeTab === 'all') return true;
    if (activeTab === 'placed' && order.status === 'placed') return true;
    if (activeTab === 'testing' && (order.status === 'seller_accepted' || order.status === 'origin_hub_received' || order.status === 'quality_approved')) return true;
    if (activeTab === 'transit' && order.status === 'in_transit') return true;
    if (activeTab === 'delivered' && order.status === 'delivered') return true;
    return false;
  });

  // Calculate Metrics
  const totalVolumeSpent = orders.reduce((sum, o) => sum + (o.costs?.totalAmount || 0), 0);
  const totalQuintals = orders.reduce((sum, o) => sum + (o.item?.quantity || 0), 0);
  const activeCount = orders.filter(o => o.status !== 'delivered').length;
  const deliveredCount = orders.filter(o => o.status === 'delivered').length;

  return (
    <div className="space-y-6 pb-12">
      {/* Top Banner & Procurement Stats */}
      <div className="rounded-3xl bg-gradient-to-r from-emerald-900 via-emerald-800 to-teal-900 p-6 sm:p-8 text-white shadow-lg relative overflow-hidden">
        <div className="relative z-10 flex flex-col md:flex-row md:items-center justify-between gap-6">
          <div className="space-y-2">
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-emerald-700/60 border border-emerald-400/30 text-emerald-200 text-xs font-bold tracking-wide">
              <ShieldCheck className="w-3.5 h-3.5 text-emerald-300" />
              <span>{t.productsPage.stats.escrowSecured}</span>
            </div>
            <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight">
              {t.ordersPage.title}
            </h1>
            <p className="text-emerald-100/90 text-xs sm:text-sm leading-relaxed max-w-xl">
              {t.ordersPage.subtitle}
            </p>
          </div>

          {/* Stats Badges */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 shrink-0">
            <div className="bg-white/10 backdrop-blur-md border border-white/15 rounded-2xl p-3 text-center">
              <p className="text-[11px] font-medium text-emerald-200">{t.ordersPage.stats.totalOrders}</p>
              <p className="text-xl sm:text-2xl font-black text-white mt-0.5">{orders.length}</p>
            </div>
            <div className="bg-white/10 backdrop-blur-md border border-white/15 rounded-2xl p-3 text-center">
              <p className="text-[11px] font-medium text-emerald-200">{t.ordersPage.stats.activeDispatches}</p>
              <p className="text-xl sm:text-2xl font-black text-amber-300 mt-0.5">{activeCount}</p>
            </div>
            <div className="bg-white/10 backdrop-blur-md border border-white/15 rounded-2xl p-3 text-center">
              <p className="text-[11px] font-medium text-emerald-200">{t.ordersPage.stats.completedOrders}</p>
              <p className="text-xl sm:text-2xl font-black text-emerald-300 mt-0.5">{deliveredCount}</p>
            </div>
            <div className="bg-white/10 backdrop-blur-md border border-white/15 rounded-2xl p-3 text-center">
              <p className="text-[11px] font-medium text-emerald-200">{t.ordersPage.stats.totalSpent}</p>
              <p className="text-lg sm:text-xl font-black text-white mt-0.5">₹{(totalVolumeSpent / 100000).toFixed(2)}L</p>
            </div>
          </div>
        </div>
      </div>

      {/* FILTER TABS */}
      <div className="bg-white rounded-2xl p-2 border border-slate-200/80 shadow-xs flex items-center gap-1.5 overflow-x-auto custom-scrollbar">
        {[
          { id: 'all', label: t.ordersPage.tabs.all, count: orders.length },
          { id: 'placed', label: t.ordersPage.tabs.placed, count: orders.filter(o => o.status === 'placed').length },
          { id: 'testing', label: t.ordersPage.tabs.testing, count: orders.filter(o => ['seller_accepted', 'origin_hub_received', 'quality_approved'].includes(o.status)).length },
          { id: 'transit', label: t.ordersPage.tabs.transit, count: orders.filter(o => o.status === 'in_transit').length },
          { id: 'delivered', label: t.ordersPage.tabs.delivered, count: orders.filter(o => o.status === 'delivered').length }
        ].map((tab) => {
          const isActive = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              onClick={() => setActiveTab(tab.id)}
              className={`px-4 py-2.5 rounded-xl text-xs font-bold transition-all whitespace-nowrap flex items-center gap-2 cursor-pointer ${
                isActive
                  ? 'bg-emerald-700 text-white shadow-xs'
                  : 'bg-transparent text-slate-600 hover:bg-slate-100 hover:text-slate-900'
              }`}
            >
              <span>{tab.label}</span>
              <span className={`text-[10px] px-1.5 py-0.2 rounded-full font-extrabold ${
                isActive ? 'bg-emerald-800 text-emerald-100' : 'bg-slate-100 text-slate-600'
              }`}>
                {tab.count}
              </span>
            </button>
          );
        })}
      </div>

      {/* ORDERS LIST */}
      {filteredOrders.length === 0 ? (
        <div className="bg-white rounded-2xl border border-slate-200 p-12 text-center max-w-lg mx-auto">
          <div className="w-16 h-16 rounded-full bg-emerald-50 text-emerald-700 flex items-center justify-center mx-auto mb-4">
            <ClipboardList className="w-8 h-8" />
          </div>
          <h3 className="text-base font-bold text-slate-900">
            {t.ordersPage.card.emptyOrders}
          </h3>
          <p className="text-xs text-slate-500 mt-1">
            {lang === 'hi' ? 'आप सीधे मंडी उत्पाद ब्राउज़ करके नए ऑर्डर दे सकते हैं।' : 'You can place new orders by exploring fresh produce in the marketplace.'}
          </p>
          <button
            onClick={() => navigate('/dealer/products')}
            className="mt-4 px-4 py-2.5 rounded-xl bg-emerald-700 text-white text-xs font-bold hover:bg-emerald-800 transition-colors inline-flex items-center gap-2 cursor-pointer shadow-sm"
          >
            <Store className="w-4 h-4" />
            <span>{t.ordersPage.card.browseMarketplace}</span>
          </button>
        </div>
      ) : (
        <div className="space-y-4">
          {filteredOrders.map((order) => {
            const isDelivered = order.status === 'delivered';
            const isInTransit = order.status === 'in_transit';
            const isPending = order.status === 'placed';

            return (
              <div
                key={order.orderId}
                className="bg-white rounded-3xl border border-slate-200/90 shadow-xs hover:shadow-md transition-all p-5 sm:p-6 space-y-4"
              >
                {/* Order Top Header */}
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3.5 border-b border-slate-100">
                  <div className="flex items-center gap-3">
                    <div className="w-10 h-10 rounded-xl bg-emerald-50 text-emerald-700 flex items-center justify-center font-bold shrink-0">
                      <Package className="w-5 h-5" />
                    </div>
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="font-mono font-extrabold text-sm text-slate-900">{order.orderId}</span>
                        <span className={`px-2.5 py-0.5 rounded-full text-[10px] font-extrabold uppercase tracking-wide ${
                          isDelivered
                            ? 'bg-emerald-100 text-emerald-800 border border-emerald-300'
                            : isInTransit
                              ? 'bg-blue-100 text-blue-800 border border-blue-300'
                              : 'bg-amber-100 text-amber-800 border border-amber-300'
                        }`}>
                          {lang === 'hi' ? order.statusLabelHi || order.statusLabel : order.statusLabel}
                        </span>
                      </div>
                      <p className="text-[11px] text-slate-400 mt-0.5 flex items-center gap-1.5">
                        <Calendar className="w-3 h-3" />
                        <span>{new Date(order.createdAt).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' })}</span>
                      </p>
                    </div>
                  </div>

                  {/* Actions & Price */}
                  <div className="flex items-center gap-3 self-end sm:self-auto">
                    <div className="text-right">
                      <span className="text-[10px] text-slate-400 font-bold uppercase block">{t.ordersPage.card.totalAmount}</span>
                      <span className="text-base sm:text-lg font-black text-emerald-800">
                        ₹{(order.costs?.totalAmount || 0).toLocaleString('en-IN')}
                      </span>
                    </div>
                  </div>
                </div>

                {/* Order Content Grid */}
                <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-center">
                  {/* Item Summary */}
                  <div className="lg:col-span-4 flex items-center gap-3.5">
                    <img
                      src={order.item?.image || 'https://images.unsplash.com/photo-1574323347407-f5e1ad6d020b?auto=format&fit=crop&w=800&q=80'}
                      alt={order.item?.cropName}
                      className="w-16 h-16 rounded-2xl object-cover border border-slate-200 shrink-0"
                    />
                    <div className="min-w-0">
                      <h4 className="font-extrabold text-slate-900 text-sm truncate">
                        {lang === 'hi' ? order.item?.cropNameHi || order.item?.cropName : order.item?.cropName}
                      </h4>
                      <p className="text-xs text-slate-500 truncate">{order.item?.variety}</p>
                      <p className="text-xs font-bold text-slate-800 mt-1">
                        {order.item?.quantity} {order.item?.unit || 'Quintals'} × ₹{order.item?.pricePerUnit}
                      </p>
                    </div>
                  </div>

                  {/* Seller & Origin Hub Info */}
                  <div className="lg:col-span-4 space-y-1 text-xs border-y lg:border-y-0 lg:border-x border-slate-100 py-3 lg:py-0 lg:px-4">
                    <div className="flex items-center justify-between text-slate-500">
                      <span>{t.ordersPage.card.seller}:</span>
                      <span className="font-bold text-slate-800 truncate max-w-[160px]">{order.seller?.name}</span>
                    </div>
                    <div className="flex items-center justify-between text-slate-500">
                      <span>{t.ordersPage.card.originHub}:</span>
                      <span className="font-semibold text-emerald-800 flex items-center gap-1 truncate max-w-[160px]">
                        <Warehouse className="w-3 h-3 text-emerald-600 shrink-0" />
                        <span className="truncate">{order.seller?.originHub}</span>
                      </span>
                    </div>
                    {order.driver && (
                      <div className="flex items-center justify-between text-slate-500">
                        <span>Carrier:</span>
                        <span className="font-mono text-[11px] font-bold text-slate-700">{order.driver.vehicleNumber}</span>
                      </div>
                    )}
                  </div>

                  {/* Quick Action Buttons */}
                  <div className="lg:col-span-4 flex flex-wrap sm:flex-nowrap items-center gap-2 justify-end">
                    <button
                      type="button"
                      onClick={() => setSelectedTrackingOrder(order)}
                      className="flex-1 sm:flex-none px-4 py-2.5 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white font-bold text-xs shadow-xs transition-all flex items-center justify-center gap-1.5 cursor-pointer"
                    >
                      <Truck className="w-3.5 h-3.5" />
                      <span>{t.ordersPage.card.trackOrder}</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => setInvoiceModalOrder(order)}
                      className="px-3.5 py-2.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold text-xs transition-colors flex items-center gap-1.5 cursor-pointer"
                      title={t.ordersPage.card.invoiceBtn}
                    >
                      <FileText className="w-3.5 h-3.5" />
                      <span className="hidden sm:inline">{t.ordersPage.card.invoiceBtn}</span>
                    </button>
                  </div>
                </div>

                {/* Inline Mini Progress Bar */}
                <div className="pt-2 border-t border-slate-100">
                  <div className="flex items-center justify-between text-[11px] font-bold text-slate-500 mb-1.5">
                    <span>{order.seller?.originHub}</span>
                    <span className="text-emerald-700 font-extrabold flex items-center gap-1">
                      <Truck className="w-3 h-3" />
                      {isDelivered ? 'Delivered' : isInTransit ? 'En Route' : 'Processing at Hub'}
                    </span>
                    <span>Destination Warehouse</span>
                  </div>

                  {/* Progress Line */}
                  <div className="w-full bg-slate-100 h-2 rounded-full overflow-hidden flex">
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
            );
          })}
        </div>
      )}

      {/* TRACKING TIMELINE MODAL */}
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
                    Live Dispatch Tracking
                  </h3>
                  <p className="text-xs font-mono text-slate-500">
                    {selectedTrackingOrder.orderId}
                  </p>
                </div>
              </div>

              <button
                onClick={() => setSelectedTrackingOrder(null)}
                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 transition-colors"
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
                <p className="text-slate-600">{selectedTrackingOrder.item?.quantity} Quintals • {selectedTrackingOrder.seller?.originHub}</p>
              </div>
              <span className="font-bold text-emerald-800">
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
                  <span>Assigned Mandi Logistics Carrier</span>
                </p>
                <div className="flex justify-between text-slate-600">
                  <span>Driver:</span>
                  <span className="font-bold text-slate-900">{selectedTrackingOrder.driver.name}</span>
                </div>
                <div className="flex justify-between text-slate-600">
                  <span>Vehicle:</span>
                  <span className="font-mono font-bold text-slate-900">{selectedTrackingOrder.driver.vehicleNumber}</span>
                </div>
                <div className="flex justify-between text-slate-600">
                  <span>Type:</span>
                  <span className="font-medium text-slate-800">{selectedTrackingOrder.driver.vehicleType}</span>
                </div>
              </div>
            )}

            <button
              type="button"
              onClick={() => setSelectedTrackingOrder(null)}
              className="w-full py-2.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold text-xs transition-colors cursor-pointer"
            >
              Close Tracking Window
            </button>
          </div>
        </div>
      )}

      {/* MANDI INVOICE MODAL */}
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
                  <h3 className="font-extrabold text-sm text-slate-900">Mandi Procurement Receipt</h3>
                  <p className="text-[10px] font-mono text-slate-500">{invoiceModalOrder.orderId}</p>
                </div>
              </div>

              <button
                onClick={() => setInvoiceModalOrder(null)}
                className="p-1 rounded-lg text-slate-400 hover:text-slate-700"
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
                <span className="font-bold text-slate-800">{invoiceModalOrder.item?.cropName} ({invoiceModalOrder.item?.quantity} Qtl)</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">Base Crop Subtotal:</span>
                <span className="font-bold text-slate-800">₹{(invoiceModalOrder.costs?.cropSubtotal || 0).toLocaleString('en-IN')}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">Hub Grading & Testing:</span>
                <span className="font-bold text-slate-800">₹{(invoiceModalOrder.costs?.hubHandlingFee || 0).toLocaleString('en-IN')}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">Transport & Mandi Tax:</span>
                <span className="font-bold text-slate-800">₹{((invoiceModalOrder.costs?.logisticsFee || 0) + (invoiceModalOrder.costs?.tax || 0)).toLocaleString('en-IN')}</span>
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
                <span>Print / Download PDF</span>
              </button>
              <button
                type="button"
                onClick={() => setInvoiceModalOrder(null)}
                className="py-2.5 px-4 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold text-xs transition-colors cursor-pointer"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
