import React, { useState } from 'react';
import { useOutletContext, useNavigate } from 'react-router-dom';
import { 
  Package, 
  ShoppingCart, 
  DollarSign, 
  Star, 
  TrendingUp, 
  Clock, 
  Plus, 
  Boxes, 
  BarChart2, 
  Search, 
  Bell, 
  ArrowRight, 
  CheckCircle2, 
  X, 
  Sparkles,
  Layers,
  ShoppingBag
} from 'lucide-react';
import { farmerTranslations } from '../../utils/farmerTranslations';
import SoldProductsChart from '../../components/farmer/SoldProductsChart';

export default function FarmerProfile() {
  const context = useOutletContext() || {};
  const lang = context.lang || 'en';
  const t = context.t || farmerTranslations[lang] || farmerTranslations.en;
  const navigate = useNavigate();

  // Search state
  const [searchQuery, setSearchQuery] = useState('');
  
  // Dynamic stats state (allowing live updates when adding products)
  const [stats, setStats] = useState({
    totalProducts: 8,
    activeListingsText: 'Active listings',
    totalOrders: 24,
    allTimeOrdersText: 'All time orders',
    revenue: '₹1,28,400',
    revenueGrowth: '+12% from last month',
    averageRating: 4.7,
    ratingReviewsText: 'From 18 reviews',
    pendingOrdersCount: 3
  });

  // Modal State for "Add Product"
  const [isAddModalOpen, setIsAddModalOpen] = useState(false);
  const [newProduct, setNewProduct] = useState({
    name: '',
    category: 'Grains & Cereals',
    quantity: '',
    unit: 'Quintals',
    price: ''
  });
  const [showSuccessToast, setShowSuccessToast] = useState(false);

  const handleAddProductSubmit = (e) => {
    e.preventDefault();
    if (!newProduct.name || !newProduct.price) return;

    setStats((prev) => ({
      ...prev,
      totalProducts: prev.totalProducts + 1
    }));

    setIsAddModalOpen(false);
    setNewProduct({
      name: '',
      category: 'Grains & Cereals',
      quantity: '',
      unit: 'Quintals',
      price: ''
    });

    setShowSuccessToast(true);
    setTimeout(() => {
      setShowSuccessToast(false);
    }, 3500);
  };

  // Translations / strings mapped cleanly
  const content = {
    en: {
      searchPlaceholder: 'Search products, orders, farmers...',
      heading: 'Your Profile',
      subtitle: "Welcome back! Here's what's happening with your farm.",
      addProductBtn: 'Add Product',
      cards: {
        totalProducts: 'Total Products',
        activeListings: 'Active listings',
        totalOrders: 'Total Orders',
        allTimeOrders: 'All time orders',
        revenue: 'Revenue',
        revenueSub: '+12% from last month',
        averageRating: 'Average Rating',
        ratingSub: 'From 18 reviews',
      },
      pendingOrdersTitle: 'Pending Orders',
      pendingOrdersMsg: `You have ${stats.pendingOrdersCount} pending orders`,
      viewOrdersBtn: 'View Orders',
      quickActionsTitle: 'Quick Actions',
      quickActions: {
        addNewProduct: 'Add New Product',
        manageInventory: 'Manage Inventory',
        viewAnalytics: 'View Analytics'
      }
    },
    hi: {
      searchPlaceholder: 'उत्पाद, ऑर्डर या किसान खोजें...',
      heading: 'आपकी प्रोफाइल (Your Profile)',
      subtitle: 'वापसी पर स्वागत है! आपके खेत का हाल यहां है।',
      addProductBtn: 'उत्पाद जोड़ें',
      cards: {
        totalProducts: 'कुल उत्पाद',
        activeListings: 'सक्रिय सूचियां',
        totalOrders: 'कुल ऑर्डर',
        allTimeOrders: 'कुल सर्वकालिक ऑर्डर',
        revenue: 'कुल आय (Revenue)',
        revenueSub: 'पिछले महीने से +12%',
        averageRating: 'औसत रेटिंग',
        ratingSub: '18 समीक्षाओं से',
      },
      pendingOrdersTitle: 'लंबित ऑर्डर (Pending Orders)',
      pendingOrdersMsg: `आपके पास ${stats.pendingOrdersCount} लंबित ऑर्डर हैं`,
      viewOrdersBtn: 'ऑर्डर देखें',
      quickActionsTitle: 'त्वरित कार्य (Quick Actions)',
      quickActions: {
        addNewProduct: 'नया उत्पाद जोड़ें',
        manageInventory: 'इन्वेंट्री प्रबंधित करें',
        viewAnalytics: 'एनालिटिक्स देखें'
      }
    }
  };

  const currentText = content[lang] || content.en;

  return (
    <div className="space-y-6 pb-10">
      {/* SUCCESS NOTIFICATION TOAST */}
      {showSuccessToast && (
        <div className="fixed top-20 right-6 z-50 flex items-center gap-3 bg-emerald-900/90 text-white px-5 py-3.5 rounded-2xl shadow-xl border border-emerald-400/40 backdrop-blur-md animate-in fade-in slide-in-from-top-4 duration-300">
          <div className="p-1 bg-emerald-500 rounded-full text-white">
            <CheckCircle2 className="w-5 h-5" />
          </div>
          <div>
            <p className="text-xs font-bold">Product Added Successfully!</p>
            <p className="text-[11px] text-emerald-200">Your total active products listing updated.</p>
          </div>
          <button 
            onClick={() => setShowSuccessToast(false)}
            className="ml-2 text-emerald-300 hover:text-white"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* TOP SEARCH BAR (Responsive) */}
      <div className="flex items-center justify-between gap-4 bg-white/70 backdrop-blur-sm p-2.5 sm:p-3 rounded-2xl border border-slate-200/80 shadow-xs">
        <div className="relative flex-1 max-w-xl">
          <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder={currentText.searchPlaceholder}
            className="w-full pl-10 pr-4 py-2 text-xs sm:text-sm bg-slate-50/70 hover:bg-slate-100/80 focus:bg-white border border-slate-200/80 rounded-xl focus:outline-none focus:ring-2 focus:ring-emerald-500/50 focus:border-emerald-500 transition-all text-slate-800 placeholder:text-slate-400"
          />
        </div>

        <div className="flex items-center gap-2 pr-1">
          <button 
            className="relative p-2.5 rounded-xl text-slate-500 hover:text-emerald-700 hover:bg-emerald-50 transition-colors cursor-pointer border border-transparent hover:border-emerald-200/60"
            aria-label="Notification center"
          >
            <Bell className="w-5 h-5" />
            <span className="absolute top-2 right-2 w-2 h-2 bg-red-500 rounded-full ring-2 ring-white"></span>
          </button>
        </div>
      </div>

      {/* MAIN HEADER SECTION */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pt-1">
        <div>
          <h1 className="text-2xl sm:text-3xl font-extrabold text-slate-900 tracking-tight">
            {currentText.heading}
          </h1>
          <p className="text-xs sm:text-sm text-slate-500 mt-1 font-medium">
            {currentText.subtitle}
          </p>
        </div>

        <button
          onClick={() => setIsAddModalOpen(true)}
          className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl bg-[#5d3bf6] hover:bg-[#4d2ee0] active:scale-95 text-white font-semibold text-xs sm:text-sm shadow-md shadow-indigo-500/20 hover:shadow-lg hover:shadow-indigo-500/30 transition-all cursor-pointer self-start sm:self-auto"
        >
          <Plus className="w-4 h-4" />
          <span>{currentText.addProductBtn}</span>
        </button>
      </div>

      {/* 4 STATS METRIC CARDS ROW WITH BRIGHT GREEN HOVER & SHIMMER */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 sm:gap-5">
        {/* 1. Total Products */}
        <div className="glow-card p-5 sm:p-6 group cursor-pointer">
          <div className="flex items-start justify-between">
            <span className="text-xs sm:text-sm font-semibold text-slate-700 group-hover:text-emerald-800 transition-colors">
              {currentText.cards.totalProducts}
            </span>
            <div className="p-1.5 rounded-lg text-slate-400 group-hover:text-emerald-600 group-hover:bg-emerald-50 transition-all">
              <Package className="w-4 h-4 sm:w-5 sm:h-5" />
            </div>
          </div>
          <div className="mt-3">
            <div className="text-2xl sm:text-3xl font-black text-slate-900 tracking-tight group-hover:text-emerald-950 transition-colors">
              {stats.totalProducts}
            </div>
            <p className="text-[11px] sm:text-xs text-slate-400 mt-1 font-medium">
              {currentText.cards.activeListings}
            </p>
          </div>
        </div>

        {/* 2. Total Orders */}
        <div 
          onClick={() => navigate('/farmer/orders')}
          className="glow-card p-5 sm:p-6 group cursor-pointer"
        >
          <div className="flex items-start justify-between">
            <span className="text-xs sm:text-sm font-semibold text-slate-700 group-hover:text-emerald-800 transition-colors">
              {currentText.cards.totalOrders}
            </span>
            <div className="p-1.5 rounded-lg text-slate-400 group-hover:text-emerald-600 group-hover:bg-emerald-50 transition-all">
              <ShoppingCart className="w-4 h-4 sm:w-5 sm:h-5" />
            </div>
          </div>
          <div className="mt-3">
            <div className="text-2xl sm:text-3xl font-black text-slate-900 tracking-tight group-hover:text-emerald-950 transition-colors">
              {stats.totalOrders}
            </div>
            <p className="text-[11px] sm:text-xs text-slate-400 mt-1 font-medium">
              {currentText.cards.allTimeOrders}
            </p>
          </div>
        </div>

        {/* 3. Revenue */}
        <div className="glow-card p-5 sm:p-6 group cursor-pointer">
          <div className="flex items-start justify-between">
            <span className="text-xs sm:text-sm font-semibold text-slate-700 group-hover:text-emerald-800 transition-colors">
              {currentText.cards.revenue}
            </span>
            <div className="p-1.5 rounded-lg text-slate-400 group-hover:text-emerald-600 group-hover:bg-emerald-50 transition-all">
              <DollarSign className="w-4 h-4 sm:w-5 sm:h-5" />
            </div>
          </div>
          <div className="mt-3">
            <div className="text-2xl sm:text-3xl font-black text-slate-900 tracking-tight group-hover:text-emerald-950 transition-colors">
              {stats.revenue}
            </div>
            <p className="text-[11px] sm:text-xs text-emerald-600 mt-1 font-semibold flex items-center gap-1">
              <TrendingUp className="w-3 h-3 text-emerald-500" />
              <span>{currentText.cards.revenueSub}</span>
            </p>
          </div>
        </div>

        {/* 4. Average Rating */}
        <div className="glow-card p-5 sm:p-6 group cursor-pointer">
          <div className="flex items-start justify-between">
            <span className="text-xs sm:text-sm font-semibold text-slate-700 group-hover:text-emerald-800 transition-colors">
              {currentText.cards.averageRating}
            </span>
            <div className="p-1.5 rounded-lg text-slate-400 group-hover:text-amber-500 group-hover:bg-amber-50 transition-all">
              <Star className="w-4 h-4 sm:w-5 sm:h-5" />
            </div>
          </div>
          <div className="mt-3">
            <div className="text-2xl sm:text-3xl font-black text-slate-900 tracking-tight group-hover:text-emerald-950 transition-colors">
              {stats.averageRating}
            </div>
            <p className="text-[11px] sm:text-xs text-slate-400 mt-1 font-medium">
              {currentText.cards.ratingSub}
            </p>
          </div>
        </div>
      </div>

      {/* PRODUCTS SOLD RECHARTS ANALYTICS (7 Days & 30 Days) */}
      <SoldProductsChart lang={lang} t={t} />

      {/* BOTTOM SECTION: 2 LARGE CARDS (Pending Orders & Quick Actions) */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5 sm:gap-6">
        
        {/* CARD 1: PENDING ORDERS */}
        <div className="glow-card p-6 sm:p-7 flex flex-col justify-between min-h-[300px]">
          {/* Card Header */}
          <div className="flex items-center gap-2">
            <div className="p-1.5 rounded-lg bg-slate-100 text-slate-600">
              <Clock className="w-4 h-4" />
            </div>
            <h2 className="text-base sm:text-lg font-extrabold text-slate-900 tracking-tight">
              {currentText.pendingOrdersTitle}
            </h2>
          </div>

          {/* Centered Graphic & Status */}
          <div className="flex-1 flex flex-col items-center justify-center text-center my-8">
            <div className="w-16 h-16 sm:w-20 sm:h-20 rounded-2xl bg-slate-50 border border-slate-200/80 flex items-center justify-center text-slate-400 mb-4 group-hover:text-emerald-600 group-hover:border-emerald-300 transition-all">
              <ShoppingCart className="w-8 h-8 sm:w-10 sm:h-10 stroke-[1.75]" />
            </div>
            <p className="text-xs sm:text-sm font-semibold text-slate-700 mb-2">
              {currentText.pendingOrdersMsg}
            </p>
            <button
              onClick={() => navigate('/farmer/orders')}
              className="text-xs sm:text-sm font-bold text-slate-900 hover:text-emerald-600 underline underline-offset-4 decoration-slate-300 hover:decoration-emerald-500 transition-all cursor-pointer"
            >
              {currentText.viewOrdersBtn}
            </button>
          </div>

          {/* Subtle bottom indicator */}
          <div className="pt-3 border-t border-slate-100 flex items-center justify-between text-[11px] text-slate-400">
            <span>Direct Mandi Dispatch</span>
            <span className="inline-flex items-center gap-1 text-emerald-600 font-semibold">
              <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse"></span>
              Live Sync
            </span>
          </div>
        </div>

        {/* CARD 2: QUICK ACTIONS */}
        <div className="glow-card p-6 sm:p-7 flex flex-col justify-between min-h-[300px]">
          {/* Card Header */}
          <div className="flex items-center gap-2">
            <div className="p-1.5 rounded-lg bg-slate-100 text-slate-600">
              <TrendingUp className="w-4 h-4" />
            </div>
            <h2 className="text-base sm:text-lg font-extrabold text-slate-900 tracking-tight">
              {currentText.quickActionsTitle}
            </h2>
          </div>

          {/* Quick Action Items List */}
          <div className="space-y-3 my-4">
            {/* Action 1: Add New Product */}
            <button
              onClick={() => setIsAddModalOpen(true)}
              className="glow-action-item w-full flex items-center justify-between px-4 py-3.5 rounded-xl border border-slate-200/90 bg-white text-left cursor-pointer group"
            >
              <div className="flex items-center gap-3">
                <div className="p-2 rounded-lg bg-slate-100 text-slate-600 group-hover:bg-emerald-100 group-hover:text-emerald-800 transition-colors">
                  <Plus className="w-4 h-4" />
                </div>
                <span className="text-xs sm:text-sm font-semibold text-slate-800 group-hover:text-emerald-950 transition-colors">
                  {currentText.quickActions.addNewProduct}
                </span>
              </div>
              <ArrowRight className="w-4 h-4 text-slate-400 group-hover:text-emerald-600 group-hover:translate-x-1 transition-all" />
            </button>

            {/* Action 2: Manage Inventory */}
            <button
              onClick={() => navigate('/farmer/my-crops')}
              className="glow-action-item w-full flex items-center justify-between px-4 py-3.5 rounded-xl border border-slate-200/90 bg-white text-left cursor-pointer group"
            >
              <div className="flex items-center gap-3">
                <div className="p-2 rounded-lg bg-slate-100 text-slate-600 group-hover:bg-emerald-100 group-hover:text-emerald-800 transition-colors">
                  <Boxes className="w-4 h-4" />
                </div>
                <span className="text-xs sm:text-sm font-semibold text-slate-800 group-hover:text-emerald-950 transition-colors">
                  {currentText.quickActions.manageInventory}
                </span>
              </div>
              <ArrowRight className="w-4 h-4 text-slate-400 group-hover:text-emerald-600 group-hover:translate-x-1 transition-all" />
            </button>

            {/* Action 3: View Analytics */}
            <button
              onClick={() => navigate('/farmer/demand-forecast')}
              className="glow-action-item w-full flex items-center justify-between px-4 py-3.5 rounded-xl border border-slate-200/90 bg-white text-left cursor-pointer group"
            >
              <div className="flex items-center gap-3">
                <div className="p-2 rounded-lg bg-slate-100 text-slate-600 group-hover:bg-emerald-100 group-hover:text-emerald-800 transition-colors">
                  <BarChart2 className="w-4 h-4" />
                </div>
                <span className="text-xs sm:text-sm font-semibold text-slate-800 group-hover:text-emerald-950 transition-colors">
                  {currentText.quickActions.viewAnalytics}
                </span>
              </div>
              <ArrowRight className="w-4 h-4 text-slate-400 group-hover:text-emerald-600 group-hover:translate-x-1 transition-all" />
            </button>
          </div>

          {/* Subtle bottom indicator */}
          <div className="pt-3 border-t border-slate-100 flex items-center justify-between text-[11px] text-slate-400">
            <span>1-Click Portal Operations</span>
            <span className="text-slate-500 font-medium">Verified Fast-Track</span>
          </div>
        </div>

      </div>

      {/* ADD PRODUCT MODAL */}
      {isAddModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs animate-in fade-in duration-200">
          <div className="bg-white w-full max-w-lg rounded-2xl border border-emerald-100 shadow-2xl overflow-hidden animate-in zoom-in-95 duration-200">
            {/* Modal Header */}
            <div className="p-5 bg-gradient-to-r from-emerald-800 to-[#1e3a1e] text-white flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <div className="p-2 bg-white/10 rounded-xl">
                  <Plus className="w-5 h-5 text-emerald-300" />
                </div>
                <div>
                  <h3 className="font-bold text-base">Add New Farm Product</h3>
                  <p className="text-[11px] text-emerald-200">List your harvest for direct marketplace buyers</p>
                </div>
              </div>
              <button
                onClick={() => setIsAddModalOpen(false)}
                className="p-1.5 rounded-lg text-emerald-200 hover:text-white hover:bg-white/10 transition-colors"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Modal Form */}
            <form onSubmit={handleAddProductSubmit} className="p-6 space-y-4">
              <div>
                <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1.5">
                  Product / Crop Name *
                </label>
                <input
                  type="text"
                  required
                  placeholder="e.g. Sharbati Wheat, Organic Soybean"
                  value={newProduct.name}
                  onChange={(e) => setNewProduct({ ...newProduct, name: e.target.value })}
                  className="w-full px-3.5 py-2.5 text-sm bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-emerald-500 focus:bg-white"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div>
                  <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1.5">
                    Category
                  </label>
                  <select
                    value={newProduct.category}
                    onChange={(e) => setNewProduct({ ...newProduct, category: e.target.value })}
                    className="w-full px-3.5 py-2.5 text-sm bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-emerald-500 focus:bg-white"
                  >
                    <option value="Grains & Cereals">Grains & Cereals</option>
                    <option value="Pulses & Legumes">Pulses & Legumes</option>
                    <option value="Oilseeds">Oilseeds</option>
                    <option value="Vegetables">Vegetables</option>
                    <option value="Fruits">Fruits</option>
                    <option value="Spices">Spices</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1.5">
                    Expected Price *
                  </label>
                  <div className="relative">
                    <span className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 font-bold text-xs">₹</span>
                    <input
                      type="number"
                      required
                      placeholder="2650"
                      value={newProduct.price}
                      onChange={(e) => setNewProduct({ ...newProduct, price: e.target.value })}
                      className="w-full pl-8 pr-3.5 py-2.5 text-sm bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-emerald-500 focus:bg-white"
                    />
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div>
                  <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1.5">
                    Available Quantity
                  </label>
                  <input
                    type="number"
                    placeholder="50"
                    value={newProduct.quantity}
                    onChange={(e) => setNewProduct({ ...newProduct, quantity: e.target.value })}
                    className="w-full px-3.5 py-2.5 text-sm bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-emerald-500 focus:bg-white"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1.5">
                    Unit
                  </label>
                  <select
                    value={newProduct.unit}
                    onChange={(e) => setNewProduct({ ...newProduct, unit: e.target.value })}
                    className="w-full px-3.5 py-2.5 text-sm bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-emerald-500 focus:bg-white"
                  >
                    <option value="Quintals">Quintals</option>
                    <option value="Metric Tons (MT)">Metric Tons (MT)</option>
                    <option value="Kilograms (Kg)">Kilograms (Kg)</option>
                    <option value="Bags / Crates">Bags / Crates</option>
                  </select>
                </div>
              </div>

              {/* Action Buttons */}
              <div className="flex items-center justify-end gap-3 pt-4 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setIsAddModalOpen(false)}
                  className="px-4 py-2 rounded-xl text-xs font-semibold text-slate-600 hover:bg-slate-100 transition-colors"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-5 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold shadow-md shadow-emerald-700/20 transition-all cursor-pointer"
                >
                  Confirm & List Product
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
