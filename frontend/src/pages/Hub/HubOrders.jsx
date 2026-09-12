import React, { useState } from 'react';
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
  Calendar
} from 'lucide-react';

// Pending Order Requests coming from Farmers / FPOs
const INITIAL_FARMER_REQUESTS = [
  {
    id: 'REQ-FARM-901',
    farmerName: 'Baldev Singh (FPO President)',
    farmerPhone: '+91 98123 45678',
    type: 'FPO Co-op',
    cropName: 'Basmati Paddy (PB 1121)',
    cropNameHi: 'बासमती धान (PB 1121)',
    quantity: 320,
    unit: 'quintal',
    pricePerUnit: 3800,
    totalAmount: 1216000,
    dispatchHub: 'Karnal Central Hub',
    pickupLocation: 'Taraori FPO Collection Point, Haryana',
    truckNumber: 'HR-45-B-9901',
    driverName: 'Suresh Kumar (+91 94160 12345)',
    requestTime: '10 mins ago',
    moistureEstimate: '13.0%',
    status: 'pending'
  },
  {
    id: 'REQ-FARM-902',
    farmerName: 'Jagdish Prasad (Farmer)',
    farmerPhone: '+91 97290 88123',
    type: 'Individual Farmer',
    cropName: 'Yellow Mustard (Sarson)',
    cropNameHi: 'पीली सरसों',
    quantity: 140,
    unit: 'quintal',
    pricePerUnit: 5600,
    totalAmount: 784000,
    dispatchHub: 'Karnal Central Hub',
    pickupLocation: 'Gharaunda Village Farm, Haryana',
    truckNumber: 'HR-05-AB-3341',
    driverName: 'Ram Avatar (+91 98130 55432)',
    requestTime: '45 mins ago',
    moistureEstimate: '9.5%',
    status: 'pending'
  }
];

// Initial Active Hub Orders
const INITIAL_HUB_ORDERS = [
  {
    id: 'ORD-HUB-2026-881',
    farmerName: 'Ramesh Singh (Farmer)',
    farmerPhone: '+91 98765 43210',
    dealerName: 'AgriCorp Industries (Dealer)',
    cropName: 'Sharbati Wheat',
    cropNameHi: 'शरबती गेहूं',
    quantity: 250,
    unit: 'quintal',
    totalAmount: 662500,
    status: 'qc_pending', // incoming, qc_pending, qc_passed, dispatched, delivered
    filterCategory: 'quality_check', // 'incoming', 'quality_check', 'dispatched'
    dispatchDate: '2026-09-10',
    origin: 'Karnal Collection Hub',
    destination: 'Panipat Food Processing Facility',
    truckNumber: 'HR-05-AG-4912',
    driverName: 'Harpreet Singh (+91 98120 77112)',
    bayNumber: 'Shed A - Bay 04',
    isReceived: true,
    receivedDate: '2026-09-09 14:30',
    qcData: null
  },
  {
    id: 'ORD-HUB-2026-882',
    farmerName: 'Gurpreet Agro FPO',
    farmerPhone: '+91 94160 88990',
    dealerName: 'SunFoods India Ltd',
    cropName: 'Mustard Seeds (Black)',
    cropNameHi: 'काली सरसों बीज',
    quantity: 180,
    unit: 'quintal',
    totalAmount: 1044000,
    status: 'incoming',
    filterCategory: 'incoming',
    dispatchDate: '2026-09-11',
    origin: 'Ambala FPO Mandi',
    destination: 'Karnal Central Hub',
    truckNumber: 'PB-11-CT-8810',
    driverName: 'Gurmeet Singh (+91 98720 33445)',
    bayNumber: 'Shed B - Bay 01',
    isReceived: false,
    receivedDate: null,
    qcData: null
  },
  {
    id: 'ORD-HUB-2026-883',
    farmerName: 'Sita Ram (Farmer)',
    farmerPhone: '+91 98130 11223',
    dealerName: 'Metro WholeFoods Dealer',
    cropName: 'Desi Chana (Chickpeas)',
    cropNameHi: 'देशी चना',
    quantity: 120,
    unit: 'quintal',
    totalAmount: 594000,
    status: 'dispatched',
    filterCategory: 'dispatched',
    dispatchDate: '2026-09-09',
    origin: 'Karnal Central Hub',
    destination: 'Delhi Azadpur Terminal',
    truckNumber: 'HR-38-XY-1029',
    driverName: 'Vikram Sharma (+91 99911 44556)',
    bayNumber: 'Shed C - Bay 03',
    isReceived: true,
    receivedDate: '2026-09-08 11:00',
    qcData: {
      productReceived: 'yes',
      qualityGrade: 'Grade A',
      quantityMatched: 'yes',
      actualWeight: '120',
      moistureLevel: '10.5%',
      physicalDamage: 'None (0%)',
      freshness: 'High / Premium',
      pestDisease: 'No / Clean',
      pestDetails: '',
      packagingCondition: 'Intact Jute Bags',
      qualityApproved: 'Approved',
      managerRemark: 'Excellent dry batch with uniform grain size. Verified by Mandi Inspector.',
      inspectedAt: '2026-09-08 16:20'
    }
  }
];

export default function HubOrders() {
  const { lang, t } = useOutletContext();
  const ordT = t.ordersPage || {};

  // Active filter tab: 'all' | 'incoming' | 'quality_check' | 'dispatched'
  const [activeTab, setActiveTab] = useState('all');
  const [searchQuery, setSearchQuery] = useState('');

  // Farmer / FPO Incoming Order Requests State
  const [farmerRequests, setFarmerRequests] = useState(INITIAL_FARMER_REQUESTS);

  // Active Hub Orders List State
  const [orders, setOrders] = useState(INITIAL_HUB_ORDERS);

  // Toast Notification State
  const [toast, setToast] = useState(null);

  // Modals state
  const [incomingModalOrder, setIncomingModalOrder] = useState(null);
  const [qcModalOrder, setQcModalOrder] = useState(null);
  const [statusModalOrder, setStatusModalOrder] = useState(null);

  // Quality Check Form state for active qcModalOrder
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
  const handleAcceptFarmerRequest = (req) => {
    // Create new Hub order item
    const newHubOrder = {
      id: `ORD-HUB-2026-${Math.floor(885 + Math.random() * 100)}`,
      farmerName: req.farmerName,
      farmerPhone: req.farmerPhone,
      dealerName: 'Karnal Central Hub Reserve',
      cropName: req.cropName,
      cropNameHi: req.cropNameHi,
      quantity: req.quantity,
      unit: req.unit,
      totalAmount: req.totalAmount,
      status: 'incoming',
      filterCategory: 'incoming',
      dispatchDate: '2026-09-10',
      origin: req.pickupLocation,
      destination: req.dispatchHub,
      truckNumber: req.truckNumber,
      driverName: req.driverName,
      bayNumber: 'Shed A - Bay 06 (Assigned)',
      isReceived: false,
      receivedDate: null,
      qcData: null
    };

    setOrders([newHubOrder, ...orders]);
    setFarmerRequests(farmerRequests.filter((r) => r.id !== req.id));

    showToast(
      lang === 'hi'
        ? `✅ ${req.farmerName} का फसल ऑर्डर (${newHubOrder.id}) हब में स्वीकार कर लिया गया है!`
        : `✅ Order ${newHubOrder.id} from ${req.farmerName} accepted into hub queue!`
    );
  };

  const handleRejectFarmerRequest = (req) => {
    setFarmerRequests(farmerRequests.filter((r) => r.id !== req.id));
    showToast(
      lang === 'hi'
        ? `❌ ${req.farmerName} का अनुरोध अस्वीकृत कर दिया गया`
        : `❌ Dispatch request from ${req.farmerName} rejected`,
      'warning'
    );
  };

  // ---------------------------------------------------------------------------
  // 2. CONFIRM RECEIPT AT HUB (From Incoming Modal)
  // ---------------------------------------------------------------------------
  const handleConfirmProductReceipt = (orderId) => {
    const nowStr = new Date().toISOString().replace('T', ' ').substring(0, 16);
    setOrders((prev) =>
      prev.map((o) => {
        if (o.id === orderId) {
          return {
            ...o,
            isReceived: true,
            receivedDate: nowStr,
            status: 'qc_pending',
            filterCategory: 'quality_check'
          };
        }
        return o;
      })
    );

    if (incomingModalOrder && incomingModalOrder.id === orderId) {
      setIncomingModalOrder({
        ...incomingModalOrder,
        isReceived: true,
        receivedDate: nowStr,
        status: 'qc_pending',
        filterCategory: 'quality_check'
      });
    }

    showToast(
      lang === 'hi'
        ? `🚚 उत्पाद हब गेट पर सफलतापूर्वक प्राप्त हो गया है! अब गुणवत्ता जांच उपलब्ध है.`
        : `🚚 Produce received at Hub gate! Quality Inspection is now unlocked.`
    );
  };

  // ---------------------------------------------------------------------------
  // 3. SUBMIT QUALITY CHECK REPORT
  // ---------------------------------------------------------------------------
  const handleOpenQcModal = (order) => {
    setQcModalOrder(order);
    setQcForm({
      productReceived: order.isReceived ? 'yes' : 'yes',
      qualityGrade: order.qcData?.qualityGrade || 'Grade A',
      quantityMatched: order.qcData?.quantityMatched || 'yes',
      actualWeight: order.qcData?.actualWeight || String(order.quantity),
      moistureLevel: order.qcData?.moistureLevel?.replace('%', '') || '12.5',
      physicalDamage: order.qcData?.physicalDamage || 'None (0%)',
      freshness: order.qcData?.freshness || 'High / Premium',
      pestDisease: order.qcData?.pestDisease?.toLowerCase().includes('yes') ? 'yes' : 'no',
      pestDetails: order.qcData?.pestDetails || '',
      packagingCondition: order.qcData?.packagingCondition || 'Intact Jute Bags',
      qualityApproved: order.qcData?.qualityApproved || 'Approved',
      managerRemark: order.qcData?.managerRemark || 'Grain quality verified against mandi standards. Approved for storage bay.'
    });
  };

  const handleSaveQcReport = (e) => {
    e.preventDefault();
    if (!qcModalOrder) return;

    const nowStr = new Date().toISOString().replace('T', ' ').substring(0, 16);
    const newQcData = {
      productReceived: qcForm.productReceived,
      qualityGrade: qcForm.qualityGrade,
      quantityMatched: qcForm.quantityMatched,
      actualWeight: qcForm.actualWeight || String(qcModalOrder.quantity),
      moistureLevel: `${qcForm.moistureLevel}%`,
      physicalDamage: qcForm.physicalDamage,
      freshness: qcForm.freshness,
      pestDisease: qcForm.pestDisease === 'yes' ? `Yes (${qcForm.pestDetails || 'Minor'})` : 'No / Clean',
      pestDetails: qcForm.pestDetails,
      packagingCondition: qcForm.packagingCondition,
      qualityApproved: qcForm.qualityApproved,
      managerRemark: qcForm.managerRemark,
      inspectedAt: nowStr
    };

    const nextStatus = qcForm.qualityApproved === 'Approved' ? 'qc_passed' : 'qc_rejected';
    const nextFilterCategory = qcForm.qualityApproved === 'Approved' ? 'quality_check' : 'quality_check';

    setOrders((prev) =>
      prev.map((o) => {
        if (o.id === qcModalOrder.id) {
          return {
            ...o,
            isReceived: true,
            receivedDate: o.receivedDate || nowStr,
            status: nextStatus,
            filterCategory: nextFilterCategory,
            qcData: newQcData
          };
        }
        return o;
      })
    );

    setQcModalOrder(null);
    showToast(
      lang === 'hi'
        ? `🔬 ${qcModalOrder.id} के लिए गुणवत्ता जांच रिपोर्ट सफलतापूर्वक दर्ज की गई!`
        : `🔬 Quality Inspection Report saved for ${qcModalOrder.id}!`
    );
  };

  // ---------------------------------------------------------------------------
  // FILTERED ACTIVE HUB ORDERS
  // ---------------------------------------------------------------------------
  const filteredOrders = orders.filter((order) => {
    const matchesTab =
      activeTab === 'all' ||
      order.filterCategory === activeTab ||
      (activeTab === 'incoming' && order.status === 'incoming') ||
      (activeTab === 'quality_check' && (order.status === 'qc_pending' || order.status === 'qc_passed')) ||
      (activeTab === 'dispatched' && (order.status === 'dispatched' || order.status === 'delivered'));

    const query = searchQuery.toLowerCase().trim();
    const matchesQuery =
      !query ||
      order.id.toLowerCase().includes(query) ||
      order.farmerName.toLowerCase().includes(query) ||
      order.dealerName.toLowerCase().includes(query) ||
      order.cropName.toLowerCase().includes(query) ||
      order.truckNumber?.toLowerCase().includes(query);

    return matchesTab && matchesQuery;
  });

  const getStatusBadge = (order) => {
    if (order.status === 'incoming' && !order.isReceived) {
      return (
        <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-bold bg-blue-50 text-blue-800 border border-blue-200">
          <Clock className="w-3.5 h-3.5" />
          <span>{lang === 'hi' ? 'आवक आगमन लंबित' : 'Incoming Expected'}</span>
        </span>
      );
    }
    if (order.status === 'qc_pending') {
      return (
        <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-bold bg-amber-50 text-amber-900 border border-amber-300 animate-pulse">
          <PackageCheck className="w-3.5 h-3.5 text-amber-700" />
          <span>{lang === 'hi' ? 'गुणवत्ता जांच लंबित' : 'QC Inspection Required'}</span>
        </span>
      );
    }
    if (order.status === 'qc_passed') {
      return (
        <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-bold bg-emerald-50 text-emerald-900 border border-emerald-300">
          <ShieldCheck className="w-3.5 h-3.5 text-emerald-700" />
          <span>{lang === 'hi' ? 'गुणवत्ता स्वीकृत (Grade A)' : 'QC Approved & Verified'}</span>
        </span>
      );
    }
    if (order.status === 'dispatched') {
      return (
        <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-bold bg-purple-50 text-purple-900 border border-purple-200">
          <Truck className="w-3.5 h-3.5 text-purple-700" />
          <span>{lang === 'hi' ? 'प्रेषित / मंडी ट्रान्जिट' : 'Dispatched'}</span>
        </span>
      );
    }
    if (order.status === 'delivered') {
      return (
        <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-bold bg-slate-100 text-slate-800 border border-slate-300">
          <CheckCircle2 className="w-3.5 h-3.5 text-slate-700" />
          <span>{lang === 'hi' ? 'सफलतापूर्वक वितरित' : 'Delivered'}</span>
        </span>
      );
    }
    return null;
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
            { id: 'dispatched', label: lang === 'hi' ? 'प्रेषित (Dispatched)' : 'Dispatched' }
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
                  <span className="text-[11px] font-medium text-slate-400">
                    {lang === 'hi' ? 'प्रेषण तिथि:' : 'Dispatch Date:'} <strong className="text-slate-700">{order.dispatchDate}</strong>
                  </span>
                </div>

                <div className="flex items-center gap-2 text-xs text-slate-500 font-medium">
                  <Building className="w-3.5 h-3.5 text-slate-400" />
                  <span>{order.bayNumber}</span>
                </div>
              </div>

              {/* Card Content Grid */}
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                {/* Column 1: Produce Details */}
                <div className="space-y-1 bg-slate-50/60 p-3 rounded-xl border border-slate-100">
                  <span className="text-[10px] font-black text-slate-400 uppercase tracking-wider block">
                    {lang === 'hi' ? 'उत्पाद विवरण' : 'Produce Info'}
                  </span>
                  <div className="text-sm font-extrabold text-slate-900">
                    {lang === 'hi' ? order.cropNameHi : order.cropName}
                  </div>
                  <div className="text-xs text-slate-600 font-semibold">
                    {order.quantity} {order.unit}
                  </div>
                  <div className="text-xs font-black text-emerald-800 pt-1">
                    Value: ₹{order.totalAmount.toLocaleString('en-IN')}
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
                    <Truck className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                    <span>{order.truckNumber}</span>
                  </div>
                </div>

                {/* Column 3: Quality Summary / Receipt Log */}
                <div className="space-y-1 bg-slate-50/60 p-3 rounded-xl border border-slate-100 text-xs">
                  <span className="text-[10px] font-black text-slate-400 uppercase tracking-wider block">
                    {lang === 'hi' ? 'गुणवत्ता एवं प्राप्ति' : 'QC & Receipt Log'}
                  </span>
                  {order.qcData ? (
                    <div className="space-y-1">
                      <div className="flex items-center justify-between text-xs font-bold text-emerald-800">
                        <span>{order.qcData.qualityGrade}</span>
                        <span className="text-[10px] bg-emerald-100 text-emerald-800 px-1.5 py-0.5 rounded font-black">
                          {order.qcData.qualityApproved}
                        </span>
                      </div>
                      <div className="text-[11px] text-slate-600">
                        Moisture: <strong>{order.qcData.moistureLevel}</strong> | Damage: <strong>{order.qcData.physicalDamage}</strong>
                      </div>
                    </div>
                  ) : order.isReceived ? (
                    <div className="text-amber-800 font-bold text-[11px] space-y-0.5">
                      <div>✅ Product Received at Gate</div>
                      <div className="text-[10px] text-slate-500 font-medium">Pending QC Manager Inspection</div>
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
                {/* 1. INCOMING BUTTON */}
                <button
                  onClick={() => setIncomingModalOrder(order)}
                  className="py-2 px-3.5 rounded-xl bg-blue-50 hover:bg-blue-100 text-blue-900 border border-blue-200/80 font-extrabold text-xs transition-all flex items-center justify-center gap-1.5 cursor-pointer shadow-2xs"
                >
                  <Clock className="w-3.5 h-3.5 text-blue-700" />
                  <span>{lang === 'hi' ? 'आवक जानकारी (Incoming)' : 'Incoming Info'}</span>
                </button>

                {/* 2. QUALITY CHECK BUTTON */}
                <button
                  onClick={() => handleOpenQcModal(order)}
                  className={`py-2 px-3.5 rounded-xl font-extrabold text-xs transition-all flex items-center justify-center gap-1.5 cursor-pointer shadow-2xs ${
                    order.qcData
                      ? 'bg-emerald-50 hover:bg-emerald-100 text-emerald-900 border border-emerald-300'
                      : order.isReceived
                        ? 'bg-emerald-700 hover:bg-emerald-800 text-white shadow-xs'
                        : 'bg-slate-100 hover:bg-slate-200 text-slate-700 border border-slate-300'
                  }`}
                >
                  <ShieldCheck className="w-3.5 h-3.5" />
                  <span>{lang === 'hi' ? 'गुणवत्ता जांच (Quality Check)' : 'Quality Check'}</span>
                </button>

                {/* 3. STATUS BUTTON */}
                <button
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
              <div className="bg-slate-50 p-3.5 rounded-xl border border-slate-200/80 space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-slate-400 font-bold uppercase text-[10px]">Crop / Produce</span>
                  <span className="font-extrabold text-slate-900 text-sm">
                    {lang === 'hi' ? incomingModalOrder.cropNameHi : incomingModalOrder.cropName}
                  </span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-slate-400 font-bold uppercase text-[10px]">Quantity</span>
                  <span className="font-bold text-slate-800">{incomingModalOrder.quantity} {incomingModalOrder.unit}</span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-slate-400 font-bold uppercase text-[10px]">Total Value</span>
                  <span className="font-black text-emerald-800 text-sm">₹{incomingModalOrder.totalAmount.toLocaleString('en-IN')}</span>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div className="border border-slate-200 p-3 rounded-xl space-y-1">
                  <span className="text-[10px] font-bold text-slate-400 uppercase block">Farmer Origin</span>
                  <div className="font-extrabold text-slate-800">{incomingModalOrder.farmerName}</div>
                  <div className="text-[11px] text-slate-500">{incomingModalOrder.farmerPhone}</div>
                </div>

                <div className="border border-slate-200 p-3 rounded-xl space-y-1">
                  <span className="text-[10px] font-bold text-slate-400 uppercase block">Driver & Truck</span>
                  <div className="font-extrabold text-slate-800">{incomingModalOrder.truckNumber}</div>
                  <div className="text-[11px] text-slate-500">{incomingModalOrder.driverName}</div>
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
            </div>

            {/* ACTION BUTTON TO CONFIRM RECEIPT */}
            <div className="pt-3 border-t border-slate-100 flex items-center justify-end gap-2">
              <button
                onClick={() => setIncomingModalOrder(null)}
                className="py-2.5 px-4 rounded-xl border border-slate-200 text-slate-600 font-bold text-xs hover:bg-slate-50 cursor-pointer"
              >
                {lang === 'hi' ? 'बंद करें' : 'Close'}
              </button>

              {!incomingModalOrder.isReceived ? (
                <button
                  onClick={() => handleConfirmProductReceipt(incomingModalOrder.id)}
                  className="py-2.5 px-4 rounded-xl bg-emerald-700 hover:bg-emerald-800 active:scale-95 text-white font-extrabold text-xs transition-all flex items-center gap-2 cursor-pointer shadow-md"
                >
                  <CheckCircle2 className="w-4 h-4" />
                  <span>{lang === 'hi' ? 'उत्पाद प्राप्ति की पुष्टि करें' : 'Confirm Produce Receipt at Gate'}</span>
                </button>
              ) : (
                <div className="py-2 px-3 rounded-xl bg-emerald-100 text-emerald-900 text-xs font-black flex items-center gap-1.5">
                  <CheckCircle2 className="w-4 h-4 text-emerald-700" />
                  <span>{lang === 'hi' ? 'उत्पाद प्राप्त हो चुका है' : 'Product Received at Gate'}</span>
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

                <button
                  type="submit"
                  className="py-2.5 px-5 rounded-xl bg-emerald-700 hover:bg-emerald-800 active:scale-95 text-white font-extrabold text-xs transition-all flex items-center gap-2 cursor-pointer shadow-md"
                >
                  <ShieldCheck className="w-4 h-4" />
                  <span>{lang === 'hi' ? 'गुणवत्ता रिपोर्ट सहेजें' : 'Submit Quality Inspection Report'}</span>
                </button>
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
            <div className={`p-4 rounded-xl border flex items-center gap-3 ${
              statusModalOrder.isReceived
                ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
                : 'bg-amber-50 border-amber-200 text-amber-900'
            }`}>
              <CheckCircle2 className="w-6 h-6 text-emerald-600 shrink-0" />
              <div>
                <div className="font-extrabold text-sm">
                  {statusModalOrder.isReceived
                    ? (lang === 'hi' ? 'उत्पाद हब पर सही ढंग से प्राप्त हुए हैं' : 'Products Rightly Received & Recorded')
                    : (lang === 'hi' ? 'उत्पाद आगमन की प्रतीक्षा में हैं' : 'Products Awaiting Hub Arrival')}
                </div>
                <div className="text-xs font-medium text-slate-600">
                  {statusModalOrder.isReceived
                    ? `Received timestamp: ${statusModalOrder.receivedDate || 'Verified at gate'}`
                    : 'Dispatch vehicle in transit from mandi origin'}
                </div>
              </div>
            </div>

            {/* LIFECYCLE STEPS TIMELINE */}
            <div className="space-y-3 pt-2 text-xs">
              <span className="font-black text-slate-400 uppercase tracking-wider block text-[10px]">
                Audited Milestone Timeline
              </span>

              <div className="space-y-3 pl-3 border-l-2 border-slate-200">
                {/* Step 1 */}
                <div className="relative pl-4 space-y-0.5">
                  <div className="absolute -left-[19px] top-0 w-3 h-3 rounded-full bg-emerald-600 ring-4 ring-white" />
                  <div className="font-extrabold text-slate-900">1. Order Created & Accepted into Hub Queue</div>
                  <div className="text-[11px] text-slate-500">Farmer: {statusModalOrder.farmerName}</div>
                </div>

                {/* Step 2 */}
                <div className="relative pl-4 space-y-0.5">
                  <div className={`absolute -left-[19px] top-0 w-3 h-3 rounded-full ring-4 ring-white ${
                    statusModalOrder.isReceived ? 'bg-emerald-600' : 'bg-slate-300'
                  }`} />
                  <div className="font-extrabold text-slate-900">
                    2. Hub Gate Receipt & Weighbridge Verification
                  </div>
                  <div className="text-[11px] text-slate-500">
                    Truck #: {statusModalOrder.truckNumber} ({statusModalOrder.isReceived ? 'RECEIVED' : 'IN TRANSIT'})
                  </div>
                </div>

                {/* Step 3 */}
                <div className="relative pl-4 space-y-0.5">
                  <div className={`absolute -left-[19px] top-0 w-3 h-3 rounded-full ring-4 ring-white ${
                    statusModalOrder.qcData ? 'bg-emerald-600' : 'bg-slate-300'
                  }`} />
                  <div className="font-extrabold text-slate-900">3. Quality Inspection & Grade Assessment</div>
                  <div className="text-[11px] text-slate-500">
                    {statusModalOrder.qcData
                      ? `Grade: ${statusModalOrder.qcData.qualityGrade} (${statusModalOrder.qcData.qualityApproved})`
                      : 'Pending QC Inspection Report'}
                  </div>
                </div>

                {/* Step 4 */}
                <div className="relative pl-4 space-y-0.5">
                  <div className={`absolute -left-[19px] top-0 w-3 h-3 rounded-full ring-4 ring-white ${
                    statusModalOrder.status === 'dispatched' || statusModalOrder.status === 'delivered' ? 'bg-emerald-600' : 'bg-slate-300'
                  }`} />
                  <div className="font-extrabold text-slate-900">4. Dealer Warehouse Dispatch & Settlement</div>
                  <div className="text-[11px] text-slate-500">
                    Destination: {statusModalOrder.destination}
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
    </div>
  );
}
