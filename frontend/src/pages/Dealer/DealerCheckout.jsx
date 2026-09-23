import React, { useState, useEffect } from 'react';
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
  AlertCircle,
  Warehouse,
  User,
  ShoppingCart,
  Trash2
} from 'lucide-react';
import IndianRupee from '../../components/icons/IndianRupee';
import { apiFetch, apiClient } from '../../utils/apiClient';
import { fetchUserCart, updateCartItemService, removeFromCartService } from '../../utils/cartService';
import { resolveSellerName, resolveOriginHub, resolveHubAddress } from '../../utils/sellerHubResolver';

export default function DealerCheckout() {
  const location = useLocation();
  const navigate = useNavigate();
  const context = useOutletContext() || {};
  const lang = context.lang || 'en';

  // State for Real-Time Cart Items
  const [checkoutItems, setCheckoutItems] = useState([]);
  const [isLoadingCart, setIsLoadingCart] = useState(true);

  // Address & Receiver Info State
  const [deliveryAddress, setDeliveryAddress] = useState('');
  const [addressData, setAddressData] = useState(null);
  const [receiverName, setReceiverName] = useState('');
  const [receiverPhone, setReceiverPhone] = useState('');
  const [userEmail, setUserEmail] = useState('');
  const [addressTag, setAddressTag] = useState('PRIMARY');
  const [isAddressModalOpen, setIsAddressModalOpen] = useState(false);
  const [assignedHub, setAssignedHub] = useState(null);
  const [isLoadingHub, setIsLoadingHub] = useState(false);

  // Modal & Form States
  const [isEmailModalOpen, setIsEmailModalOpen] = useState(false);
  const [emailInput, setEmailInput] = useState('');
  const [isOpenBoxModalOpen, setIsOpenBoxModalOpen] = useState(false);

  // Payment Step Modal & State
  const [isPaymentModalOpen, setIsPaymentModalOpen] = useState(false);
  const [paymentMethod, setPaymentMethod] = useState('escrow'); // 'escrow' | 'upi' | 'netbanking'
  const [isSubmitting, setIsSubmitting] = useState(false);

  // Order Confirmed Agri Animation State
  const [isSuccessModalOpen, setIsSuccessModalOpen] = useState(false);
  const [animStage, setAnimStage] = useState(0); // 0: hidden, 1: seed/sprout growth, 2: checkmark pop, 3: text & buttons
  const [confirmedOrderRef, setConfirmedOrderRef] = useState(null);

  // Error state for API failure / incomplete profile
  const [orderError, setOrderError] = useState(null);

  // Load Real-Time User Profile & Real-Time Cart Data
  useEffect(() => {
    async function loadData() {
      setIsLoadingCart(true);

      // 1. Fetch Real-Time Logged-in User Profile from API & localStorage
      try {
        let storedProfile = null;
        try {
          const raw = localStorage.getItem('khetsetu_user_profile') || localStorage.getItem('khetsetu_profile_data');
          if (raw) storedProfile = JSON.parse(raw);
        } catch (e) {}

        const profRes = await apiFetch('/api/profile/me');
        if (profRes.ok) {
          const profJson = await profRes.json();
          const pData = profJson.roleProfile || storedProfile?.profileData || {};
          const uData = profJson.user || storedProfile?.user || {};

          const name = pData.fullName || pData.companyName || uData.name || storedProfile?.profileData?.companyName || 'Registered Dealer';
          setReceiverName(name);

          const phone = uData.phone || pData.phone || storedProfile?.phone || '';
          setReceiverPhone(phone);

          const email = uData.email || pData.email || storedProfile?.email || '';
          setUserEmail(email);
          setEmailInput(email);

          if (pData.address && (pData.address.addressLine || pData.address.district)) {
            setAddressData(pData.address);
            const addr = pData.address.addressLine
              ? `${pData.address.addressLine}, ${pData.address.village || ''}, ${pData.address.district || ''}, ${pData.address.state || ''} ${pData.address.pincode || ''}`
              : `${pData.address.district}, ${pData.address.state || 'Odisha'}`;
            setDeliveryAddress(addr);
          } else {
            setDeliveryAddress('Central Logistics Warehouse Hub, Khordha, Odisha - 751001');
          }
        } else if (storedProfile) {
          const pData = storedProfile.profileData || {};
          const name = pData.companyName || pData.fullName || storedProfile.phone || 'Registered Dealer';
          setReceiverName(name);
          setReceiverPhone(storedProfile.phone || '');
          setUserEmail(pData.email || '');
          setEmailInput(pData.email || '');
          if (pData.address?.addressLine) {
            setAddressData(pData.address);
            setDeliveryAddress(`${pData.address.addressLine}, ${pData.address.district || ''}, ${pData.address.state || ''}`);
          } else {
            setDeliveryAddress('Central Logistics Warehouse Hub, Khordha, Odisha - 751001');
          }
        } else {
          setReceiverName('Registered Dealer');
          setReceiverPhone('Logged-in User');
          setDeliveryAddress('Central Logistics Hub, Khordha, Odisha');
        }
      } catch (err) {
        console.warn('Profile fetch fallback:', err.message);
      }

      // 2. Load Cart Data with Direct Real-Time Relation to Cart Drawer & Backend Storage
      const stateData = location.state || {};
      const normalizeList = (items) =>
        (items || []).map((i) => {
          const listing = typeof i.cropListingId === 'object' && i.cropListingId !== null ? i.cropListingId : null;
          const sellerObj = listing && listing.sellerId ? listing.sellerId : (typeof i.sellerId === 'object' ? i.sellerId : null);
          const hubObj = typeof i.originHubId === 'object' ? i.originHubId : null;

          const realSellerName = sellerObj
            ? (sellerObj.companyName || sellerObj.fullName || sellerObj.name)
            : (i.sellerName && i.sellerName !== 'Verified Seller' && i.sellerName !== 'Farmer Owner' && i.sellerName !== 'Verified Farmer' ? i.sellerName : null);

          const realOriginHub = hubObj
            ? (hubObj.hubName || (hubObj.address?.district ? `${hubObj.address.district} Regional Mandi Hub` : null))
            : (i.originHub && i.originHub !== 'Local Hub' && i.originHub !== 'Central Hub' && i.originHub !== 'Central Mandi Hub' ? i.originHub : null);

          const rawCropName = (listing && listing.cropName) || i.cropName || i.name || 'Fresh Produce';
          let cleanCropName = rawCropName;
          let extractedVariety = (listing && listing.variety) || i.variety || 'Grade A Standard';

          if (rawCropName.includes('(') && rawCropName.includes(')')) {
            const parts = rawCropName.split('(');
            cleanCropName = parts[0].trim();
            const insideParen = parts[1].replace(')', '').trim();
            if (insideParen && (extractedVariety === 'Grade A Standard' || !extractedVariety)) {
              extractedVariety = insideParen;
            }
          }

          const pricePerUnit = (listing && listing.pricePerUnit) || Number(i.pricePerUnit) || 0;
          const coverImage = (listing && listing.images && listing.images.length > 0)
            ? listing.images[0]
            : (i.coverImage || i.image || 'https://images.unsplash.com/photo-1592924357228-91a4daadcfea?auto=format&fit=crop&w=800&q=80');

          const qty = Number(i.quantity) || 1;
          const availQty = listing ? listing.availableQuantity : (i.availableQuantity !== undefined ? i.availableQuantity : (i.stockAlert?.availableQuantity ?? i.availableQuantitySnapshot ?? 500));
          const listingStatus = listing ? listing.status : (i.stockAlert?.listingStatus || 'active');
          const isSoldOut = listingStatus === 'sold_out' || availQty <= 0;
          const isInsufficient = !isSoldOut && qty > availQty;
          const itemUnit = ((i.unit || (listing && listing.unit) || 'quintal').toString()).toLowerCase().trim();
          const targetId = listing ? listing._id : (i.id || i.cropListingId || i._id);
          const resolvedSellerId = (sellerObj && (sellerObj._id || sellerObj)) || (listing && (listing.sellerId?._id || listing.sellerId)) || (typeof i.sellerId === 'object' ? i.sellerId?._id : i.sellerId) || null;

          return {
            id: targetId,
            cropListingId: targetId,
            sellerId: resolvedSellerId,
            cropName: cleanCropName,
            cropNameHi: i.cropNameHi || cleanCropName,
            variety: extractedVariety,
            category: (listing && listing.category) || i.category || 'veggies',
            coverImage,
            pricePerUnit,
            quantity: qty,
            unit: itemUnit,
            sellerName: realSellerName || resolveSellerName(i.sellerName, cleanCropName, i.sellerRole),
            sellerRole: (listing && listing.sellerRole) || i.sellerRole || 'farmer',
            originHub: realOriginHub || resolveOriginHub(i.originHub, cleanCropName),
            originHubId: hubObj || i.originHubId,
            qualityGrade: (listing && listing.qualityGrade) || i.qualityGrade || 'Grade A Verified',
            availableQuantity: availQty,
            isInsufficient,
            isSoldOut,
            listingStatus
          };
        });

      if (stateData.isDirectBuy && stateData.product && stateData.seller) {
        // Explicit Direct Buy Now single item flow
        const cropName = stateData.product.name || 'Fresh Produce';
        const singleItem = {
          id: stateData.seller.sellerListingId || stateData.product.id,
          cropListingId: stateData.seller.sellerListingId || stateData.product.id,
          sellerId: stateData.seller.sellerId || stateData.seller.userId || stateData.product.sellerId || null,
          cropName,
          cropNameHi: stateData.product.nameHi || stateData.product.name,
          variety: stateData.seller.variety || 'Grade A Standard',
          category: stateData.product.category || 'veggies',
          coverImage: stateData.seller.sellerPhoto || stateData.product.coverImage,
          pricePerUnit: Number(stateData.seller.pricePerUnit) || 0,
          quantity: Number(stateData.orderQuantity || stateData.quantity) || 1,
          unit: stateData.unit || stateData.seller.unit || 'quintal',
          sellerName: resolveSellerName(stateData.seller.sellerName, cropName, stateData.seller.sellerRole),
          sellerRole: stateData.seller.sellerRole || 'farmer',
          originHub: resolveOriginHub(stateData.seller.originHub, cropName),
          qualityGrade: stateData.seller.qualityGrade || 'Grade A+',
          availableQuantity: stateData.seller.availableQuantity !== undefined ? Number(stateData.seller.availableQuantity) : 500,
          isInsufficient: false,
          isSoldOut: false,
          listingStatus: 'active'
        };
        setCheckoutItems([singleItem]);
        setIsLoadingCart(false);
      } else if (Array.isArray(context.cart)) {
        // Live context.cart is the single source of truth (shared directly with Cart Drawer)
        setCheckoutItems(normalizeList(context.cart));
        setIsLoadingCart(false);
      } else {
        // Fallback load from API / Local Cart if context.cart is undefined
        try {
          const cartRes = await fetchUserCart();
          if (cartRes?.cart?.items && Array.isArray(cartRes.cart.items)) {
            setCheckoutItems(normalizeList(cartRes.cart.items));
          } else {
            setCheckoutItems([]);
          }
        } catch (err) {
          console.warn('Cart load error:', err.message);
          setCheckoutItems([]);
        }
        setIsLoadingCart(false);
      }
    }

    loadData();
  }, [location.state, context.cart]);

  // Dynamically Resolve Authentic Mandi Hub from MongoDB for Buyer's Delivery Address
  useEffect(() => {
    let isCancelled = false;
    async function resolveHub() {
      if (!deliveryAddress || typeof deliveryAddress !== 'string' || deliveryAddress.trim().length === 0) return;
      setIsLoadingHub(true);
      try {
        let queryParams = `address=${encodeURIComponent(deliveryAddress.trim())}`;
        if (addressData) {
          if (addressData.pincode) queryParams += `&pincode=${encodeURIComponent(addressData.pincode)}`;
          if (addressData.district) queryParams += `&district=${encodeURIComponent(addressData.district)}`;
          if (addressData.state) queryParams += `&state=${encodeURIComponent(addressData.state)}`;
          if (addressData.coordinates && addressData.coordinates.length >= 2) {
            queryParams += `&lng=${encodeURIComponent(addressData.coordinates[0])}&lat=${encodeURIComponent(addressData.coordinates[1])}`;
          } else if (addressData.location?.coordinates && addressData.location.coordinates.length >= 2) {
            queryParams += `&lng=${encodeURIComponent(addressData.location.coordinates[0])}&lat=${encodeURIComponent(addressData.location.coordinates[1])}`;
          }
        }

        const res = await apiFetch(`/api/orders/nearest-hub?${queryParams}`);
        if (res.ok) {
          const data = await res.json();
          if (data.success && data.hub && !isCancelled) {
            setAssignedHub(data.hub);
          }
        }
      } catch (err) {
        console.warn('Real Mandi Hub resolution failed:', err.message);
      } finally {
        if (!isCancelled) setIsLoadingHub(false);
      }
    }
    resolveHub();
    return () => {
      isCancelled = true;
    };
  }, [deliveryAddress, addressData]);

  // Global Stock Status Check
  const stockErrors = checkoutItems.filter((i) => i.isInsufficient || i.isSoldOut);
  const hasStockError = stockErrors.length > 0;

  // Quantity Change Handler for any item on checkout
  const handleQtyChange = async (itemId, newQty) => {
    if (newQty < 1) return;
    setCheckoutItems((prev) =>
      prev.map((item) => {
        if (item.id === itemId || item.cropListingId === itemId) {
          const availQty = item.availableQuantity !== undefined ? item.availableQuantity : 500;
          const isSoldOut = item.listingStatus === 'sold_out' || availQty <= 0;
          const isInsufficient = !isSoldOut && newQty > availQty;
          return { ...item, quantity: newQty, isInsufficient, isSoldOut };
        }
        return item;
      })
    );
    if (context.updateCartQuantity) {
      context.updateCartQuantity(itemId, newQty);
    } else {
      await updateCartItemService(itemId, newQty);
    }
  };

  // Remove Item from Checkout
  const handleRemoveItem = async (itemId) => {
    setCheckoutItems((prev) => prev.filter((item) => item.id !== itemId && item.cropListingId !== itemId));
    if (context.removeFromCart) {
      context.removeFromCart(itemId);
    } else {
      await removeFromCartService(itemId);
    }
  };

  // Unit-Normalized Financial Calculations across all real-time cart items
  const cropSubtotal = checkoutItems.reduce(
    (sum, item) => sum + item.quantity * item.pricePerUnit,
    0
  );

  const hubManagementFee = (cropSubtotal > 0 && cropSubtotal < 500) ? 30 : 0;

  const baseHubFee = Math.round(
    checkoutItems.reduce(
      (sum, item) => sum + item.quantity * ((item.unit || '').toLowerCase().trim() === 'kg' ? 0.35 : 35),
      0
    )
  );

  const hubHandlingFee = baseHubFee + hubManagementFee;

  const rawLogisticsFee = Math.round(
    checkoutItems.reduce(
      (sum, item) => sum + item.quantity * ((item.unit || '').toLowerCase().trim() === 'kg' ? 0.95 : 95),
      0
    )
  );

  const distKm = Number(assignedHub?.distanceKm) || 12.5;
  const distanceBasedDeliveryFee = Math.max(150, Math.round(distKm * 15));
  const logisticsFee = Math.max(distanceBasedDeliveryFee, rawLogisticsFee, 150);

  const platformFee = checkoutItems.length > 0 ? 9 : 0;
  const tax = Math.round(cropSubtotal * 0.025);
  const totalAmount = cropSubtotal + hubHandlingFee + logisticsFee + platformFee + tax;

  // Dynamic estimated delivery date calculation based on produce perishability & logistics lead time
  const getDeliveryDateStr = () => {
    const hasPerishables = checkoutItems.some((item) => {
      const cat = (item.category || '').toLowerCase();
      const name = (item.cropName || '').toLowerCase();
      return (
        cat.includes('veggie') ||
        cat.includes('fruit') ||
        name.includes('tomato') ||
        name.includes('onion') ||
        name.includes('green') ||
        name.includes('chilli') ||
        name.includes('potato')
      );
    });

    // Fresh produce gets express cold-chain transit (3 days), non-perishables get standard freight (5 days)
    const daysToAdd = hasPerishables ? 3 : 5;

    const d = new Date();
    d.setDate(d.getDate() + daysToAdd);
    const dayStr = d.toLocaleDateString('en-US', { weekday: 'short' });
    const monthStr = d.toLocaleDateString('en-US', { month: 'short' });
    const dateNum = d.getDate();
    return `${monthStr} ${dateNum}, ${dayStr} (${daysToAdd}-Day Express Hub Transit)`;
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

  // Handle Order Placement for Real-Time Cart Items
  const handleConfirmOrder = async () => {
    if (checkoutItems.length === 0) return;
    setIsSubmitting(true);
    setOrderError(null);

    const firstItem = checkoutItems[0];
    const generatedOrderId = `ORD-KS-${Date.now().toString().slice(-6)}`;

    let apiRes = null;
    try {
      apiRes = await apiClient.post('/api/orders', {
        items: checkoutItems.map((item) => ({
          cropListingId: item.cropListingId || item.id,
          quantity: item.quantity,
          unit: item.unit,
          sellerId: item.sellerId,
          sellerName: item.sellerName,
          sellerRole: item.sellerRole || 'farmer',
          originHub: item.originHub,
          originHubId: item.originHubId,
          pricePerUnit: item.pricePerUnit,
          cropName: item.cropName,
          variety: item.variety,
        })),
        cropListingId: firstItem.cropListingId || firstItem.id,
        quantity: firstItem.quantity,
        unit: firstItem.unit,
        deliveryAddress: addressData ? {
          addressLine: deliveryAddress,
          village: addressData.village || '',
          district: addressData.district || '',
          state: addressData.state || '',
          pincode: addressData.pincode || '',
          location: addressData.location || (addressData.coordinates ? { type: 'Point', coordinates: addressData.coordinates } : null)
        } : { addressLine: deliveryAddress },
        destinationHubId: assignedHub?.id || assignedHub?._id || undefined,
        paymentMethod: paymentMethod,
      });
    } catch (apiErr) {
      console.warn('Backend order placement info:', apiErr.message);
    }

    // 🛑 Check for Backend API Failure / Incomplete Profile
    if (!apiRes || !apiRes.success || !apiRes.order) {
      setIsSubmitting(false);
      const errorMsg = apiRes?.message || 'Order placement failed. Please verify your delivery details and try again.';
      setOrderError(errorMsg);
      return; // STOP execution! Do not show success modal or clear cart.
    }

    const backendOrder = apiRes.order;
    const finalOrderId = backendOrder.orderId || generatedOrderId;
    const backendId = backendOrder._id;

    const extraItemsCount = checkoutItems.length - 1;
    const uniqueSellersCount = new Set(checkoutItems.map((i) => i.sellerName)).size;
    const sellerDisplayName = uniqueSellersCount > 1
      ? `${resolveSellerName(firstItem.sellerName, firstItem.cropName)} (+${uniqueSellersCount - 1} more sellers)`
      : resolveSellerName(firstItem.sellerName, firstItem.cropName);

    const cropDisplayName = extraItemsCount > 0
      ? `${firstItem.cropName} (+${extraItemsCount} more items)`
      : firstItem.cropName;

    const newOrder = {
      orderId: finalOrderId,
      _id: backendId,
      destinationHubId: backendOrder.destinationHubId || assignedHub?.id || assignedHub?._id,
      destinationHub: backendOrder.destinationHubId || assignedHub,
      createdAt: backendOrder?.createdAt || new Date().toISOString(),
      status: 'placed',
      statusLabel: 'Order Placed (Pending Farmer Confirmation)',
      statusLabelHi: 'ऑर्डर दर्ज (किसान पुष्टि प्रतीक्षित)',
      seller: {
        name: sellerDisplayName,
        role: firstItem.sellerRole || 'farmer',
        originHub: resolveOriginHub(firstItem.originHub, firstItem.cropName),
        originHubCode: 'HUB-01'
      },
      buyer: {
        name: receiverName,
        phone: receiverPhone,
        email: userEmail,
        deliveryAddress: deliveryAddress
      },
      items: checkoutItems,
      item: {
        cropId: firstItem.id,
        cropName: cropDisplayName,
        cropNameHi: extraItemsCount > 0 ? `${firstItem.cropNameHi || firstItem.cropName} (+${extraItemsCount} अधिक)` : (firstItem.cropNameHi || firstItem.cropName),
        variety: firstItem.variety,
        image: firstItem.coverImage || firstItem.image,
        quantity: firstItem.quantity,
        unit: firstItem.unit,
        pricePerUnit: firstItem.pricePerUnit,
        qualityGrade: firstItem.qualityGrade || 'Grade A'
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

    // Save order immediately to localStorage
    try {
      const saved = localStorage.getItem('khetsetu_dealer_orders');
      const existing = saved ? JSON.parse(saved) : [];
      const isDup = existing.some((o) => o && (o.orderId === finalOrderId || (backendId && o._id === backendId)));
      if (!isDup) {
        localStorage.setItem('khetsetu_dealer_orders', JSON.stringify([newOrder, ...existing]));
      }
    } catch (err) {
      console.error('Error saving order:', err);
    }

    // Clear Cart after successful order placement
    if (context.clearCart) {
      context.clearCart();
    }
    try {
      localStorage.removeItem('khetsetu_dealer_cart');
      localStorage.removeItem('khetsetu_guest_cart');
      apiClient.delete('/api/cart/clear').catch(() => {});
    } catch (e) {}

    setIsSubmitting(false);
    setIsPaymentModalOpen(false);

    // Open Agri-themed Order Confirmed animation modal
    setConfirmedOrderRef(newOrder);
    setIsSuccessModalOpen(true);
    setAnimStage(1);

    setTimeout(() => setAnimStage(2), 1300);
    setTimeout(() => setAnimStage(3), 2000);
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

          {/* Stepper Steps */}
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

          {/* 1. DELIVER TO ADDRESS CARD (Real-time Logged-In User Data) */}
          <div className="bg-white rounded-2xl border border-slate-200/90 shadow-xs p-5 transition-all hover:border-slate-300">
            <div className="flex items-start justify-between gap-4">
              <div className="space-y-1.5 flex-1">
                <div className="flex items-center gap-2">
                  <span className="text-xs font-bold uppercase tracking-wider text-slate-500">
                    {lang === 'hi' ? 'डिलीवरी पता:' : 'Deliver to:'}
                  </span>
                  <span className="text-[10px] font-extrabold uppercase px-2 py-0.5 rounded-md bg-emerald-100 text-emerald-800 border border-emerald-200">
                    {addressTag}
                  </span>
                </div>
                <div className="flex items-center gap-2 flex-wrap">
                  <h4 className="font-extrabold text-sm sm:text-base text-slate-900">
                    {receiverName || 'Registered Dealer'}
                  </h4>
                  {receiverPhone && (
                    <span className="text-xs text-slate-500 font-medium">| {receiverPhone}</span>
                  )}
                </div>
                <p className="text-xs sm:text-sm text-slate-600 leading-relaxed max-w-2xl">
                  {deliveryAddress || 'Central Logistics Hub, Khordha, Odisha'}
                </p>
              </div>

              {/* Change Address Button */}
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

          {/* 2. REAL-TIME CART PRODUCE ITEMS CARD */}
          <div className="bg-white rounded-2xl border border-slate-200/90 shadow-xs overflow-hidden">
            {/* Tag Banner */}
            <div className="bg-emerald-50/70 border-b border-emerald-100/80 px-5 py-2.5 flex items-center justify-between text-xs">
              <div className="flex items-center gap-2">
                <span className="px-2 py-0.5 rounded-md bg-emerald-600 text-white font-extrabold text-[10px] tracking-wide uppercase">
                  Verified Cart Items
                </span>
                <span className="text-emerald-900 font-semibold hidden sm:inline">
                  Direct Harvest Procurement from Verified Farmers & FPOs
                </span>
              </div>
              <span className="text-emerald-700 font-bold flex items-center gap-1">
                <Sparkles className="w-3.5 h-3.5 text-emerald-600" />
                {checkoutItems.length} {checkoutItems.length === 1 ? 'Item' : 'Items'}
              </span>
            </div>

            <div className="p-5 sm:p-6 space-y-4">
              {/* TOP STOCK ALERT WARNING BANNER */}
              {hasStockError && (
                <div className="p-4 rounded-2xl bg-amber-50 border-2 border-amber-300 shadow-xs flex items-start gap-3 animate-in fade-in duration-200">
                  <AlertCircle className="w-5 h-5 text-amber-600 shrink-0 mt-0.5" />
                  <div className="space-y-1">
                    <h4 className="font-extrabold text-xs sm:text-sm text-amber-900">
                      {lang === 'hi' ? 'स्टॉक अलर्ट: कुछ फसलों की मात्रा उपलब्ध स्टॉक से अधिक है' : 'Stock Quantity Alert: Some items exceed live available farm stock'}
                    </h4>
                    <p className="text-xs text-amber-800 leading-relaxed">
                      {lang === 'hi'
                        ? 'कृपया भुगतान के साथ आगे बढ़ने के लिए नीचे दिए गए "उपलब्ध स्टॉक के अनुसार समायोजित करें" बटन का उपयोग करें।'
                        : 'Please click "Adjust to Available Stock" on the flagged items below before proceeding to payment.'}
                    </p>
                  </div>
                </div>
              )}

              {isLoadingCart ? (
                <div className="py-12 text-center text-xs text-slate-500 font-medium">
                  Loading cart items...
                </div>
              ) : checkoutItems.length === 0 ? (
                <div className="py-10 text-center space-y-3">
                  <div className="w-14 h-14 rounded-full bg-emerald-50 text-emerald-700 flex items-center justify-center mx-auto">
                    <ShoppingCart className="w-7 h-7" />
                  </div>
                  <h4 className="font-bold text-slate-800 text-sm">Your checkout cart is empty</h4>
                  <p className="text-xs text-slate-500">Add produce from the marketplace to complete procurement.</p>
                  <button
                    onClick={() => navigate('/dealer/products')}
                    className="py-2.5 px-4 bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-bold rounded-xl transition-colors cursor-pointer"
                  >
                    Browse Produce Marketplace
                  </button>
                </div>
              ) : (
                checkoutItems.map((item, idx) => (
                  <div
                    key={item.id || idx}
                    className={`p-4 rounded-2xl space-y-3 relative transition-all ${
                      item.isInsufficient || item.isSoldOut
                        ? 'bg-amber-50/50 border-2 border-amber-300'
                        : 'bg-slate-50/80 border border-slate-200/90'
                    }`}
                  >
                    {/* INLINE STOCK WARNING BANNERS */}
                    {item.isInsufficient && (
                      <div className="p-3 rounded-xl bg-amber-100/90 border border-amber-300 text-amber-950 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-2 text-xs font-medium">
                        <div className="flex items-center gap-2">
                          <AlertCircle className="w-4 h-4 text-amber-700 shrink-0" />
                          <span>
                            {lang === 'hi'
                              ? `पर्याप्त स्टॉक उपलब्ध नहीं है: केवल ${item.availableQuantity} ${item.unit === 'kg' ? 'किग्रा' : 'क्विंटल'} शेष है (आपने ${item.quantity} ${item.unit === 'kg' ? 'किग्रा' : 'क्विंटल'} मांगा है)`
                              : `Insufficient Stock: Only ${item.availableQuantity} ${item.unit === 'kg' ? 'kg' : 'Qtl'} available (Requested: ${item.quantity} ${item.unit === 'kg' ? 'kg' : 'Qtl'})`}
                          </span>
                        </div>
                        <button
                          type="button"
                          onClick={() => handleQtyChange(item.id, item.availableQuantity)}
                          className="px-3 py-1.5 rounded-lg bg-amber-700 hover:bg-amber-800 text-white font-extrabold text-[11px] transition-colors cursor-pointer shrink-0 shadow-2xs"
                        >
                          {lang === 'hi' ? `मात्रा ${item.availableQuantity} पर सेट करें` : `Adjust to ${item.availableQuantity} ${item.unit === 'kg' ? 'kg' : 'Qtl'}`}
                        </button>
                      </div>
                    )}

                    {item.isSoldOut && (
                      <div className="p-3 rounded-xl bg-red-100/90 border border-red-300 text-red-950 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-2 text-xs font-medium">
                        <div className="flex items-center gap-2">
                          <AlertCircle className="w-4 h-4 text-red-700 shrink-0" />
                          <span>
                            {lang === 'hi' ? 'यह फसल बिक चुकी है (Sold Out)' : '🚫 Crop Listing Sold Out: No stock remaining'}
                          </span>
                        </div>
                        <button
                          type="button"
                          onClick={() => handleRemoveItem(item.id)}
                          className="px-3 py-1.5 rounded-lg bg-red-700 hover:bg-red-800 text-white font-extrabold text-[11px] transition-colors cursor-pointer shrink-0 shadow-2xs"
                        >
                          {lang === 'hi' ? 'आइटम हटाएं' : 'Remove Item'}
                        </button>
                      </div>
                    )}

                    <div className="flex flex-col sm:flex-row items-start gap-4">
                      {/* Crop Cover Image */}
                      <div className="relative w-20 h-20 sm:w-24 sm:h-24 rounded-xl overflow-hidden bg-slate-100 border border-slate-200 shrink-0">
                        <img
                          src={item.coverImage || item.image}
                          alt={item.cropName}
                          onError={(e) => {
                            e.currentTarget.src = 'https://images.unsplash.com/photo-1592924357228-91a4daadcfea?auto=format&fit=crop&w=800&q=80';
                          }}
                          className="w-full h-full object-cover"
                        />
                        <div className="absolute top-1 left-1 bg-slate-900/75 backdrop-blur-xs text-white text-[9px] font-bold px-1.5 py-0.5 rounded">
                          {item.unit === 'kg' ? 'kg' : 'quintal'}
                        </div>
                      </div>

                      {/* Item Details */}
                      <div className="flex-1 space-y-1.5 w-full min-w-0">
                        <div className="flex items-start justify-between gap-2">
                          <div>
                            <h3 className="font-extrabold text-sm sm:text-base text-slate-900 leading-snug">
                              {lang === 'hi' && item.cropNameHi ? item.cropNameHi : item.cropName}
                            </h3>
                            <div className="text-xs text-slate-600 font-semibold flex items-center gap-1.5 pt-0.5">
                              <User className="w-3.5 h-3.5 text-emerald-700 shrink-0" />
                              <span>Owner / Farmer: <strong className="text-slate-900">{resolveSellerName(item.sellerName || (typeof item.sellerId === 'object' ? (item.sellerId?.companyName || item.sellerId?.fullName || item.sellerId?.name) : null), item.cropName)}</strong></span>
                            </div>
                          </div>
                          
                          <button
                            type="button"
                            onClick={() => handleRemoveItem(item.id)}
                            className="text-slate-400 hover:text-red-600 p-1 transition-colors cursor-pointer"
                            title="Remove from checkout"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>

                        {/* Farm Origin Location */}
                        <div className="bg-white/80 p-2.5 rounded-xl border border-slate-200/80 space-y-1 text-xs">
                          <div className="flex items-center justify-between">
                            <div className="flex items-center gap-1.5 font-bold text-slate-800">
                              <MapPin className="w-3.5 h-3.5 text-emerald-700 shrink-0" />
                              <span>Farm Origin: <strong className="text-slate-900 font-extrabold">{item.sellerName || 'Local Farmer Producer'}</strong></span>
                            </div>
                            <span className="text-[10px] font-bold px-2 py-0.5 rounded bg-blue-50 text-blue-800 border border-blue-200">
                              {item.variety || 'Grade A'}
                            </span>
                          </div>
                        </div>

                        {/* Price per unit & Subtotal */}
                        <div className="flex items-center justify-between pt-1 flex-wrap gap-2">
                          <div className="flex items-baseline gap-1.5 text-xs text-slate-600">
                            <span className="font-extrabold text-slate-900 text-sm sm:text-base">
                              ₹{item.pricePerUnit?.toLocaleString('en-IN')}
                            </span>
                            <span>/ {item.unit === 'kg' ? 'kg' : 'Qtl'}</span>
                            {item.unit !== 'kg' && (
                              <span className="text-[10px] text-slate-400">
                                (₹{(item.pricePerUnit / 100).toFixed(1)}/kg)
                              </span>
                            )}
                          </div>

                          {/* Editable Quantity Bar */}
                          <div className="flex items-center gap-2">
                            <button
                              type="button"
                              onClick={() => handleQtyChange(item.id, Math.max(1, item.quantity - 1))}
                              className="w-7 h-7 rounded-lg bg-white border border-slate-200 text-slate-700 flex items-center justify-center hover:bg-slate-100 cursor-pointer font-bold active:scale-95"
                            >
                              <Minus className="w-3 h-3" />
                            </button>
                            <input
                              type="number"
                              min="1"
                              value={item.quantity}
                              onChange={(e) => handleQtyChange(item.id, parseInt(e.target.value, 10) || 1)}
                              className="w-14 text-center font-extrabold text-xs text-slate-900 bg-white border border-slate-200 rounded-lg py-1 focus:outline-none focus:ring-1 focus:ring-emerald-500"
                            />
                            <span className="text-xs font-bold text-slate-600">
                              {item.unit === 'kg' ? 'kg' : 'Qtl'}
                            </span>
                            <button
                              type="button"
                              onClick={() => handleQtyChange(item.id, item.quantity + 1)}
                              className="w-7 h-7 rounded-lg bg-white border border-slate-200 text-slate-700 flex items-center justify-center hover:bg-slate-100 cursor-pointer font-bold active:scale-95"
                            >
                              <Plus className="w-3 h-3" />
                            </button>
                          </div>

                          <span className="font-black text-sm text-emerald-800">
                            Subtotal: ₹{(item.quantity * item.pricePerUnit).toLocaleString('en-IN')}
                          </span>
                        </div>
                      </div>
                    </div>
                  </div>
                ))
              )}

              {/* Delivery Estimate Bar */}
              {checkoutItems.length > 0 && (
                <div className="flex items-center gap-2 text-xs text-slate-700 font-semibold pt-2">
                  <Truck className="w-4 h-4 text-emerald-600" />
                  <span>
                    {lang === 'hi' ? 'अनुमानित प्रेषण व डिलीवरी:' : 'Estimated Delivery by'}{' '}
                    <span className="font-extrabold text-slate-900">{getDeliveryDateStr()}</span>
                  </span>
                </div>
              )}

              {/* Buyer's Assigned Fulfillment Hub Card (Authentic MongoDB APMC Mandi Hub) */}
              <div className="bg-gradient-to-r from-emerald-900 to-slate-900 text-white rounded-2xl p-4 shadow-sm space-y-2 border border-emerald-800">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <Warehouse className="w-4 h-4 text-emerald-300" />
                    <span className="text-[11px] font-extrabold text-emerald-300 uppercase tracking-wider">
                      {lang === 'hi' ? 'क्रेता गंतव्य मंडी हब (Fulfillment Hub)' : 'Buyer Fulfillment Hub'}
                    </span>
                  </div>
                  <span className="text-[10px] font-extrabold bg-emerald-400/20 text-emerald-300 px-2 py-0.5 rounded border border-emerald-400/30">
                    {assignedHub?.distanceKm != null
                      ? `${assignedHub.distanceKm} km away`
                      : (lang === 'hi' ? 'दूरी आधारित' : 'Distance-Assigned')}
                  </span>
                </div>
                <div>
                  <p className="text-xs font-black text-white flex items-center gap-2">
                    <span>{assignedHub?.hubName || 'Bhubaneswar Central Mandi Hub'}</span>
                    {assignedHub?.hubCode && (
                      <span className="text-[9px] font-extrabold px-1.5 py-0.5 rounded bg-emerald-800/80 text-emerald-200 border border-emerald-700/60">
                        {assignedHub.hubCode}
                      </span>
                    )}
                  </p>
                  {assignedHub?.formattedAddress && (
                    <p className="text-[10px] text-emerald-300/90 font-medium mt-0.5">
                      📍 {assignedHub.formattedAddress}
                    </p>
                  )}
                </div>
                <p className="text-[11px] text-emerald-200/80 leading-snug">
                  {lang === 'hi'
                    ? 'सभी किसान उपज इस वास्तविक मंडी हब पर एकत्रित और गुणवत्ता जांच (QC) के बाद आपके पते पर भेजी जाएंगी।'
                    : 'All farmer items in this order will consolidate at your assigned nearest Mandi Hub for single-pass delivery.'}
                </p>
              </div>
            </div>
          </div>

          {/* 3. EMAIL NOTIFICATION CARD */}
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

        {/* RIGHT COLUMN: REAL-TIME FINANCIAL SUMMARY PANEL */}
        <div className="lg:col-span-4 space-y-4">
          <div className="bg-white rounded-2xl border border-slate-200/90 shadow-md p-5 sticky top-20 space-y-5">
            <h3 className="font-black text-base text-slate-900 border-b border-slate-100 pb-3 uppercase tracking-wide text-xs text-slate-500">
              {lang === 'hi' ? 'मूल्य विवरण (Price Details)' : 'Price Details'}
            </h3>

            {/* Price Table Items */}
            <div className="space-y-3 text-xs sm:text-sm">
              <div className="flex justify-between text-slate-600">
                <span>{lang === 'hi' ? 'किसान/FPO उपज मूल्य (100% किसान)' : 'Farmers Crop Subtotal (100% Crop Fee)'}</span>
                <span className="font-bold text-slate-900">₹{cropSubtotal.toLocaleString('en-IN')}</span>
              </div>

              <div className="flex justify-between text-slate-600">
                <span className="flex items-center gap-1">
                  <span>{lang === 'hi' ? 'गुणवत्ता जांच एवं हब शुल्क' : 'Quality Inspection & Hub Fee'}</span>
                </span>
                <span className="font-semibold text-slate-900">₹{baseHubFee.toLocaleString('en-IN')}</span>
              </div>

              {hubManagementFee > 0 && (
                <div className="flex justify-between text-amber-800 font-medium bg-amber-50 px-2 py-1 rounded-lg border border-amber-200 text-xs">
                  <span>{lang === 'hi' ? 'हब प्रबंधन शुल्क (< ₹500 ऑर्डर)' : 'Hub Management Fee (< ₹500 Order)'}</span>
                  <span className="font-bold text-amber-900">+ ₹{hubManagementFee}</span>
                </div>
              )}

              <div className="flex justify-between text-slate-600">
                <span className="flex items-center gap-1">
                  <span>{lang === 'hi' ? `दूरी आधारित डिलीवरी भाड़ा (${distKm} किमी)` : `Distance Delivery Fee (${distKm} km)`}</span>
                </span>
                <span className="font-semibold text-slate-900">₹{logisticsFee.toLocaleString('en-IN')}</span>
              </div>

              <div className="flex justify-between text-slate-600">
                <span className="flex items-center gap-1">
                  <span>{lang === 'hi' ? 'प्लेटफॉर्म प्रभार' : 'Platform Fees'}</span>
                </span>
                <span className="font-semibold text-slate-900">₹{platformFee}</span>
              </div>

              <div className="flex justify-between text-slate-600">
                <span>{lang === 'hi' ? 'मंडी सेस / टैक्स (2.5%)' : 'Mandi Cess / GST (2.5%)'}</span>
                <span className="font-semibold text-slate-900">₹{tax.toLocaleString('en-IN')}</span>
              </div>

              {/* Total Amount Row */}
              <div className="pt-3 border-t border-dashed border-slate-300 flex justify-between items-center font-black text-base text-slate-900">
                <span>{lang === 'hi' ? 'कुल देय राशि' : 'Total Amount'}</span>
                <span className="text-xl font-black text-emerald-800">
                  ₹{totalAmount.toLocaleString('en-IN')}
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
                disabled={checkoutItems.length === 0 || hasStockError}
                onClick={() => setIsPaymentModalOpen(true)}
                className="w-full py-4 px-6 rounded-xl bg-emerald-700 hover:bg-emerald-800 disabled:bg-slate-300 disabled:cursor-not-allowed active:scale-98 text-white font-extrabold text-sm shadow-lg shadow-emerald-700/25 transition-all flex items-center justify-center gap-2 cursor-pointer uppercase tracking-wider"
              >
                <span>
                  {hasStockError
                    ? (lang === 'hi' ? 'स्टॉक मात्रा ठीक करें' : 'Adjust Stock to Continue')
                    : (lang === 'hi' ? 'आगे बढ़ें (Continue)' : 'Continue to Payment')}
                </span>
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
          <span className="text-lg font-black text-slate-900">₹{totalAmount.toLocaleString('en-IN')}</span>
        </div>

        <button
          type="button"
          disabled={checkoutItems.length === 0 || hasStockError}
          onClick={() => setIsPaymentModalOpen(true)}
          className="py-3 px-6 rounded-xl bg-emerald-700 hover:bg-emerald-800 disabled:bg-slate-300 disabled:cursor-not-allowed active:scale-98 text-white font-bold text-xs shadow-md transition-all flex items-center justify-center gap-1.5 cursor-pointer"
        >
          <span>
            {hasStockError
              ? (lang === 'hi' ? 'स्टॉक ठीक करें' : 'Adjust Stock')
              : (lang === 'hi' ? 'आगे बढ़ें' : 'Continue')}
          </span>
          <ChevronRight className="w-4 h-4" />
        </button>
      </div>

      {/* MODAL 1: CHANGE ADDRESS MODAL */}
      {isAddressModalOpen && (
        <div 
          onClick={() => setIsAddressModalOpen(false)}
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs animate-in fade-in duration-200 cursor-pointer"
        >
          <div 
            onClick={(e) => e.stopPropagation()}
            className="bg-white rounded-3xl max-w-lg w-full p-6 shadow-2xl border border-slate-200 space-y-4 animate-in zoom-in-95 duration-200 cursor-default"
          >
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <h3 className="font-extrabold text-base text-slate-900 flex items-center gap-2">
                <MapPin className="w-5 h-5 text-emerald-600" />
                <span>{lang === 'hi' ? 'डिलीवरी पता अपडेट करें' : 'Update Delivery Address'}</span>
              </h3>
              <button
                onClick={() => setIsAddressModalOpen(false)}
                className="p-1 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSaveAddress} className="space-y-3.5">
              <div>
                <label className="text-xs font-bold text-slate-700 block mb-1">
                  {lang === 'hi' ? 'प्राप्तकर्ता का नाम' : 'Receiver Full Name'}
                </label>
                <input
                  type="text"
                  value={receiverName}
                  onChange={(e) => setReceiverName(e.target.value)}
                  className="w-full p-2.5 text-xs font-semibold rounded-xl border border-slate-300 bg-slate-50 focus:bg-white focus:border-emerald-600 outline-none"
                  required
                />
              </div>

              <div>
                <label className="text-xs font-bold text-slate-700 block mb-1">
                  {lang === 'hi' ? 'संपर्क मोबाइल नंबर' : 'Contact Phone Number'}
                </label>
                <input
                  type="text"
                  value={receiverPhone}
                  onChange={(e) => setReceiverPhone(e.target.value)}
                  className="w-full p-2.5 text-xs font-semibold rounded-xl border border-slate-300 bg-slate-50 focus:bg-white focus:border-emerald-600 outline-none"
                  required
                />
              </div>

              <div>
                <label className="text-xs font-bold text-slate-700 block mb-1">
                  {lang === 'hi' ? 'पूरा डिलीवरी पता' : 'Complete Delivery Address (Street, Landmark, City, Pincode)'}
                </label>
                <textarea
                  rows={3}
                  value={deliveryAddress}
                  onChange={(e) => setDeliveryAddress(e.target.value)}
                  className="w-full p-2.5 text-xs font-medium rounded-xl border border-slate-300 bg-slate-50 focus:bg-white focus:border-emerald-600 outline-none"
                  required
                />
              </div>

              <div className="pt-2 flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setIsAddressModalOpen(false)}
                  className="px-4 py-2 rounded-xl bg-slate-100 text-slate-700 font-bold text-xs hover:bg-slate-200 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 rounded-xl bg-emerald-700 text-white font-bold text-xs hover:bg-emerald-800 cursor-pointer shadow-md"
                >
                  Save Address
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL 2: ADD/EDIT EMAIL MODAL */}
      {isEmailModalOpen && (
        <div 
          onClick={() => setIsEmailModalOpen(false)}
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs animate-in fade-in duration-200 cursor-pointer"
        >
          <div 
            onClick={(e) => e.stopPropagation()}
            className="bg-white rounded-3xl max-w-md w-full p-6 shadow-2xl border border-slate-200 space-y-4 animate-in zoom-in-95 duration-200 cursor-default"
          >
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <h3 className="font-extrabold text-base text-slate-900 flex items-center gap-2">
                <Mail className="w-5 h-5 text-emerald-600" />
                <span>{lang === 'hi' ? 'ईमेल आईडी अपडेट करें' : 'Update Notification Email'}</span>
              </h3>
              <button
                onClick={() => setIsEmailModalOpen(false)}
                className="p-1 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSaveEmail} className="space-y-3.5">
              <div>
                <label className="text-xs font-bold text-slate-700 block mb-1">
                  {lang === 'hi' ? 'ईमेल पता' : 'Email Address'}
                </label>
                <input
                  type="email"
                  value={emailInput}
                  onChange={(e) => setEmailInput(e.target.value)}
                  placeholder="dealer@example.com"
                  className="w-full p-2.5 text-xs font-semibold rounded-xl border border-slate-300 bg-slate-50 focus:bg-white focus:border-emerald-600 outline-none"
                  required
                />
              </div>

              <div className="pt-2 flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setIsEmailModalOpen(false)}
                  className="px-4 py-2 rounded-xl bg-slate-100 text-slate-700 font-bold text-xs hover:bg-slate-200 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 rounded-xl bg-emerald-700 text-white font-bold text-xs hover:bg-emerald-800 cursor-pointer shadow-md"
                >
                  Save Email
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL 3: OPEN BOX INFO MODAL */}
      {isOpenBoxModalOpen && (
        <div 
          onClick={() => setIsOpenBoxModalOpen(false)}
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs animate-in fade-in duration-200 cursor-pointer"
        >
          <div 
            onClick={(e) => e.stopPropagation()}
            className="bg-white rounded-3xl max-w-md w-full p-6 shadow-2xl border border-slate-200 space-y-4 animate-in zoom-in-95 duration-200 cursor-default"
          >
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <h3 className="font-extrabold text-base text-slate-900 flex items-center gap-2">
                <Package className="w-5 h-5 text-amber-600" />
                <span>Open Box Delivery Policy</span>
              </h3>
              <button
                onClick={() => setIsOpenBoxModalOpen(false)}
                className="p-1 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="space-y-3 text-xs text-slate-600 leading-relaxed">
              <p>
                <strong>What is Open Box Inspection?</strong><br />
                Our delivery partner will open the consignment packaging at your warehouse gate before asking for OTP confirmation.
              </p>
              <p>
                <strong>What should you verify?</strong><br />
                - Crop variety and visual freshness grade<br />
                - Moisture percentage tag match<br />
                - Package quantity & net weight
              </p>
              <p className="text-emerald-800 font-bold bg-emerald-50 p-2.5 rounded-xl border border-emerald-200">
                🌱 If everything is satisfied, share the 4-digit Delivery OTP to complete handover.
              </p>
            </div>

            <button
              onClick={() => setIsOpenBoxModalOpen(false)}
              className="w-full py-2.5 rounded-xl bg-emerald-700 text-white font-bold text-xs hover:bg-emerald-800 cursor-pointer shadow-md"
            >
              Got It
            </button>
          </div>
        </div>
      )}

      {/* MODAL 4: PAYMENT STEP SELECTION MODAL */}
      {isPaymentModalOpen && (
        <div 
          onClick={() => setIsPaymentModalOpen(false)}
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs animate-in fade-in duration-200 cursor-pointer"
        >
          <div 
            onClick={(e) => e.stopPropagation()}
            className="bg-white rounded-3xl max-w-lg w-full p-6 shadow-2xl border border-slate-200 space-y-5 animate-in zoom-in-95 duration-200 cursor-default"
          >
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-emerald-100 text-emerald-800 flex items-center justify-center font-bold">
                  <CreditCard className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="font-extrabold text-base text-slate-900">
                    {lang === 'hi' ? 'सुरक्षित भुगतान विधि चुनें' : 'Select Escrow Payment Method'}
                  </h3>
                  <p className="text-xs text-slate-500 font-medium">
                    Total Payable: <strong className="text-emerald-800">₹{totalAmount.toLocaleString('en-IN')}</strong>
                  </p>
                </div>
              </div>

              <button
                onClick={() => setIsPaymentModalOpen(false)}
                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Payment Method Options */}
            <div className="space-y-2.5">
              {/* Option 1: Escrow Protection */}
              <div
                onClick={() => setPaymentMethod('escrow')}
                className={`p-4 rounded-2xl border-2 cursor-pointer transition-all flex items-center justify-between ${
                  paymentMethod === 'escrow'
                    ? 'border-emerald-600 bg-emerald-50/70 shadow-xs ring-2 ring-emerald-600/15'
                    : 'border-slate-200 bg-white hover:border-emerald-300'
                }`}
              >
                <div className="flex items-center gap-3">
                  <div className="p-2 rounded-xl bg-emerald-700 text-white font-bold">
                    <ShieldCheck className="w-5 h-5" />
                  </div>
                  <div>
                    <h4 className="font-extrabold text-xs sm:text-sm text-slate-900">
                      KhetSetu Escrow Bank Guarantee (Recommended)
                    </h4>
                    <p className="text-[11px] text-slate-600">
                      Funds remain locked safely in escrow until open-box delivery verification.
                    </p>
                  </div>
                </div>
                {paymentMethod === 'escrow' && <CheckCircle2 className="w-5 h-5 text-emerald-700 shrink-0" />}
              </div>

              {/* Option 2: Instant UPI */}
              <div
                onClick={() => setPaymentMethod('upi')}
                className={`p-4 rounded-2xl border-2 cursor-pointer transition-all flex items-center justify-between ${
                  paymentMethod === 'upi'
                    ? 'border-emerald-600 bg-emerald-50/70 shadow-xs ring-2 ring-emerald-600/15'
                    : 'border-slate-200 bg-white hover:border-emerald-300'
                }`}
              >
                <div className="flex items-center gap-3">
                  <div className="p-2 rounded-xl bg-slate-100 text-slate-700 font-bold">
                    <IndianRupee className="w-5 h-5" />
                  </div>
                  <div>
                    <h4 className="font-extrabold text-xs sm:text-sm text-slate-900">
                      Instant UPI / QR Code (GPay, PhonePe, BHIM)
                    </h4>
                    <p className="text-[11px] text-slate-500">
                      Zero transaction surcharge with instant mandate lock.
                    </p>
                  </div>
                </div>
                {paymentMethod === 'upi' && <CheckCircle2 className="w-5 h-5 text-emerald-700 shrink-0" />}
              </div>

              {/* Option 3: NetBanking */}
              <div
                onClick={() => setPaymentMethod('netbanking')}
                className={`p-4 rounded-2xl border-2 cursor-pointer transition-all flex items-center justify-between ${
                  paymentMethod === 'netbanking'
                    ? 'border-emerald-600 bg-emerald-50/70 shadow-xs ring-2 ring-emerald-600/15'
                    : 'border-slate-200 bg-white hover:border-emerald-300'
                }`}
              >
                <div className="flex items-center gap-3">
                  <div className="p-2 rounded-xl bg-slate-100 text-slate-700 font-bold">
                    <Building2 className="w-5 h-5" />
                  </div>
                  <div>
                    <h4 className="font-extrabold text-xs sm:text-sm text-slate-900">
                      Corporate NetBanking / NEFT / RTGS
                    </h4>
                    <p className="text-[11px] text-slate-500">
                      Ideal for high-volume commercial mandi procurement.
                    </p>
                  </div>
                </div>
                {paymentMethod === 'netbanking' && <CheckCircle2 className="w-5 h-5 text-emerald-700 shrink-0" />}
              </div>
            </div>

            {/* API Order Error Notice */}
            {orderError && (
              <div className="p-4 rounded-2xl bg-rose-50 border border-rose-200 text-rose-800 space-y-2 animate-in fade-in duration-200">
                <div className="flex items-start gap-2.5">
                  <AlertCircle className="w-5 h-5 text-rose-600 shrink-0 mt-0.5" />
                  <p className="text-xs font-bold leading-relaxed">{typeof orderError === 'string' ? orderError : (orderError.message || 'Order placement failed')}</p>
                </div>
              </div>
            )}

            {/* Action Buttons */}
            <div className="pt-2 flex items-center gap-3">
              <button
                type="button"
                onClick={() => setIsPaymentModalOpen(false)}
                className="w-1/3 py-3 px-4 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold text-xs transition-colors cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={isSubmitting || hasStockError}
                onClick={handleConfirmOrder}
                className="w-2/3 py-3 px-4 rounded-xl bg-emerald-700 hover:bg-emerald-800 disabled:bg-slate-300 disabled:cursor-not-allowed text-white font-extrabold text-xs shadow-md transition-all flex items-center justify-center gap-2 cursor-pointer"
              >
                {isSubmitting ? (
                  <span>Processing Escrow Lock...</span>
                ) : (
                  <>
                    <Lock className="w-4 h-4" />
                    <span>Pay ₹{totalAmount.toLocaleString('en-IN')} & Confirm Order</span>
                  </>
                )}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* MODAL 5: AGRI SEED-TO-PLANT ORDER CONFIRMED ANIMATION */}
      {isSuccessModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/75 backdrop-blur-md animate-in fade-in duration-300">
          <div className="bg-white rounded-3xl max-w-md w-full p-6 sm:p-8 text-center space-y-6 shadow-2xl border border-emerald-100 animate-in zoom-in-95 duration-300">
            {/* Agri Animation Stage Box */}
            <div className="relative w-28 h-28 mx-auto flex items-center justify-center">
              {/* Stage 1: Seed Sprouting Animation */}
              <div className={`transition-all duration-700 transform ${animStage >= 1 ? 'scale-100 opacity-100' : 'scale-50 opacity-0'}`}>
                <div className="w-24 h-24 rounded-full bg-gradient-to-tr from-emerald-600 via-emerald-500 to-green-400 text-white flex items-center justify-center shadow-lg shadow-emerald-700/30 animate-pulse">
                  <svg className="w-14 h-14" viewBox="0 0 48 48" fill="none">
                    <path d="M24 38V18" stroke="white" strokeWidth="4" strokeLinecap="round" />
                    <path d="M24 24C17 23 14 13 20 11C26 9 24 22 24 24Z" fill="white" />
                    <path d="M24 18C29 14 36 16 34 9C31 2 24 13 24 18Z" fill="#a7f3d0" />
                  </svg>
                </div>
              </div>

              {/* Stage 2: Pop Checkmark Badge Overlay */}
              <div className={`absolute -bottom-1 -right-1 transition-all duration-500 transform ${animStage >= 2 ? 'scale-100 opacity-100' : 'scale-0 opacity-0'}`}>
                <div className="w-10 h-10 rounded-full bg-white text-emerald-700 flex items-center justify-center shadow-md border-2 border-emerald-600 font-bold">
                  <Check className="w-6 h-6 stroke-[3]" />
                </div>
              </div>
            </div>

            {/* Stage 3: Order Details & Nav Buttons */}
            <div className={`space-y-3 transition-all duration-500 ${animStage >= 3 ? 'opacity-100 translate-y-0' : 'opacity-0 translate-y-4'}`}>
              <span className="px-3 py-1 rounded-full bg-emerald-100 text-emerald-900 text-xs font-black tracking-wide border border-emerald-200 uppercase">
                {lang === 'hi' ? 'ऑर्डर सफलतापूर्वक दर्ज हुआ!' : 'Order Placed Successfully!'}
              </span>

              <h3 className="text-xl sm:text-2xl font-black text-slate-900 leading-tight pt-1">
                {lang === 'hi' ? 'किसान पुष्टि और प्रेषण हेतु भेजा गया' : 'Order Dispatched to Farmer'}
              </h3>

              <p className="text-xs text-slate-600 leading-relaxed max-w-sm mx-auto">
                {lang === 'hi'
                  ? `आपका ऑर्डर #${confirmedOrderRef?.orderId} किसान की पुष्टि हेतु भेज दिया गया है।`
                  : `Your procurement order #${confirmedOrderRef?.orderId} has been registered with KhetSetu escrow protection.`}
              </p>

              {/* Summary Pill Box */}
              <div className="bg-slate-50 rounded-2xl p-4 border border-slate-200 text-left text-xs space-y-2 max-w-sm mx-auto font-sans">
                <div className="flex justify-between items-center text-slate-500">
                  <span>Order ID:</span>
                  <span className="font-mono font-bold text-slate-900">{confirmedOrderRef?.orderId}</span>
                </div>
                <div className="flex justify-between items-center text-slate-500">
                  <span>Deliver To:</span>
                  <span className="font-bold text-slate-800 truncate max-w-[180px]">{confirmedOrderRef?.buyer?.name}</span>
                </div>
                <div className="flex justify-between items-center text-slate-500">
                  <span>Total Amount Paid:</span>
                  <span className="font-black text-emerald-800 text-sm">₹{confirmedOrderRef?.costs?.totalAmount?.toLocaleString('en-IN')}</span>
                </div>
              </div>

              {/* Nav Action Buttons */}
              <div className="pt-3 flex flex-col sm:flex-row gap-2.5 justify-center">
                <button
                  type="button"
                  onClick={() => navigate('/dealer/orders')}
                  className="py-3 px-6 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white font-bold text-xs shadow-md transition-all flex items-center justify-center gap-2 cursor-pointer"
                >
                  <span>Track Order Status</span>
                  <ChevronRight className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={() => navigate('/dealer/products')}
                  className="py-3 px-5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold text-xs transition-colors cursor-pointer"
                >
                  Continue Marketplace Shopping
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
