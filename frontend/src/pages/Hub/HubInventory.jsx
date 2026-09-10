import React, { useState, useEffect } from 'react';
import { useOutletContext } from 'react-router-dom';
import {
  Search,
  Plus,
  Package,
  Layers,
  Wheat,
  ThermometerSnowflake,
  Warehouse as WarehouseIcon,
  Tag,
  MapPin,
  CheckCircle2,
  X,
  Trash2,
  Edit3,
  AlertCircle,
  Filter,
  Sparkles
} from 'lucide-react';

const INITIAL_HUB_INVENTORY = [
  {
    id: 'hub_inv_101',
    cropName: 'Sharbati Wheat',
    cropNameHi: 'शरबती गेहूं',
    category: 'grains',
    quantity: 850,
    unit: 'quintal',
    pricePerUnit: 2650,
    storageType: 'dry_warehouse',
    qualityGrade: 'Grade A',
    locationBay: 'Shed A - Bay 04',
    batchCode: 'BATCH-WHT-901',
    status: 'available',
    image: 'https://images.unsplash.com/photo-1574323347407-f5e1ad6d020b?auto=format&fit=crop&w=800&q=80'
  },
  {
    id: 'hub_inv_102',
    cropName: 'Mustard Seeds (Black)',
    cropNameHi: 'काली सरसों बीज',
    category: 'seeds',
    quantity: 420,
    unit: 'quintal',
    pricePerUnit: 5800,
    storageType: 'dry_warehouse',
    qualityGrade: 'Grade A',
    locationBay: 'Shed B - Bay 12',
    batchCode: 'BATCH-MSTD-402',
    status: 'available',
    image: 'https://images.unsplash.com/photo-1615485290382-441e4d049cb5?auto=format&fit=crop&w=800&q=80'
  },
  {
    id: 'hub_inv_103',
    cropName: 'Desi Chana (Chickpeas)',
    cropNameHi: 'देशी चना',
    category: 'pulses',
    quantity: 610,
    unit: 'quintal',
    pricePerUnit: 4950,
    storageType: 'dry_warehouse',
    qualityGrade: 'Grade A',
    locationBay: 'Shed C - Bay 02',
    batchCode: 'BATCH-CHN-108',
    status: 'available',
    image: 'https://images.unsplash.com/photo-1515543904379-3d757afe72e3?auto=format&fit=crop&w=800&q=80'
  },
  {
    id: 'hub_inv_104',
    cropName: 'Red Onion (Nasik Premium)',
    cropNameHi: 'नासिक लाल प्याज',
    category: 'vegetables',
    quantity: 350,
    unit: 'quintal',
    pricePerUnit: 1850,
    storageType: 'cold_storage',
    qualityGrade: 'Grade A+',
    locationBay: 'Cold Vault 02',
    batchCode: 'BATCH-[#2e7d32]-044',
    status: 'available',
    image: 'https://images.unsplash.com/photo-1618512496248-a07fe83aa8cb?auto=format&fit=crop&w=800&q=80'
  },
  {
    id: 'hub_inv_105',
    cropName: 'Turmeric Roots (Whole)',
    cropNameHi: 'साबुत हल्दी गांठ',
    category: 'spices',
    quantity: 210,
    unit: 'quintal',
    pricePerUnit: 12400,
    storageType: 'dry_warehouse',
    qualityGrade: 'Export Grade',
    locationBay: 'Shed D - Bay 08',
    batchCode: 'BATCH-TRM-889',
    status: 'available',
    image: 'https://images.unsplash.com/photo-1615485290382-441e4d049cb5?auto=format&fit=crop&w=800&q=80'
  },
  {
    id: 'hub_inv_106',
    cropName: 'Kashmiri Apples (Grade A)',
    cropNameHi: 'कश्मीरी सेब (ग्रेड ए)',
    category: 'fruits',
    quantity: 180,
    unit: 'quintal',
    pricePerUnit: 8200,
    storageType: 'cold_storage',
    qualityGrade: 'Grade A+',
    locationBay: 'Cold Vault 01',
    batchCode: 'BATCH-APL-301',
    status: 'low_stock',
    image: 'https://images.unsplash.com/photo-1560806887-1e4cd0b6cbd6?auto=format&fit=crop&w=800&q=80'
  }
];

export default function HubInventory() {
  const { lang, t } = useOutletContext();
  const invT = t.inventoryPage || {};

  // Inventory items state persisted in LocalStorage
  const [items, setItems] = useState(() => {
    try {
      const saved = localStorage.getItem('khetsetu_hub_inventory');
      if (saved) return JSON.parse(saved);
    } catch (e) {
      console.warn('Failed to load hub inventory:', e);
    }
    return INITIAL_HUB_INVENTORY;
  });

  // Filters & Search
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCategory, setSelectedCategory] = useState('all');

  // Modal State for Adding Product
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [toast, setToast] = useState(null);

  const showToast = (msg, type = 'success') => {
    setToast({ msg, type });
    setTimeout(() => setToast(null), 4000);
  };

  // Save to localStorage when items update
  useEffect(() => {
    try {
      localStorage.setItem('khetsetu_hub_inventory', JSON.stringify(items));
    } catch (e) {
      console.warn(e);
    }
  }, [items]);

  // Form State for New Product Modal
  const [newProduct, setNewProduct] = useState({
    cropName: '',
    cropNameHi: '',
    category: 'grains',
    quantity: '',
    unit: 'quintal',
    pricePerUnit: '',
    storageType: 'dry_warehouse',
    qualityGrade: 'Grade A',
    locationBay: '',
    batchCode: '',
    image: ''
  });

  // Handle Category Boxes
  const categoryBoxes = [
    { id: 'all', label: invT.allCategories || 'All Categories', icon: Layers, count: items.length },
    { id: 'grains', label: invT.categories?.grains || 'Grains', icon: Wheat, count: items.filter(i => i.category === 'grains').length },
    { id: 'seeds', label: invT.categories?.seeds || 'Seeds', icon: Tag, count: items.filter(i => i.category === 'seeds').length },
    { id: 'pulses', label: invT.categories?.pulses || 'Pulses', icon: Package, count: items.filter(i => i.category === 'pulses').length },
    { id: 'spices', label: invT.categories?.spices || 'Spices', icon: Sparkles, count: items.filter(i => i.category === 'spices').length },
    { id: 'vegetables', label: invT.categories?.vegetables || 'Vegetables', icon: ThermometerSnowflake, count: items.filter(i => i.category === 'vegetables').length },
    { id: 'fruits', label: invT.categories?.fruits || 'Fruits', icon: Layers, count: items.filter(i => i.category === 'fruits').length }
  ];

  // Filter items based on category and search query
  const filteredItems = items.filter((item) => {
    const matchesCategory = selectedCategory === 'all' || item.category === selectedCategory;
    const query = searchQuery.toLowerCase().trim();
    const matchesSearch =
      !query ||
      item.cropName?.toLowerCase().includes(query) ||
      item.cropNameHi?.toLowerCase().includes(query) ||
      item.qualityGrade?.toLowerCase().includes(query) ||
      item.batchCode?.toLowerCase().includes(query) ||
      item.locationBay?.toLowerCase().includes(query);

    return matchesCategory && matchesSearch;
  });

  // Stats
  const totalVolume = items.reduce((sum, i) => sum + Number(i.quantity || 0), 0);
  const lowStockCount = items.filter((i) => Number(i.quantity) < 200).length;

  // Add Product Submit
  const handleAddProductSubmit = (e) => {
    e.preventDefault();
    if (!newProduct.cropName.trim()) {
      alert(lang === 'hi' ? 'कृपया उत्पाद का नाम दर्ज करें' : 'Please enter product name');
      return;
    }

    const defaultImages = {
      grains: 'https://images.unsplash.com/photo-1574323347407-f5e1ad6d020b?auto=format&fit=crop&w=800&q=80',
      seeds: 'https://images.unsplash.com/photo-1615485290382-441e4d049cb5?auto=format&fit=crop&w=800&q=80',
      pulses: 'https://images.unsplash.com/photo-1515543904379-3d757afe72e3?auto=format&fit=crop&w=800&q=80',
      spices: 'https://images.unsplash.com/photo-1615485290382-441e4d049cb5?auto=format&fit=crop&w=800&q=80',
      vegetables: 'https://images.unsplash.com/photo-1618512496248-a07fe83aa8cb?auto=format&fit=crop&w=800&q=80',
      fruits: 'https://images.unsplash.com/photo-1560806887-1e4cd0b6cbd6?auto=format&fit=crop&w=800&q=80'
    };

    const newItemObj = {
      id: `hub_inv_${Date.now()}`,
      cropName: newProduct.cropName,
      cropNameHi: newProduct.cropNameHi || newProduct.cropName,
      category: newProduct.category,
      quantity: Number(newProduct.quantity) || 100,
      unit: newProduct.unit || 'quintal',
      pricePerUnit: Number(newProduct.pricePerUnit) || 2000,
      storageType: newProduct.storageType,
      qualityGrade: newProduct.qualityGrade || 'Grade A',
      locationBay: newProduct.locationBay || 'Shed A - Bay 01',
      batchCode: newProduct.batchCode.toUpperCase() || `BATCH-HUB-${Math.floor(100 + Math.random() * 900)}`,
      status: Number(newProduct.quantity) < 200 ? 'low_stock' : 'available',
      image: newProduct.image.trim() || defaultImages[newProduct.category] || defaultImages.grains
    };

    setItems([newItemObj, ...items]);
    setIsModalOpen(false);
    showToast(
      lang === 'hi'
        ? `✅ "${newItemObj.cropNameHi}" इन्वेंटरी में सफलतापूर्वक जोड़ दिया गया है!`
        : `✅ "${newItemObj.cropName}" added successfully to hub inventory!`
    );

    // Reset Form
    setNewProduct({
      cropName: '',
      cropNameHi: '',
      category: 'grains',
      quantity: '',
      unit: 'quintal',
      pricePerUnit: '',
      storageType: 'dry_warehouse',
      qualityGrade: 'Grade A',
      locationBay: '',
      batchCode: '',
      image: ''
    });
  };

  // Delete product
  const handleDeleteItem = (id) => {
    if (window.confirm(lang === 'hi' ? 'क्या आप वाकई इस उत्पाद को इन्वेंटरी से हटाना चाहते हैं?' : 'Are you sure you want to delete this item from inventory?')) {
      setItems(items.filter((i) => i.id !== id));
      showToast(lang === 'hi' ? 'उत्पाद हटा दिया गया है' : 'Product deleted successfully', 'warning');
    }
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

      {/* HEADER TITLE & STATS CARDS */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-extrabold text-slate-900 tracking-tight">
            {invT.title || 'Hub Inventory Management'}
          </h1>
          <p className="text-xs sm:text-sm text-slate-500 font-medium mt-1">
            {invT.subtitle || 'Manage grain stocks, seed reserves, cold storage allocation, and produce batches.'}
          </p>
        </div>

        {/* Quick Top Stats Pills */}
        <div className="flex items-center gap-2 sm:gap-3 flex-wrap">
          <div className="bg-white px-3.5 py-2 rounded-xl border border-slate-200/80 shadow-2xs flex items-center gap-2.5">
            <div className="p-2 rounded-lg bg-emerald-50 text-emerald-700">
              <Package className="w-4 h-4" />
            </div>
            <div>
              <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block">{invT.stats?.totalItems || 'Items'}</span>
              <span className="text-sm font-black text-slate-900">{items.length}</span>
            </div>
          </div>

          <div className="bg-white px-3.5 py-2 rounded-xl border border-slate-200/80 shadow-2xs flex items-center gap-2.5">
            <div className="p-2 rounded-lg bg-blue-50 text-blue-700">
              <WarehouseIcon className="w-4 h-4" />
            </div>
            <div>
              <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block">{invT.stats?.totalVolume || 'Total Vol'}</span>
              <span className="text-sm font-black text-slate-900">{totalVolume.toLocaleString('en-IN')} Qtl</span>
            </div>
          </div>

          {lowStockAlertsCount(lowStockCount)}
        </div>
      </div>

      {/* FILTER & SEARCH CONTROLS (EXACT DEALER SECTION STYLE & ALIGNED BUTTONS) */}
      <div className="flex flex-col lg:flex-row items-stretch lg:items-center justify-between gap-3">
        {/* Search Input Bar */}
        <div className="relative flex-1 max-w-md">
          <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder={invT.searchPlaceholder || 'Search products by name, category, grade, or batch ID...'}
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

        {/* Small Category Options Pills (Same Line, Same Height h-10, Dealer Style) */}
        <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5 max-w-full text-xs font-semibold custom-scrollbar">
          {categoryBoxes.map((cat) => {
            const isSelected = selectedCategory === cat.id;

            return (
              <button
                key={cat.id}
                onClick={() => setSelectedCategory(cat.id)}
                className={`h-10 px-3.5 rounded-xl transition-all whitespace-nowrap cursor-pointer text-xs flex items-center justify-center gap-1.5 ${
                  isSelected
                    ? 'bg-emerald-700 text-white shadow-xs font-bold'
                    : 'bg-white text-slate-600 hover:bg-slate-100 border border-slate-200/80'
                }`}
              >
                <span>{cat.label}</span>
                <span className={`text-[10px] font-black px-1.5 py-0.2 rounded-full ${
                  isSelected ? 'bg-emerald-800 text-white' : 'bg-slate-100 text-slate-500'
                }`}>
                  {cat.count}
                </span>
              </button>
            );
          })}
        </div>

        {/* Primary Action Button: + Add Product (Same Height h-10, Aligned) */}
        <button
          onClick={() => setIsModalOpen(true)}
          className="h-10 px-4 rounded-xl bg-emerald-700 hover:bg-emerald-800 active:scale-[0.98] text-white font-bold text-xs shadow-xs transition-all flex items-center justify-center gap-1.5 shrink-0 cursor-pointer whitespace-nowrap"
        >
          <Plus className="w-4 h-4 stroke-[2.5]" />
          <span>{invT.addProductBtn || 'Add Product'}</span>
        </button>
      </div>

      {/* PRODUCTS IN BOXES GRID (Bottom Section) */}
      <div className="space-y-3">
        <div className="flex items-center justify-between">
          <span className="text-xs font-extrabold text-slate-400 uppercase tracking-wider">
            {lang === 'hi' ? `उपलब्ध उत्पाद (${filteredItems.length})` : `Inventory Stock Items (${filteredItems.length})`}
          </span>
        </div>

        {filteredItems.length === 0 ? (
          <div className="bg-white rounded-2xl border border-slate-200 p-12 text-center space-y-3 shadow-2xs">
            <div className="w-14 h-14 rounded-full bg-emerald-50 text-emerald-700 flex items-center justify-center mx-auto">
              <Package className="w-7 h-7" />
            </div>
            <h3 className="font-bold text-slate-800 text-base">
              {invT.noItemsFound || 'No inventory items match your search or filter criteria.'}
            </h3>
            <button
              onClick={() => { setSelectedCategory('all'); setSearchQuery(''); }}
              className="text-xs font-bold text-emerald-700 hover:underline"
            >
              {lang === 'hi' ? 'सभी फ़िल्टर रीसेट करें' : 'Reset All Filters'}
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {filteredItems.map((item) => {
              const isCold = item.storageType === 'cold_storage';
              const isLow = Number(item.quantity) < 200;

              return (
                <div
                  key={item.id}
                  className="bg-white rounded-2xl border border-slate-200/90 shadow-2xs hover:shadow-md transition-all duration-200 overflow-hidden flex flex-col justify-between group"
                >
                  {/* Image & Header Top Badges */}
                  <div className="relative h-44 w-full bg-slate-100 overflow-hidden">
                    <img
                      src={item.image}
                      alt={item.cropName}
                      className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                    />
                    <div className="absolute inset-0 bg-gradient-to-t from-slate-900/70 via-transparent to-black/20" />

                    {/* Quality Grade Badge (Top Left) */}
                    <span className="absolute top-3 left-3 bg-white/95 backdrop-blur-xs text-emerald-900 font-extrabold text-[10px] px-2 py-0.5 rounded-lg shadow-2xs border border-emerald-200">
                      {item.qualityGrade || 'Grade A'}
                    </span>

                    {/* Storage Type Badge (Top Right) */}
                    <span className={`absolute top-3 right-3 text-white font-extrabold text-[10px] px-2 py-0.5 rounded-lg shadow-2xs flex items-center gap-1 ${
                      isCold ? 'bg-blue-600' : 'bg-amber-600'
                    }`}>
                      {isCold ? <ThermometerSnowflake className="w-3 h-3" /> : <WarehouseIcon className="w-3 h-3" />}
                      <span>{isCold ? (lang === 'hi' ? 'कोल्ड स्टोरेज' : 'Cold Storage') : (lang === 'hi' ? 'शुष्क गोदाम' : 'Dry Warehouse')}</span>
                    </span>

                    {/* Bottom Title on Image */}
                    <div className="absolute bottom-3 left-3 right-3 text-white">
                      <h3 className="font-extrabold text-base sm:text-lg leading-tight truncate drop-shadow-xs">
                        {lang === 'hi' ? item.cropNameHi || item.cropName : item.cropName}
                      </h3>
                      <span className="text-[11px] text-slate-200 font-mono">
                        {item.batchCode}
                      </span>
                    </div>
                  </div>

                  {/* Card Content Details */}
                  <div className="p-4 space-y-3 flex-1 flex flex-col justify-between">
                    <div className="grid grid-cols-2 gap-2 text-xs">
                      <div className="bg-slate-50 p-2.5 rounded-xl border border-slate-100">
                        <span className="text-[10px] font-extrabold text-slate-400 uppercase tracking-wider block">
                          {invT.card?.stock || 'In Stock'}
                        </span>
                        <span className={`font-black text-sm ${isLow ? 'text-amber-700' : 'text-slate-900'}`}>
                          {item.quantity} {item.unit === 'kg' ? 'kg' : 'Qtl'}
                        </span>
                      </div>

                      <div className="bg-slate-50 p-2.5 rounded-xl border border-slate-100">
                        <span className="text-[10px] font-extrabold text-slate-400 uppercase tracking-wider block">
                          {invT.card?.price || 'Base Rate'}
                        </span>
                        <span className="font-black text-sm text-emerald-800">
                          ₹{Number(item.pricePerUnit).toLocaleString('en-IN')} / {item.unit === 'kg' ? 'kg' : 'Qtl'}
                        </span>
                      </div>
                    </div>

                    <div className="flex items-center justify-between text-xs text-slate-500 pt-1 border-t border-slate-100">
                      <span className="flex items-center gap-1 truncate text-[11px]">
                        <MapPin className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                        <span className="font-semibold text-slate-700 truncate">{item.locationBay}</span>
                      </span>

                      {isLow && (
                        <span className="text-[10px] font-extrabold text-amber-700 bg-amber-50 border border-amber-200 px-1.5 py-0.5 rounded-md shrink-0">
                          Low Stock
                        </span>
                      )}
                    </div>
                  </div>

                  {/* Card Actions Footer */}
                  <div className="px-4 py-2.5 bg-slate-50 border-t border-slate-100 flex items-center justify-between">
                    <button
                      onClick={() => {
                        const newQty = prompt(lang === 'hi' ? 'नई स्टॉक मात्रा दर्ज करें (Quintals):' : 'Enter updated stock quantity (Quintals):', item.quantity);
                        if (newQty !== null && !isNaN(newQty)) {
                          setItems(items.map(i => i.id === item.id ? { ...i, quantity: Number(newQty) } : i));
                          showToast(lang === 'hi' ? 'स्टॉक मात्रा अपडेट की गई' : 'Stock quantity updated');
                        }
                      }}
                      className="text-xs font-extrabold text-emerald-700 hover:text-emerald-800 flex items-center gap-1 cursor-pointer"
                    >
                      <Edit3 className="w-3.5 h-3.5" />
                      <span>{invT.card?.actions?.edit || 'Edit Stock'}</span>
                    </button>

                    <button
                      onClick={() => handleDeleteItem(item.id)}
                      className="text-xs font-bold text-slate-400 hover:text-red-600 transition-colors p-1 cursor-pointer"
                      title="Delete Product"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* INTERACTIVE MODAL: + ADD PRODUCT */}
      {isModalOpen && (
        <div
          onClick={() => setIsModalOpen(false)}
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs animate-in fade-in duration-200"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="bg-white rounded-2xl max-w-xl w-full max-h-[90vh] overflow-y-auto shadow-2xl border border-slate-200 p-6 animate-in zoom-in-95 duration-200 custom-scrollbar"
          >
            {/* Modal Header */}
            <div className="flex items-center justify-between pb-4 border-b border-slate-100 mb-5">
              <div>
                <h3 className="font-extrabold text-lg sm:text-xl text-slate-900">
                  {invT.modal?.title || 'Add New Produce to Hub Inventory'}
                </h3>
                <p className="text-xs text-slate-500 font-medium mt-0.5">
                  {invT.modal?.subtitle || 'Fill in details to register new stock in the central warehouse directory.'}
                </p>
              </div>

              <button
                onClick={() => setIsModalOpen(false)}
                className="p-1.5 rounded-xl text-slate-400 hover:text-slate-700 hover:bg-slate-100 transition-colors cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Modal Form */}
            <form onSubmit={handleAddProductSubmit} className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    {invT.modal?.fields?.cropName || 'Product Name (English)'} *
                  </label>
                  <input
                    type="text"
                    required
                    placeholder="e.g. Basmati Rice 1121"
                    value={newProduct.cropName}
                    onChange={(e) => setNewProduct({ ...newProduct, cropName: e.target.value })}
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs font-medium text-slate-800 focus:outline-none focus:ring-2 focus:ring-emerald-500"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    {invT.modal?.fields?.cropNameHi || 'Product Name (Hindi)'}
                  </label>
                  <input
                    type="text"
                    placeholder="उदा. बासमती चावल 1121"
                    value={newProduct.cropNameHi}
                    onChange={(e) => setNewProduct({ ...newProduct, cropNameHi: e.target.value })}
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs font-medium text-slate-800 focus:outline-none focus:ring-2 focus:ring-emerald-500"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    {invT.modal?.fields?.category || 'Category'} *
                  </label>
                  <select
                    value={newProduct.category}
                    onChange={(e) => setNewProduct({ ...newProduct, category: e.target.value })}
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs font-bold text-slate-800 focus:outline-none focus:ring-2 focus:ring-emerald-500"
                  >
                    <option value="grains">Grains (अनाज)</option>
                    <option value="seeds">Seeds (बीज)</option>
                    <option value="pulses">Pulses (दालें)</option>
                    <option value="spices">Spices (मसाले)</option>
                    <option value="vegetables">Vegetables (सब्जियां)</option>
                    <option value="fruits">Fruits (फल)</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    {invT.modal?.fields?.storageType || 'Storage Type'} *
                  </label>
                  <select
                    value={newProduct.storageType}
                    onChange={(e) => setNewProduct({ ...newProduct, storageType: e.target.value })}
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs font-bold text-slate-800 focus:outline-none focus:ring-2 focus:ring-emerald-500"
                  >
                    <option value="dry_warehouse">Dry Warehouse (शुष्क गोदाम)</option>
                    <option value="cold_storage">Cold Storage (कोल्ड स्टोरेज)</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    {invT.modal?.fields?.quantity || 'Quantity'} *
                  </label>
                  <input
                    type="number"
                    required
                    min="1"
                    placeholder="e.g. 500"
                    value={newProduct.quantity}
                    onChange={(e) => setNewProduct({ ...newProduct, quantity: e.target.value })}
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs font-medium text-slate-800 focus:outline-none focus:ring-2 focus:ring-emerald-500"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    {invT.modal?.fields?.unit || 'Unit'}
                  </label>
                  <select
                    value={newProduct.unit}
                    onChange={(e) => setNewProduct({ ...newProduct, unit: e.target.value })}
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs font-bold text-slate-800 focus:outline-none focus:ring-2 focus:ring-emerald-500"
                  >
                    <option value="quintal">Quintals (क्विंटल)</option>
                    <option value="kg">Kg (किग्रा)</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    {invT.modal?.fields?.pricePerUnit || 'Price / Unit (₹)'} *
                  </label>
                  <input
                    type="number"
                    required
                    placeholder="e.g. 3200"
                    value={newProduct.pricePerUnit}
                    onChange={(e) => setNewProduct({ ...newProduct, pricePerUnit: e.target.value })}
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs font-medium text-slate-800 focus:outline-none focus:ring-2 focus:ring-emerald-500"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    {invT.modal?.fields?.qualityGrade || 'Quality Grade'}
                  </label>
                  <select
                    value={newProduct.qualityGrade}
                    onChange={(e) => setNewProduct({ ...newProduct, qualityGrade: e.target.value })}
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs font-bold text-slate-800 focus:outline-none focus:ring-2 focus:ring-emerald-500"
                  >
                    <option value="Grade A+">Grade A+ (Premium)</option>
                    <option value="Grade A">Grade A (Standard)</option>
                    <option value="Grade B">Grade B</option>
                    <option value="Organic Certified">Organic Certified</option>
                    <option value="Export Quality">Export Quality</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    {invT.modal?.fields?.locationBay || 'Warehouse Bay / Shed'}
                  </label>
                  <input
                    type="text"
                    placeholder="e.g. Shed B - Bay 05"
                    value={newProduct.locationBay}
                    onChange={(e) => setNewProduct({ ...newProduct, locationBay: e.target.value })}
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs font-medium text-slate-800 focus:outline-none focus:ring-2 focus:ring-emerald-500"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  {invT.modal?.fields?.imageUrl || 'Product Image URL (Optional)'}
                </label>
                <input
                  type="url"
                  placeholder="https://images.unsplash.com/..."
                  value={newProduct.image}
                  onChange={(e) => setNewProduct({ ...newProduct, image: e.target.value })}
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs font-medium text-slate-800 focus:outline-none focus:ring-2 focus:ring-emerald-500"
                />
              </div>

              {/* Action Buttons */}
              <div className="pt-4 border-t border-slate-100 flex items-center justify-end gap-3">
                <button
                  type="button"
                  onClick={() => setIsModalOpen(false)}
                  className="py-2.5 px-4 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold text-xs cursor-pointer transition-colors"
                >
                  {invT.modal?.cancelBtn || 'Cancel'}
                </button>

                <button
                  type="submit"
                  className="py-2.5 px-6 rounded-xl bg-[#2e7d32] hover:bg-[#256628] text-white font-bold text-xs shadow-md shadow-emerald-900/20 cursor-pointer transition-all flex items-center gap-1.5"
                >
                  <Plus className="w-4 h-4" />
                  <span>{invT.modal?.submitBtn || 'Add to Hub Inventory'}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}

function lowStockAlertsCount(count) {
  return (
    <div className="bg-white px-3.5 py-2 rounded-xl border border-slate-200/80 shadow-2xs flex items-center gap-2.5">
      <div className="p-2 rounded-lg bg-amber-50 text-amber-700">
        <AlertCircle className="w-4 h-4" />
      </div>
      <div>
        <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block">Low Stock</span>
        <span className="text-sm font-black text-amber-700">{count}</span>
      </div>
    </div>
  );
}
