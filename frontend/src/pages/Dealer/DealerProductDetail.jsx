import React, { useState, useEffect } from 'react';
import { useLocation, useNavigate, useOutletContext } from 'react-router-dom';
import {
  ArrowLeft,
  MapPin,
  ShieldCheck,
  CheckCircle2,
  Calendar,
  Package,
  Award,
  Leaf,
  ShoppingBag,
  Check,
  Minus,
  Plus,
  Sparkles,
  Truck,
  Warehouse,
  Info,
  Droplets,
  Clock,
  Thermometer,
  Star,
  User,
  MessageSquare
} from 'lucide-react';
import { apiFetch } from '../../utils/apiClient';

export default function DealerProductDetail() {
  const location = useLocation();
  const navigate = useNavigate();
  const context = useOutletContext() || {};
  const lang = context.lang || 'en';
  const t = context.t || {};

  // Extract passed state from router navigation or provide fallback mock
  const stateData = location.state || {};
  const product = stateData.product || {
    id: 'fresh-tomato',
    name: 'Fresh Red Tomato',
    nameHi: 'ताज़ा लाल टमाटर',
    category: 'veggies',
    categoryLabel: 'Fresh Veggies',
    categoryLabelHi: 'सब्ज़ियाँ',
    coverImage: 'https://images.unsplash.com/photo-1592924357228-91a4daadcfea?auto=format&fit=crop&w=800&q=80'
  };

  const seller = stateData.seller || {
    sellerListingId: 'tom-seller-1',
    sellerName: 'Venkatesh Agro Farms',
    sellerRole: 'farmer',
    sellerPhoto: 'https://images.unsplash.com/photo-1592924357228-91a4daadcfea?auto=format&fit=crop&w=800&q=80',
    variety: 'Himsona Deep Red Hybrid',
    location: { district: 'Kolar', state: 'Karnataka' },
    originHub: 'Kolar Agro Terminal Hub',
    originHubCode: 'HUB-KLR-01',
    pricePerUnit: 1650,
    availableQuantity: 280,
    unit: 'quintal',
    minOrderQuantity: 10,
    qualityGrade: 'Grade A+ Thick Wall',
    hubDistance: '12.4 km',
    isOrganic: true,
    availableFrom: '01 Sep 2026',
    availableTo: '25 Sep 2026',
    harvestDate: '28 Aug 2026',
    isCertified: true
  };

  // Written Customer Reviews State
  const [writtenReviews, setWrittenReviews] = useState([]);
  const [reviewStats, setReviewStats] = useState({ averageRating: seller.averageRating || 0, numReviews: seller.numReviews || 0 });
  const [reviewsLoading, setReviewsLoading] = useState(false);

  useEffect(() => {
    async function fetchCropReviews() {
      const cropId = seller.sellerListingId || seller._id || seller.id;
      if (!cropId) return;
      setReviewsLoading(true);
      try {
        const res = await apiFetch(`/api/reviews/crop/${cropId}`);
        if (res.ok) {
          const data = await res.json();
          if (data.success) {
            setWrittenReviews(data.reviews || []);
            if (data.stats && data.stats.numReviews > 0) {
              setReviewStats(data.stats);
            }
          }
        }
      } catch (err) {
        console.warn('Fetch crop reviews error:', err.message);
      } finally {
        setReviewsLoading(false);
      }
    }
    fetchCropReviews();
  }, [seller.sellerListingId, seller._id]);

  // Dynamic distance calculation
  const numDist = seller.calculatedDistanceKm || seller.distanceKm || seller.distance || 24;
  const hubDistance = `${numDist} km away`;
  const isOrganic = seller.isOrganic !== undefined ? seller.isOrganic : true;
  const availableFrom = seller.availableFrom || '01 Sep 2026';
  const availableTo = seller.availableTo || '30 Sep 2026';
  const harvestDate = seller.harvestDate || '28 Aug 2026';
  const [isCertified, setIsCertified] = useState(seller.isCertified !== undefined ? seller.isCertified : true);
  
  // Order quantity state
  const [orderQuantity, setOrderQuantity] = useState(seller.minOrderQuantity || 10);
  const [orderModalOpen, setOrderModalOpen] = useState(false);
  const [orderSuccess, setOrderSuccess] = useState(false);
  const [deliveryAddressType, setDeliveryAddressType] = useState('profile');
  const [customAddress, setCustomAddress] = useState('');
  const [isSubmittingOrder, setIsSubmittingOrder] = useState(false);
  const [orderError, setOrderError] = useState(null);

  // Calculations for order modal
  const cropSubtotal = orderQuantity * seller.pricePerUnit;
  const hubHandlingFee = Math.round(orderQuantity * 35);
  const logisticsFee = Math.round(orderQuantity * 95);
  const totalPayable = cropSubtotal + hubHandlingFee + logisticsFee;

  const handleAddToCart = () => {
    if (context.addToCart) {
      context.addToCart({
        id: seller.sellerListingId || product.id,
        cropName: `${lang === 'hi' ? product.nameHi : product.name} (${seller.variety || 'Standard'})`,
        cropNameHi: `${product.nameHi || product.name} (${seller.variety || 'Standard'})`,
        image: seller.sellerPhoto || product.coverImage,
        category: product.category,
        pricePerUnit: seller.pricePerUnit,
        sellerName: seller.sellerName,
        sellerRole: seller.sellerRole || 'farmer',
        originHub: seller.originHub,
        originHubCode: seller.originHubCode || 'HUB-01',
        unit: seller.unit || 'quintal',
        availableQuantity: seller.availableQuantity
      }, orderQuantity);
    }
  };

  const handleBuyNow = () => {
    handleAddToCart();
    navigate('/dealer/checkout', {
      state: {
        isDirectBuy: true,
        product,
        seller,
        orderQuantity
      }
    });
  };

  const handlePlaceOrder = async () => {
    setIsSubmittingOrder(true);
    setOrderError(null);

    const targetCropId = seller.sellerListingId || seller._id || seller.id || product._id || product.id;
    const resolvedAddr = deliveryAddressType === 'profile'
      ? 'KhetSetu Registered Dealer Hub, Mandi Yard #4, Bengaluru'
      : (customAddress || 'Custom Address');

    let apiRes = null;
    try {
      apiRes = await apiClient.post('/api/orders', {
        items: [{
          cropListingId: targetCropId,
          cropName: product.name,
          variety: seller.variety,
          quantity: orderQuantity,
          unit: seller.unit || 'quintal',
          sellerId: seller.sellerId || seller.userId,
          sellerName: seller.sellerName,
          sellerRole: seller.sellerRole || 'farmer',
          originHub: seller.originHub,
          pricePerUnit: seller.pricePerUnit,
        }],
        cropListingId: targetCropId,
        quantity: orderQuantity,
        unit: seller.unit || 'quintal',
        sellerId: seller.sellerId || seller.userId,
        sellerName: seller.sellerName,
        sellerRole: seller.sellerRole || 'farmer',
        originHub: seller.originHub,
        pricePerUnit: seller.pricePerUnit,
        deliveryAddress: { addressLine: resolvedAddr },
        paymentMethod: 'escrow',
      });
    } catch (err) {
      console.warn('Backend order placement notice:', err.message);
    }

    if (!apiRes || !apiRes.success || !apiRes.order) {
      setIsSubmittingOrder(false);
      setOrderError(apiRes?.message || 'Order placement failed. Please verify your details and try again.');
      return;
    }

    setIsSubmittingOrder(false);
    setOrderSuccess(true);
  };

  return (
    <div className="space-y-6 pb-28 animate-in fade-in duration-200">
      {/* Top Header / Back Navigation */}
      <div className="flex items-center justify-between">
        <button
          type="button"
          onClick={() => navigate(-1)}
          className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-white hover:bg-slate-50 border border-slate-200 text-slate-700 hover:text-emerald-800 font-bold text-xs sm:text-sm shadow-2xs transition-all cursor-pointer group"
        >
          <ArrowLeft className="w-4 h-4 group-hover:-translate-x-0.5 transition-transform" />
          <span>{lang === 'hi' ? 'पीछे जाएँ (उत्पाद सूची)' : 'Back to Seller Options'}</span>
        </button>

        <div className="flex items-center gap-2">
          <span className="px-3 py-1 rounded-full bg-emerald-50 border border-emerald-200 text-emerald-900 text-xs font-bold flex items-center gap-1.5">
            <ShieldCheck className="w-4 h-4 text-emerald-600" />
            <span>{lang === 'hi' ? 'सत्यापित विक्रेता' : 'Verified Seller'}</span>
          </span>
        </div>
      </div>

      {/* MAIN TWO-COLUMN CONTAINER */}
      <div className="bg-white rounded-3xl border border-slate-200 shadow-sm p-6 sm:p-8 grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-10">
        
        {/* ========================================================================= */}
        {/* LEFT SIDE: BIG PICTURE OF PRODUCT */}
        {/* ========================================================================= */}
        <div className="lg:col-span-6 flex flex-col space-y-4">
          <div className="relative aspect-4/3 sm:aspect-square w-full rounded-2xl bg-slate-100 overflow-hidden border border-slate-200/80 shadow-inner group">
            <img
              src={seller.sellerPhoto || product.coverImage}
              alt={product.name}
              className="w-full h-full object-cover group-hover:scale-103 transition-transform duration-500"
            />
            {/* Overlay Badges on Image */}
            <div className="absolute top-4 left-4 flex flex-col gap-2">
              {isCertified && (
                <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-emerald-700/90 backdrop-blur-md text-white text-xs font-black shadow-md">
                  <CheckCircle2 className="w-4 h-4 text-emerald-300" />
                  <span>{lang === 'hi' ? 'खेती सेतु प्रमाणित' : 'KhetSetu Certified'}</span>
                </span>
              )}
              {isOrganic && (
                <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-emerald-900/85 backdrop-blur-md text-emerald-200 text-xs font-bold shadow-md">
                  <Leaf className="w-3.5 h-3.5 text-emerald-400" />
                  <span>{lang === 'hi' ? '100% जैविक' : '100% Organic'}</span>
                </span>
              )}
            </div>

            <div className="absolute bottom-4 right-4 bg-slate-900/80 backdrop-blur-md px-3 py-1.5 rounded-xl text-white text-xs font-bold">
              {seller.qualityGrade || 'Grade A'}
            </div>
          </div>

          {/* Seller Profile Summary Box below Image */}
          <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200/80 flex items-center justify-between">
            <div className="flex items-center gap-3">
              <div className="w-12 h-12 rounded-xl bg-emerald-100 text-emerald-800 font-extrabold flex items-center justify-center text-lg border border-emerald-200">
                {seller.sellerName.charAt(0)}
              </div>
              <div>
                <h4 className="font-extrabold text-sm text-slate-900">{seller.sellerName}</h4>
                <p className="text-xs text-slate-500 flex items-center gap-1">
                  <MapPin className="w-3.5 h-3.5 text-emerald-600 inline" />
                  {seller.location?.district}, {seller.location?.state}
                </p>
              </div>
            </div>

            <span className="px-2.5 py-1 rounded-lg bg-emerald-50 text-emerald-800 text-xs font-extrabold uppercase tracking-wider">
              {seller.sellerRole === 'fpo' ? 'FPO Collective' : 'Verified Farmer'}
            </span>
          </div>
        </div>

        {/* ========================================================================= */}
        {/* RIGHT SIDE: PRODUCT INFORMATIONS & SPECIFICATIONS */}
        {/* ========================================================================= */}
        <div className="lg:col-span-6 flex flex-col justify-between space-y-6">
          <div className="space-y-5">
            {/* Header info */}
            <div>
              <span className="inline-flex items-center px-2.5 py-1 rounded-md bg-emerald-50 text-emerald-800 text-xs font-extrabold uppercase tracking-wider border border-emerald-200/60 mb-2">
                {lang === 'hi' ? (product.categoryLabelHi || 'सब्ज़ियाँ') : (product.categoryLabel || 'Crop Produce')}
              </span>
              <h1 className="text-2xl sm:text-3xl font-black text-slate-900 leading-tight">
                {lang === 'hi' ? product.nameHi : product.name}
              </h1>
              <p className="text-sm font-semibold text-slate-500 mt-1">
                {seller.variety ? `${lang === 'hi' ? 'किस्म' : 'Variety'}: ${seller.variety}` : ''}
              </p>
            </div>

            {/* Price Tag Box */}
            <div className="p-4 rounded-2xl bg-emerald-50/90 border border-emerald-200/80 flex items-baseline justify-between">
              <div>
                <span className="text-xs text-emerald-800 font-bold block">{lang === 'hi' ? 'थोक मूल्य (प्रति क्विंटल)' : 'Bulk Mandi Price per Quintal'}</span>
                <div className="flex items-baseline gap-1 text-emerald-950">
                  <span className="text-lg font-bold">₹</span>
                  <span className="text-3xl font-black">{seller.pricePerUnit?.toLocaleString('en-IN')}</span>
                  <span className="text-xs font-bold text-slate-600">/ Quintal</span>
                </div>
              </div>
              <div className="text-right">
                <span className="text-xs font-bold text-slate-500 block">{lang === 'hi' ? 'उपलब्ध मात्रा' : 'Stock Quantity'}</span>
                <span className="text-lg font-black text-slate-900">{seller.availableQuantity} Qtl</span>
              </div>
            </div>

            {/* DETAILED SPECIFICATIONS GRID */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5 pt-2">
              
              {/* 1. Farm Origin Location */}
              <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200/80 space-y-1">
                <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400 block flex items-center gap-1">
                  <MapPin className="w-3.5 h-3.5 text-emerald-600" />
                  {lang === 'hi' ? 'खेत का स्थान' : 'Farm Location'}
                </span>
                <p className="font-extrabold text-xs sm:text-sm text-slate-900">
                  {seller.location?.district ? `${seller.location.district}, ${seller.location.state || 'Odisha'}` : 'Agricultural Zone'}
                </p>
              </div>

              {/* 2. Packing & Storage */}
              <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200/80 space-y-1">
                <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400 block flex items-center gap-1">
                  <Package className="w-3.5 h-3.5 text-emerald-600" />
                  {lang === 'hi' ? 'पैकिंग प्रकार' : 'Packing Standard'}
                </span>
                <p className="font-extrabold text-xs sm:text-sm text-slate-900">{seller.packingType || 'Gunny Bag'}</p>
              </div>

              {/* 3. Crop Category */}
              <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200/80 space-y-1">
                <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400 block flex items-center gap-1">
                  <Package className="w-3.5 h-3.5 text-emerald-600" />
                  {lang === 'hi' ? 'फसल श्रेणी' : 'Crop Category'}
                </span>
                <p className="font-extrabold text-xs sm:text-sm text-slate-900">
                  {lang === 'hi' ? (product.categoryLabelHi || 'कृषि उपज') : (product.categoryLabel || 'Produce')}
                </p>
              </div>

              {/* 4. Organic Status */}
              <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200/80 space-y-1">
                <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400 block flex items-center gap-1">
                  <Leaf className="w-3.5 h-3.5 text-emerald-600" />
                  {lang === 'hi' ? 'जैविक स्थिति' : 'Organic Status'}
                </span>
                <p className="font-extrabold text-xs sm:text-sm text-emerald-800 flex items-center gap-1.5">
                  {isOrganic ? (
                    <>
                      <span className="w-2 h-2 rounded-full bg-emerald-500"></span>
                      {lang === 'hi' ? 'हां (100% जैविक)' : 'Yes (Organic)'}
                    </>
                  ) : (
                    <>
                      <span className="w-2 h-2 rounded-full bg-slate-400"></span>
                      {lang === 'hi' ? 'पारंपरिक (रासायनिक मुक्त)' : 'No (Conventional)'}
                    </>
                  )}
                </p>
              </div>

              {/* 5. Available Quality */}
              <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200/80 space-y-1">
                <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400 block flex items-center gap-1">
                  <Award className="w-3.5 h-3.5 text-emerald-600" />
                  {lang === 'hi' ? 'उपलब्ध गुणवत्ता' : 'Available Quality'}
                </span>
                <p className="font-extrabold text-xs sm:text-sm text-slate-900">{seller.qualityGrade || 'Grade A Premium'}</p>
              </div>

              {/* 6. Minimum Order */}
              <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200/80 space-y-1">
                <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400 block flex items-center gap-1">
                  <Package className="w-3.5 h-3.5 text-emerald-600" />
                  {lang === 'hi' ? 'न्यूनतम आदेश' : 'Minimum Order'}
                </span>
                <p className="font-extrabold text-xs sm:text-sm text-slate-900">{seller.minOrderQuantity || 10} Quintals</p>
              </div>

              {/* 7. Available From Date */}
              <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200/80 space-y-1">
                <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400 block flex items-center gap-1">
                  <Calendar className="w-3.5 h-3.5 text-emerald-600" />
                  {lang === 'hi' ? 'उपलब्धता तिथि से' : 'Available From Date'}
                </span>
                <p className="font-extrabold text-xs sm:text-sm text-slate-900">{availableFrom}</p>
              </div>

              {/* 8. Available To Date */}
              <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200/80 space-y-1">
                <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400 block flex items-center gap-1">
                  <Calendar className="w-3.5 h-3.5 text-emerald-600" />
                  {lang === 'hi' ? 'उपलब्धता तिथि तक' : 'Available To Date'}
                </span>
                <p className="font-extrabold text-xs sm:text-sm text-slate-900">{availableTo}</p>
              </div>

              {/* 9. Harvest Date */}
              <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200/80 space-y-1">
                <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400 block flex items-center gap-1">
                  <Calendar className="w-3.5 h-3.5 text-emerald-600" />
                  {lang === 'hi' ? 'कटाई की तिथि' : 'Harvest Date'}
                </span>
                <p className="font-extrabold text-xs sm:text-sm text-slate-900">{harvestDate}</p>
              </div>

              {/* 10. Humidity / Moisture Level */}
              <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200/80 space-y-1">
                <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400 block flex items-center gap-1">
                  <Droplets className="w-3.5 h-3.5 text-blue-600" />
                  {lang === 'hi' ? 'नमी / आर्द्रता स्तर' : 'Humidity / Moisture Level'}
                </span>
                <p className="font-extrabold text-xs sm:text-sm text-slate-900">
                  {seller.humidity || '12.4% (Certified Standard)'}
                </p>
              </div>

              {/* 11. Perishability Status */}
              <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200/80 space-y-1">
                <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400 block flex items-center gap-1">
                  <Clock className="w-3.5 h-3.5 text-amber-600" />
                  {lang === 'hi' ? 'खराब होने की श्रेणी (Perishable)' : 'Perishability Status'}
                </span>
                <p className="font-extrabold text-xs sm:text-sm text-slate-900">
                  {seller.isPerishable !== false
                    ? (lang === 'hi' ? 'हां (ताज़ा उपज - शीघ्र विनाशी)' : 'Perishable (Fresh Harvest)')
                    : (lang === 'hi' ? 'नहीं (सूखा अनाज - दीर्घकालिक)' : 'Non-Perishable (Dry Grain)')}
                </p>
              </div>

              {/* 12. Perishability & Freshness Index */}
              <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200/80 space-y-1">
                <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400 block flex items-center gap-1">
                  <Sparkles className="w-3.5 h-3.5 text-emerald-600" />
                  {lang === 'hi' ? 'ताज़गी दर / शेल्फ लाइफ' : 'Perishability & Shelf Life'}
                </span>
                <p className="font-extrabold text-xs sm:text-sm text-emerald-800">
                  {seller.perishabilityIndex || '85% Fresh Retention (7-10 Days)'}
                </p>
              </div>
            </div>

            {/* 10 & 11. Certified Status Toggle Checkmark */}
            <div className="p-4 rounded-2xl bg-emerald-50/70 border border-emerald-200 flex items-center justify-between">
              <div className="flex items-center gap-3">
                <button
                  type="button"
                  onClick={() => setIsCertified(!isCertified)}
                  className={`w-7 h-7 rounded-lg flex items-center justify-center transition-all cursor-pointer ${
                    isCertified ? 'bg-emerald-600 text-white shadow-xs' : 'bg-slate-200 text-slate-400'
                  }`}
                >
                  <Check className="w-5 h-5 stroke-[3]" />
                </button>
                <div>
                  <h4 className="font-extrabold text-xs sm:text-sm text-slate-900">
                    {lang === 'hi' ? 'गुणवत्ता एवं हब प्रमाणित उत्पाद' : 'Certified & Hub Tested Product'}
                  </h4>
                  <p className="text-[11px] text-slate-500">
                    {isCertified 
                      ? (lang === 'hi' ? 'यह उत्पाद गुणवत्ता और कीटनाशक जांच में उत्तीर्ण है' : 'Verified grade and quality certificate active') 
                      : (lang === 'hi' ? 'अप्रमाणित स्थिति' : 'Uncertified listing')}
                  </p>
                </div>
              </div>

              {isCertified && (
                <ShieldCheck className="w-6 h-6 text-emerald-600 shrink-0" />
              )}
            </div>

          </div>
        </div>
      </div>

      {/* ========================================================================= */}
      {/* BOTTOM FIXED NAVIGATION BAR WITH ADD TO CART & BUY NOW BUTTONS */}
      {/* ========================================================================= */}
      <div className="fixed bottom-0 left-0 right-0 z-40 bg-white/95 backdrop-blur-md border-t border-slate-200 shadow-2xl p-4 sm:p-5">
        <div className="max-w-7xl mx-auto flex flex-col sm:flex-row items-center justify-between gap-4">
          
          {/* Left info & quantity selector */}
          <div className="flex items-center gap-4 w-full sm:w-auto justify-between sm:justify-start">
            <div>
              <span className="text-[10px] uppercase tracking-wider font-extrabold text-slate-400 block">
                {lang === 'hi' ? 'कुल राशि (अनुमानित)' : 'Estimated Total'}
              </span>
              <div className="flex items-baseline gap-1 text-slate-900">
                <span className="text-xl font-black text-emerald-800">
                  ₹{(orderQuantity * seller.pricePerUnit).toLocaleString('en-IN')}
                </span>
                <span className="text-xs font-semibold text-slate-500">
                  ({orderQuantity} Qtl)
                </span>
              </div>
            </div>

            {/* Quantity Controls */}
            <div className="flex items-center gap-2 bg-slate-100 p-1 rounded-xl">
              <button
                type="button"
                onClick={() => setOrderQuantity((prev) => Math.max(seller.minOrderQuantity || 10, prev - 5))}
                className="w-8 h-8 rounded-lg bg-white shadow-xs text-slate-700 hover:bg-slate-50 font-bold flex items-center justify-center transition-colors cursor-pointer"
              >
                <Minus className="w-3.5 h-3.5" />
              </button>

              <span className="w-12 text-center font-extrabold text-xs text-slate-800">
                {orderQuantity} Qtl
              </span>

              <button
                type="button"
                onClick={() => setOrderQuantity((prev) => Math.min(seller.availableQuantity || 500, prev + 5))}
                className="w-8 h-8 rounded-lg bg-white shadow-xs text-slate-700 hover:bg-slate-50 font-bold flex items-center justify-center transition-colors cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>

          {/* Right Two Navigation Buttons: ADD TO CART and BUY NOW */}
          <div className="flex items-center gap-3 w-full sm:w-auto">
            {/* 1. ADD TO CART BUTTON */}
            <button
              type="button"
              onClick={handleAddToCart}
              className="flex-1 sm:flex-initial py-3.5 px-6 rounded-2xl bg-emerald-50 hover:bg-emerald-100 text-emerald-900 border border-emerald-300 font-bold text-xs sm:text-sm shadow-xs transition-all flex items-center justify-center gap-2 cursor-pointer active:scale-98"
            >
              <ShoppingBag className="w-4 h-4 text-emerald-700" />
              <span>{lang === 'hi' ? 'कार्ट में जोड़ें' : 'Add to Cart'}</span>
            </button>

            {/* 2. BUY NOW BUTTON */}
            <button
              type="button"
              onClick={handleBuyNow}
              className="flex-1 sm:flex-initial py-3.5 px-8 rounded-2xl bg-[#2e7d32] hover:bg-[#256628] active:scale-98 text-white font-black text-xs sm:text-sm shadow-lg transition-all flex items-center justify-center gap-2 cursor-pointer"
            >
              <Check className="w-4 h-4" />
              <span>{lang === 'hi' ? 'अभी खरीदें (Buy Now)' : 'Buy Now'}</span>
            </button>
          </div>
        </div>
      </div>

      {/* ========================================================================= */}
      {/* CUSTOMER RATINGS & WRITTEN REVIEWS SECTION                                */}
      {/* ========================================================================= */}
      <div className="bg-white rounded-3xl border border-slate-200/90 p-6 sm:p-8 space-y-6 shadow-xs">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-slate-100">
          <div>
            <h3 className="text-lg font-black text-slate-900 tracking-tight flex items-center gap-2">
              <MessageSquare className="w-5 h-5 text-emerald-700" />
              <span>{lang === 'hi' ? 'ग्राहक रेटिंग व समीक्षाएं' : 'Customer Ratings & Written Reviews'}</span>
            </h3>
            <p className="text-xs text-slate-500 mt-0.5 font-medium">
              {lang === 'hi'
                ? 'इस फसल और किसान के लिए डीलर द्वारा दी गई सत्यापित रेटिंग्स'
                : 'Verified buyer feedback & produce quality reviews'}
            </p>
          </div>

          <div className="flex items-center gap-3 bg-amber-50 border border-amber-200/80 px-4 py-2 rounded-2xl shrink-0">
            <div className="flex items-center gap-1">
              <Star className="w-6 h-6 fill-amber-400 text-amber-500" />
              <span className="text-2xl font-black text-amber-950 font-mono">
                {reviewStats.numReviews > 0 ? reviewStats.averageRating : (seller.averageRating || 'New')}
              </span>
            </div>
            <div className="text-right border-l border-amber-200 pl-3">
              <span className="text-xs font-bold text-amber-900 block">
                {reviewStats.numReviews > 0 ? `${reviewStats.numReviews} ${lang === 'hi' ? 'समीक्षाएं' : 'Reviews'}` : (lang === 'hi' ? 'कोई समीक्षा नहीं' : 'No Reviews Yet')}
              </span>
              <span className="text-[10px] text-amber-700 font-semibold">100% Verified Mandi Buyers</span>
            </div>
          </div>
        </div>

        {/* Written Reviews List */}
        {writtenReviews.length === 0 ? (
          <div className="p-8 text-center bg-slate-50 rounded-2xl border border-dashed border-slate-200 space-y-2">
            <Star className="w-8 h-8 text-slate-300 mx-auto" />
            <p className="text-xs font-bold text-slate-700">
              {lang === 'hi' ? 'इस फसल के लिए अभी तक कोई लिखित समीक्षा नहीं है' : 'No written reviews submitted for this listing yet'}
            </p>
            <p className="text-[11px] text-slate-500">
              {lang === 'hi'
                ? 'इस फसल को खरीदने और प्राप्त करने के बाद पहली समीक्षा दें!'
                : 'Be the first dealer to rate & review this harvest after delivery!'}
            </p>
          </div>
        ) : (
          <div className="space-y-4">
            {writtenReviews.map((rev, idx) => (
              <div key={rev._id || idx} className="p-4 rounded-2xl bg-slate-50/80 border border-slate-200/90 space-y-2">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2.5">
                    <div className="w-8 h-8 rounded-full bg-emerald-100 text-emerald-800 flex items-center justify-center font-black text-xs">
                      {rev.buyerName ? rev.buyerName.charAt(0).toUpperCase() : 'B'}
                    </div>
                    <div>
                      <h5 className="font-extrabold text-xs text-slate-900">{rev.buyerName}</h5>
                      <span className="text-[10px] text-slate-400 font-medium">
                        {rev.createdAt ? new Date(rev.createdAt).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' }) : 'Recently'}
                      </span>
                    </div>
                  </div>

                  <div className="flex items-center gap-1 bg-amber-100/80 border border-amber-300/80 px-2 py-0.5 rounded-lg text-xs font-bold text-amber-900">
                    <Star className="w-3.5 h-3.5 fill-amber-400 text-amber-500" />
                    <span>{rev.rating} / 5</span>
                  </div>
                </div>

                {rev.comment && (
                  <p className="text-xs text-slate-700 font-medium leading-relaxed bg-white p-3 rounded-xl border border-slate-200/80">
                    "{rev.comment}"
                  </p>
                )}

                {rev.qualityAspects && (
                  <div className="flex items-center gap-3 text-[11px] text-slate-500 font-semibold pt-1 flex-wrap">
                    <span>Freshness: <strong className="text-emerald-700">{rev.qualityAspects.freshness || 5}/5</strong></span>
                    <span>•</span>
                    <span>Packaging: <strong className="text-emerald-700">{rev.qualityAspects.packaging || 5}/5</strong></span>
                    <span>•</span>
                    <span>Speed: <strong className="text-emerald-700">{rev.qualityAspects.deliverySpeed || 5}/5</strong></span>
                  </div>
                )}
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Direct Buy Order Modal */}
      {orderModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs animate-in fade-in duration-200">
          <div className="bg-white rounded-3xl max-w-lg w-full max-h-[90vh] overflow-y-auto custom-scrollbar shadow-2xl border border-slate-200 animate-in zoom-in-95 duration-200">
            {/* Modal Header */}
            <div className="p-5 border-b border-slate-100 flex items-center justify-between sticky top-0 bg-white/95 backdrop-blur-md z-10">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-emerald-50 text-emerald-700 flex items-center justify-center font-bold">
                  <ShoppingBag className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="font-extrabold text-base text-slate-900">
                    {orderSuccess ? (lang === 'hi' ? 'ऑर्डर दर्ज हुआ!' : 'Order Confirmed!') : (lang === 'hi' ? 'ऑर्डर की पुष्टि करें' : 'Confirm Order Procurement')}
                  </h3>
                  <p className="text-xs text-slate-500">
                    {product.name} • {seller.sellerName}
                  </p>
                </div>
              </div>
            </div>

            {/* Modal Content */}
            {orderSuccess ? (
              <div className="p-6 text-center space-y-4">
                <div className="w-16 h-16 rounded-full bg-emerald-100 text-emerald-600 flex items-center justify-center mx-auto shadow-inner">
                  <CheckCircle2 className="w-10 h-10" />
                </div>
                <div className="space-y-1">
                  <h4 className="text-xl font-black text-slate-900">
                    {lang === 'hi' ? 'ऑर्डर सफलतापूर्वक दर्ज हुआ!' : 'Order Placed Successfully!'}
                  </h4>
                  <p className="text-xs text-slate-600 max-w-md mx-auto leading-relaxed">
                    {lang === 'hi'
                      ? `आपका ऑर्डर ${seller.sellerName} को प्रेषण के लिए भेज दिया गया है।`
                      : `Your order has been placed with ${seller.sellerName} for processing.`}
                  </p>
                </div>

                <div className="pt-3 flex flex-col sm:flex-row gap-2 justify-center">
                  <button
                    type="button"
                    onClick={() => {
                      setOrderModalOpen(false);
                      navigate('/dealer/orders');
                    }}
                    className="py-3 px-6 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white font-bold text-xs shadow-md transition-all cursor-pointer"
                  >
                    {lang === 'hi' ? 'माई ऑर्डर देखें' : 'View My Orders'}
                  </button>
                  <button
                    type="button"
                    onClick={() => setOrderModalOpen(false)}
                    className="py-3 px-5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold text-xs transition-colors cursor-pointer"
                  >
                    {lang === 'hi' ? 'खरीदारी जारी रखें' : 'Continue Shopping'}
                  </button>
                </div>
              </div>
            ) : (
              <div className="p-6 space-y-5">
                <div className="flex items-center gap-3.5 p-3.5 rounded-2xl bg-emerald-50/80 border border-emerald-200">
                  <img
                    src={seller.sellerPhoto || product.coverImage}
                    alt={seller.sellerName}
                    className="w-14 h-14 rounded-xl object-cover border border-emerald-300"
                  />
                  <div className="flex-1 min-w-0">
                    <h4 className="font-extrabold text-slate-900 text-sm truncate">
                      {product.name} ({seller.variety})
                    </h4>
                    <p className="text-xs text-slate-600 mt-0.5 truncate">
                      {seller.sellerName} • {seller.originHub}
                    </p>
                    <p className="text-xs font-bold text-emerald-800 mt-1">
                      ₹{seller.pricePerUnit?.toLocaleString('en-IN')} / Quintal
                    </p>
                  </div>
                </div>

                {/* Price Summary */}
                <div className="p-3.5 rounded-2xl bg-slate-50 border border-slate-200/80 space-y-2 text-xs">
                  <div className="flex justify-between text-slate-600">
                    <span>Crop Subtotal ({orderQuantity} Qtl):</span>
                    <span className="font-semibold text-slate-800">₹{cropSubtotal.toLocaleString('en-IN')}</span>
                  </div>
                  <div className="flex justify-between text-slate-600">
                    <span>Hub & Transport Fee:</span>
                    <span className="font-semibold text-slate-800">₹{(hubHandlingFee + logisticsFee).toLocaleString('en-IN')}</span>
                  </div>
                  <div className="pt-2 border-t border-slate-200 flex justify-between items-center text-sm font-black text-slate-900">
                    <span>Total Payable:</span>
                    <span className="text-emerald-800 text-base">₹{totalPayable.toLocaleString('en-IN')}</span>
                  </div>
                </div>

                {/* Actions */}
                <div className="flex items-center gap-2 pt-2">
                  <button
                    type="button"
                    onClick={() => setOrderModalOpen(false)}
                    className="w-1/2 py-3 px-4 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold text-xs cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    disabled={isSubmittingOrder}
                    onClick={handlePlaceOrder}
                    className="w-1/2 py-3 px-4 rounded-xl bg-[#2e7d32] hover:bg-[#256628] text-white font-bold text-xs shadow-md cursor-pointer flex items-center justify-center gap-1.5"
                  >
                    {isSubmittingOrder ? 'Processing...' : 'Confirm & Pay'}
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
