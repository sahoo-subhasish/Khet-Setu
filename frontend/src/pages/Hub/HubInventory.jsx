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
  Sparkles,
  ChevronDown,
  ChevronUp,
  User,
  Phone,
  Truck,
  Building2,
  History,
  Clock,
  ArrowUpRight
} from 'lucide-react';

export default function HubInventory() {
  const { lang, t } = useOutletContext();
  const invT = t.inventoryPage || {};

  // Real-time Inventory items state from MongoDB
  const [items, setItems] = useState([]);

  // Active Tab ('active' vs 'dispatched')
  const [activeTab, setActiveTab] = useState('active');

  // Expanded Crops Set (for Level 1 -> Level 2 accordion drilldown)
  const [expandedCrops, setExpandedCrops] = useState({});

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

  // Toggle crop expansion
  const toggleCropExpand = (cropKey) => {
    setExpandedCrops((prev) => ({
      ...prev,
      [cropKey]: !prev[cropKey]
    }));
  };

  // Fetch real-time Hub Inventory from backend API
  useEffect(() => {
    const fetchBackendInventory = async () => {
      try {
        const token = localStorage.getItem('token') || sessionStorage.getItem('token');
        const headers = { 'Content-Type': 'application/json' };
        if (token) headers['Authorization'] = `Bearer ${token}`;

        const res = await fetch('/api/inventory', {
          credentials: 'include',
          headers,
        });
        const data = await res.json();
        if (data.success && Array.isArray(data.inventory)) {
          const mapped = data.inventory.map((inv) => {
            const buyerObj = inv.orderId?.buyerId && typeof inv.orderId.buyerId === 'object' ? inv.orderId.buyerId : null;
            const sellerObj = inv.sellerId && typeof inv.sellerId === 'object' ? inv.sellerId : null;
            const qcObj = inv.qualityCheckId && typeof inv.qualityCheckId === 'object' ? inv.qualityCheckId : null;

            const currentKg = inv.currentQuantityKg !== undefined ? inv.currentQuantityKg : (inv.initialQuantityKg || 100);

            return {
              id: inv._id,
              cropName: inv.cropName ? (inv.cropName.charAt(0).toUpperCase() + inv.cropName.slice(1)) : 'Fresh Crop',
              cropNameHi: inv.cropName || 'फसल',
              category: inv.cropCategory || 'vegetables',
              quantityKg: currentKg,
              initialQuantityKg: inv.initialQuantityKg || currentKg || 100,
              unit: 'kg',
              pricePerUnit: inv.pricePerUnit || 2500,
              storageType: inv.storageType || 'dry_warehouse',
              qualityGrade: qcObj?.assignedGrade ? qcObj.assignedGrade.replace('_', ' ') : (inv.assignedGrade ? inv.assignedGrade.replace('_', ' ') : 'Grade A'),
              moisturePercentage: qcObj?.moisturePercentage || 12,
              locationBay: `${inv.chamberNumber || 'Shed A'} - ${inv.rackBinLocation || 'Bay 04'}`,
              batchCode: inv.inventoryBatchId || `BATCH-${Date.now().toString().slice(-4)}`,
              batchStatus: inv.batchStatus || 'in_stock',
              receivedAt: inv.receivedAt ? new Date(inv.receivedAt).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' }) : 'Recently',
              orderInfo: inv.orderId ? {
                orderId: inv.orderId.orderId || inv.orderId._id,
                orderStatus: inv.orderId.orderStatus,
                buyerName: buyerObj ? (buyerObj.companyName || buyerObj.fullName || buyerObj.name) : 'Registered Buyer',
                buyerRole: buyerObj?.role || 'industrial_buyer',
                buyerPhone: buyerObj?.phone || '+91 98765 43210',
                deliveryAddress: typeof inv.orderId.deliveryLocation === 'string' ? inv.orderId.deliveryLocation : (inv.orderId.deliveryLocation?.addressLine || 'Central Mandi Hub')
              } : null,
              sellerInfo: sellerObj ? {
                sellerName: sellerObj.companyName || sellerObj.fullName || sellerObj.name || 'Farmer Collective',
                sellerPhone: sellerObj.phone || '+91 98765 43210',
                sellerRole: sellerObj.role || 'farmer'
              } : null,
              image: inv.cropImage || 'https://images.unsplash.com/photo-1574323347407-f5e1ad6d020b?auto=format&fit=crop&w=800&q=80'
            };
          });
          setItems(mapped);
        }
      } catch (err) {
        console.warn('⚠️ Fetch backend inventory notice:', err.message);
      }
    };

    fetchBackendInventory();
  }, []);

  // Dispatched statuses list
  const dispatchedStatuses = [
    'inter_hub_transit',
    'out_for_delivery',
    'in_transit',
    'delivered_to_buyer',
    'delivered',
    'completed',
    'dispatched',
    'dispatched_by_farmer',
    'dispatched_from_origin_hub',
    'ready_for_last_mile'
  ];

  // Helper function to check if item/order is dispatched
  const isItemDispatched = (item) => {
    if (item.batchStatus === 'fully_dispatched' || item.quantityKg === 0) return true;
    if (item.orderInfo?.orderStatus && dispatchedStatuses.includes(item.orderInfo.orderStatus)) return true;
    return false;
  };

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

  // Category Boxes
  const categoryBoxes = [
    { id: 'all', label: invT.allCategories || 'All Categories', icon: Layers, count: items.filter(i => activeTab === 'active' ? !isItemDispatched(i) : isItemDispatched(i)).length },
    { id: 'grains', label: invT.categories?.grains || 'Grains', icon: Wheat, count: items.filter(i => i.category === 'grains' && (activeTab === 'active' ? !isItemDispatched(i) : isItemDispatched(i))).length },
    { id: 'seeds', label: invT.categories?.seeds || 'Seeds', icon: Tag, count: items.filter(i => i.category === 'seeds' && (activeTab === 'active' ? !isItemDispatched(i) : isItemDispatched(i))).length },
    { id: 'pulses', label: invT.categories?.pulses || 'Pulses', icon: Package, count: items.filter(i => i.category === 'pulses' && (activeTab === 'active' ? !isItemDispatched(i) : isItemDispatched(i))).length },
    { id: 'spices', label: invT.categories?.spices || 'Spices', icon: Sparkles, count: items.filter(i => i.category === 'spices' && (activeTab === 'active' ? !isItemDispatched(i) : isItemDispatched(i))).length },
    { id: 'vegetables', label: invT.categories?.vegetables || 'Vegetables', icon: ThermometerSnowflake, count: items.filter(i => i.category === 'vegetables' && (activeTab === 'active' ? !isItemDispatched(i) : isItemDispatched(i))).length },
    { id: 'fruits', label: invT.categories?.fruits || 'Fruits', icon: Layers, count: items.filter(i => i.category === 'fruits' && (activeTab === 'active' ? !isItemDispatched(i) : isItemDispatched(i))).length }
  ];

  // Filter items based on Active/Dispatched Tab, category, and search query
  const filteredItems = items.filter((item) => {
    // Tab filter
    const dispatched = isItemDispatched(item);
    if (activeTab === 'active' && dispatched) return false;
    if (activeTab === 'dispatched' && !dispatched) return false;

    // Category filter
    const matchesCategory = selectedCategory === 'all' || item.category === selectedCategory;

    // Search filter
    const query = searchQuery.toLowerCase().trim();
    const matchesSearch =
      !query ||
      item.cropName?.toLowerCase().includes(query) ||
      item.cropNameHi?.toLowerCase().includes(query) ||
      item.qualityGrade?.toLowerCase().includes(query) ||
      item.batchCode?.toLowerCase().includes(query) ||
      item.locationBay?.toLowerCase().includes(query) ||
      item.orderInfo?.buyerName?.toLowerCase().includes(query) ||
      item.orderInfo?.orderId?.toLowerCase().includes(query);

    return matchesCategory && matchesSearch;
  });

  // Group items by Crop Name for Level 1 Summary Cards
  const groupedCrops = filteredItems.reduce((acc, item) => {
    const key = item.cropName;
    if (!acc[key]) {
      acc[key] = {
        cropName: item.cropName,
        cropNameHi: item.cropNameHi,
        category: item.category,
        image: item.image,
        items: [],
        totalKg: 0,
        activeOrdersCount: 0,
        storageTypes: new Set()
      };
    }
    acc[key].items.push(item);
    acc[key].totalKg += Number(item.quantityKg || 0);
    if (item.orderInfo) acc[key].activeOrdersCount += 1;
    acc[key].storageTypes.add(item.storageType);
    return acc;
  }, {});

  const groupedCropList = Object.values(groupedCrops);

  // Overall Stats
  const activeItems = items.filter(i => !isItemDispatched(i));
  const totalActiveVolumeKg = activeItems.reduce((sum, i) => sum + Number(i.quantityKg || 0), 0);
  const totalActiveVolumeQtl = (totalActiveVolumeKg / 100).toFixed(1);
  const lowStockCount = activeItems.filter((i) => Number(i.quantityKg) < 200).length;

  // Add Product Submit Form
  const handleAddProduct = async (e) => {
    e.preventDefault();
    if (!newProduct.cropName || !newProduct.quantity) return;

    const defaultImages = {
      grains: 'https://images.unsplash.com/photo-1574323347407-f5e1ad6d020b?auto=format&fit=crop&w=800&q=80',
      seeds: 'https://images.unsplash.com/photo-1615485290382-441e4d049cb5?auto=format&fit=crop&w=800&q=80',
      pulses: 'https://images.unsplash.com/photo-1515543904379-3d757afe72e3?auto=format&fit=crop&w=800&q=80',
      spices: 'https://images.unsplash.com/photo-1615485290382-441e4d049cb5?auto=format&fit=crop&w=800&q=80',
      vegetables: 'https://images.unsplash.com/photo-1618512496248-a07fe83aa8cb?auto=format&fit=crop&w=800&q=80',
      fruits: 'https://images.unsplash.com/photo-1560806887-1e4cd0b6cbd6?auto=format&fit=crop&w=800&q=80'
    };

    let backendId = null;

    try {
      const token = localStorage.getItem('token') || sessionStorage.getItem('token');
      const headers = { 'Content-Type': 'application/json' };
      if (token) headers['Authorization'] = `Bearer ${token}`;

      const res = await fetch('/api/inventory', {
        method: 'POST',
        credentials: 'include',
        headers,
        body: JSON.stringify({
          cropName: newProduct.cropName,
          variety: newProduct.cropNameHi || 'Grade A Standard',
          cropCategory: newProduct.category,
          cropImage: newProduct.image.trim() || defaultImages[newProduct.category] || defaultImages.grains,
          quantity: Number(newProduct.quantity) || 100,
          unit: newProduct.unit || 'quintal',
          pricePerUnit: Number(newProduct.pricePerUnit) || 2000,
          storageType: newProduct.storageType,
          chamberNumber: newProduct.locationBay || 'Shed A',
          rackBinLocation: 'Bay 01',
          assignedGrade: newProduct.qualityGrade === 'Grade A+' ? 'Grade_A' : 'Grade_A',
        })
      });
      const data = await res.json();
      if (data.success && data.inventoryItem) {
        backendId = data.inventoryItem._id;
      }
    } catch (err) {
      console.warn('Add inventory API notice:', err.message);
    }

    const qtyKg = newProduct.unit === 'quintal' ? Number(newProduct.quantity) * 100 : Number(newProduct.quantity);

    const newItemObj = {
      id: backendId || `hub_inv_${Date.now()}`,
      cropName: newProduct.cropName,
      cropNameHi: newProduct.cropNameHi || newProduct.cropName,
      category: newProduct.category,
      quantityKg: qtyKg,
      initialQuantityKg: qtyKg,
      unit: 'kg',
      pricePerUnit: Number(newProduct.pricePerUnit) || 2000,
      storageType: newProduct.storageType,
      qualityGrade: newProduct.qualityGrade || 'Grade A',
      locationBay: newProduct.locationBay || 'Shed A - Bay 01',
      batchCode: newProduct.batchCode.toUpperCase() || `BATCH-HUB-${Math.floor(100 + Math.random() * 900)}`,
      batchStatus: 'in_stock',
      receivedAt: 'Today',
      orderInfo: null,
      sellerInfo: null,
      image: newProduct.image.trim() || defaultImages[newProduct.category] || defaultImages.grains
    };

    setItems((prev) => [newItemObj, ...prev]);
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
  const handleDeleteItem = async (id) => {
    if (window.confirm(lang === 'hi' ? 'क्या आप वाकई इस उत्पाद को इन्वेंटरी से हटाना चाहते हैं?' : 'Are you sure you want to delete this item from inventory?')) {
      try {
        const token = localStorage.getItem('token') || sessionStorage.getItem('token');
        const headers = { 'Content-Type': 'application/json' };
        if (token) headers['Authorization'] = `Bearer ${token}`;

        await fetch(`/api/inventory/${id}`, {
          method: 'DELETE',
          credentials: 'include',
          headers,
        });
      } catch (err) {
        console.warn('Delete inventory API notice:', err.message);
      }

      setItems((prev) => prev.filter((i) => i.id !== id));
      showToast(lang === 'hi' ? 'उत्पाद हटा दिया गया है' : 'Product deleted successfully from hub inventory', 'warning');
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
            {invT.subtitle || 'Track active crop stocks, order allocations, buyer dispatches, and warehouse cold storage.'}
          </p>
        </div>

        {/* Quick Top Stats Pills */}
        <div className="flex items-center gap-2 sm:gap-3 flex-wrap">
          <div className="bg-white px-3.5 py-2 rounded-xl border border-slate-200/80 shadow-2xs flex items-center gap-2.5">
            <div className="p-2 rounded-lg bg-emerald-50 text-emerald-700">
              <Package className="w-4 h-4" />
            </div>
            <div>
              <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block">{invT.stats?.totalItems || 'Active Batches'}</span>
              <span className="text-sm font-black text-slate-900">{activeItems.length}</span>
            </div>
          </div>

          <div className="bg-white px-3.5 py-2 rounded-xl border border-slate-200/80 shadow-2xs flex items-center gap-2.5">
            <div className="p-2 rounded-lg bg-blue-50 text-blue-700">
              <WarehouseIcon className="w-4 h-4" />
            </div>
            <div>
              <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block">{invT.stats?.totalVolume || 'Active Stock Vol'}</span>
              <span className="text-sm font-black text-slate-900">{totalActiveVolumeQtl} Qtl <span className="text-xs text-slate-400 font-medium">({totalActiveVolumeKg.toLocaleString('en-IN')} kg)</span></span>
            </div>
          </div>

          <div className="bg-white px-3.5 py-2 rounded-xl border border-slate-200/80 shadow-2xs flex items-center gap-2.5">
            <div className="p-2 rounded-lg bg-amber-50 text-amber-700">
              <AlertCircle className="w-4 h-4" />
            </div>
            <div>
              <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block">Low Stock Alert</span>
              <span className="text-sm font-black text-amber-700">{lowStockCount}</span>
            </div>
          </div>
        </div>
      </div>

      {/* TAB TOGGLE: Active Hub Inventory vs Dispatched History */}
      <div className="flex items-center justify-between border-b border-slate-200 pb-2">
        <div className="flex items-center gap-2">
          <button
            onClick={() => setActiveTab('active')}
            className={`px-4 py-2 rounded-xl font-bold text-xs transition-all flex items-center gap-2 cursor-pointer ${
              activeTab === 'active'
                ? 'bg-emerald-700 text-white shadow-xs'
                : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
            }`}
          >
            <WarehouseIcon className="w-4 h-4" />
            <span>{lang === 'hi' ? 'सक्रिय इन्वेंटरी (स्टॉक में)' : 'Active Inventory (In Stock)'}</span>
            <span className={`text-[10px] font-black px-2 py-0.5 rounded-full ${
              activeTab === 'active' ? 'bg-emerald-800 text-white' : 'bg-slate-200 text-slate-700'
            }`}>
              {items.filter(i => !isItemDispatched(i)).length}
            </span>
          </button>

          <button
            onClick={() => setActiveTab('dispatched')}
            className={`px-4 py-2 rounded-xl font-bold text-xs transition-all flex items-center gap-2 cursor-pointer ${
              activeTab === 'dispatched'
                ? 'bg-slate-800 text-white shadow-xs'
                : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
            }`}
          >
            <History className="w-4 h-4" />
            <span>{lang === 'hi' ? 'डिस्पैच इतिहास' : 'Dispatched History'}</span>
            <span className={`text-[10px] font-black px-2 py-0.5 rounded-full ${
              activeTab === 'dispatched' ? 'bg-slate-700 text-white' : 'bg-slate-200 text-slate-700'
            }`}>
              {items.filter(i => isItemDispatched(i)).length}
            </span>
          </button>
        </div>
      </div>

      {/* FILTER & SEARCH CONTROLS */}
      <div className="flex flex-col lg:flex-row items-stretch lg:items-center justify-between gap-3">
        {/* Search Input Bar */}
        <div className="relative flex-1 max-w-md">
          <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder={invT.searchPlaceholder || 'Search by crop, buyer name, order ID, or batch...'}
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

        {/* Small Category Options Pills */}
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

        {/* Primary Action Button: + Add Product */}
        <button
          onClick={() => setIsModalOpen(true)}
          className="h-10 px-4 rounded-xl bg-emerald-700 hover:bg-emerald-800 active:scale-[0.98] text-white font-bold text-xs shadow-xs transition-all flex items-center justify-center gap-1.5 shrink-0 cursor-pointer whitespace-nowrap"
        >
          <Plus className="w-4 h-4 stroke-[2.5]" />
          <span>{invT.addProductBtn || 'Add Product'}</span>
        </button>
      </div>

      {/* 2-LEVEL INVENTORY SECTION: LEVEL 1 GROUPED CROP CARDS */}
      <div className="space-y-4">
        <div className="flex items-center justify-between">
          <span className="text-xs font-extrabold text-slate-400 uppercase tracking-wider">
            {activeTab === 'active'
              ? (lang === 'hi' ? `सक्रिय फसलें (${groupedCropList.length})` : `Active Crop Categories (${groupedCropList.length})`)
              : (lang === 'hi' ? `डिस्पैच की गई फसलें (${groupedCropList.length})` : `Dispatched Crop Records (${groupedCropList.length})`)}
          </span>
        </div>

        {groupedCropList.length === 0 ? (
          <div className="bg-white rounded-2xl border border-slate-200 p-12 text-center space-y-3 shadow-2xs">
            <div className="w-14 h-14 rounded-full bg-emerald-50 text-emerald-700 flex items-center justify-center mx-auto">
              <Package className="w-7 h-7" />
            </div>
            <h3 className="font-bold text-slate-800 text-base">
              {activeTab === 'active'
                ? (invT.noItemsFound || 'No active inventory items match your search or filter criteria.')
                : 'No dispatched order items found in history.'}
            </h3>
            <button
              onClick={() => { setSelectedCategory('all'); setSearchQuery(''); }}
              className="text-xs font-bold text-emerald-700 hover:underline"
            >
              {lang === 'hi' ? 'सभी फ़िल्टर रीसेट करें' : 'Reset All Filters'}
            </button>
          </div>
        ) : (
          <div className="space-y-4">
            {groupedCropList.map((group) => {
              const isExpanded = expandedCrops[group.cropName] ?? true; // Default open
              const totalQtl = (group.totalKg / 100).toFixed(1);
              const storageArray = Array.from(group.storageTypes);

              return (
                <div
                  key={group.cropName}
                  className="bg-white rounded-2xl border border-slate-200/90 shadow-2xs hover:border-slate-300 transition-all overflow-hidden"
                >
                  {/* LEVEL 1: GROUPED CROP SUMMARY HEADER CARD */}
                  <div
                    onClick={() => toggleCropExpand(group.cropName)}
                    className="p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4 cursor-pointer bg-gradient-to-r from-slate-50/50 to-white hover:bg-slate-50/80 transition-colors"
                  >
                    <div className="flex items-center gap-4">
                      {/* Crop Icon/Thumbnail */}
                      <div className="w-14 h-14 rounded-2xl overflow-hidden shrink-0 border border-slate-200 shadow-2xs relative">
                        <img
                          src={group.image}
                          alt={group.cropName}
                          className="w-full h-full object-cover"
                        />
                      </div>

                      <div>
                        <div className="flex items-center gap-2 flex-wrap">
                          <h3 className="text-base sm:text-lg font-black text-slate-900">
                            {lang === 'hi' ? group.cropNameHi || group.cropName : group.cropName}
                          </h3>
                          <span className="text-[10px] font-extrabold px-2 py-0.5 rounded-full bg-slate-100 text-slate-600 border border-slate-200 uppercase">
                            {group.category}
                          </span>
                        </div>

                        <div className="flex items-center gap-3 text-xs text-slate-500 mt-1 flex-wrap font-medium">
                          <span>{group.items.length} Order Item Batch{group.items.length > 1 ? 'es' : ''}</span>
                          <span>•</span>
                          {group.activeOrdersCount > 0 && (
                            <span className="text-emerald-700 font-bold bg-emerald-50 px-2 py-0.5 rounded-md border border-emerald-100">
                              {group.activeOrdersCount} Allocated Order{group.activeOrdersCount > 1 ? 's' : ''}
                            </span>
                          )}
                          <span>•</span>
                          <span className="flex items-center gap-1 text-slate-600">
                            {storageArray.includes('cold_storage') ? (
                              <span className="flex items-center gap-1 text-blue-700 font-semibold"><ThermometerSnowflake className="w-3.5 h-3.5" /> Cold Storage</span>
                            ) : (
                              <span className="flex items-center gap-1 text-amber-700 font-semibold"><WarehouseIcon className="w-3.5 h-3.5" /> Dry Warehouse</span>
                            )}
                          </span>
                        </div>
                      </div>
                    </div>

                    {/* Stock Volume Stats & Expand Toggle */}
                    <div className="flex items-center justify-between sm:justify-end gap-6 pt-2 sm:pt-0 border-t sm:border-t-0 border-slate-100">
                      <div className="text-left sm:text-right">
                        <span className="text-[10px] font-extrabold text-slate-400 uppercase tracking-wider block">
                          {activeTab === 'active' ? 'Available Stock' : 'Total Dispatched'}
                        </span>
                        <span className="text-base sm:text-lg font-black text-emerald-800">
                          {totalQtl} Qtl <span className="text-xs text-slate-500 font-bold">({group.totalKg.toLocaleString('en-IN')} kg)</span>
                        </span>
                      </div>

                      <button className="p-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 transition-colors">
                        {isExpanded ? <ChevronUp className="w-5 h-5" /> : <ChevronDown className="w-5 h-5" />}
                      </button>
                    </div>
                  </div>

                  {/* LEVEL 2: ORDER ITEM CARDS DRILL-DOWN SECTION */}
                  {isExpanded && (
                    <div className="p-4 sm:p-5 bg-slate-50/70 border-t border-slate-200/80 space-y-4">
                      <div className="text-xs font-bold text-slate-500 uppercase tracking-wider mb-2 flex items-center justify-between">
                        <span>Items & Order Allocations for {group.cropName}</span>
                        <span className="text-slate-400 font-normal">{group.items.length} Batch Record{group.items.length > 1 ? 's' : ''}</span>
                      </div>

                      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                        {group.items.map((item) => {
                          const isLow = Number(item.quantityKg) < 200 && activeTab === 'active';

                          return (
                            <div
                              key={item.id}
                              className="bg-white rounded-xl border border-slate-200 shadow-2xs hover:shadow-md transition-all p-4 space-y-3.5 flex flex-col justify-between"
                            >
                              {/* Item Header & Batch Badge */}
                              <div className="flex items-start justify-between gap-2 pb-2.5 border-b border-slate-100">
                                <div>
                                  <span className="text-xs font-black text-slate-900 font-mono tracking-wide">
                                    {item.batchCode}
                                  </span>
                                  <div className="text-[11px] text-slate-500 flex items-center gap-1 mt-0.5">
                                    <Clock className="w-3 h-3 text-slate-400" />
                                    <span>Received: {item.receivedAt}</span>
                                  </div>
                                </div>

                                {/* Status Badge */}
                                <span className={`text-[10px] font-extrabold px-2 py-0.5 rounded-lg border ${
                                  item.batchStatus === 'fully_dispatched'
                                    ? 'bg-slate-100 text-slate-700 border-slate-300'
                                    : item.batchStatus === 'partially_dispatched'
                                    ? 'bg-blue-50 text-blue-700 border-blue-200'
                                    : 'bg-emerald-50 text-emerald-800 border-emerald-200'
                                }`}>
                                  {item.batchStatus === 'fully_dispatched' ? 'Fully Dispatched' : (item.batchStatus === 'partially_dispatched' ? 'Partially Dispatched' : 'In Stock')}
                                </span>
                              </div>

                              {/* Order & Buyer Info Card Section (Key User Requirement) */}
                              {item.orderInfo ? (
                                <div className="bg-slate-50 p-3 rounded-xl border border-slate-200/80 space-y-2">
                                  <div className="flex items-center justify-between">
                                    <span className="text-[10px] font-extrabold text-emerald-800 uppercase tracking-wider flex items-center gap-1">
                                      <Building2 className="w-3 h-3 text-emerald-600" />
                                      Order Allocation
                                    </span>
                                    <span className="text-[10px] font-extrabold px-1.5 py-0.2 rounded bg-emerald-100 text-emerald-900 font-mono">
                                      #{item.orderInfo.orderId}
                                    </span>
                                  </div>

                                  <div className="space-y-1 text-xs">
                                    <div className="font-bold text-slate-900 flex items-center justify-between">
                                      <span>{item.orderInfo.buyerName}</span>
                                      <span className="text-[10px] text-slate-500 font-semibold uppercase">{item.orderInfo.buyerRole.replace('_', ' ')}</span>
                                    </div>

                                    <div className="text-[11px] text-slate-600 flex items-center gap-1">
                                      <Phone className="w-3 h-3 text-slate-400 shrink-0" />
                                      <span>{item.orderInfo.buyerPhone}</span>
                                    </div>

                                    <div className="text-[11px] text-slate-500 flex items-start gap-1">
                                      <MapPin className="w-3 h-3 text-slate-400 shrink-0 mt-0.5" />
                                      <span className="line-clamp-1">{item.orderInfo.deliveryAddress}</span>
                                    </div>
                                  </div>
                                </div>
                              ) : (
                                <div className="bg-amber-50/60 p-2.5 rounded-xl border border-amber-100 text-xs text-amber-900 flex items-center justify-between">
                                  <span className="font-medium text-[11px]">Unassigned Stock (Direct Hub Batch)</span>
                                  <span className="text-[10px] font-extrabold bg-amber-100 px-1.5 py-0.5 rounded text-amber-800">Unallocated</span>
                                </div>
                              )}

                              {/* Seller Info (if available) */}
                              {item.sellerInfo && (
                                <div className="text-[11px] text-slate-600 flex items-center justify-between px-1">
                                  <span className="text-slate-400 font-medium">Farmer / Seller:</span>
                                  <span className="font-semibold text-slate-800">{item.sellerInfo.sellerName} ({item.sellerInfo.sellerPhone})</span>
                                </div>
                              )}

                              {/* Batch Metrics Grid */}
                              <div className="grid grid-cols-2 gap-2 text-xs">
                                <div className="bg-slate-50 p-2 rounded-xl border border-slate-100">
                                  <span className="text-[9px] font-extrabold text-slate-400 uppercase block">Current Weight</span>
                                  <span className="font-black text-sm text-slate-900">
                                    {(item.quantityKg / 100).toFixed(1)} Qtl <span className="text-[10px] text-slate-500 font-normal">({item.quantityKg} kg)</span>
                                  </span>
                                </div>

                                <div className="bg-slate-50 p-2 rounded-xl border border-slate-100">
                                  <span className="text-[9px] font-extrabold text-slate-400 uppercase block">Quality Grade</span>
                                  <span className="font-extrabold text-xs text-emerald-800 block truncate">
                                    {item.qualityGrade} <span className="text-[10px] text-slate-400 font-normal">({item.moisturePercentage}% Moist)</span>
                                  </span>
                                </div>
                              </div>

                              {/* Storage Location Bay */}
                              <div className="flex items-center justify-between text-xs text-slate-500 pt-1 border-t border-slate-100">
                                <span className="flex items-center gap-1 text-[11px]">
                                  <MapPin className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                                  <span className="font-semibold text-slate-700">{item.locationBay}</span>
                                </span>

                                {isLow && (
                                  <span className="text-[10px] font-extrabold text-amber-700 bg-amber-50 border border-amber-200 px-1.5 py-0.5 rounded">
                                    Low Stock
                                  </span>
                                )}
                              </div>

                              {/* Card Actions Footer */}
                              <div className="pt-2 border-t border-slate-100 flex items-center justify-between">
                                <button
                                  onClick={() => {
                                    const newQtyKg = prompt(lang === 'hi' ? 'नई स्टॉक मात्रा दर्ज करें (Kg):' : 'Enter updated stock quantity in Kg:', item.quantityKg);
                                    if (newQtyKg !== null && !isNaN(newQtyKg)) {
                                      setItems(items.map(i => i.id === item.id ? { ...i, quantityKg: Number(newQtyKg) } : i));
                                      showToast(lang === 'hi' ? 'स्टॉक मात्रा अपडेट की गई' : 'Stock quantity updated');
                                    }
                                  }}
                                  className="text-xs font-extrabold text-emerald-700 hover:text-emerald-800 flex items-center gap-1 cursor-pointer"
                                >
                                  <Edit3 className="w-3 h-3" />
                                  <span>{invT.card?.actions?.edit || 'Edit Stock'}</span>
                                </button>

                                <button
                                  onClick={() => handleDeleteItem(item.id)}
                                  className="text-xs font-bold text-slate-400 hover:text-red-600 transition-colors p-1 cursor-pointer"
                                  title="Delete Batch"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  )}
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
            <form onSubmit={handleAddProduct} className="space-y-4">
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
