import React, { useState, useEffect } from 'react';
import { useOutletContext } from 'react-router-dom';
import { 
  Search, 
  Filter, 
  Calendar, 
  MapPin, 
  Truck, 
  Package, 
  Star, 
  ChevronRight, 
  FileText, 
  CheckCircle2, 
  Lock, 
  X, 
  ExternalLink,
  Clock,
  ArrowRight,
  Loader2
} from 'lucide-react';
import { apiFetch } from '../../utils/apiClient';

const generateRandomOtp = (id, type) => {
  if (!id) return type === 'farm' || type === 'pickup' ? '4182' : '620194';
  const cleanId = String(id).replace(/^(TRIP-HIST-FM-|TRIP-HIST-LM-|TRIP-LM-|TRIP-HIST-|TRIP-|MNF-LM-|MNF-)/, '').split('_')[0].trim();
  const str = cleanId + String(type);
  let hash = 0;
  for (let i = 0; i < str.length; i++) {
    hash = (hash * 31 + str.charCodeAt(i)) & 0xFFFFFFFF;
  }
  const positiveHash = Math.abs(hash);
  return type === 'farm' || type === 'pickup'
    ? (1000 + (positiveHash % 9000)).toString()
    : (100000 + (positiveHash % 900000)).toString();
};

export default function PastTrips() {
  const { lang = 'en', t } = useOutletContext() || {};
  const tr = t?.pastTrips || {};

  const [trips, setTrips] = useState([]);
  const [loading, setLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedType, setSelectedType] = useState('all'); // 'all' | 'first_mile' | 'inter_hub_transfer' | 'last_mile'
  const [selectedStatus, setSelectedStatus] = useState('all'); // 'all' | 'completed' | 'in_transit'
  const [activeModalTrip, setActiveModalTrip] = useState(null);

  useEffect(() => {
    fetchTripHistory();
  }, []);

  const fetchTripHistory = async () => {
    try {
      setLoading(true);
      const res = await apiFetch('/api/transporter/trips/history');
      if (res.ok) {
        const data = await res.json();
        if (data.success && Array.isArray(data.trips)) {
          setTrips(data.trips);
        }
      }
    } catch (err) {
      console.warn('Trip history fetch error:', err.message);
    } finally {
      setLoading(false);
    }
  };

  // Filtered trips
  const filteredTrips = trips.filter((trip) => {
    // Type filter
    if (selectedType !== 'all' && trip.legType !== selectedType) return false;

    // Status filter
    if (selectedStatus === 'completed' && trip.payoutStatus !== 'released') return false;
    if (selectedStatus === 'in_transit' && trip.payoutStatus === 'released') return false;

    // Search query
    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase();
      const matchManifest = (trip.manifestNumber || '').toLowerCase().includes(q);
      const matchFrom = (trip.fromLocation || '').toLowerCase().includes(q) || (trip.fromCity || '').toLowerCase().includes(q);
      const matchTo = (trip.toLocation || '').toLowerCase().includes(q) || (trip.toCity || '').toLowerCase().includes(q);
      const matchCrop = (trip.cropSummary || '').toLowerCase().includes(q);
      return matchManifest || matchFrom || matchTo || matchCrop;
    }

    return true;
  });

  return (
    <div className="space-y-6 animate-in fade-in duration-200">

      {/* FILTERS & SEARCH BAR */}
      <div className="p-4 rounded-2xl bg-white border border-slate-200 shadow-2xs flex flex-col md:flex-row gap-3 items-stretch md:items-center justify-between">
        {/* Search input */}
        <div className="relative flex-1">
          <div className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none text-slate-400">
            <Search className="w-4 h-4" />
          </div>
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder={tr.searchPlaceholder || 'Search by Manifest No., Location, or Crop...'}
            className="w-full pl-10 pr-4 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs sm:text-sm font-medium text-slate-900 focus:bg-white focus:border-emerald-600 focus:ring-2 focus:ring-emerald-500/20 focus:outline-none transition-all placeholder-slate-400"
          />
        </div>

        {/* Leg category filter pills */}
        <div className="flex items-center gap-1.5 overflow-x-auto pb-1 md:pb-0 custom-scrollbar shrink-0">
          {[
            { key: 'all', label: tr.filterAll || 'All' },
            { key: 'first_mile', label: tr.filterFirstMile || 'Farm Pickups' },
            { key: 'inter_hub_transfer', label: tr.filterInterHub || 'Hub Transfers' },
            { key: 'last_mile', label: tr.filterLastMile || 'Deliveries' },
          ].map((cat) => (
            <button
              key={cat.key}
              type="button"
              onClick={() => setSelectedType(cat.key)}
              className={`px-3 py-2 rounded-xl text-xs font-bold whitespace-nowrap transition-all cursor-pointer ${
                selectedType === cat.key
                  ? 'bg-emerald-700 text-white shadow-xs'
                  : 'bg-slate-100 hover:bg-slate-200 text-slate-700'
              }`}
            >
              {cat.label}
            </button>
          ))}
        </div>
      </div>

      {/* PAST TRIPS LIST */}
      <div className="space-y-3.5">
        {loading ? (
          <div className="p-12 flex flex-col items-center justify-center space-y-3 bg-white rounded-3xl border border-slate-200">
            <Loader2 className="w-8 h-8 text-emerald-600 animate-spin" />
            <span className="text-xs font-bold text-slate-500">
              {lang === 'hi' ? 'ट्रिप इतिहास लोड हो रहा है...' : 'Fetching completed trip history & manifests from database...'}
            </span>
          </div>
        ) : filteredTrips.length === 0 ? (
          <div className="p-12 text-center bg-white rounded-3xl border border-slate-200 space-y-3">
            <div className="w-14 h-14 rounded-full bg-slate-100 text-slate-400 flex items-center justify-center mx-auto">
              <Truck className="w-7 h-7" />
            </div>
            <h4 className="font-bold text-slate-800 text-sm">
              {lang === 'hi' ? 'डेटाबेस में कोई पिछला ट्रिप नहीं मिला।' : 'No completed rides or manifests recorded in database yet.'}
            </h4>
            <p className="text-xs text-slate-500 max-w-md mx-auto">
              {lang === 'hi'
                ? 'जब आप नए ऑर्डर/खेप स्वीकार और पूर्ण करेंगे तो उनके मैनिफेस्ट और डिजिटल गेट पास यहाँ दिखाई देंगे।'
                : 'When you accept and complete farm pickup or hub delivery assignments, verified digital manifests will appear here.'}
            </p>
            {(searchQuery || selectedType !== 'all') && (
              <button
                type="button"
                onClick={() => {
                  setSearchQuery('');
                  setSelectedType('all');
                  setSelectedStatus('all');
                }}
                className="text-xs font-bold text-emerald-700 hover:underline cursor-pointer"
              >
                {lang === 'hi' ? 'सभी फ़िल्टर साफ़ करें' : 'Clear all filters'}
              </button>
            )}
          </div>
        ) : (
          filteredTrips.map((trip) => (
            <div
              key={trip.id}
              className="p-5 rounded-2xl bg-white border border-slate-200 hover:border-emerald-300 hover:shadow-sm transition-all flex flex-col lg:flex-row lg:items-center justify-between gap-4"
            >
              {/* Left Column: Route & Manifest info */}
              <div className="space-y-2 flex-1 min-w-0">
                <div className="flex items-center gap-2 flex-wrap">
                  {/* Manifest number */}
                  <span className="font-mono text-xs font-black text-emerald-900 bg-emerald-50 px-2.5 py-0.5 rounded-lg border border-emerald-200">
                    {trip.manifestNumber}
                  </span>

                  {/* Leg category tag */}
                  <span className="text-[10px] font-bold px-2 py-0.5 rounded-md bg-slate-100 text-slate-700">
                    {trip.legTypeLabel || 'Farm Pickup'}
                  </span>

                  {/* Date & Time */}
                  <span className="text-xs text-slate-400 flex items-center gap-1 font-medium">
                    <Calendar className="w-3.5 h-3.5" />
                    <span>{trip.date}</span>
                  </span>
                </div>

                {/* Route Flow */}
                <div className="flex items-center gap-2 text-sm font-black text-slate-900 flex-wrap">
                  <span>{trip.fromLocation}</span>
                  <ArrowRight className="w-4 h-4 text-emerald-600 shrink-0" />
                  <span>{trip.toLocation}</span>
                </div>

                {/* Cargo summary */}
                <div className="flex items-center gap-3 text-xs text-slate-500 flex-wrap">
                  <span className="font-semibold text-slate-700 flex items-center gap-1">
                    <Package className="w-3.5 h-3.5 text-emerald-700" />
                    <span>{trip.cropSummary}</span>
                  </span>
                  <span>•</span>
                  <span className="font-mono">{trip.totalWeightKg} kg ({trip.cratesCount} Crates)</span>
                  <span>•</span>
                  <span>{trip.distanceKm} km</span>
                </div>
              </div>

              {/* Right Column: Payout, Rating & Modal Button */}
              <div className="flex sm:flex-row lg:flex-col items-start sm:items-center lg:items-end justify-between sm:justify-end gap-3 shrink-0 pt-3 lg:pt-0 border-t lg:border-t-0 border-slate-100">
                <div className="text-left sm:text-right">
                  <div className="font-mono font-black text-lg text-slate-900">
                    ₹{(trip.payoutAmount || 0).toLocaleString('en-IN')}
                  </div>
                  <span className="inline-flex items-center gap-1 text-[10px] font-bold text-emerald-800 bg-emerald-100 px-2 py-0.5 rounded-full mt-0.5">
                    <CheckCircle2 className="w-3 h-3" />
                    <span>{lang === 'hi' ? 'बैंक भुगतान पूर्ण' : 'Payout Released'}</span>
                  </span>
                </div>

                {/* Open Modal Button */}
                <button
                  type="button"
                  onClick={() => setActiveModalTrip(trip)}
                  className="px-3 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-800 font-bold text-xs flex items-center gap-1.5 transition-colors cursor-pointer"
                >
                  <FileText className="w-3.5 h-3.5" />
                  <span>{tr.viewGatePass || 'View Gate Pass'}</span>
                </button>
              </div>
            </div>
          ))
        )}
      </div>

      {/* GATE PASS & MANIFEST AUDIT MODAL */}
      {activeModalTrip && (
        <div 
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/70 backdrop-blur-xs animate-in fade-in duration-200"
          onClick={() => setActiveModalTrip(null)}
        >
          <div 
            className="bg-white rounded-3xl max-w-lg w-full shadow-2xl border border-slate-200 overflow-hidden flex flex-col animate-in zoom-in-95 duration-200"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Modal Header */}
            <div className="p-5 border-b border-slate-100 flex items-center justify-between bg-emerald-50/70">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-xl bg-emerald-700 text-white flex items-center justify-center font-bold shadow-xs">
                  <FileText className="w-4 h-4" />
                </div>
                <div>
                  <h3 className="font-black text-slate-900 text-base">
                    {lang === 'hi' ? 'आधिकारिक डिजिटल गेट पास' : 'Official Digital Gate Pass'}
                  </h3>
                  <span className="font-mono text-xs text-emerald-800 font-bold">
                    {activeModalTrip.manifestNumber}
                  </span>
                </div>
              </div>

              <button
                type="button"
                onClick={() => setActiveModalTrip(null)}
                className="p-1.5 rounded-xl text-slate-400 hover:text-slate-700 hover:bg-slate-200 transition-colors cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Modal Content */}
            <div className="p-6 space-y-4 text-xs overflow-y-auto max-h-[70vh]">
              {/* Route Summary */}
              <div className="p-3.5 rounded-2xl bg-slate-50 border border-slate-200 space-y-2">
                <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block">
                  {lang === 'hi' ? 'सत्यापित लॉजिस्टिक्स कॉरिडोर' : 'Logistics Route Corridor'}
                </span>
                <div className="flex items-center justify-between text-slate-900 font-extrabold text-sm">
                  <span>{activeModalTrip.fromLocation}</span>
                  <ArrowRight className="w-4 h-4 text-emerald-600" />
                  <span>{activeModalTrip.toLocation}</span>
                </div>
                <div className="text-[11px] text-slate-500 font-medium">
                  {activeModalTrip.distanceKm} km • {activeModalTrip.date}
                </div>
              </div>

              {/* Detailed Visited Addresses */}
              <div className="p-3.5 rounded-2xl bg-amber-50/70 border border-amber-200/80 space-y-2">
                <span className="text-[10px] font-black text-amber-900 uppercase tracking-wider block">
                  📍 {lang === 'hi' ? 'विज़िट किए गए सभी पते (Visited Addresses)' : 'All Addresses Visited'}
                </span>
                <div className="space-y-2 text-xs">
                  <div className="bg-white p-2.5 rounded-xl border border-amber-200/70 shadow-2xs">
                    <span className="text-[10px] font-extrabold text-emerald-800 uppercase block mb-0.5">
                      {activeModalTrip.legType === 'first_mile' ? '▶ 1st-Mile Farm Pickup Address:' : '▶ Last-Mile Hub Pickup Terminal:'}
                    </span>
                    <span className="font-bold text-slate-900 leading-snug block">
                      {activeModalTrip.pickupAddress || activeModalTrip.farmerAddress || activeModalTrip.fromLocation}
                    </span>
                  </div>
                  <div className="bg-white p-2.5 rounded-xl border border-amber-200/70 shadow-2xs">
                    <span className="text-[10px] font-extrabold text-emerald-800 uppercase block mb-0.5">
                      {activeModalTrip.legType === 'first_mile' ? '🏁 1st-Mile Mandi Hub Drop Address:' : '🏁 Last-Mile Buyer Commercial Delivery Address:'}
                    </span>
                    <span className="font-bold text-slate-900 leading-snug block">
                      {activeModalTrip.dropAddress || activeModalTrip.buyerAddress || activeModalTrip.toLocation}
                    </span>
                  </div>
                </div>
              </div>

              {/* Cargo & Real Shipment Crop Items */}
              <div className="p-3.5 rounded-2xl bg-emerald-50/70 border border-emerald-200/80 space-y-2">
                <div className="flex items-center justify-between border-b border-emerald-200/60 pb-1.5">
                  <span className="text-[10px] font-black text-emerald-900 uppercase tracking-wider">
                    {lang === 'hi' ? 'सत्यापित प्रेषण फसल आइटम्स (Real Order Items)' : 'Verified Shipment Crop Items'}
                  </span>
                  <span className="font-black text-emerald-900 font-mono text-xs">
                    {activeModalTrip.totalWeightKg} kg ({activeModalTrip.cratesCount} Crates)
                  </span>
                </div>

                {Array.isArray(activeModalTrip.items) && activeModalTrip.items.length > 0 ? (
                  <div className="space-y-1.5 max-h-48 overflow-y-auto custom-scrollbar pr-1">
                    {activeModalTrip.items.map((it, idx) => (
                      <div key={idx} className="flex items-center justify-between text-xs font-bold text-slate-800 bg-white p-2.5 rounded-xl border border-emerald-100/90 shadow-2xs">
                        <div className="space-y-0.5">
                          <div className="text-slate-900 font-extrabold">{it.cropName} <span className="text-[11px] text-slate-500 font-normal">({it.variety || 'Grade A'})</span></div>
                          <div className="text-[11px] text-slate-600 font-medium">
                            Farmer: <strong className="text-slate-800">{it.sellerName}</strong>
                            {it.sellerPhone && <span className="text-slate-400 font-mono font-normal ml-1.5">({it.sellerPhone})</span>}
                          </div>
                          <div className="text-[10px] text-emerald-700 font-bold font-mono">
                            Farmer Pickup OTP: {it.pickupOtp || activeModalTrip.farmPickupOtp || generateRandomOtp(activeModalTrip.orderCustomId || activeModalTrip.orderId || activeModalTrip.id, 'farm')}
                          </div>
                        </div>
                        <div className="text-right">
                          <div className="font-mono text-emerald-900 font-black">{it.quantity} {it.unit || 'quintal'}</div>
                          {it.cropSubtotal > 0 && <div className="text-[10px] text-slate-500 font-bold">₹{it.cropSubtotal.toLocaleString('en-IN')}</div>}
                        </div>
                      </div>
                    ))}
                  </div>
                ) : (
                  <p className="font-extrabold text-slate-900 text-sm">
                    {activeModalTrip.cropSummary}
                  </p>
                )}
              </div>

              {/* Security Audit codes from Schema */}
              <div className="grid grid-cols-2 gap-3">
                <div className="p-3 rounded-xl bg-slate-50 border border-slate-200">
                  <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block mb-1">
                    Gate Pass OTP:
                  </span>
                  <span className="font-mono text-sm font-black text-slate-900 tracking-wider">
                    {activeModalTrip.gatePassOtp}
                  </span>
                </div>

                <div className="p-3 rounded-xl bg-slate-50 border border-slate-200">
                  <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block mb-1">
                    Security Seal ID:
                  </span>
                  <span className="font-mono text-xs font-bold text-slate-800">
                    {activeModalTrip.securitySealNumber}
                  </span>
                </div>
              </div>

              {/* Financial Settlement */}
              <div className="p-3.5 rounded-2xl bg-emerald-50/80 border border-emerald-200 flex items-center justify-between">
                <div>
                  <span className="text-[10px] font-bold text-emerald-800 uppercase tracking-wider block">
                    {lang === 'hi' ? 'एस्क्रो बैंक भुगतान संदर्भ' : 'Escrow Bank Settlement'}
                  </span>
                  <span className="font-mono text-xs font-bold text-emerald-950">
                    {activeModalTrip.payoutTxnId}
                  </span>
                </div>

                <span className="font-mono font-black text-base text-emerald-900">
                  ₹{(activeModalTrip.payoutAmount || 0).toLocaleString('en-IN')}
                </span>
              </div>
            </div>

            {/* Modal Footer */}
            <div className="p-4 border-t border-slate-100 flex items-center justify-end bg-slate-50">
              <button
                type="button"
                onClick={() => setActiveModalTrip(null)}
                className="px-4 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-white font-bold text-xs cursor-pointer transition-colors"
              >
                {lang === 'hi' ? 'बंद करें' : 'Close'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
