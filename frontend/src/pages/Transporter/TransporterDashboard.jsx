import React, { useState } from 'react';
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
import TransporterNavMap from '../../components/transporter/TransporterNavMap';
import TripActionModal from '../../components/transporter/TripActionModal';
import { mockActiveTrips } from '../../utils/transporterMockData';

export default function TransporterDashboard() {
  const { lang = 'en', t } = useOutletContext() || {};
  const tr = t?.dashboard || {};

  // Active trip (decided by the system/backend)
  const [activeTrip, setActiveTrip] = useState(mockActiveTrips[0]);
  const [activeSideTab, setActiveSideTab] = useState('next_stop'); // 'next_stop' | 'manifest'

  // Modal state
  const [isActionModalOpen, setIsActionModalOpen] = useState(false);
  const [modalActionType, setModalActionType] = useState('verify_pickup'); // 'verify_pickup' | 'verify_delivery'

  // Update trip status progression
  const handleMilestoneUpdate = (newStatus) => {
    setActiveTrip((prev) => ({
      ...prev,
      legStatus: newStatus,
    }));
  };

  const isPickupJob = activeTrip?.jobMode === 'pickup';
  const manifest = activeTrip?.manifest || {};

  // Milestone stages
  const statusSteps = [
    { key: 'assigned', label: lang === 'hi' ? 'असाइन' : 'Assigned' },
    { key: 'picked_up', label: lang === 'hi' ? 'पिकअप' : 'Picked Up' },
    { key: 'in_transit', label: lang === 'hi' ? 'ट्रांजिट' : 'In Transit' },
    { key: 'arrived_at_destination', label: lang === 'hi' ? 'पहुंचा' : 'Arrived' },
    { key: 'completed', label: lang === 'hi' ? 'पूर्ण' : 'Completed' },
  ];

  const currentStatusIdx = statusSteps.findIndex((s) => s.key === activeTrip?.legStatus);

  // Next target based on current status
  const nextTarget = activeTrip?.legStatus === 'assigned' ? activeTrip?.origin : activeTrip?.destination;
  const isNextTargetOrigin = activeTrip?.legStatus === 'assigned';

  const nextAddress = nextTarget?.address || {};
  const fullAddressString = [
    nextAddress.addressLine,
    nextAddress.village,
    nextAddress.taluka,
    nextAddress.district,
    nextAddress.state,
    nextAddress.pincode
  ].filter(Boolean).join(', ');

  return (
    <div className="space-y-6 animate-in fade-in duration-200">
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
                  ? (lang === 'hi' ? 'सौंपा गया खेत पिकअप (Pickup)' : 'System Assigned: Farmer Farm Pickup') 
                  : (lang === 'hi' ? 'सौंपी गई हब डिलीवरी (Delivery)' : 'System Assigned: Hub Corridor Delivery')}
              </span>
            </span>

            <span className="font-mono text-xs font-bold text-slate-500 bg-slate-100 px-2 py-0.5 rounded-md border border-slate-200">
              {manifest.manifestNumber || 'MNF-2026-9042'}
            </span>
          </div>

          <div className="text-xs font-bold text-slate-600 truncate">
            <span>{activeTrip.origin.title}</span>
            <span className="text-emerald-600 mx-1.5 font-black">➔</span>
            <span>{activeTrip.destination.title}</span>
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
            lang={lang}
            onMilestoneUpdate={handleMilestoneUpdate}
          />

          {/* Quick Action Bar Under Map */}
          <div className="p-4 rounded-2xl bg-white border border-slate-200 flex flex-wrap items-center justify-between gap-3 shadow-2xs">
            <div className="flex items-center gap-2 text-xs text-slate-600 font-medium">
              <Sparkles className="w-4 h-4 text-emerald-700 shrink-0" />
              <span>
                {lang === 'hi'
                  ? 'लाइव जीपीएस सिम्युलेटर चलाकर वास्तविक समय में गाड़ी की गति व दूरी देखें।'
                  : 'Toggle live driving simulation to review real-time vehicle movement and maneuvers.'}
              </span>
            </div>

            {/* Handover OTP Action Buttons */}
            <div className="flex items-center gap-2">
              {activeTrip.legStatus === 'assigned' && (
                <button
                  type="button"
                  onClick={() => {
                    setModalActionType('verify_pickup');
                    setIsActionModalOpen(true);
                  }}
                  className="px-4 py-2.5 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-black transition-all shadow-sm flex items-center gap-1.5 cursor-pointer active:scale-95"
                >
                  <Package className="w-4 h-4" />
                  <span>{lang === 'hi' ? 'पिकअप OTP सत्यापित करें' : 'Verify Pickup OTP'}</span>
                </button>
              )}

              {activeTrip.legStatus === 'picked_up' && (
                <button
                  type="button"
                  onClick={() => handleMilestoneUpdate('in_transit')}
                  className="px-4 py-2.5 rounded-xl bg-blue-700 hover:bg-blue-800 text-white text-xs font-black transition-all shadow-sm flex items-center gap-1.5 cursor-pointer active:scale-95"
                >
                  <Truck className="w-4 h-4" />
                  <span>{lang === 'hi' ? 'ट्रांजिट शुरू करें' : 'Start Highway Transit'}</span>
                </button>
              )}

              {(activeTrip.legStatus === 'in_transit' || activeTrip.legStatus === 'arrived_at_destination') && (
                <button
                  type="button"
                  onClick={() => {
                    setModalActionType('verify_delivery');
                    setIsActionModalOpen(true);
                  }}
                  className="px-4 py-2.5 rounded-xl bg-purple-700 hover:bg-purple-800 text-white text-xs font-black transition-all shadow-sm flex items-center gap-1.5 cursor-pointer active:scale-95"
                >
                  <ShieldCheck className="w-4 h-4" />
                  <span>{lang === 'hi' ? 'गेट पास व अनलोडिंग सत्यापित करें' : 'Verify Gate Pass & Finish Trip'}</span>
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
                      {isNextTargetOrigin
                        ? (lang === 'hi' ? 'किसान खेत पिकअप स्थल' : 'Farmer Farm Pickup Stop')
                        : (lang === 'hi' ? 'मंडी-हब गंतव्य गेट' : 'Destination Hub Unloading Gate')}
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
                    Payout: ₹{activeTrip.payoutAmount?.toLocaleString('en-IN')}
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
                      {activeTrip.transferOtp || '3195'}
                    </span>
                  </div>
                </div>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* TRIP ACTION MODAL */}
      <TripActionModal
        isOpen={isActionModalOpen}
        onClose={() => setIsActionModalOpen(false)}
        trip={activeTrip}
        actionType={modalActionType}
        onConfirmSuccess={handleMilestoneUpdate}
        lang={lang}
      />
    </div>
  );
}
