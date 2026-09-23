import React, { useState, useEffect } from 'react';
import { useOutletContext } from 'react-router-dom';
import { 
  Truck, 
  MapPin, 
  Phone, 
  Package, 
  CheckCircle2, 
  ShieldCheck, 
  AlertCircle, 
  Sparkles
} from 'lucide-react';
import { io } from 'socket.io-client';
import TransporterNavMap from '../../components/transporter/TransporterNavMap';
import TripActionModal from '../../components/transporter/TripActionModal';
import { mockActiveTrips } from '../../utils/transporterMockData';
import { apiFetch } from '../../utils/apiClient';

export default function TransporterDashboard() {
  const { lang = 'en', t } = useOutletContext() || {};
  const tr = t?.dashboard || {};

  // Active trip (decided by real backend DB data)
  const [activeTrip, setActiveTrip] = useState(null);
  const [availableJobs, setAvailableJobs] = useState([]);
  const [activeSideTab, setActiveSideTab] = useState('next_stop'); // 'next_stop' | 'manifest'
  const [isClaiming, setIsClaiming] = useState(false);
  const [newJobNotification, setNewJobNotification] = useState(null);

  // Modal state & Multi-Farmer Pickup tracking
  const [isActionModalOpen, setIsActionModalOpen] = useState(false);
  const [modalActionType, setModalActionType] = useState('verify_pickup'); // 'verify_pickup' | 'verify_delivery'
  const [selectedFarmerForModal, setSelectedFarmerForModal] = useState(null);
  const [completedFarmerIds, setCompletedFarmerIds] = useState([]);

  const fetchTransporterData = () => {
    // Sync active trip from backend
    apiFetch('/api/transporter/active-trip')
      .then(res => res.ok ? res.json() : null)
      .then(data => {
        if (data) {
          setActiveTrip(data.activeTrip || null);
        }
      })
      .catch(err => console.warn('Active trip sync notice:', err.message));

    // Sync broadcasted available jobs
    apiFetch('/api/transporter/available-jobs')
      .then(res => res.ok ? res.json() : null)
      .then(data => {
        if (data && Array.isArray(data.jobs)) {
          setAvailableJobs(data.jobs);
        }
      })
      .catch(err => console.warn('Available jobs sync notice:', err.message));

    // Sync persistent unread notifications for reconnect sync
    apiFetch('/api/transporter/notifications')
      .then(res => res.ok ? res.json() : null)
      .then(data => {
        if (data && Array.isArray(data.notifications) && data.notifications.length > 0) {
          const unread = data.notifications.find(n => !n.read);
          if (unread) {
            setNewJobNotification(unread.message);
          }
        }
      })
      .catch(err => console.warn('Notification sync notice:', err.message));
  };

  useEffect(() => {
    fetchTransporterData();
    // 4-second polling fallback so drivers receive notifications
    const interval = setInterval(fetchTransporterData, 4000);

    // Socket.io Real-Time Event Listener
    let socket;
    try {
      const backendUrl = window.location.origin.includes('5173')
        ? 'http://localhost:5000'
        : window.location.origin;

      socket = io(backendUrl, { transports: ['websocket', 'polling'] });

      socket.on('connect', () => {
        socket.emit('join_transporters');
      });

      socket.on('NEW_JOB_AVAILABLE', (notificationData) => {
        setNewJobNotification(notificationData?.message || '🌾 New Pickup Dispatch Request Available Near You!');
        fetchTransporterData();
      });
    } catch (err) {
      console.warn('Socket client connection notice:', err.message);
    }

    return () => {
      clearInterval(interval);
      if (socket) socket.disconnect();
    };
  }, []);

  const handleClaimJob = async (jobId) => {
    try {
      setIsClaiming(true);
      const res = await apiFetch(`/api/transporter/claim-job/${jobId}`, { method: 'POST' });
      const data = await res.json().catch(() => ({}));

      if (res.ok && data.success !== false) {
        if (data.activeTrip) {
          setActiveTrip(data.activeTrip);
        } else {
          // Re-fetch active trip as fallback
          const tripRes = await apiFetch('/api/transporter/active-trip');
          if (tripRes.ok) {
            const tripData = await tripRes.json();
            if (tripData.activeTrip) setActiveTrip(tripData.activeTrip);
          }
        }
        setAvailableJobs(prev => prev.filter(j => j.id !== jobId));
      } else {
        alert(data.message || 'Failed to claim job. Please try again.');
      }
    } catch (err) {
      console.warn('Claim job error:', err.message);
      alert('Network error while claiming job. Please try again.');
    } finally {
      setIsClaiming(false);
    }
  };

  // Hydrate completedFarmerIds from backend activeTrip verified state and localStorage across page refreshes
  useEffect(() => {
    if (activeTrip) {
      const tripId = activeTrip?.orderId || activeTrip?.id || 'default';
      let localSaved = [];
      try {
        const stored = localStorage.getItem(`khet_setu_completed_farmers_${tripId}`);
        if (stored) localSaved = JSON.parse(stored);
      } catch (e) {}

      const backendVerified = Array.isArray(activeTrip.farmerPickups)
        ? activeTrip.farmerPickups
            .filter(f => f.isCollected || f.driverPickupOtpVerified)
            .flatMap(f => [f.id, f.itemId, f.farmerId, ...(f.itemIds || [])])
            .filter(Boolean)
        : [];

      const combined = Array.from(new Set([...backendVerified, ...localSaved]));
      setCompletedFarmerIds(combined);
    } else {
      setCompletedFarmerIds([]);
    }
  }, [activeTrip?.id, activeTrip?.orderId, JSON.stringify(activeTrip?.farmerPickups)]);

  const isLastMileTrip = activeTrip?.legType === 'last_mile' || activeTrip?.jobMode === 'delivery';
  const isPickupJob = activeTrip?.jobMode === 'pickup' && !isLastMileTrip;
  const manifest = activeTrip?.manifest || {};

  // Helper function for dynamic deterministic OTP fallback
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

  // Build batch farmer pickups list (strictly empty for Last-Mile delivery)
  const rawFarmerPickups = isLastMileTrip ? [] : (activeTrip?.farmerPickups || (manifest.items || []).map((it, idx) => ({
    id: it.farmerId || `farmer_${idx + 1}`,
    farmerName: it.farmerName || it.sellerName || `Farmer #${idx + 1}`,
    farmerPhone: it.farmerPhone || activeTrip?.origin?.phone || '9876543210',
    address: it.farmerAddress || activeTrip?.origin?.title || `Farm Location #${idx + 1}`,
    cropName: it.cropName || 'Fresh Produce',
    quantityKg: it.quantityKg || it.quantity || 100,
    pickupOtp: it.pickupOtp || activeTrip?.farmPickupOtp || generateRandomOtp(activeTrip?.orderCustomId || activeTrip?.orderId || activeTrip?.id, 'farm'),
  })));

  // Sort rawFarmerPickups according to OR-Tools / Machine Learning optimized stops sequence
  const optStops = activeTrip?.optimizedRoute?.stops || [];
  const farmerStopsOrder = optStops
    .filter(s => s.type !== 'hub' && s.type !== 'depot' && s.type !== 'transporter' && s.id !== 'TRANSPORTER_START')
    .map(s => String(s.id || s.farmerId || s.itemId));

  let sortedFarmerPickups = [...rawFarmerPickups];
  if (farmerStopsOrder.length > 0) {
    sortedFarmerPickups.sort((a, b) => {
      const idA = String(a.id || a.farmerId || a.itemId);
      const idB = String(b.id || b.farmerId || b.itemId);
      const idxA = farmerStopsOrder.indexOf(idA);
      const idxB = farmerStopsOrder.indexOf(idB);
      if (idxA !== -1 && idxB !== -1) return idxA - idxB;
      if (idxA !== -1) return -1;
      if (idxB !== -1) return 1;
      return 0;
    });
  }

  // Filter pending farmer pickups (vanishes from map & list when verified)
  const pendingFarmerPickups = isLastMileTrip ? [] : sortedFarmerPickups.filter(f => !completedFarmerIds.includes(f.id) && !completedFarmerIds.includes(f.itemId) && !completedFarmerIds.includes(f.farmerId));
  const areAllPickupsCompleted = isLastMileTrip ? true : (isPickupJob ? pendingFarmerPickups.length === 0 : true);

  // Update trip status progression & handle verified farmer removal
  const handleMilestoneUpdate = (newStatus, verifiedFarmer = null) => {
    let effectiveStatus = newStatus;

    if (verifiedFarmer && (verifiedFarmer.id || verifiedFarmer.itemId || verifiedFarmer.farmerId)) {
      const farmerIdsToMark = [verifiedFarmer.id, verifiedFarmer.itemId, verifiedFarmer.farmerId, ...(verifiedFarmer.itemIds || [])].filter(Boolean);
      setCompletedFarmerIds(prev => {
        const nextList = Array.from(new Set([...prev, ...farmerIdsToMark]));
        const tripId = activeTrip?.orderId || activeTrip?.id || 'default';
        try { localStorage.setItem(`khet_setu_completed_farmers_${tripId}`, JSON.stringify(nextList)); } catch (e) {}
        return nextList;
      });
      const remainingCount = pendingFarmerPickups.filter(f => f.id !== verifiedFarmer.id && f.itemId !== verifiedFarmer.itemId && f.farmerId !== verifiedFarmer.farmerId).length;
      if (remainingCount === 0) {
        effectiveStatus = 'picked_up'; // All farmers collected -> Unlock Hub Drop leg!
      } else {
        effectiveStatus = activeTrip?.legStatus || 'assigned'; // Farmers remaining -> Stay in farm collection stage!
      }

      // Update activeTrip.farmerPickups locally so state immediately marks farmer as collected
      setActiveTrip(prev => {
        if (!prev) return prev;
        const updatedPickups = (prev.farmerPickups || []).map(f => {
          if (f.id === verifiedFarmer.id || f.itemId === verifiedFarmer.itemId || f.farmerId === verifiedFarmer.farmerId) {
            return { ...f, isCollected: true, driverPickupOtpVerified: true, itemStatus: 'dispatched_by_farmer' };
          }
          return f;
        });
        return {
          ...prev,
          legStatus: effectiveStatus,
          farmerPickups: updatedPickups,
        };
      });

      // Refetch active trip data from server to ensure 100% database synchronization
      setTimeout(fetchTransporterData, 400);
    } else {
      if (effectiveStatus === 'completed' || effectiveStatus === 'arrived_at_destination') {
        setActiveTrip(null);
        setCompletedFarmerIds([]);
        setTimeout(fetchTransporterData, 500);
      } else {
        setActiveTrip((prev) => ({
          ...prev,
          legStatus: effectiveStatus,
        }));
      }
    }

    apiFetch(`/api/transporter/trip/${activeTrip?.legId || 'leg_694829104'}/milestone`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ status: effectiveStatus }),
    }).catch(e => console.warn(e));
  };

  // Milestone stages
  const statusSteps = [
    { key: 'assigned', label: lang === 'hi' ? 'असाइन' : 'Assigned' },
    { key: 'picked_up', label: lang === 'hi' ? 'पिकअप' : 'Picked Up' },
    { key: 'in_transit', label: lang === 'hi' ? 'ट्रांजिट' : 'In Transit' },
    { key: 'arrived_at_destination', label: lang === 'hi' ? 'पहुंचा' : 'Arrived' },
    { key: 'completed', label: lang === 'hi' ? 'पूर्ण' : 'Completed' },
  ];

  let calculatedIdx = statusSteps.findIndex((s) => s.key === activeTrip?.legStatus);
  if (calculatedIdx < 0) {
    calculatedIdx = (isPickupJob && areAllPickupsCompleted) ? 1 : 0;
  } else if (isPickupJob && areAllPickupsCompleted && calculatedIdx === 0) {
    calculatedIdx = 1;
  }
  const currentStatusIdx = calculatedIdx;

  // Last-Mile 2-Stage Handover check: Stage 1 = Mandi Hub Pickup, Stage 2 = Buyer Doorstep Delivery
  const isHubPickupPendingForLastMile = isLastMileTrip && (activeTrip?.legStatus === 'assigned' || !['picked_up', 'in_transit', 'arrived_at_destination', 'out_for_delivery'].includes(activeTrip?.legStatus));

  // Next target based on whether Last-Mile Hub pickup is complete or all farmer pickups are complete
  const nextTarget = isLastMileTrip
    ? (isHubPickupPendingForLastMile ? activeTrip?.origin : activeTrip?.destination)
    : ((isPickupJob && !areAllPickupsCompleted)
        ? (pendingFarmerPickups[0] ? { title: `${pendingFarmerPickups[0].farmerName}'s Farm Site`, address: pendingFarmerPickups[0].address, phone: pendingFarmerPickups[0].farmerPhone, contactPerson: pendingFarmerPickups[0].farmerName, type: 'farm' } : activeTrip?.origin)
        : activeTrip?.destination);

  const isNextTargetOrigin = isLastMileTrip ? isHubPickupPendingForLastMile : (isPickupJob && !areAllPickupsCompleted);

  const nextAddress = nextTarget?.address || {};
  const fullAddressString = typeof nextAddress === 'string' && nextAddress
    ? nextAddress
    : nextAddress.formatted || [
        nextAddress.addressLine,
        nextAddress.village,
        nextAddress.taluka,
        nextAddress.district,
        nextAddress.state,
        nextAddress.pincode ? `- ${nextAddress.pincode}` : null
      ].filter(Boolean).join(', ') || 'Address details pending';

  return (
    <div className="space-y-6 animate-in fade-in duration-200">
      {/* REAL-TIME PICKUP DISPATCH NOTIFICATION ALERT BANNER */}
      {/* REAL-TIME SYSTEM DIRECT ASSIGNMENT ALERT BANNER */}
      {activeTrip && (
        <div className="p-4 sm:p-5 rounded-2xl bg-gradient-to-r from-emerald-800 via-emerald-700 to-teal-800 text-white shadow-md space-y-3">
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-white/20 text-white flex items-center justify-center shrink-0">
                <Truck className="w-5 h-5" />
              </div>
              <div>
                <span className="text-[10px] font-black uppercase tracking-wider text-emerald-200 block">
                  {lang === 'hi' ? '⚡ प्रत्यक्ष सिस्टम प्रेषण असाइन किया गया' : '⚡ Direct System Assignment Active'}
                </span>
                <h5 className="text-sm font-extrabold text-white">
                  {activeTrip.jobMode === 'delivery'
                    ? (lang === 'hi' ? 'हब प्रेषण द्वार से खरीदार डिलीवरी असाइन हुई' : 'Hub Outbound Shipment Assigned to You')
                    : (lang === 'hi' ? 'खेत पिकअप लॉजिस्टिक्स असाइन हुआ' : 'Farm Pickup Shipment Assigned to You')}
                </h5>
              </div>
            </div>
            <span className="text-xs font-black bg-white text-emerald-950 px-3.5 py-1.5 rounded-xl shadow-xs">
              {lang === 'hi' ? 'सक्रिय असाइनमेंट 🟢' : 'Active Assignment 🟢'}
            </span>
          </div>
        </div>
      )}

      {!activeTrip && (
        <div className="space-y-4">
          <div className="p-8 rounded-3xl bg-white border border-slate-200 shadow-2xs text-center space-y-3">
            <div className="w-14 h-14 rounded-2xl bg-emerald-50 text-emerald-700 flex items-center justify-center mx-auto mb-2">
              <Truck className="w-7 h-7 animate-pulse" />
            </div>
            <h3 className="text-base font-extrabold text-slate-900">
              {lang === 'hi' ? '🟢 आप ऑनलाइन हैं और प्रत्यक्ष असाइनमेंट हेतु तैयार हैं' : '🟢 Online & Ready for Direct Dispatch Assignment'}
            </h3>
            <p className="text-xs text-slate-500 max-w-lg mx-auto font-medium">
              {lang === 'hi'
                ? 'सिस्टम स्वचालित रूप से आपकी प्राथमिक मंडी हब और जीपीएस निकटता के आधार पर सीधे आपके लिए प्रेषण असाइन करेगा।'
                : 'Stay online! The Khet-Setu Hybrid Assignment Engine automatically dispatches ready shipments directly to your dashboard based on your Primary Mandi Hub and GPS location.'}
            </p>
          </div>
        </div>
      )}

      {activeTrip ? (
        <>
          {/* MILESTONE PROGRESSION STEPPER WITH SYSTEM-ASSIGNED STATUS */}
          <div className="p-4 sm:p-5 rounded-2xl bg-white border border-slate-200 shadow-2xs space-y-3">
          {/* System-Assigned Job Info Bar */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-3 border-b border-slate-100">
          <div className="flex items-center gap-2 flex-wrap">
            <span className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-black uppercase tracking-wider ${
              isPickupJob 
                ? 'bg-emerald-100 text-emerald-950 border border-emerald-300' 
                : 'bg-blue-100 text-blue-950 border border-blue-300'
            }`}>
              <Truck className="w-3.5 h-3.5" />
              <span>
                {isPickupJob 
                  ? ((areAllPickupsCompleted || activeTrip?.legStatus === 'picked_up' || activeTrip?.legStatus === 'in_transit')
                      ? (lang === 'hi' ? 'खेत पिकअप पूर्ण ➔ मंडी हब मार्ग में 🚚' : 'All Pickups Verified ➔ En-Route to Mandi Hub 🚚')
                      : (lang === 'hi' ? 'सौंपा गया खेत पिकअप (Pickup)' : 'System Assigned: Farmer Farm Pickup')) 
                  : (lang === 'hi' ? 'सौंपी गई खरीदार डिलीवरी (Buyer Delivery)' : 'System Assigned: Buyer Doorstep Delivery')}
              </span>
            </span>

            <span className="font-mono text-xs font-bold text-slate-500 bg-slate-100 px-2 py-0.5 rounded-md border border-slate-200">
              {manifest.manifestNumber || 'MNF-2026-9042'}
            </span>
          </div>

          <div className="text-xs font-bold text-slate-600 truncate">
            <span>{activeTrip?.origin?.title || 'Origin Loading Site'}</span>
            <span className="text-emerald-600 mx-1.5 font-black">➔</span>
            <span>{activeTrip?.destination?.title || 'Destination Hub'}</span>
          </div>
        </div>
        <div className="flex items-center justify-between relative">
          <div className="absolute left-4 right-4 top-1/2 -translate-y-1/2 h-1 bg-slate-200 z-0"></div>
          <div 
            className="absolute left-4 top-1/2 -translate-y-1/2 h-1 bg-emerald-600 z-0 transition-all duration-300"
            style={{ width: `${Math.max(0, (currentStatusIdx / (statusSteps.length - 1)) * 92)}%` }}
          ></div>

          {statusSteps.map((step, idx) => {
            const isDone = idx <= currentStatusIdx;
            const isCurrent = idx === currentStatusIdx;
            return (
              <div key={step.key} className="relative z-10 flex flex-col items-center group">
                <div className={`w-8 h-8 sm:w-9 sm:h-9 rounded-full flex items-center justify-center font-bold text-xs transition-all shadow-xs ${
                  isDone 
                    ? 'bg-emerald-600 text-white ring-4 ring-emerald-100' 
                    : 'bg-white border-2 border-slate-300 text-slate-400'
                }`}>
                  {isDone ? <CheckCircle2 className="w-4 h-4" /> : idx + 1}
                </div>
                <span className={`text-[11px] mt-1.5 font-bold whitespace-nowrap ${
                  isCurrent ? 'text-emerald-950 font-black' : isDone ? 'text-slate-700' : 'text-slate-400'
                }`}>
                  {step.label}
                </span>
              </div>
            );
          })}
        </div>
      </div>

      {/* 2-COLUMN MAIN WORKSPACE: MAP (LEFT 8) + NEXT STOP & MANIFEST DETAILS (RIGHT 4) */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* LEFT COLUMN: INTERACTIVE NAVIGATION MAP (RAPIDO / OLA / GOOGLE MAPS STYLE) */}
        <div className="lg:col-span-8 space-y-4">
          <TransporterNavMap
            activeTrip={activeTrip}
            completedFarmerIds={completedFarmerIds}
            lang={lang}
            onMilestoneUpdate={handleMilestoneUpdate}
            onOpenOtpModal={(farmer) => {
              setSelectedFarmerForModal(farmer);
              setModalActionType('verify_pickup');
              setIsActionModalOpen(true);
            }}
          />

          {/* MULTI-FARMER BATCH PICKUPS SELECTOR PANEL */}
          {isPickupJob && !areAllPickupsCompleted && (
            <div className="p-5 rounded-3xl bg-amber-50/60 border border-amber-200/80 shadow-2xs space-y-3 animate-in fade-in duration-200">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <span className="w-2.5 h-2.5 rounded-full bg-amber-500 animate-ping"></span>
                  <h4 className="text-xs font-black uppercase tracking-wider text-amber-950">
                    {lang === 'hi'
                      ? `🌾 हब क्लस्टर किसान पिकअप सूची (${pendingFarmerPickups.length} शेष)`
                      : `🌾 Hub Cluster Farmer Pickups (${pendingFarmerPickups.length} Remaining)`}
                  </h4>
                </div>
                <span className="text-[10px] font-extrabold text-amber-900 bg-amber-100 px-2.5 py-1 rounded-full border border-amber-300 flex items-center gap-1">
                  <Sparkles className="w-3 h-3 text-amber-600" />
                  <span>
                    {lang === 'hi' ? '⚡ OR-Tools रूट ऑप्टिमाइज्ड अनुशंसित क्रम' : '⚡ OR-Tools Route Optimized Sequence (Recommended Order)'}
                  </span>
                </span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {pendingFarmerPickups.map((farmer, fIdx) => (
                  <div 
                    key={farmer.id}
                    className={`p-4 rounded-2xl bg-white border transition-all flex flex-col justify-between space-y-3 ${
                      fIdx === 0 
                        ? 'border-emerald-400 ring-2 ring-emerald-100 shadow-sm' 
                        : 'border-amber-200/90 shadow-2xs'
                    }`}
                  >
                    <div className="space-y-1">
                      <div className="flex items-center justify-between gap-1 flex-wrap">
                        {fIdx === 0 ? (
                          <span className="text-[10px] font-black uppercase tracking-wider bg-emerald-600 text-white px-2 py-0.5 rounded-md shadow-2xs flex items-center gap-1">
                            <Sparkles className="w-3 h-3 text-emerald-200" />
                            <span>{lang === 'hi' ? '⭐ अगला अनुशंसित स्टॉप (#1)' : '⭐ Recommended Next Stop (#1)'}</span>
                          </span>
                        ) : (
                          <span className="text-[10px] font-bold text-slate-600 bg-slate-100 px-2 py-0.5 rounded-md border border-slate-200">
                            {lang === 'hi' ? `स्टॉप #${fIdx + 1}` : `Stop #${fIdx + 1}`}
                          </span>
                        )}
                        <span className="text-[10px] font-mono font-black bg-emerald-50 text-emerald-800 px-2 py-0.5 rounded-md border border-emerald-200">
                          {farmer.quantityKg} kg
                        </span>
                      </div>
                      <div className="pt-1">
                        <span className="font-extrabold text-slate-900 text-xs flex items-center gap-1">
                          <MapPin className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                          <span>{farmer.farmerName}</span>
                        </span>
                      </div>
                      <p className="text-[11px] font-medium text-slate-600 truncate">{farmer.address}</p>
                      <p className="text-[10px] font-semibold text-slate-400">Crop: {farmer.cropName}</p>
                    </div>

                    <div className="flex items-center gap-2 pt-1 border-t border-slate-100">
                      <a
                        href={`tel:${farmer.farmerPhone}`}
                        className="px-3 py-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 text-[11px] font-bold flex items-center gap-1"
                      >
                        <Phone className="w-3 h-3 text-slate-500" />
                        <span>{lang === 'hi' ? 'कॉल' : 'Call'}</span>
                      </a>
                      <button
                        type="button"
                        onClick={() => {
                          setSelectedFarmerForModal(farmer);
                          setModalActionType('verify_pickup');
                          setIsActionModalOpen(true);
                        }}
                        className="flex-1 py-1.5 px-3 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-[11px] font-black transition-all shadow-2xs flex items-center justify-center gap-1.5 cursor-pointer active:scale-95"
                      >
                        <Package className="w-3.5 h-3.5" />
                        <span>{lang === 'hi' ? 'OTP दर्ज करें' : 'Enter OTP'}</span>
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* ALL PICKUPS COMPLETED CONGRATULATIONS BANNER */}
          {isPickupJob && areAllPickupsCompleted && (
            <div className="p-4 rounded-2xl bg-emerald-800 text-white shadow-sm flex items-center justify-between gap-3 animate-in fade-in duration-200">
              <div className="flex items-center gap-3">
                <CheckCircle2 className="w-6 h-6 text-emerald-300 shrink-0" />
                <div>
                  <h5 className="text-xs font-black uppercase tracking-wider text-emerald-200">
                    {lang === 'hi' ? '🎉 सभी किसानों के पिकअप पूर्ण हुए!' : '🎉 All Farmer Pickups Verified & Loaded!'}
                  </h5>
                  <p className="text-[11px] text-emerald-100 font-medium">
                    {lang === 'hi' ? 'अब गंतव्य हब में प्रेषण खाली करने हेतु आगे बढ़ें।' : 'Proceed to Destination Hub Unloading Gate.'}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => {
                  setSelectedFarmerForModal(null);
                  setModalActionType('verify_delivery');
                  setIsActionModalOpen(true);
                }}
                className="px-4 py-2 rounded-xl bg-white text-emerald-950 text-xs font-black hover:bg-emerald-50 transition-all cursor-pointer shadow-xs"
              >
                {lang === 'hi' ? 'हब डिलीवरी OTP' : 'Hub Delivery OTP'}
              </button>
            </div>
          )}

          {/* Handover OTP Action Buttons */}
          <div className="p-4 rounded-2xl bg-white border border-slate-200 flex flex-wrap items-center justify-between gap-3 shadow-2xs">
            <div className="flex items-center gap-2 text-xs text-slate-600 font-medium">
              <Sparkles className="w-4 h-4 text-emerald-700 shrink-0" />
              <span>
                {lang === 'hi'
                  ? 'लाइव जीपीएस सिम्युलेटर चलाकर वास्तविक समय में गाड़ी की गति व दूरी देखें।'
                  : 'Toggle live driving simulation to review real-time vehicle movement and maneuvers.'}
              </span>
            </div>

            <div className="flex items-center gap-2">
              {/* Stage 1: First-Mile Farmer Farm Pickup OTP */}
              {isPickupJob && !areAllPickupsCompleted && (
                <button
                  type="button"
                  onClick={() => {
                    setSelectedFarmerForModal(pendingFarmerPickups[0] || null);
                    setModalActionType('verify_pickup');
                    setIsActionModalOpen(true);
                  }}
                  className="px-4 py-2.5 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-black transition-all shadow-sm flex items-center gap-1.5 cursor-pointer active:scale-95 animate-pulse"
                >
                  <Package className="w-4 h-4" />
                  <span>
                    {lang === 'hi' ? '1. किसान खेत पिकअप OTP दर्ज करें' : '1. Enter Farmer Farm Pickup OTP'}
                  </span>
                </button>
              )}

              {/* Stage 1: Last-Mile Hub Pickup OTP (Locked until Hub Pickup OTP is entered) */}
              {isLastMileTrip && isHubPickupPendingForLastMile && (
                <button
                  type="button"
                  onClick={() => {
                    setSelectedFarmerForModal(null);
                    setModalActionType('verify_pickup');
                    setIsActionModalOpen(true);
                  }}
                  className="px-4 py-2.5 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-black transition-all shadow-sm flex items-center gap-1.5 cursor-pointer active:scale-95 animate-pulse"
                >
                  <Package className="w-4 h-4" />
                  <span>
                    {lang === 'hi' ? '1. हब पिकअप OTP दर्ज करें (मंडी हब)' : '1. Enter Pickup OTP at Mandi Hub'}
                  </span>
                </button>
              )}

              {/* Stage 2: Destination Drop OTP (Hub Drop for 1st mile, OR Buyer Doorstep for Last mile AFTER Hub pickup) */}
              {((isPickupJob && (areAllPickupsCompleted || ['picked_up', 'in_transit', 'arrived_at_destination'].includes(activeTrip.legStatus))) ||
                (isLastMileTrip && !isHubPickupPendingForLastMile && ['picked_up', 'in_transit', 'arrived_at_destination', 'out_for_delivery'].includes(activeTrip.legStatus))) && (
                <button
                  type="button"
                  onClick={() => {
                    setSelectedFarmerForModal(null);
                    setModalActionType('verify_delivery');
                    setIsActionModalOpen(true);
                  }}
                  className="px-4 py-2.5 rounded-xl bg-purple-700 hover:bg-purple-800 text-white text-xs font-black transition-all shadow-sm flex items-center gap-1.5 cursor-pointer active:scale-95 animate-pulse"
                >
                  <ShieldCheck className="w-4 h-4" />
                  <span>
                    {isPickupJob
                      ? (lang === 'hi' ? '2. गंतव्य हब डिलीवरी OTP' : '2. Enter Destination Hub Delivery OTP')
                      : (lang === 'hi' ? '2. ग्राहक ड्रॉप OTP दर्ज करें (खरीदार स्थान)' : '2. Enter Drop OTP at Buyer Doorstep')}
                  </span>
                </button>
              )}

              {activeTrip.legStatus === 'completed' && (
                <div className="px-3.5 py-2 rounded-xl bg-emerald-100 text-emerald-900 font-extrabold text-xs flex items-center gap-1.5">
                  <CheckCircle2 className="w-4 h-4 text-emerald-700" />
                  <span>{lang === 'hi' ? 'ट्रिप पूर्ण व भुगतान स्वीकृत' : 'Trip Finished & Payout Released'}</span>
                </div>
              )}
            </div>
          </div>
        </div>

        {/* RIGHT COLUMN: UNIFIED TARGET & MANIFEST PANEL (ONE PLACE WITH TABS) */}
        <div className="lg:col-span-4 space-y-4">
          <div className="p-5 rounded-3xl bg-white border border-slate-200/90 shadow-sm space-y-4">
            {/* Unified Segmented Control Tabs */}
            <div className="p-1 bg-slate-100 rounded-2xl flex items-center gap-1 border border-slate-200/80">
              <button
                type="button"
                onClick={() => setActiveSideTab('next_stop')}
                className={`flex-1 py-2.5 px-3 rounded-xl text-xs font-black transition-all flex items-center justify-center gap-2 cursor-pointer ${
                  activeSideTab === 'next_stop'
                    ? 'bg-white text-slate-900 shadow-xs border border-slate-200/80'
                    : 'text-slate-500 hover:text-slate-900'
                }`}
              >
                <MapPin className="w-3.5 h-3.5 text-emerald-600" />
                <span>{lang === 'hi' ? 'अगला पड़ाव' : 'Next Stop Target'}</span>
              </button>
              <button
                type="button"
                onClick={() => setActiveSideTab('manifest')}
                className={`flex-1 py-2.5 px-3 rounded-xl text-xs font-black transition-all flex items-center justify-center gap-2 cursor-pointer ${
                  activeSideTab === 'manifest'
                    ? 'bg-white text-slate-900 shadow-xs border border-slate-200/80'
                    : 'text-slate-500 hover:text-slate-900'
                }`}
              >
                <Package className="w-3.5 h-3.5 text-blue-600" />
                <span>{lang === 'hi' ? 'शिपमेंट मैनिफेस्ट' : 'Shipment Manifest'}</span>
              </button>
            </div>

            {/* TAB 1: NEXT STOP TARGET VIEW */}
            {activeSideTab === 'next_stop' && (
              <div className="space-y-4 text-xs animate-in fade-in duration-150">
                {/* Target Subheader */}
                <div className="flex items-center justify-between pb-2 border-b border-slate-100">
                  <div className="flex items-center gap-2">
                    <span className="w-2.5 h-2.5 rounded-full bg-emerald-500 animate-pulse"></span>
                    <span className="font-extrabold text-slate-900 text-sm">
                      {nextTarget?.type === 'farm'
                        ? (lang === 'hi' ? 'किसान खेत पिकअप स्थल' : 'Farmer Farm Pickup Stop')
                        : (nextTarget?.type === 'buyer'
                            ? (lang === 'hi' ? 'खरीदार डिलीवरी स्थान' : 'Buyer Commercial Unloading Stop')
                            : (isNextTargetOrigin
                                ? (lang === 'hi' ? 'आरंभिक मंडी-हब प्रेषण गेट' : 'Origin Mandi Hub Outbound Gate')
                                : (lang === 'hi' ? 'मंडी-हब गंतव्य गेट' : 'Destination Hub Unloading Gate')
                              )
                          )
                      }
                    </span>
                  </div>

                  <span className="font-mono text-xs font-bold px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-800 border border-emerald-200">
                    {activeTrip.distanceKm} km
                  </span>
                </div>

                {/* Location Name */}
                <div>
                  <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block mb-0.5">
                    {lang === 'hi' ? 'स्थान / परिसर' : 'Location Name'}
                  </span>
                  <p className="font-extrabold text-slate-900 text-sm">
                    {nextTarget?.title}
                  </p>
                  {nextTarget?.hubCode && (
                    <span className="inline-block mt-1 font-mono text-[10px] font-bold bg-slate-100 px-1.5 py-0.2 rounded text-slate-600 border border-slate-200">
                      {nextTarget.hubCode}
                    </span>
                  )}
                </div>

                {/* Postal Address */}
                <div>
                  <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block mb-0.5">
                    {lang === 'hi' ? 'सटीक पता व पिनकोड' : 'Postal Address & Pincode'}
                  </span>
                  <p className="text-slate-600 leading-relaxed font-medium">
                    {fullAddressString}
                  </p>
                </div>

                {/* Contact Person Card */}
                <div className="p-3.5 rounded-2xl bg-slate-50 border border-slate-200/80 flex items-center justify-between gap-2">
                  <div className="min-w-0">
                    <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block">
                      {lang === 'hi' ? 'संपर्क प्रतिनिधि' : 'Contact Person'}
                    </span>
                    <p className="font-extrabold text-slate-900 text-xs truncate mt-0.5">
                      {nextTarget?.contactPerson}
                    </p>
                    <p className="text-[11px] font-mono text-slate-500">
                      {nextTarget?.phone}
                    </p>
                  </div>

                  <a
                    href={`tel:${nextTarget?.phone?.replace(/\s/g, '')}`}
                    className="px-3.5 py-2.5 rounded-xl bg-emerald-700 hover:bg-emerald-800 active:scale-95 text-white font-black text-xs flex items-center gap-1.5 shadow-sm transition-all shrink-0 cursor-pointer"
                    title="Direct Telephone Call"
                  >
                    <Phone className="w-3.5 h-3.5" />
                    <span>{lang === 'hi' ? 'कॉल' : 'Call'}</span>
                  </a>
                </div>

                {/* Gate Access Instructions */}
                {nextTarget?.gateNotes && (
                  <div className="p-3.5 rounded-2xl bg-amber-50/70 border border-amber-200/70 text-amber-950 text-[11px] space-y-1">
                    <span className="font-bold flex items-center gap-1.5 text-amber-800">
                      <AlertCircle className="w-3.5 h-3.5 text-amber-600 shrink-0" />
                      <span>{lang === 'hi' ? 'गेट व प्रवेश निर्देश:' : 'Gate Access Instructions:'}</span>
                    </span>
                    <p className="leading-snug text-slate-700">{nextTarget.gateNotes}</p>
                  </div>
                )}
              </div>
            )}

            {/* TAB 2: SHIPMENT MANIFEST VIEW */}
            {activeSideTab === 'manifest' && (
              <div className="space-y-4 text-xs animate-in fade-in duration-150">
                {/* Manifest Header */}
                <div className="flex items-center justify-between pb-2 border-b border-slate-100">
                  <div>
                    <span className="text-[10px] font-black uppercase tracking-wider text-slate-400 block">
                      Manifest Number
                    </span>
                    <span className="font-mono text-xs font-black text-slate-900">
                      {manifest.manifestNumber || 'MNF-2026-9042'}
                    </span>
                  </div>

                  <span className="font-mono text-xs font-bold text-emerald-800 bg-emerald-50 px-2.5 py-1 rounded-lg border border-emerald-200">
                    Payout: ₹{(activeTrip?.payoutAmount || 350).toLocaleString('en-IN')}
                  </span>
                </div>

                {/* Cargo Metric Cards */}
                <div className="grid grid-cols-2 gap-2">
                  <div className="p-3 rounded-2xl bg-slate-50 border border-slate-200/80">
                    <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block">
                      {lang === 'hi' ? 'कुल वजन' : 'Net Weight'}
                    </span>
                    <span className="font-black text-sm text-slate-900 font-mono">
                      {manifest.totalCargoWeightKg} kg
                    </span>
                  </div>
                  <div className="p-3 rounded-2xl bg-slate-50 border border-slate-200/80">
                    <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block">
                      {lang === 'hi' ? 'लोडेड क्रेट्स' : 'Total Crates'}
                    </span>
                    <span className="font-black text-sm text-slate-900 font-mono">
                      {manifest.totalCratesCount} {lang === 'hi' ? 'क्रेट्स' : 'Crates'}
                    </span>
                  </div>
                </div>

                {/* Produce Items Checklist */}
                <div className="space-y-2 p-3 rounded-2xl bg-slate-50 border border-slate-200/70">
                  <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block mb-1">
                    {lang === 'hi' ? 'लोडेड फसलें' : 'Produce Items Loaded'}
                  </span>
                  <div className="space-y-2 divide-y divide-slate-200/60">
                    {(manifest.items || []).map((it, idx) => (
                      <div key={idx} className="pt-2 flex items-center justify-between">
                        <div>
                          <span className="font-extrabold text-slate-800 block">{it.cropName}</span>
                          <span className="text-[11px] text-slate-500 font-medium">{it.variety}</span>
                        </div>
                        <div className="text-right font-mono font-bold text-slate-800">
                          <div>{it.quantityKg} kg</div>
                          <div className="text-[10px] text-slate-400">{it.numberOfCrates} crates</div>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>

                {/* Pass codes */}
                <div className="grid grid-cols-2 gap-2 text-xs">
                  <div className="p-2.5 rounded-xl bg-slate-50 border border-slate-200">
                    <span className="text-[10px] text-slate-400 font-bold block">Gate Pass OTP:</span>
                    <span className="font-mono font-black text-slate-900 tracking-wider">
                      {manifest.gatePassOtp || '8421'}
                    </span>
                  </div>
                  <div className="p-2.5 rounded-xl bg-slate-50 border border-slate-200">
                    <span className="text-[10px] text-slate-400 font-bold block">Transfer OTP:</span>
                    <span className="font-mono font-black text-slate-900 tracking-wider">
                      {activeTrip?.transferOtp || '3195'}
                    </span>
                  </div>
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    </>
  ) : null}

      {/* TRIP ACTION MODAL */}
      <TripActionModal
        isOpen={isActionModalOpen}
        onClose={() => setIsActionModalOpen(false)}
        trip={activeTrip}
        selectedFarmer={selectedFarmerForModal}
        actionType={modalActionType}
        onConfirmSuccess={handleMilestoneUpdate}
        lang={lang}
      />
    </div>
  );
}
