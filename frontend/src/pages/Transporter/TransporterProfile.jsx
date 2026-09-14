import React, { useState, useEffect } from 'react';
import { useOutletContext, useNavigate } from 'react-router-dom';
import { 
  User, 
  Truck, 
  ShieldCheck, 
  CreditCard, 
  MapPin, 
  Navigation, 
  CheckCircle2, 
  Edit3, 
  Award, 
  FileText,
  Calendar,
  Phone,
  Package,
  Star,
  TrendingUp,
  Loader2
} from 'lucide-react';
import { apiFetch } from '../../utils/apiClient';

export default function TransporterProfile() {
  const { lang = 'en', t } = useOutletContext() || {};
  const tr = t?.profile || {};
  const statsTr = t?.stats || {};
  const navigate = useNavigate();

  const [profile, setProfile] = useState(null);
  const [loading, setLoading] = useState(true);
  const [currentStatus, setCurrentStatus] = useState('available');
  const [selectedHubId, setSelectedHubId] = useState('');

  useEffect(() => {
    fetchDriverProfile();
  }, []);

  const fetchDriverProfile = async () => {
    try {
      setLoading(true);
      const res = await apiFetch('/api/transporter/profile');
      if (res.ok) {
        const data = await res.json();
        if (data.success && data.profile) {
          setProfile(data.profile);
          setCurrentStatus(data.profile.currentStatus || 'available');
          setSelectedHubId(data.profile.assignedHub?.id || '');
        }
      }
    } catch (err) {
      console.warn('Transporter profile fetch error:', err.message);
    } finally {
      setLoading(false);
    }
  };

  const handleStatusChange = async (newStatus) => {
    setCurrentStatus(newStatus);
    try {
      await apiFetch('/api/transporter/status', {
        method: 'PUT',
        body: JSON.stringify({ status: newStatus }),
      });
    } catch (e) {
      console.warn('Status update error:', e.message);
    }
  };

  const handleHubChange = async (hubId) => {
    setSelectedHubId(hubId);
    try {
      await apiFetch('/api/transporter/status', {
        method: 'PUT',
        body: JSON.stringify({ assignedHubId: hubId }),
      });
    } catch (e) {
      console.warn('Hub update error:', e.message);
    }
  };

  if (loading) {
    return (
      <div className="p-12 flex flex-col items-center justify-center space-y-3 bg-white rounded-3xl border border-slate-200 min-h-[400px]">
        <Loader2 className="w-8 h-8 text-emerald-600 animate-spin" />
        <span className="text-xs font-bold text-slate-500">
          {lang === 'hi' ? 'चालक प्रोफ़ाइल डेटा लोड हो रहा है...' : 'Fetching verified driver profile & vehicle credentials...'}
        </span>
      </div>
    );
  }

  const driver = profile || {
    fullName: 'Transporter Partner',
    phone: 'Not Provided',
    drivingLicenseNumber: 'Not Submitted',
    aadhaarNumber: 'Not Submitted',
    currentStatus: 'available',
    vehicleDetails: {
      vehicleTypeName: 'Commercial Freight Carrier',
      vehicleNumber: 'Unregistered',
      payloadCapacityKg: 0,
      fuelType: 'Diesel BS-VI',
      insuranceExpiry: 'Not Registered',
      pollutionCertValidTill: 'Not Registered',
    },
    address: {
      addressLine: 'Not Provided',
      district: 'Not Provided',
      state: 'Not Provided',
      pincode: 'Not Provided',
      village: '',
      taluka: '',
      location: { coordinates: [85.8245, 20.2961] }
    },
    assignedHub: { hubName: 'Unassigned Hub' },
    metrics: {
      totalRides: 0,
      totalPickups: 0,
      totalDeliveries: 0,
      overallRating: 0.0,
      totalReviews: 0,
      lifetimeEarnings: 0,
      pendingPayout: 0,
      todayEarnings: 0,
    }
  };

  const metrics = driver.metrics || {};

  return (
    <div className="space-y-6 animate-in fade-in duration-200 max-w-5xl mx-auto">
      {/* HEADER WITH AVATAR & AVAILABILITY TOGGLE */}
      <div className="p-6 rounded-3xl bg-white border border-slate-200/90 shadow-xs flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
        <div className="flex items-center gap-4">
          <div className="w-16 h-16 rounded-2xl bg-gradient-to-br from-emerald-600 to-emerald-800 text-white flex items-center justify-center font-black text-2xl shadow-md shrink-0">
            {driver.fullName ? driver.fullName.charAt(0).toUpperCase() : 'T'}
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h2 className="text-xl sm:text-2xl font-black text-slate-900 tracking-tight">
                {driver.fullName}
              </h2>
              <span className="inline-flex items-center gap-1 text-[11px] font-bold text-emerald-800 bg-emerald-100 px-2 py-0.5 rounded-md">
                <ShieldCheck className="w-3.5 h-3.5 text-emerald-700" />
                <span>{tr.verified || 'Verified Driver'}</span>
              </span>
            </div>
            <p className="text-xs text-slate-500 mt-0.5 font-medium flex items-center gap-2">
              <span>{driver.phone}</span>
              <span>•</span>
              <span className="font-mono">{driver.vehicleDetails?.vehicleNumber || 'Unregistered'}</span>
            </p>
          </div>
        </div>

        {/* Driver Availability & Primary Hub Selectors */}
        <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2 bg-slate-50 p-2 rounded-2xl border border-slate-200">
          <div className="flex items-center gap-1.5 px-1">
            <span className="text-xs font-bold text-slate-500">
              {lang === 'hi' ? 'स्थिति:' : 'Status:'}
            </span>
            <select
              value={currentStatus}
              onChange={(e) => handleStatusChange(e.target.value)}
              className="px-3 py-1.5 bg-white border border-slate-200 rounded-xl text-xs font-bold text-slate-800 focus:outline-none focus:ring-2 focus:ring-emerald-500 cursor-pointer"
            >
              <option value="available">🟢 {lang === 'hi' ? 'उपलब्ध (Online)' : 'Online - Available'}</option>
              <option value="on_trip">🟡 {lang === 'hi' ? 'सक्रिय ट्रिप पर (On Trip)' : 'On Active Trip'}</option>
              <option value="offline">⚪ {lang === 'hi' ? 'ऑफलाइन (Offline)' : 'Offline'}</option>
            </select>
          </div>

          <div className="flex items-center gap-1.5 px-1 border-t sm:border-t-0 sm:border-l border-slate-200 pt-1.5 sm:pt-0 sm:pl-2">
            <span className="text-xs font-bold text-slate-500">
              🏢 {lang === 'hi' ? 'मुख्य हब:' : 'Primary Hub:'}
            </span>
            <select
              value={selectedHubId}
              onChange={(e) => handleHubChange(e.target.value)}
              className="px-3 py-1.5 bg-white border border-slate-200 rounded-xl text-xs font-bold text-emerald-900 focus:outline-none focus:ring-2 focus:ring-emerald-500 cursor-pointer max-w-[200px] truncate"
            >
              <option value="">{lang === 'hi' ? 'कोई हब नहीं (ऑटो-प्रोक्सिमिटी)' : 'Auto (Closest GPS Hub)'}</option>
              {Array.isArray(driver.availableHubs) && driver.availableHubs.map((h) => (
                <option key={h._id} value={h._id}>
                  {h.hubName} ({h.hubCode})
                </option>
              ))}
            </select>
          </div>
        </div>
      </div>

      {/* TRANSPORTER PERFORMANCE & RIDE STATISTICS */}
      <div className="space-y-3">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Award className="w-5 h-5 text-emerald-700" />
            <h3 className="font-extrabold text-slate-900 text-base">
              {lang === 'hi' ? 'चालक प्रदर्शन व ट्रिप आंकड़े' : 'Transporter Performance & Ride Statistics'}
            </h3>
          </div>
          <span className="text-xs font-semibold text-slate-500">
            {lang === 'hi' ? 'दैनिक सत्यापित लॉग' : 'Daily Verified Logs'}
          </span>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-2 lg:grid-cols-5 gap-3.5 sm:gap-4">
          {/* Total Rides */}
          <div className="p-4 sm:p-5 rounded-2xl bg-white border border-slate-200/90 shadow-2xs hover:shadow-xs transition-shadow">
            <div className="flex items-center justify-between mb-2">
              <span className="text-xs font-extrabold uppercase tracking-wider text-slate-400">
                {statsTr.totalRides || 'Total Rides'}
              </span>
              <div className="w-8 h-8 rounded-lg bg-blue-50 text-blue-700 flex items-center justify-center font-bold">
                <Truck className="w-4 h-4" />
              </div>
            </div>
            <div className="font-mono font-black text-2xl sm:text-3xl text-slate-900">
              {metrics.totalRides || 0}
            </div>
            <p className="text-[11px] text-slate-500 font-medium mt-1">
              {statsTr.totalRidesSub || '100% verified route legs'}
            </p>
          </div>

          {/* Total Pickups */}
          <div className="p-4 sm:p-5 rounded-2xl bg-white border border-slate-200/90 shadow-2xs hover:shadow-xs transition-shadow">
            <div className="flex items-center justify-between mb-2">
              <span className="text-xs font-extrabold uppercase tracking-wider text-slate-400">
                {statsTr.totalPickups || 'Total Pickups'}
              </span>
              <div className="w-8 h-8 rounded-lg bg-emerald-50 text-emerald-700 flex items-center justify-center font-bold">
                <Package className="w-4 h-4" />
              </div>
            </div>
            <div className="font-mono font-black text-2xl sm:text-3xl text-emerald-800">
              {metrics.totalPickups || 0}
            </div>
            <p className="text-[11px] text-slate-500 font-medium mt-1">
              {statsTr.totalPickupsSub || 'Direct farmer farm pickups'}
            </p>
          </div>

          {/* Total Deliveries */}
          <div className="p-4 sm:p-5 rounded-2xl bg-white border border-slate-200/90 shadow-2xs hover:shadow-xs transition-shadow">
            <div className="flex items-center justify-between mb-2">
              <span className="text-xs font-extrabold uppercase tracking-wider text-slate-400">
                {statsTr.totalDeliveries || 'Total Deliveries'}
              </span>
              <div className="w-8 h-8 rounded-lg bg-indigo-50 text-indigo-700 flex items-center justify-center font-bold">
                <CheckCircle2 className="w-4 h-4" />
              </div>
            </div>
            <div className="font-mono font-black text-2xl sm:text-3xl text-indigo-900">
              {metrics.totalDeliveries || 0}
            </div>
            <p className="text-[11px] text-slate-500 font-medium mt-1">
              {statsTr.totalDeliveriesSub || 'Hub & buyer gate dropoffs'}
            </p>
          </div>

          {/* Transporter Rating */}
          <div className="p-4 sm:p-5 rounded-2xl bg-white border border-slate-200/90 shadow-2xs hover:shadow-xs transition-shadow">
            <div className="flex items-center justify-between mb-2">
              <span className="text-xs font-extrabold uppercase tracking-wider text-slate-400">
                {statsTr.overallRating || 'Driver Rating'}
              </span>
              <div className="w-8 h-8 rounded-lg bg-amber-50 text-amber-700 flex items-center justify-center font-bold">
                <Star className="w-4 h-4 fill-amber-500 text-amber-500" />
              </div>
            </div>
            <div className="font-mono font-black text-2xl sm:text-3xl text-amber-600 flex items-baseline gap-1">
              <span>{metrics.totalRides > 0 ? (metrics.overallRating || 5.0) : '0.0'}</span>
              <span className="text-xs text-slate-400 font-sans">/ 5.0</span>
            </div>
            <p className="text-[11px] text-slate-500 font-medium mt-1">
              {metrics.totalReviews || 0} {lang === 'hi' ? 'ग्राहक समीक्षाएं' : 'customer reviews'}
            </p>
          </div>

          {/* Earnings / Payouts */}
          <div className="col-span-2 sm:col-span-2 lg:col-span-1 p-4 sm:p-5 rounded-2xl bg-gradient-to-br from-emerald-500 to-emerald-700 text-white shadow-md">
            <div className="flex items-center justify-between mb-2">
              <span className="text-xs font-extrabold uppercase tracking-wider text-emerald-100">
                {statsTr.todayEarnings || "Today's Payout"}
              </span>
              <div className="w-8 h-8 rounded-lg bg-white/20 text-white flex items-center justify-center font-bold">
                <TrendingUp className="w-4 h-4" />
              </div>
            </div>
            <div className="font-mono font-black text-2xl sm:text-3xl text-white">
              ₹{(metrics.todayEarnings || 0).toLocaleString('en-IN')}
            </div>
            <p className="text-[11px] text-emerald-100 font-medium mt-1">
              +₹{(metrics.pendingPayout || 0).toLocaleString('en-IN')} {statsTr.pendingPayout || 'pending'}
            </p>
          </div>
        </div>
      </div>

      {/* 2-COLUMN CREDENTIALS GRID */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        {/* DRIVER IDENTIFICATION CARD */}
        <div className="p-6 rounded-3xl bg-white border border-slate-200 shadow-2xs space-y-4">
          <div className="flex items-center justify-between pb-3 border-b border-slate-100">
            <div className="flex items-center gap-2.5">
              <div className="w-8 h-8 rounded-xl bg-emerald-100 text-emerald-800 flex items-center justify-center font-bold">
                <CreditCard className="w-4 h-4" />
              </div>
              <h3 className="font-extrabold text-slate-900 text-sm">
                {tr.personalDetails || 'Driver Identity'}
              </h3>
            </div>

            <button
              onClick={() => navigate('/profile-completion')}
              className="text-xs font-bold text-emerald-700 hover:underline flex items-center gap-1 cursor-pointer"
            >
              <Edit3 className="w-3.5 h-3.5" />
              <span>{lang === 'hi' ? 'संपादित करें' : 'Edit'}</span>
            </button>
          </div>

          <div className="space-y-3 text-xs">
            <div className="flex justify-between py-1.5 border-b border-slate-100">
              <span className="text-slate-400 font-bold">{tr.fullName || 'Full Name'}</span>
              <span className="font-extrabold text-slate-900">{driver.fullName}</span>
            </div>

            <div className="flex justify-between py-1.5 border-b border-slate-100">
              <span className="text-slate-400 font-bold">{tr.phone || 'Phone Number'}</span>
              <span className="font-mono font-bold text-slate-800">{driver.phone}</span>
            </div>

            <div className="flex justify-between py-1.5 border-b border-slate-100">
              <span className="text-slate-400 font-bold">{tr.dlNumber || 'Commercial Driving License'}</span>
              <span className="font-mono font-bold text-emerald-800 bg-emerald-50 px-2 py-0.5 rounded">
                {driver.drivingLicenseNumber}
              </span>
            </div>

            <div className="flex justify-between py-1.5 border-b border-slate-100">
              <span className="text-slate-400 font-bold">{tr.aadhaar || 'Driver Aadhaar Number'}</span>
              <span className="font-mono font-bold text-slate-800">
                {driver.aadhaarNumber}
              </span>
            </div>

            <div className="flex justify-between py-1.5">
              <span className="text-slate-400 font-bold">{tr.baseHub || 'Allocated Base Hub'}</span>
              <span className="font-extrabold text-slate-900 text-right max-w-[200px] truncate">
                {driver.assignedHub?.hubName || 'Unassigned Hub'}
              </span>
            </div>
          </div>
        </div>

        {/* REGISTERED VEHICLE CARD */}
        <div className="p-6 rounded-3xl bg-white border border-slate-200 shadow-2xs space-y-4">
          <div className="flex items-center justify-between pb-3 border-b border-slate-100">
            <div className="flex items-center gap-2.5">
              <div className="w-8 h-8 rounded-xl bg-blue-100 text-blue-800 flex items-center justify-center font-bold">
                <Truck className="w-4 h-4" />
              </div>
              <h3 className="font-extrabold text-slate-900 text-sm">
                {tr.vehicleDetails || 'Registered Fleet Vehicle'}
              </h3>
            </div>

            <span className="text-[10px] font-mono font-black bg-slate-100 px-2 py-1 rounded text-slate-700">
              {driver.vehicleDetails?.vehicleNumber || 'Unregistered'}
            </span>
          </div>

          <div className="space-y-3 text-xs">
            <div className="flex justify-between py-1.5 border-b border-slate-100">
              <span className="text-slate-400 font-bold">{tr.vehicleType || 'Vehicle Category'}</span>
              <span className="font-extrabold text-slate-900">{driver.vehicleDetails?.vehicleTypeName || 'Freight Carrier'}</span>
            </div>

            <div className="flex justify-between py-1.5 border-b border-slate-100">
              <span className="text-slate-400 font-bold">{tr.payloadCapacity || 'Payload Weight Capacity'}</span>
              <span className="font-mono font-extrabold text-slate-900">
                {driver.vehicleDetails?.payloadCapacityKg || 0} kg
              </span>
            </div>

            <div className="flex justify-between py-1.5 border-b border-slate-100">
              <span className="text-slate-400 font-bold">{lang === 'hi' ? 'ईंधन प्रकार' : 'Fuel / Emission Class'}</span>
              <span className="font-bold text-slate-700">{driver.vehicleDetails?.fuelType || 'Diesel'}</span>
            </div>

            <div className="flex justify-between py-1.5 border-b border-slate-100">
              <span className="text-slate-400 font-bold">{lang === 'hi' ? 'व्यावसायिक बीमा वैधता' : 'Commercial Insurance'}</span>
              <span className="font-mono text-slate-600 flex items-center gap-1">
                <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
                <span>{driver.vehicleDetails?.insuranceExpiry || 'Not Registered'}</span>
              </span>
            </div>

            <div className="flex justify-between py-1.5">
              <span className="text-slate-400 font-bold">{lang === 'hi' ? 'प्रदूषण (PUC) वैधता' : 'Pollution PUC Validity'}</span>
              <span className="font-mono text-slate-600 flex items-center gap-1">
                <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
                <span>{driver.vehicleDetails?.pollutionCertValidTill || 'Not Registered'}</span>
              </span>
            </div>
          </div>
        </div>
      </div>

      {/* BASE REGISTERED LOCATION */}
      <div className="p-6 rounded-3xl bg-white border border-slate-200 shadow-2xs space-y-3">
        <div className="flex items-center gap-2.5">
          <div className="w-8 h-8 rounded-xl bg-emerald-100 text-emerald-800 flex items-center justify-center font-bold">
            <MapPin className="w-4 h-4" />
          </div>
          <h3 className="font-extrabold text-slate-900 text-sm">
            {lang === 'hi' ? 'पंजीकृत बेस स्टेशन व गैराज पता' : 'Registered Base Station & Garage Address'}
          </h3>
        </div>

        <p className="text-xs text-slate-600 font-medium">
          {[
            driver.address?.addressLine,
            driver.address?.village,
            driver.address?.taluka,
            driver.address?.district,
            driver.address?.state,
            driver.address?.pincode
          ].filter(Boolean).join(', ')}
        </p>

        {driver.address?.location?.coordinates && (
          <div className="pt-2 flex items-center gap-2 text-[11px] text-slate-500 font-mono">
            <Navigation className="w-3.5 h-3.5 text-emerald-700" />
            <span>Base GPS: {driver.address.location.coordinates[1]}°N, {driver.address.location.coordinates[0]}°E</span>
          </div>
        )}
      </div>
    </div>
  );
}
