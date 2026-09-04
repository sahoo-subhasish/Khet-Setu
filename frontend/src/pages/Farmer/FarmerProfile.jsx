import React, { useState } from 'react';
import { useOutletContext, useNavigate } from 'react-router-dom';
import { 
  Package, 
  ShoppingCart, 
  Star 
} from 'lucide-react';
import IndianRupee from '../../components/icons/IndianRupee';
import { farmerTranslations } from '../../utils/farmerTranslations';
import SoldProductsChart from '../../components/farmer/SoldProductsChart';

export default function FarmerProfile() {
  const context = useOutletContext() || {};
  const lang = context.lang || 'en';
  const t = context.t || farmerTranslations[lang] || farmerTranslations.en;
  const navigate = useNavigate();
  
  // Dynamic stats state
  const [stats] = useState({
    totalProducts: 8,
    activeListingsText: 'Active listings',
    totalOrders: 24,
    allTimeOrdersText: 'All time orders',
    revenue: '₹1,28,400',
    revenueGrowth: 'Total earnings',
    averageRating: 4.7,
    ratingReviewsText: 'From 18 reviews'
  });

  // Translations / strings mapped cleanly
  const content = {
    en: {
      heading: 'Your Profile',
      subtitle: "Welcome back! Here's what's happening with your farm.",
      cards: {
        totalProducts: 'Total Products',
        activeListings: 'Active listings',
        totalOrders: 'Total Orders',
        allTimeOrders: 'All time orders',
        revenue: 'Revenue',
        revenueSub: 'Total earnings',
        averageRating: 'Average Rating',
        ratingSub: 'From 18 reviews',
      }
    },
    hi: {
      heading: 'आपकी प्रोफाइल (Your Profile)',
      subtitle: 'वापसी पर स्वागत है! आपके खेत का हाल यहां है।',
      cards: {
        totalProducts: 'कुल उत्पाद',
        activeListings: 'सक्रिय सूचियां',
        totalOrders: 'कुल ऑर्डर',
        allTimeOrders: 'कुल सर्वकालिक ऑर्डर',
        revenue: 'कुल आय (Revenue)',
        revenueSub: 'कुल संचित आय',
        averageRating: 'औसत रेटिंग',
        ratingSub: '18 समीक्षाओं से',
      }
    }
  };

  const currentText = content[lang] || content.en;

  return (
    <div className="space-y-5 pb-8">
      {/* MAIN HEADER SECTION */}
      <div className="pt-1">
        <h1 className="text-2xl sm:text-3xl font-extrabold text-slate-900 tracking-tight">
          {currentText.heading}
        </h1>
        <p className="text-xs sm:text-sm text-slate-500 mt-0.5 font-medium">
          {currentText.subtitle}
        </p>
      </div>

      {/* 4 STATS METRIC CARDS ROW WITHOUT JITTERY HOVER EFFECTS */}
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
              {stats.totalProducts}
            </div>
            <p className="text-[11px] sm:text-xs text-slate-400 mt-0.5 font-medium">
              {currentText.cards.activeListings}
            </p>
          </div>
        </div>

        {/* 2. Total Orders */}
        <div 
          onClick={() => navigate('/farmer/orders')}
          className="bg-white p-5 rounded-2xl border border-slate-200/80 shadow-xs cursor-pointer"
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
              {stats.totalOrders}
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
              {stats.revenue}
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
              {stats.averageRating}
            </div>
            <p className="text-[11px] sm:text-xs text-slate-400 mt-0.5 font-medium">
              {currentText.cards.ratingSub}
            </p>
          </div>
        </div>
      </div>

      {/* PRODUCTS SOLD RECHARTS ANALYTICS (7 Days & 30 Days) */}
      <SoldProductsChart lang={lang} t={t} />
    </div>
  );
}
