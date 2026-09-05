import React, { useState } from 'react';
import { useLocation, useNavigate, useOutletContext } from 'react-router-dom';
import {
  ArrowLeft,
  MapPin,
  ShieldCheck,
  CheckCircle2,
  Package,
  ShoppingBag,
  Check,
  Minus,
  Plus,
  Truck,
  Mail,
  HelpCircle,
  Edit2,
  Sparkles,
  ChevronRight,
  CreditCard,
  Building2,
  Lock,
  Star,
  BadgeCheck,
  X,
  AlertCircle
} from 'lucide-react';
import IndianRupee from '../../components/icons/IndianRupee';

export default function DealerCheckout() {
  const location = useLocation();
  const navigate = useNavigate();
  const context = useOutletContext() || {};
  const lang = context.lang || 'en';

  // Read saved profile data for default buyer address & info
  const profileRaw = localStorage.getItem('khetsetu_profile_data');
  let userProfile = null;
  try {
    if (profileRaw) userProfile = JSON.parse(profileRaw);
  } catch (e) {
    console.warn('Failed to parse user profile:', e);
  }

  // Incoming state from DealerProductDetail or Cart
  const stateData = location.state || {};
  const product = stateData.product || {
    id: 'fresh-tomato-01',
    name: 'Fresh Red Tomato',
    nameHi: 'ताज़ा लाल टमाटर',
    category: 'veggies',
    coverImage: 'https://images.unsplash.com/photo-1592924357228-91a4daadcfea?auto=format&fit=crop&w=800&q=80'
  };

  const seller = stateData.seller || {
    sellerListingId: 'tom-seller-1',
    sellerName: 'Venkatesh Agro Farms',
    sellerRole: 'farmer',
    variety: 'Himsona Deep Red Hybrid',
    location: { district: 'Kolar', state: 'Karnataka' },
    originHub: 'Kolar Agro Terminal Hub',
    originHubCode: 'HUB-KLR-01',
    pricePerUnit: 1650,
    unit: 'quintal',
    qualityGrade: 'Grade A+ Thick Wall',
    rating: 4.1,
    reviewCount: 4102,
    isAssured: true
  };

  // Quantity Unit state: 'quintal' | 'kg'
  const [selectedUnit, setSelectedUnit] = useState(stateData.unit || seller.unit || 'quintal');

  // Initial order quantity
  const initialQty = stateData.orderQuantity || stateData.quantity || (selectedUnit === 'kg' ? 1000 : 10);
  const [quantity, setQuantity] = useState(initialQty);

  // Address state
  const defaultAddressStr = userProfile?.profileData?.address?.addressLine
    ? `${userProfile.profileData.address.addressLine}, ${userProfile.profileData.address.village || ''}, ${userProfile.profileData.address.district || ''}, ${userProfile.profileData.address.state || ''} ${userProfile.profileData.address.pincode || ''}`
    : 'Duplex 11, 1097, Jay Durga Nagar, Jharapada, Bhubaneswar 751006';

  const defaultPhone = userProfile?.phone || '8260953754';
  const defaultName = userProfile?.profileData?.companyName || userProfile?.profileData?.fullName || 'Jyoti Prakash Nayak';

  const [deliveryAddress, setDeliveryAddress] = useState(defaultAddressStr);
  const [receiverName, setReceiverName] = useState(defaultName);
  const [receiverPhone, setReceiverPhone] = useState(defaultPhone);
  const [addressTag, setAddressTag] = useState('HOME');
  const [isAddressModalOpen, setIsAddressModalOpen] = useState(false);

  // Email state
  const [userEmail, setUserEmail] = useState(userProfile?.profileData?.email || '');
  const [isEmailModalOpen, setIsEmailModalOpen] = useState(false);
  const [emailInput, setEmailInput] = useState(userEmail);

  // Open box info modal
  const [isOpenBoxModalOpen, setIsOpenBoxModalOpen] = useState(false);

  // Payment step modal & state
  const [isPaymentModalOpen, setIsPaymentModalOpen] = useState(false);
  const [paymentMethod, setPaymentMethod] = useState('escrow'); // 'escrow' | 'upi' | 'netbanking'
  const [isSubmitting, setIsSubmitting] = useState(false);

  // Order Confirmed Agri Animation State
  const [isSuccessModalOpen, setIsSuccessModalOpen] = useState(false);
  const [animStage, setAnimStage] = useState(0); // 0: hidden, 1: seed/sprout growth, 2: checkmark pop, 3: text & buttons
  const [confirmedOrderRef, setConfirmedOrderRef] = useState(null);

  // Price calculations according to unit (Quintal vs KG)
  // 1 Quintal = 100 KG
  const pricePerUnit = selectedUnit === 'kg' ? seller.pricePerUnit / 100 : seller.pricePerUnit;
  const equivalentQuintals = selectedUnit === 'kg' ? quantity / 100 : quantity;

  const cropSubtotal = Math.round(quantity * pricePerUnit);
  const hubHandlingFee = Math.round(equivalentQuintals * 35);
  const logisticsFee = Math.round(equivalentQuintals * 95);
  const platformFee = 9;
  const tax = Math.round(cropSubtotal * 0.025);
  const totalAmount = cropSubtotal + hubHandlingFee + logisticsFee + platformFee + tax;

  // Format delivery date (approx 4-5 days from now)
  const getDeliveryDateStr = () => {
    const d = new Date();
    d.setDate(d.getDate() + 5);
    const dayStr = d.toLocaleDateString('en-US', { weekday: 'short' });
    const monthStr = d.toLocaleDateString('en-US', { month: 'short' });
    const dateNum = d.getDate();
    return `${monthStr} ${dateNum}, ${dayStr}`;
  };

  // Quantity Change Handler
  const handleQtyChange = (newQty) => {
    if (newQty < 1) return;
    setQuantity(newQty);
  };

  // Unit Toggle Handler (Quintal <-> KG)
  const handleUnitToggle = (unit) => {
    if (unit === selectedUnit) return;
    if (unit === 'kg' && selectedUnit === 'quintal') {
      setQuantity(quantity * 100);
    } else if (unit === 'quintal' && selectedUnit === 'kg') {
      setQuantity(Math.max(1, Math.round(quantity / 100)));
    }
    setSelectedUnit(unit);
  };

  // Save Address Handler
  const handleSaveAddress = (e) => {
    e.preventDefault();
    setIsAddressModalOpen(false);
  };

  // Save Email Handler
  const handleSaveEmail = (e) => {
    e.preventDefault();
    setUserEmail(emailInput);
    setIsEmailModalOpen(false);
  };

  // Handle Complete Order Placement with Agri Seed -> Plant -> Checkmark Animation Flow
  const handleConfirmOrder = () => {
    setIsSubmitting(true);

    setTimeout(() => {
      const orderId = `ORD-KS-${Date.now().toString().slice(-6)}`;
      const newOrder = {
        orderId,
        createdAt: new Date().toISOString(),
        status: 'placed',
        statusLabel: 'Order Placed (Pending Farmer Confirmation)',
        statusLabelHi: 'ऑर्डर दर्ज (किसान पुष्टि प्रतीक्षित)',
        seller: {
          name: seller.sellerName,
          role: seller.sellerRole || 'farmer',
          originHub: seller.originHub,
          originHubCode: seller.originHubCode || 'HUB-01',
          location: seller.location
        },
        buyer: {
          name: receiverName,
          phone: receiverPhone,
          email: userEmail,
          deliveryAddress: deliveryAddress
        },
        item: {
          cropId: product.id,
          cropName: lang === 'hi' && product.nameHi ? product.nameHi : product.name,
          cropNameHi: product.nameHi || product.name,
          variety: seller.variety,
          image: seller.sellerPhoto || product.coverImage,
          category: product.category,
          quantity: quantity,
          unit: selectedUnit,
          pricePerUnit: pricePerUnit,
          qualityGrade: seller.qualityGrade
        },
        costs: {
          cropSubtotal,
          hubHandlingFee,
          logisticsFee,
          platformFee,
          tax,
          totalAmount
        },
        payment: {
          method: paymentMethod,
          status: 'escrow_hold'
        },
        trackingTimeline: [
          { step: 'placed', title: 'Order Placed', desc: 'Order registered on KhetSetu network', timestamp: 'Just now', completed: true, current: true },
          { step: 'seller_accepted', title: 'Farmer Confirmed', desc: 'Harvest prep & loading', timestamp: 'Pending', completed: false },
          { step: 'origin_hub_received', title: 'Origin Hub Received', desc: 'Dispatched to regional hub', timestamp: 'Pending', completed: false },
          { step: 'quality_approved', title: 'Quality Grade Approved', desc: 'Lab & moisture test', timestamp: 'Pending', completed: false },
          { step: 'in_transit', title: 'Inter-Hub Transit', desc: 'Carrier dispatch', timestamp: 'Pending', completed: false },
          { step: 'delivered', title: 'Delivered & Verified', desc: 'Open box inspection on delivery', timestamp: 'Pending', completed: false }
        ]
      };

      // Save order to localStorage
      try {
        const saved = localStorage.getItem('khetsetu_dealer_orders');
        const existing = saved ? JSON.parse(saved) : [];
        const updated = [newOrder, ...existing];
        localStorage.setItem('khetsetu_dealer_orders', JSON.stringify(updated));
      } catch (err) {
        console.error('Error saving order:', err);
      }

      setIsSubmitting(false);
      setIsPaymentModalOpen(false);

      // Open Agri-themed Order Confirmed animation modal
      setConfirmedOrderRef(newOrder);
      setIsSuccessModalOpen(true);
      setAnimStage(1); // Seed & plant growth starts 🌱

      // Stage 2: Circular Checkmark Pops (after 1.3s)
      setTimeout(() => {
        setAnimStage(2);
      }, 1300);

      // Stage 3: Text & Action buttons fade in (after 2.0s)
      setTimeout(() => {
        setAnimStage(3);
      }, 2000);
    }, 600);
  };

  return (
    <div className="min-h-screen bg-slate-50/70 pb-24 text-slate-800 font-sans">
      {/* Top Header / Navbar Banner */}
      <div className="bg-white border-b border-slate-200 sticky top-0 z-30 shadow-xs">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 py-3.5 flex items-center justify-between">
          <button
            onClick={() => navigate(-1)}
            className="flex items-center gap-2 text-slate-600 hover:text-emerald-700 font-semibold text-xs sm:text-sm transition-colors cursor-pointer"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>{lang === 'hi' ? 'पीछे जाएं' : 'Back'}</span>
          </button>

          {/* Stepper Steps (Flipkart inspired, Khet-Setu palette) */}
          <div className="flex items-center gap-2 sm:gap-6 text-xs sm:text-sm font-semibold">
            {/* Step 1: Address */}
            <div className="flex items-center gap-1.5 text-slate-500">
              <span className="w-5 h-5 rounded-full bg-emerald-100 text-emerald-700 flex items-center justify-center text-xs font-bold">
                <Check className="w-3 h-3" />
              </span>
              <span className="hidden sm:inline">{lang === 'hi' ? 'पता' : 'Address'}</span>
            </div>

            <ChevronRight className="w-3.5 h-3.5 text-slate-300" />

            {/* Step 2: Order Summary (Active) */}
            <div className="flex items-center gap-1.5 text-emerald-800 font-extrabold bg-emerald-50 px-3 py-1 rounded-full border border-emerald-200 shadow-2xs">
              <span className="w-5 h-5 rounded-full bg-emerald-700 text-white flex items-center justify-center text-xs">
                2
              </span>
              <span>{lang === 'hi' ? 'ऑर्डर सारांश' : 'Order Summary'}</span>
            </div>

            <ChevronRight className="w-3.5 h-3.5 text-slate-300" />

            {/* Step 3: Payment */}
            <div className="flex items-center gap-1.5 text-slate-400">
              <span className="w-5 h-5 rounded-full bg-slate-100 text-slate-500 flex items-center justify-center text-xs font-bold">
                3
              </span>
              <span className="hidden sm:inline">{lang === 'hi' ? 'भुगतान' : 'Payment'}</span>
            </div>
          </div>

          <div className="hidden md:flex items-center gap-1.5 text-xs text-emerald-700 font-medium bg-emerald-50/80 px-2.5 py-1 rounded-lg border border-emerald-100">
            <ShieldCheck className="w-4 h-4 text-emerald-600" />
            <span>KhetSetu Escrow Protected</span>
          </div>
        </div>
      </div>

      {/* Main Content Area */}
      <div className="max-w-6xl mx-auto px-4 sm:px-6 pt-6 grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* LEFT COLUMN: Main Summary Sections */}
        <div className="lg:col-span-8 space-y-4">

          {/* 1. DELIVER TO ADDRESS CARD */}
          <div className="bg-white rounded-2xl border border-slate-200/90 shadow-xs p-5 transition-all hover:border-slate-300">
            <div className="flex items-start justify-between gap-4">
              <div className="space-y-1.5 flex-1">
                <div className="flex items-center gap-2">
                  <span className="text-xs font-bold uppercase tracking-wider text-slate-500">
                    {lang === 'hi' ? 'डिलीवरी पता:' : 'Deliver to:'}
                  </span>
                  <span className="text-[10px] font-extrabold uppercase px-2 py-0.5 rounded-md bg-slate-100 text-slate-700 border border-slate-200">
                    {addressTag}
                  </span>
                </div>
                <div className="flex items-center gap-2 flex-wrap">
                  <h4 className="font-extrabold text-sm sm:text-base text-slate-900">
                    {receiverName}
                  </h4>
                  <span className="text-xs text-slate-500 font-medium">| {receiverPhone}</span>
                </div>
                <p className="text-xs sm:text-sm text-slate-600 leading-relaxed max-w-2xl">
                  {deliveryAddress}
                </p>
              </div>

              {/* Change Button */}
              <button
                type="button"
                onClick={() => setIsAddressModalOpen(true)}
                className="px-3.5 py-1.5 rounded-xl border border-emerald-300 text-emerald-800 bg-emerald-50/50 hover:bg-emerald-100 font-bold text-xs transition-colors shrink-0 cursor-pointer flex items-center gap-1.5"
              >
                <Edit2 className="w-3.5 h-3.5 text-emerald-700" />
                <span>{lang === 'hi' ? 'बदलें' : 'Change'}</span>
              </button>
            </div>
          </div>

          {/* 2. PRODUCT ORDER SUMMARY CARD */}
          <div className="bg-white rounded-2xl border border-slate-200/90 shadow-xs overflow-hidden">
            {/* Soft Offer/Tag Banner */}
            <div className="bg-emerald-50/70 border-b border-emerald-100/80 px-5 py-2.5 flex items-center justify-between text-xs">
              <div className="flex items-center gap-2">
                <span className="px-2 py-0.5 rounded-md bg-emerald-600 text-white font-extrabold text-[10px] tracking-wide uppercase">
                  LowestPriceDaily
                </span>
                <span className="text-emerald-900 font-semibold hidden sm:inline">
                  Direct Harvest Procurement from Verified Farmers
                </span>
              </div>
              <span className="text-emerald-700 font-bold flex items-center gap-1">
                <Sparkles className="w-3.5 h-3.5 text-emerald-600" />
                Fresh Stock
              </span>
            </div>

            <div className="p-5 sm:p-6 space-y-5">
              <div className="flex flex-col sm:flex-row items-start gap-4">
                {/* Product Image */}
                <div className="relative w-24 h-24 sm:w-28 sm:h-28 rounded-xl overflow-hidden bg-slate-100 border border-slate-200 shrink-0">
                  <img
                    src={seller.sellerPhoto || product.coverImage}
                    alt={product.name}
                    className="w-full h-full object-cover"
                  />
                  <div className="absolute top-1 left-1 bg-slate-900/70 backdrop-blur-xs text-white text-[9px] font-bold px-1.5 py-0.5 rounded">
                    {selectedUnit}
                  </div>
                </div>

                {/* Product Title & Details */}
                <div className="flex-1 space-y-2 w-full">
                  <div>
                    <h3 className="font-extrabold text-base sm:text-lg text-slate-900 leading-snug">
                      {lang === 'hi' && product.nameHi ? product.nameHi : product.name}
                    </h3>
                    <p className="text-xs text-slate-500 font-medium">
                      {seller.variety || 'Standard High Yield'} • {seller.qualityGrade || 'Grade A'}
                    </p>
                  </div>

                  {/* Rating & Assured Badge (as in screenshot) */}
                  <div className="flex items-center gap-3 flex-wrap text-xs">
                    {/* Rating Pill */}
                    <div className="flex items-center gap-1 bg-emerald-700 text-white font-extrabold px-2 py-0.5 rounded-md text-xs">
                      <span>{seller.rating || 4.1}</span>
                      <Star className="w-3 h-3 fill-white text-white" />
                    </div>
                    <span className="text-slate-500 font-medium">
                      ({(seller.reviewCount || 4102).toLocaleString()} reviews)
                    </span>

                    {/* KhetSetu Assured Badge */}
                    <div className="flex items-center gap-1 px-2 py-0.5 rounded-md bg-blue-50 text-blue-800 border border-blue-200 font-bold text-[11px]">
                      <BadgeCheck className="w-3.5 h-3.5 text-blue-600 fill-blue-100" />
                      <span>KhetSetu Assured</span>
                    </div>
                  </div>

                  {/* Price Row (Dynamic for Quintal or KG) */}
                  <div className="flex items-baseline gap-2 pt-1 flex-wrap">
                    <span className="text-xl sm:text-2xl font-black text-slate-900 flex items-center">
                      <IndianRupee className="w-4 h-4 sm:w-5 sm:h-5 text-slate-900" />
                      {pricePerUnit.toLocaleString('en-IN', { maximumFractionDigits: 2 })}
                    </span>
                    <span className="text-xs text-slate-500 font-medium">
                      per {selectedUnit === 'kg' ? 'kg' : 'quintal'}
                    </span>
                    <span className="text-xs text-slate-400 line-through ml-2">
                      ₹{Math.round(pricePerUnit * 1.15).toLocaleString('en-IN', { maximumFractionDigits: 2 })}
                    </span>
                    <span className="text-xs font-bold text-emerald-700 bg-emerald-50 px-1.5 py-0.5 rounded">
                      15% OFF
                    </span>
                  </div>

                  {/* Delivery Estimate Text */}
                  <div className="flex items-center gap-2 text-xs text-slate-700 font-semibold pt-1">
                    <Truck className="w-4 h-4 text-emerald-600" />
                    <span>
                      {lang === 'hi' ? 'डिलीवरी अनुमान:' : 'Delivery by'}{' '}
                      <span className="font-extrabold text-slate-900">{getDeliveryDateStr()}</span>
                    </span>
                  </div>
                </div>
              </div>

              {/* Quantity & Unit Selector Bar (Quintal vs KG) */}
              <div className="pt-4 border-t border-slate-100 flex items-center justify-between flex-wrap gap-4">
                <div className="flex items-center gap-3 flex-wrap">
                  <span className="text-xs font-bold text-slate-700">{lang === 'hi' ? 'मात्रा (Qty):' : 'Qty:'}</span>
                  
                  {/* Quantity Input */}
                  <div className="flex items-center border border-slate-300 rounded-xl bg-slate-50 overflow-hidden shadow-2xs">
                    <button
                      type="button"
                      onClick={() => handleQtyChange(quantity - (selectedUnit === 'kg' ? 50 : 1))}
                      className="p-2 hover:bg-slate-200 text-slate-700 transition-colors cursor-pointer"
                    >
                      <Minus className="w-3.5 h-3.5" />
                    </button>
                    <input
                      type="number"
                      value={quantity}
                      onChange={(e) => handleQtyChange(parseInt(e.target.value) || 1)}
                      className="w-16 text-center font-black text-sm text-slate-900 bg-white border-x border-slate-300 py-1 focus:outline-hidden"
                    />
                    <button
                      type="button"
                      onClick={() => handleQtyChange(quantity + (selectedUnit === 'kg' ? 50 : 1))}
                      className="p-2 hover:bg-slate-200 text-slate-700 transition-colors cursor-pointer"
                    >
                      <Plus className="w-3.5 h-3.5" />
                    </button>
                  </div>

                  {/* Unit Toggle Pill Buttons (Quintal vs KG) */}
                  <div className="flex items-center p-1 bg-slate-100 rounded-xl border border-slate-200">
                    <button
                      type="button"
                      onClick={() => handleUnitToggle('quintal')}
                      className={`px-3 py-1 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                        selectedUnit === 'quintal'
                          ? 'bg-emerald-700 text-white shadow-2xs'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      Quintal (q)
                    </button>
                    <button
                      type="button"
                      onClick={() => handleUnitToggle('kg')}
                      className={`px-3 py-1 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                        selectedUnit === 'kg'
                          ? 'bg-emerald-700 text-white shadow-2xs'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      KG (kg)
                    </button>
                  </div>
                </div>

                <div className="text-right">
                  <span className="text-xs text-slate-500">{lang === 'hi' ? 'उप-योग:' : 'Item Total:'} </span>
                  <span className="text-base font-extrabold text-slate-900">
                    ₹{cropSubtotal.toLocaleString()}
                  </span>
                </div>
              </div>
            </div>
          </div>

          {/* 3. EMAIL REQUIREMENT CARD */}
          <div className="bg-white rounded-2xl border border-slate-200/90 shadow-xs p-4 flex items-center justify-between gap-4">
            <div className="flex items-center gap-3">
              <div className="w-9 h-9 rounded-xl bg-slate-100 text-slate-600 flex items-center justify-center shrink-0">
                <Mail className="w-4 h-4" />
              </div>
              <div>
                <p className="text-xs sm:text-sm font-semibold text-slate-800">
                  {userEmail
                    ? `${lang === 'hi' ? 'सूचना ईमेल:' : 'Order updates email:'} ${userEmail}`
                    : (lang === 'hi' ? 'डिलीवरी अपडेट के लिए ईमेल आईडी आवश्यक है' : 'Email ID required for delivery updates')}
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={() => setIsEmailModalOpen(true)}
              className="text-xs font-bold text-emerald-700 hover:text-emerald-800 hover:underline cursor-pointer shrink-0"
            >
              {userEmail ? (lang === 'hi' ? 'संपादित करें' : 'Edit Email') : (lang === 'hi' ? 'ईमेल जोड़ें' : 'Add Email')}
            </button>
          </div>

          {/* 4. OPEN BOX DELIVERY / QUALITY INSPECTION ASSURANCE CARD */}
          <div className="bg-white rounded-2xl border border-amber-200/80 shadow-xs p-5 bg-gradient-to-r from-amber-50/40 via-white to-emerald-50/30">
            <div className="flex items-start gap-3.5">
              <div className="w-10 h-10 rounded-xl bg-amber-100 text-amber-800 flex items-center justify-center shrink-0 font-bold">
                <Package className="w-5 h-5 text-amber-700" />
              </div>
              <div className="space-y-1 flex-1">
                <div className="flex items-center gap-2">
                  <h4 className="font-extrabold text-sm text-slate-900">
                    {lang === 'hi' ? 'ओपन बॉक्स क्वालिटी डिलीवरी का आश्वासन' : 'Rest assured with Open Box Quality Inspection Delivery'}
                  </h4>
                </div>
                <p className="text-xs text-slate-600 leading-relaxed">
                  {lang === 'hi'
                    ? 'डिलीवरी एजेंट आपके सामने पैकेट खोलेगा ताकि आप फसल की गुणवत्ता, नमी प्रतिशत और वजन की पुष्टि कर सकें। सही पाए जाने पर ही OTP शेयर करें।'
                    : 'Delivery agent will open the package so you can check for correct product quality grade, moisture content, damage or missing weight. Share OTP to accept delivery.'}
                </p>
                <button
                  type="button"
                  onClick={() => setIsOpenBoxModalOpen(true)}
                  className="text-xs font-bold text-emerald-700 hover:underline flex items-center gap-1 pt-1 cursor-pointer"
                >
                  <span>{lang === 'hi' ? 'क्यों?' : 'Why?'}</span>
                  <HelpCircle className="w-3.5 h-3.5 text-emerald-600" />
                </button>
              </div>
            </div>
          </div>

        </div>

        {/* RIGHT COLUMN: PRICE DETAILS SUMMARY PANEL */}
        <div className="lg:col-span-4 space-y-4">
          <div className="bg-white rounded-2xl border border-slate-200/90 shadow-md p-5 sticky top-20 space-y-5">
            <h3 className="font-black text-base text-slate-900 border-b border-slate-100 pb-3 uppercase tracking-wide text-xs text-slate-500">
              {lang === 'hi' ? 'मूल्य विवरण (Price Details)' : 'Price Details'}
            </h3>

            {/* Price Table Items */}
            <div className="space-y-3 text-xs sm:text-sm">
              <div className="flex justify-between text-slate-600">
                <span>{lang === 'hi' ? 'फसल की कीमत (MRP incl. taxes)' : 'MRP (incl. of all taxes)'}</span>
                <span className="font-bold text-slate-900">₹{cropSubtotal.toLocaleString()}</span>
              </div>

              <div className="flex justify-between text-slate-600">
                <span className="flex items-center gap-1">
                  <span>{lang === 'hi' ? 'हब हैंडलिंग शुल्क' : 'Hub Handling Fees'}</span>
                  <span className="text-[10px] bg-slate-100 px-1 rounded text-slate-500">₹35/q</span>
                </span>
                <span className="font-semibold text-slate-900">₹{hubHandlingFee.toLocaleString()}</span>
              </div>

              <div className="flex justify-between text-slate-600">
                <span className="flex items-center gap-1">
                  <span>{lang === 'hi' ? 'परिवहन लॉजिस्टिक्स शुल्क' : 'Logistics & Freight'}</span>
                  <span className="text-[10px] bg-slate-100 px-1 rounded text-slate-500">₹95/q</span>
                </span>
                <span className="font-semibold text-slate-900">₹{logisticsFee.toLocaleString()}</span>
              </div>

              <div className="flex justify-between text-slate-600">
                <span className="flex items-center gap-1">
                  <span>{lang === 'hi' ? 'प्लेटफॉर्म शुल्क' : 'Platform Fees'}</span>
                </span>
                <span className="font-semibold text-slate-900">₹{platformFee}</span>
              </div>

              <div className="flex justify-between text-slate-600">
                <span>{lang === 'hi' ? 'कृषि टैक्स / GST (2.5%)' : 'Agri Tax / GST (2.5%)'}</span>
                <span className="font-semibold text-slate-900">₹{tax.toLocaleString()}</span>
              </div>

              {/* Total Amount Row */}
              <div className="pt-3 border-t border-dashed border-slate-300 flex justify-between items-center font-black text-base text-slate-900">
                <span>{lang === 'hi' ? 'कुल राशि (Total Amount)' : 'Total Amount'}</span>
                <span className="text-xl font-black text-emerald-800">
                  ₹{totalAmount.toLocaleString()}
                </span>
              </div>
            </div>

            {/* Safe Payment Guarantee Box */}
            <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200/80 flex items-start gap-3">
              <ShieldCheck className="w-5 h-5 text-emerald-600 shrink-0 mt-0.5" />
              <p className="text-[11px] text-slate-600 leading-snug font-medium">
                {lang === 'hi'
                  ? 'सुरक्षित भुगतान। एस्क्रो खाता सुरक्षा। 100% प्रामाणिक ग्रेड फसल।'
                  : 'Safe and secure payments via Escrow. Quality guarantee. 100% Authentic verified products.'}
              </p>
            </div>

            {/* Main Action Bar Button */}
            <div className="pt-2">
              <button
                type="button"
                onClick={() => setIsPaymentModalOpen(true)}
                className="w-full py-4 px-6 rounded-xl bg-emerald-700 hover:bg-emerald-800 active:scale-98 text-white font-extrabold text-sm shadow-lg shadow-emerald-700/25 transition-all flex items-center justify-center gap-2 cursor-pointer uppercase tracking-wider"
              >
                <span>{lang === 'hi' ? 'आगे बढ़ें (Continue)' : 'Continue to Payment'}</span>
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* STICKY BOTTOM BAR FOR MOBILE SCREENS */}
      <div className="lg:hidden fixed bottom-0 left-0 right-0 bg-white border-t border-slate-200 p-3 px-4 z-30 shadow-2xl flex items-center justify-between">
        <div>
          <span className="text-xs text-slate-500 font-medium block">Total Payable</span>
          <span className="text-lg font-black text-slate-900">₹{totalAmount.toLocaleString()}</span>
        </div>

        <button
          type="button"
          onClick={() => setIsPaymentModalOpen(true)}
          className="py-3 px-8 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white font-black text-xs sm:text-sm shadow-md transition-all cursor-pointer uppercase tracking-wide"
        >
          {lang === 'hi' ? 'आगे बढ़ें' : 'Continue'}
        </button>
      </div>

      {/* =================================================================== */}
      {/* MODAL 1: CHANGE ADDRESS MODAL */}
      {/* =================================================================== */}
      {isAddressModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs animate-in fade-in duration-200">
          <div className="bg-white rounded-3xl max-w-md w-full p-6 shadow-2xl border border-slate-200 space-y-4">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <h3 className="font-extrabold text-base text-slate-900 flex items-center gap-2">
                <MapPin className="w-5 h-5 text-emerald-700" />
                <span>{lang === 'hi' ? 'डिलीवरी पता बदलें' : 'Update Delivery Address'}</span>
              </h3>
              <button
                onClick={() => setIsAddressModalOpen(false)}
                className="text-slate-400 hover:text-slate-700 p-1 rounded-full cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSaveAddress} className="space-y-4">
              <div>
                <label className="text-xs font-bold text-slate-700 block mb-1">
                  {lang === 'hi' ? 'प्राप्तकर्ता का नाम' : 'Full Receiver Name'}
                </label>
                <input
                  type="text"
                  value={receiverName}
                  onChange={(e) => setReceiverName(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-xs font-semibold focus:outline-hidden focus:border-emerald-600"
                  required
                />
              </div>

              <div>
                <label className="text-xs font-bold text-slate-700 block mb-1">
                  {lang === 'hi' ? 'मोबाइल नंबर' : 'Phone Number'}
                </label>
                <input
                  type="text"
                  value={receiverPhone}
                  onChange={(e) => setReceiverPhone(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-xs font-semibold focus:outline-hidden focus:border-emerald-600"
                  required
                />
              </div>

              <div>
                <label className="text-xs font-bold text-slate-700 block mb-1">
                  {lang === 'hi' ? 'पता टैग' : 'Address Type Tag'}
                </label>
                <div className="flex gap-2">
                  {['HOME', 'WAREHOUSE', 'MANDI'].map((tag) => (
                    <button
                      key={tag}
                      type="button"
                      onClick={() => setAddressTag(tag)}
                      className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                        addressTag === tag
                          ? 'bg-emerald-700 text-white shadow-2xs'
                          : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                      }`}
                    >
                      {tag}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <label className="text-xs font-bold text-slate-700 block mb-1">
                  {lang === 'hi' ? 'पूरा डिलीवरी पता' : 'Complete Delivery Address'}
                </label>
                <textarea
                  rows={3}
                  value={deliveryAddress}
                  onChange={(e) => setDeliveryAddress(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-xs font-medium focus:outline-hidden focus:border-emerald-600"
                  required
                />
              </div>

              <div className="pt-2 flex justify-end gap-3">
                <button
                  type="button"
                  onClick={() => setIsAddressModalOpen(false)}
                  className="px-4 py-2 rounded-xl text-xs font-bold text-slate-600 hover:bg-slate-100 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 rounded-xl text-xs font-extrabold bg-emerald-700 hover:bg-emerald-800 text-white shadow-md cursor-pointer"
                >
                  Save Address
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* =================================================================== */}
      {/* MODAL 2: ADD/EDIT EMAIL MODAL */}
      {/* =================================================================== */}
      {isEmailModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs animate-in fade-in duration-200">
          <div className="bg-white rounded-3xl max-w-sm w-full p-6 shadow-2xl border border-slate-200 space-y-4">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <h3 className="font-extrabold text-base text-slate-900 flex items-center gap-2">
                <Mail className="w-5 h-5 text-emerald-700" />
                <span>{lang === 'hi' ? 'ईमेल विवरण अपडेट करें' : 'Delivery Email Notice'}</span>
              </h3>
              <button
                onClick={() => setIsEmailModalOpen(false)}
                className="text-slate-400 hover:text-slate-700 p-1 rounded-full cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSaveEmail} className="space-y-4">
              <div>
                <label className="text-xs font-bold text-slate-700 block mb-1">
                  {lang === 'hi' ? 'ईमेल पता दर्ज करें' : 'Enter Email Address'}
                </label>
                <input
                  type="email"
                  value={emailInput}
                  onChange={(e) => setEmailInput(e.target.value)}
                  placeholder="e.g. buyer@agri-trade.com"
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-xs font-semibold focus:outline-hidden focus:border-emerald-600"
                  required
                />
              </div>

              <div className="pt-2 flex justify-end gap-3">
                <button
                  type="button"
                  onClick={() => setIsEmailModalOpen(false)}
                  className="px-4 py-2 rounded-xl text-xs font-bold text-slate-600 hover:bg-slate-100 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 rounded-xl text-xs font-extrabold bg-emerald-700 hover:bg-emerald-800 text-white shadow-md cursor-pointer"
                >
                  Save Email
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* =================================================================== */}
      {/* MODAL 3: OPEN BOX DELIVERY WHY EXPLAINER */}
      {/* =================================================================== */}
      {isOpenBoxModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs animate-in fade-in duration-200">
          <div className="bg-white rounded-3xl max-w-md w-full p-6 shadow-2xl border border-slate-200 space-y-4">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <h3 className="font-extrabold text-base text-slate-900 flex items-center gap-2">
                <Package className="w-5 h-5 text-amber-600" />
                <span>{lang === 'hi' ? 'ओपन बॉक्स जांच क्यों?' : 'Why Open Box Inspection?'}</span>
              </h3>
              <button
                onClick={() => setIsOpenBoxModalOpen(false)}
                className="text-slate-400 hover:text-slate-700 p-1 rounded-full cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="space-y-3 text-xs text-slate-600 leading-relaxed">
              <p>
                <strong>KhetSetu Quality Guarantee:</strong> To eliminate disputes regarding crop grade, moisture percentage, or transit damage, our logistics partners perform mandatory open-box verification upon delivery.
              </p>
              <ul className="space-y-1.5 list-disc pl-4 text-slate-700 font-medium">
                <li>Check bag count & verified scale weight.</li>
                <li>Inspect crop grade & moisture test certificate.</li>
                <li>Share 4-digit OTP only after physical approval.</li>
              </ul>
              <div className="p-3 bg-emerald-50 text-emerald-900 font-semibold rounded-xl border border-emerald-200 text-[11px]">
                Your funds remain safely held in KhetSetu Escrow until delivery OTP verification is confirmed.
              </div>
            </div>

            <div className="pt-2 flex justify-end">
              <button
                type="button"
                onClick={() => setIsOpenBoxModalOpen(false)}
                className="px-5 py-2 rounded-xl text-xs font-extrabold bg-slate-900 text-white cursor-pointer"
              >
                Understood
              </button>
            </div>
          </div>
        </div>
      )}

      {/* =================================================================== */}
      {/* MODAL 4: PAYMENT SELECTION STEP MODAL */}
      {/* =================================================================== */}
      {isPaymentModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs animate-in fade-in duration-200">
          <div className="bg-white rounded-3xl max-w-lg w-full p-6 shadow-2xl border border-slate-200 space-y-5 animate-in zoom-in-95 duration-150">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div>
                <h3 className="font-extrabold text-lg text-slate-900">
                  {lang === 'hi' ? 'सुरक्षित भुगतान की पुष्टि करें' : 'Select Payment Method'}
                </h3>
                <p className="text-xs text-slate-500">Step 3 of 3 • KhetSetu Escrow Protected</p>
              </div>
              <button
                onClick={() => setIsPaymentModalOpen(false)}
                className="text-slate-400 hover:text-slate-700 p-1 rounded-full cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Amount Banner */}
            <div className="bg-emerald-50 p-4 rounded-2xl border border-emerald-200 flex items-center justify-between">
              <div>
                <span className="text-xs text-emerald-800 font-semibold block">Total Amount Payable</span>
                <span className="text-2xl font-black text-emerald-900">₹{totalAmount.toLocaleString()}</span>
              </div>
              <div className="text-right text-xs text-emerald-700 font-bold">
                <span>{quantity} {selectedUnit}</span>
              </div>
            </div>

            {/* Payment Options List */}
            <div className="space-y-3">
              {/* Option 1: Escrow Bank Lock */}
              <label
                className={`flex items-start gap-3 p-3.5 rounded-xl border-2 transition-all cursor-pointer ${
                  paymentMethod === 'escrow'
                    ? 'border-emerald-600 bg-emerald-50/40'
                    : 'border-slate-200 hover:border-slate-300'
                }`}
              >
                <input
                  type="radio"
                  name="payment"
                  checked={paymentMethod === 'escrow'}
                  onChange={() => setPaymentMethod('escrow')}
                  className="mt-1 accent-emerald-700"
                />
                <div className="space-y-0.5">
                  <div className="flex items-center gap-2">
                    <span className="font-extrabold text-xs text-slate-900">
                      KhetSetu Smart Mandi Escrow (Recommended)
                    </span>
                    <span className="bg-emerald-700 text-white text-[9px] font-black px-1.5 py-0.5 rounded uppercase">
                      Instant Lock
                    </span>
                  </div>
                  <p className="text-[11px] text-slate-500">
                    Funds remain in escrow. Payment is released to farmer only after delivery & OTP approval.
                  </p>
                </div>
              </label>

              {/* Option 2: UPI */}
              <label
                className={`flex items-start gap-3 p-3.5 rounded-xl border-2 transition-all cursor-pointer ${
                  paymentMethod === 'upi'
                    ? 'border-emerald-600 bg-emerald-50/40'
                    : 'border-slate-200 hover:border-slate-300'
                }`}
              >
                <input
                  type="radio"
                  name="payment"
                  checked={paymentMethod === 'upi'}
                  onChange={() => setPaymentMethod('upi')}
                  className="mt-1 accent-emerald-700"
                />
                <div className="space-y-0.5">
                  <span className="font-extrabold text-xs text-slate-900">
                    UPI / QR Code (GPay, PhonePe, Paytm, BHIM)
                  </span>
                  <p className="text-[11px] text-slate-500">Instant transfer via registered UPI VPA.</p>
                </div>
              </label>

              {/* Option 3: Netbanking */}
              <label
                className={`flex items-start gap-3 p-3.5 rounded-xl border-2 transition-all cursor-pointer ${
                  paymentMethod === 'netbanking'
                    ? 'border-emerald-600 bg-emerald-50/40'
                    : 'border-slate-200 hover:border-slate-300'
                }`}
              >
                <input
                  type="radio"
                  name="payment"
                  checked={paymentMethod === 'netbanking'}
                  onChange={() => setPaymentMethod('netbanking')}
                  className="mt-1 accent-emerald-700"
                />
                <div className="space-y-0.5">
                  <span className="font-extrabold text-xs text-slate-900">
                    Corporate Netbanking / RTGS / NEFT
                  </span>
                  <p className="text-[11px] text-slate-500">For commercial bulk procurement transfers.</p>
                </div>
              </label>
            </div>

            {/* Submit Button */}
            <div className="pt-3 border-t border-slate-100 flex justify-end gap-3">
              <button
                type="button"
                onClick={() => setIsPaymentModalOpen(false)}
                className="px-4 py-2.5 rounded-xl text-xs font-bold text-slate-600 hover:bg-slate-100 cursor-pointer"
              >
                Back
              </button>
              <button
                type="button"
                disabled={isSubmitting}
                onClick={handleConfirmOrder}
                className="px-6 py-3 rounded-xl text-xs font-black bg-emerald-700 hover:bg-emerald-800 text-white shadow-lg flex items-center gap-2 cursor-pointer disabled:opacity-50"
              >
                {isSubmitting ? (
                  <span>Processing...</span>
                ) : (
                  <>
                    <CheckCircle2 className="w-4 h-4 text-emerald-300" />
                    <span>Pay & Confirm Order</span>
                  </>
                )}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* =================================================================== */}
      {/* MODAL 5: AGRI-THEMED SEED GROWING -> CHECKMARK ORDER CONFIRMED MODAL */}
      {/* =================================================================== */}
      {isSuccessModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/80 backdrop-blur-md animate-in fade-in duration-300">
          <div className="bg-white rounded-3xl max-w-md w-full p-8 shadow-2xl border border-emerald-100 text-center space-y-6 relative overflow-hidden animate-in zoom-in-95 duration-200">
            
            {/* Background Soft Glow */}
            <div className="absolute -top-24 -left-24 w-48 h-48 bg-emerald-100/60 rounded-full blur-2xl pointer-events-none" />
            <div className="absolute -bottom-24 -right-24 w-48 h-48 bg-amber-100/60 rounded-full blur-2xl pointer-events-none" />

            {/* Payment Successful Badge */}
            <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-emerald-100 text-emerald-800 text-xs font-black uppercase tracking-wider">
              <Sparkles className="w-3.5 h-3.5 text-emerald-600" />
              <span>{lang === 'hi' ? 'भुगतान सफल' : 'Payment Successful'}</span>
            </div>

            {/* ANIMATION CONTAINER: SEED -> PLANT GROWTH -> CHECKMARK */}
            <div className="relative flex items-center justify-center py-2">
              {/* Outer pulsing ring */}
              <div className="absolute w-36 h-36 rounded-full bg-emerald-500/20 animate-ring-glow pointer-events-none" />
              <div className="absolute w-28 h-28 rounded-full bg-emerald-500/30 animate-pulse-slow pointer-events-none" />

              {/* Central Circle */}
              <div className="w-28 h-28 sm:w-32 sm:h-32 rounded-full bg-gradient-to-b from-emerald-500 via-emerald-600 to-emerald-700 text-white flex items-center justify-center relative shadow-2xl overflow-hidden border-4 border-white">
                
                {/* Stage 1: Seed Growing into Plant 🌱 */}
                <div className="relative flex flex-col items-center justify-center animate-sprout">
                  <svg
                    viewBox="0 0 64 64"
                    className="w-16 h-16 fill-none stroke-current text-white"
                    strokeWidth="3.5"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  >
                    {/* Soil Base */}
                    <path d="M12 52h40" className="stroke-emerald-200" strokeWidth="4" />
                    {/* Growing Stem */}
                    <path d="M32 52V24" className="stroke-white" />
                    {/* Left Leaf */}
                    <path d="M32 36C22 34 18 24 20 18c6 0 12 6 12 18z" className="fill-emerald-200/90 text-emerald-200 stroke-white" />
                    {/* Right Leaf */}
                    <path d="M32 30C42 28 46 18 44 12c-6 0-12 6-12 18z" className="fill-emerald-100 text-emerald-100 stroke-white" />
                    {/* Golden Sprout Bud */}
                    <circle cx="32" cy="18" r="3.5" className="fill-amber-300 stroke-amber-100" />
                  </svg>
                </div>

                {/* Stage 2 & 3: Circular Checkmark Pop ✓ */}
                {animStage >= 2 && (
                  <div className="absolute inset-0 flex items-center justify-center bg-emerald-600/95 backdrop-blur-xs animate-check-pop">
                    <div className="w-16 h-16 rounded-full bg-white text-emerald-700 flex items-center justify-center shadow-lg transform">
                      <Check className="w-10 h-10 stroke-[3.5]" />
                    </div>
                  </div>
                )}
              </div>
            </div>

            {/* Stage 3: Text & Actions */}
            <div className={`space-y-4 transition-all duration-500 ${animStage >= 3 ? 'opacity-100 translate-y-0' : 'opacity-0 translate-y-4'}`}>
              <div>
                <h2 className="text-2xl font-black text-slate-900 tracking-tight">
                  {lang === 'hi' ? 'ऑर्डर की पुष्टि हो गई!' : 'Order Confirmed!'}
                </h2>
                <p className="text-xs sm:text-sm text-slate-600 font-medium mt-1">
                  {lang === 'hi'
                    ? 'आपका ऑर्डर सफलतापूर्वक दर्ज कर लिया गया है।'
                    : 'Your order has been successfully placed.'}
                </p>
              </div>

              {/* Order Reference Pill */}
              {confirmedOrderRef && (
                <div className="bg-slate-50 border border-slate-200 rounded-2xl p-4 text-xs text-left space-y-2 font-medium text-slate-600">
                  <div className="flex justify-between items-center">
                    <span className="text-slate-500 font-semibold">Order ID:</span>
                    <span className="font-mono font-black text-slate-900 text-xs bg-slate-200/80 px-2 py-0.5 rounded">
                      {confirmedOrderRef.orderId}
                    </span>
                  </div>
                  <div className="flex justify-between items-center">
                    <span className="text-slate-500 font-semibold">Total Paid:</span>
                    <span className="font-extrabold text-emerald-800 text-sm">
                      ₹{confirmedOrderRef.costs?.totalAmount?.toLocaleString()}
                    </span>
                  </div>
                  <div className="flex justify-between items-center text-[11px] text-slate-500 pt-1.5 border-t border-slate-200/60">
                    <span>Estimated Delivery:</span>
                    <span className="font-bold text-slate-800">{getDeliveryDateStr()}</span>
                  </div>
                </div>
              )}

              {/* Action Buttons */}
              <div className="pt-2 space-y-2">
                <button
                  type="button"
                  onClick={() => navigate('/dealer/orders', { state: { newOrderId: confirmedOrderRef?.orderId } })}
                  className="w-full py-3.5 px-6 rounded-xl bg-emerald-700 hover:bg-emerald-800 active:scale-98 text-white font-extrabold text-xs sm:text-sm shadow-lg shadow-emerald-700/20 transition-all flex items-center justify-center gap-2 cursor-pointer"
                >
                  <span>{lang === 'hi' ? 'ऑर्डर ट्रैकिंग देखें' : 'View Order Details & Track'}</span>
                  <ChevronRight className="w-4 h-4" />
                </button>

                <button
                  type="button"
                  onClick={() => navigate('/dealer/products')}
                  className="w-full py-2.5 px-6 rounded-xl text-slate-600 hover:text-slate-900 font-bold text-xs hover:bg-slate-100 transition-colors cursor-pointer"
                >
                  {lang === 'hi' ? 'खरीदारी जारी रखें' : 'Continue Shopping'}
                </button>
              </div>
            </div>

          </div>
        </div>
      )}
    </div>
  );
}
