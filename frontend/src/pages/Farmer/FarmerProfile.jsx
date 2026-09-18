import React, { useState, useEffect } from 'react';
import { useOutletContext, useNavigate } from 'react-router-dom';
import { 
  Package, 
  ShoppingCart, 
  Star,
  Warehouse,
  MapPin,
  Phone,
  Truck,
  Navigation,
  ShieldCheck,
  Building
} from 'lucide-react';
import IndianRupee from '../../components/icons/IndianRupee';
import { farmerTranslations } from '../../utils/farmerTranslations';
import SoldProductsChart from '../../components/farmer/SoldProductsChart';
import { apiFetch } from '../../utils/apiClient';
import { resolveOriginHub, resolveHubAddress, resolveHubDistance } from '../../utils/sellerHubResolver';

export default function FarmerProfile() {
  const context = useOutletContext() || {};
  const lang = context.lang || 'en';
  const t = context.t || farmerTranslations[lang] || farmerTranslations.en;
  const navigate = useNavigate();
  
  // Live crops state re-hydrated from localStorage
  const [liveCrops, setLiveCrops] = useState(() => {
    try {
      const saved = localStorage.getItem('khetsetu_farmer_crops');
      if (saved) return JSON.parse(saved);
    } catch (e) {
      console.warn('Failed to load crops from localStorage:', e);
    }
    return [];
  });

  // User profile session info
  const [profileData, setProfileData] = useState(() => {
    try {
      const raw = localStorage.getItem('khetsetu_user_profile');
      if (raw) return JSON.parse(raw);
    } catch (e) {
      console.warn(e);
    }
    return null;
  });

  // Backend Dynamic Stats & Real Seller Orders State
  const [serverStats, setServerStats] = useState(null);
  const [sellerOrders, setSellerOrders] = useState([]);

  // Fetch real-time stats from backend API + sync profile
  useEffect(() => {
    const loadProfileAndStats = async () => {
      try {
        // 1. Fetch live stats from /api/crops/stats
        const statsRes = await apiFetch('/api/crops/stats');
        if (statsRes.ok) {
          const statsJson = await statsRes.json();
          if (statsJson.success && statsJson.stats) {
            setServerStats(statsJson.stats);
          }
        }
      } catch (err) {
        console.warn('Backend stats fetch fallback:', err.message);
      }

      try {
        // 2. Fetch real seller orders from /api/orders/seller
        const ordersRes = await apiFetch('/api/orders/seller');
        if (ordersRes.ok) {
          const ordersJson = await ordersRes.json();
          if (ordersJson.success && Array.isArray(ordersJson.orders)) {
            setSellerOrders(ordersJson.orders);
          }
        }
      } catch (err) {
        console.warn('Backend seller orders fetch fallback:', err.message);
      }

      try {
        // 3. Fetch full profile from /api/profile/me
        const profRes = await apiFetch('/api/profile/me');
        if (profRes.ok) {
          const profJson = await profRes.json();
          if (profJson.roleProfile || profJson.user) {
            setProfileData((prev) => ({
              ...prev,
              user: profJson.user,
              profileData: profJson.roleProfile || prev?.profileData,
              savedFields: profJson.savedFields || prev?.savedFields
            }));
          }
        }
      } catch (err) {
        console.warn('Backend profile fetch fallback:', err.message);
      }

      try {
        const saved = localStorage.getItem('khetsetu_farmer_crops');
        if (saved) {
          setLiveCrops(JSON.parse(saved));
        }
      } catch (e) {
        console.warn(e);
      }
    };

    loadProfileAndStats();
  }, []);

  const farmName =
    profileData?.profileData?.farmName ||
    profileData?.profileData?.fpoName ||
    profileData?.profileData?.fullName ||
    profileData?.user?.name ||
    '';

  // Dynamic real-time calculations (Backend API primary, localStorage fallback)
  const totalProducts = Number(serverStats?.totalProducts ?? liveCrops.length) || 0;
  const rawRev = serverStats?.revenue ?? 0;
  const formattedRevenue = typeof serverStats?.formattedRevenue === 'string'
    ? serverStats.formattedRevenue
    : `₹${(Number(rawRev) || 0).toLocaleString('en-IN')}`;
  const totalOrders = Number(serverStats?.totalOrders ?? (profileData?.totalOrders || 0)) || 0;
  const averageRating = Number(serverStats?.averageRating || profileData?.rating || 0) || 0;
  const reviewCount = Number(serverStats?.reviewCount || profileData?.reviewCount || 0) || 0;

  const isFpo = profileData?.frontendRole === 'fpo' || profileData?.role === 'fpo' || profileData?.user?.role === 'fpo';


  // Translations / strings mapped cleanly
  const content = {
    en: {
      heading: isFpo ? 'FPO Profile' : 'Farmer Profile',
      subtitle: farmName
        ? `Welcome back, ${farmName}! Here's what's happening with your ${isFpo ? 'FPO' : 'farm'}.`
        : `Welcome back! Here's what's happening with your ${isFpo ? 'FPO' : 'farm'}.`,
      cards: {
        totalProducts: isFpo ? 'Total FPO Products' : 'Total Products',
        activeListings: 'Active listings',
        totalOrders: 'Total Orders',
        allTimeOrders: 'All time orders',
        revenue: 'Revenue',
        revenueSub: 'Total earnings',
        averageRating: 'Average Rating',
        ratingSub: reviewCount > 0 ? `From ${reviewCount} reviews` : 'No reviews yet',
      }
    },
    hi: {
      heading: isFpo ? 'एफ.पी.ओ. प्रोफाइल' : 'किसान प्रोफाइल',
      subtitle: farmName
        ? `वापसी पर स्वागत है, ${farmName}! आपके ${isFpo ? 'एफ.पी.ओ.' : 'खेत'} का हाल यहां है।`
        : `वापसी पर स्वागत है! आपके ${isFpo ? 'एफ.पी.ओ.' : 'खेत'} का हाल यहां है।`,
      cards: {
        totalProducts: isFpo ? 'कुल एफ.पी.ओ. उत्पाद' : 'कुल उत्पाद',
        activeListings: 'सक्रिय सूचियां',
        totalOrders: 'कुल ऑर्डर',
        allTimeOrders: 'कुल सर्वकालिक ऑर्डर',
        revenue: 'कुल आय (Revenue)',
        revenueSub: 'कुल संचित आय',
        averageRating: 'औसत रेटिंग',
        ratingSub: reviewCount > 0 ? `${reviewCount} समीक्षाओं से` : 'अभी तक कोई समीक्षा नहीं',
      }
    }
  };

  const currentText = content[lang] || content.en;

  const numProducts = Number(totalProducts) || 0;
  const numOrders = Number(totalOrders) || 0;
  const numRating = Number(averageRating) || 0;
  const numReviews = Number(reviewCount) || 0;

  return (
    <div className="space-y-5 pb-8">
      {/* MAIN HEADER SECTION */}
      <div className="pt-1 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl sm:text-3xl font-extrabold text-slate-900 tracking-tight">
            {currentText.heading}
          </h1>
          <p className="text-xs sm:text-sm text-slate-500 mt-0.5 font-medium">
            {currentText.subtitle}
          </p>
        </div>
        <button
          onClick={() => navigate('/profile-completion')}
          className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-extrabold shadow-sm transition-all cursor-pointer shrink-0 self-start sm:self-auto"
        >
          <Building className="w-4 h-4" />
          <span>{lang === 'hi' ? 'प्रोफ़ाइल विवरण संपादित करें' : 'Edit Profile Details'}</span>
        </button>
      </div>



      {/* 4 STATS METRIC CARDS ROW */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5 sm:gap-4">
        {/* 1. Total Products */}
        <div className="bg-white p-5 rounded-2xl border border-slate-200/80 shadow-xs">
          <div className="flex items-start justify-between">
            <span className="text-xs sm:text-sm font-semibold text-slate-700">
              {currentText.cards.totalProducts}
            </span>
            <div className="p-1.5 rounded-lg bg-slate-50 text-slate-500 border border-slate-100">
              <Package className="w-4 h-4 sm:w-5 sm:h-5" />
            </div>
          </div>
          <div className="mt-2.5">
            <div className="text-2xl sm:text-3xl font-black text-slate-900 tracking-tight">
              {numProducts}
            </div>
            <p className="text-[11px] sm:text-xs text-slate-400 mt-0.5 font-medium">
              {currentText.cards.activeListings}
            </p>
          </div>
        </div>

        {/* 2. Total Orders */}
        <div 
          onClick={() => navigate('/farmer/orders')}
          className="bg-white p-5 rounded-2xl border border-slate-200/80 shadow-xs cursor-pointer hover:border-emerald-200 transition-colors"
        >
          <div className="flex items-start justify-between">
            <span className="text-xs sm:text-sm font-semibold text-slate-700">
              {currentText.cards.totalOrders}
            </span>
            <div className="p-1.5 rounded-lg bg-slate-50 text-slate-500 border border-slate-100">
              <ShoppingCart className="w-4 h-4 sm:w-5 sm:h-5" />
            </div>
          </div>
          <div className="mt-2.5">
            <div className="text-2xl sm:text-3xl font-black text-slate-900 tracking-tight">
              {numOrders}
            </div>
            <p className="text-[11px] sm:text-xs text-slate-400 mt-0.5 font-medium">
              {currentText.cards.allTimeOrders}
            </p>
          </div>
        </div>

        {/* 3. Revenue */}
        <div className="bg-white p-5 rounded-2xl border border-slate-200/80 shadow-xs">
          <div className="flex items-start justify-between">
            <span className="text-xs sm:text-sm font-semibold text-slate-700">
              {currentText.cards.revenue}
            </span>
            <div className="p-1.5 rounded-lg bg-slate-50 text-emerald-700 border border-slate-100">
              <IndianRupee className="w-4 h-4 sm:w-5 sm:h-5" />
            </div>
          </div>
          <div className="mt-2.5">
            <div className="text-2xl sm:text-3xl font-black text-slate-900 tracking-tight">
              {formattedRevenue}
            </div>
            <p className="text-[11px] sm:text-xs text-slate-400 mt-0.5 font-medium">
              {currentText.cards.revenueSub}
            </p>
          </div>
        </div>

        {/* 4. Average Rating */}
        <div className="bg-white p-5 rounded-2xl border border-slate-200/80 shadow-xs">
          <div className="flex items-start justify-between">
            <span className="text-xs sm:text-sm font-semibold text-slate-700">
              {currentText.cards.averageRating}
            </span>
            <div className="p-1.5 rounded-lg bg-slate-50 text-amber-600 border border-slate-100">
              <Star className="w-4 h-4 sm:w-5 sm:h-5" />
            </div>
          </div>
          <div className="mt-2.5">
            <div className="text-2xl sm:text-3xl font-black text-slate-900 tracking-tight">
              {numRating > 0 ? numRating.toFixed(1) : 'N/A'}
            </div>
            <p className="text-[11px] sm:text-xs text-slate-400 mt-0.5 font-medium">
              {numReviews > 0 ? (lang === 'hi' ? `${numReviews} समीक्षाओं से` : `From ${numReviews} reviews`) : (lang === 'hi' ? 'अभी तक कोई समीक्षा नहीं' : 'No reviews yet')}
            </p>
          </div>
        </div>
      </div>

      {/* PRODUCTS SOLD RECHARTS ANALYTICS */}
      <SoldProductsChart orders={sellerOrders} totalOrders={totalOrders} lang={lang} t={t} />
    </div>
  );
}
