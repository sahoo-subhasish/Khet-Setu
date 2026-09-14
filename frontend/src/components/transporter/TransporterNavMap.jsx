import React, { useState, useEffect } from 'react';
import { MapContainer, TileLayer, Marker, Polyline, useMap } from 'react-leaflet';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import { 
  Navigation, 
  Play, 
  Pause, 
  RotateCcw, 
  ExternalLink, 
  Compass, 
  MapPin, 
  CheckCircle2, 
  ArrowUpRight, 
  ArrowUpLeft, 
  ArrowUp, 
  Volume2,
  VolumeX,
  Radio
} from 'lucide-react';

// Leaflet default asset fallback fix
import markerIcon2x from 'leaflet/dist/images/marker-icon-2x.png';
import markerIcon from 'leaflet/dist/images/marker-icon.png';
import markerShadow from 'leaflet/dist/images/marker-shadow.png';

delete L.Icon.Default.prototype._getIconUrl;
L.Icon.Default.mergeOptions({
  iconUrl: markerIcon,
  iconRetinaUrl: markerIcon2x,
  shadowUrl: markerShadow,
});

/**
 * Clean & Professional Custom SVG Markers (Apple Maps / Google Maps style)
 */
const createCustomIcon = (type, label) => {
  if (type === 'pickup') {
    return L.divIcon({
      className: 'custom-map-pin pickup-pin',
      html: `
        <div style="position: relative; display: flex; flex-direction: column; align-items: center; transform: translate(-50%, -100%); pointer-events: none;">
          <div style="background: #ffffff; color: #0f172a; padding: 4px 10px; border-radius: 9999px; font-weight: 800; font-size: 11px; white-space: nowrap; box-shadow: 0 4px 12px rgba(0,0,0,0.15); border: 1.5px solid #10b981; display: flex; align-items: center; gap: 6px; letter-spacing: -0.2px;">
            <span style="display: inline-block; width: 7px; height: 7px; border-radius: 50%; background: #059669;"></span>
            <span>${label || 'Farm Pickup'}</span>
          </div>
          <div style="width: 14px; height: 14px; background: #059669; border: 2.5px solid #ffffff; border-radius: 50%; box-shadow: 0 2px 6px rgba(0,0,0,0.3); margin-top: -2px;"></div>
        </div>
      `,
      iconSize: [0, 0],
    });
  }

  if (type === 'destination') {
    return L.divIcon({
      className: 'custom-map-pin dest-pin',
      html: `
        <div style="position: relative; display: flex; flex-direction: column; align-items: center; transform: translate(-50%, -100%); pointer-events: none;">
          <div style="background: #ffffff; color: #0f172a; padding: 4px 10px; border-radius: 9999px; font-weight: 800; font-size: 11px; white-space: nowrap; box-shadow: 0 4px 12px rgba(0,0,0,0.15); border: 1.5px solid #2563eb; display: flex; align-items: center; gap: 6px; letter-spacing: -0.2px;">
            <span style="display: inline-block; width: 7px; height: 7px; border-radius: 50%; background: #2563eb;"></span>
            <span>${label || 'Delivery Gate'}</span>
          </div>
          <div style="width: 14px; height: 14px; background: #2563eb; border: 2.5px solid #ffffff; border-radius: 50%; box-shadow: 0 2px 6px rgba(0,0,0,0.3); margin-top: -2px;"></div>
        </div>
      `,
      iconSize: [0, 0],
    });
  }

  // Real-time Vehicle Marker (Clean directional navigation beacon)
  return L.divIcon({
    className: 'custom-vehicle-marker',
    html: `
      <div style="position: relative; width: 44px; height: 44px; display: flex; align-items: center; justify-content: center; transform: translate(-50%, -50%);">
        <!-- Subtle Radar Wave -->
        <div style="position: absolute; inset: 2px; border-radius: 50%; background: rgba(16, 185, 129, 0.3); animation: ping 2s cubic-bezier(0, 0, 0.2, 1) infinite;"></div>
        <!-- Outer Circle -->
        <div style="position: absolute; width: 34px; height: 34px; border-radius: 50%; background: #ffffff; border: 2.5px solid #059669; box-shadow: 0 4px 12px rgba(5,150,105,0.35); display: flex; align-items: center; justify-content: center;">
          <svg style="width: 17px; height: 17px; fill: #047857;" viewBox="0 0 24 24">
            <path d="M18 18.5a1.5 1.5 0 0 1-1.5-1.5 1.5 1.5 0 0 1 1.5-1.5 1.5 1.5 0 0 1 1.5 1.5 1.5 1.5 0 0 1 1.5 1.5 1.5 1.5 0 0 1-1.5 1.5m1.5-9l1.96 2.5H17V9.5h2.5M6 18.5A1.5 1.5 0 0 1 4.5 17 1.5 1.5 0 0 1 6 15.5 1.5 1.5 0 0 1 7.5 17 1.5 1.5 0 0 1 6 18.5M20 8h-3V4H3c-1.1 0-2 .9-2 2v11h2c0 1.66 1.34 3 3 3s3-1.34 3-3h6c0 1.66 1.34 3 3 3s3-1.34 3-3h2v-5l-3-4z"/>
          </svg>
        </div>
      </div>
    `,
    iconSize: [0, 0],
  });
};

/**
 * Controller to smoothly center and fly to vehicle position or corridor bounds
 */
function MapController({ vehiclePos, shouldRecenter, onRecenterComplete, bounds }) {
  const map = useMap();

  useEffect(() => {
    if (bounds && bounds.length >= 2) {
      map.fitBounds(bounds, { padding: [50, 50], maxZoom: 14 });
    }
  }, [bounds, map]);

  useEffect(() => {
    if (shouldRecenter && vehiclePos) {
      map.flyTo([vehiclePos.lat, vehiclePos.lng], 14, { duration: 1 });
      onRecenterComplete();
    }
  }, [shouldRecenter, vehiclePos, map, onRecenterComplete]);

  return null;
}

export default function TransporterNavMap({
  activeTrip,
  lang = 'en',
  onMilestoneUpdate,
}) {
  const rawWaypoints = activeTrip?.waypoints || [];
  const rawOriginCoords = activeTrip?.origin?.address?.location?.coordinates || activeTrip?.origin?.address?.location || [73.9854, 20.1741];
  const rawDestCoords = activeTrip?.destination?.address?.location?.coordinates || activeTrip?.destination?.address?.location || [73.8390, 20.0610];

  const extractLat = (loc, fallback) => {
    if (!loc) return fallback;
    if (Array.isArray(loc)) return Number(loc[1]) || fallback;
    if (Array.isArray(loc.coordinates)) return Number(loc.coordinates[1]) || fallback;
    if (loc.lat) return Number(loc.lat) || fallback;
    return fallback;
  };

  const extractLng = (loc, fallback) => {
    if (!loc) return fallback;
    if (Array.isArray(loc)) return Number(loc[0]) || fallback;
    if (Array.isArray(loc.coordinates)) return Number(loc.coordinates[0]) || fallback;
    if (loc.lng) return Number(loc.lng) || fallback;
    return fallback;
  };

  const originLat = extractLat(rawOriginCoords, 20.1741);
  const originLng = extractLng(rawOriginCoords, 73.9854);

  let destLat = extractLat(rawDestCoords, 20.0610);
  let destLng = extractLng(rawDestCoords, 73.8390);

  // Safeguard: If origin and destination are identical or too close, offset destination slightly for distinct map pin placement
  if (Math.abs(originLat - destLat) < 0.0002 && Math.abs(originLng - destLng) < 0.0002) {
    destLat = originLat - 0.015;
    destLng = originLng - 0.015;
  }

  // Simulation & Map state
  const [currentStepIdx, setCurrentStepIdx] = useState(0);
  const [isNavigating, setIsNavigating] = useState(false);
  const [simSpeed, setSimSpeed] = useState(1); // 1x, 2x, 5x
  const [shouldRecenter, setShouldRecenter] = useState(false);
  const [liveSpeed, setLiveSpeed] = useState(44); // km/h
  const [soundEnabled, setSoundEnabled] = useState(true);

  const isDeliveryJobMode = activeTrip?.jobMode === 'delivery' || activeTrip?.legType === 'last_mile';

  // Generate realistic 5-point waypoints if backend route waypoints are empty
  const waypoints = (rawWaypoints && rawWaypoints.length >= 2) ? rawWaypoints : [
    { 
      lat: originLat, 
      lng: originLng, 
      maneuver: 'Depart Pickup', 
      instruction: isDeliveryJobMode ? 'Depart Mandi Hub Gate for Buyer Delivery' : 'Start pickup at Farm Site', 
      street: activeTrip?.origin?.title || activeTrip?.origin?.address?.village || (isDeliveryJobMode ? 'Regional Mandi Hub' : 'Farm Loading Site') 
    },
    { 
      lat: originLat + (destLat - originLat) * 0.25, 
      lng: originLng + (destLng - originLng) * 0.25, 
      maneuver: 'Continue Straight', 
      instruction: isDeliveryJobMode ? 'Proceed onto City Commercial Arterial' : 'Proceed onto Rural Feeder Highway', 
      street: isDeliveryJobMode ? 'City Commercial Road' : 'Feeder Road 14' 
    },
    { 
      lat: originLat + (destLat - originLat) * 0.50, 
      lng: originLng + (destLng - originLng) * 0.50, 
      maneuver: 'Turn Right', 
      instruction: isDeliveryJobMode ? 'Merge onto Urban Express Bypass' : 'Merge onto State Agri Freight Corridor', 
      street: isDeliveryJobMode ? 'Urban Bypass Ring Road' : 'State Highway 16' 
    },
    { 
      lat: originLat + (destLat - originLat) * 0.75, 
      lng: originLng + (destLng - originLng) * 0.75, 
      maneuver: 'Turn Left', 
      instruction: isDeliveryJobMode ? 'Approach Buyer Delivery Gate / Warehouse' : 'Approach Mandi Hub Freight Entry Gate', 
      street: isDeliveryJobMode ? 'Buyer Commercial Access Road' : 'Mandi Access Road' 
    },
    { 
      lat: destLat, 
      lng: destLng, 
      maneuver: 'Arrive at Destination', 
      instruction: isDeliveryJobMode ? 'Arrive at Buyer Gate for Open-Box Inspection' : 'Arrive at Destination Unloading Gate', 
      street: activeTrip?.destination?.title || (isDeliveryJobMode ? 'Buyer Commercial Address' : 'Destination Terminal Mandi Hub') 
    }
  ];

  const activeWaypoint = waypoints[currentStepIdx] || waypoints[0] || {
    lat: originLat,
    lng: originLng,
    maneuver: 'Start Navigation',
    instruction: isDeliveryJobMode ? 'Begin trip towards buyer delivery location' : 'Begin trip towards destination hub gate',
    street: isDeliveryJobMode ? 'Buyer Commercial Route' : 'Agri Transit Highway',
  };

  const vehiclePos = { lat: activeWaypoint.lat, lng: activeWaypoint.lng };

  // Calculate remaining distance & ETA dynamically
  const progressRatio = waypoints.length > 1 ? currentStepIdx / (waypoints.length - 1) : 0;
  const totalKm = activeTrip?.distanceKm || 22.4;
  const remainingKm = Math.max(0, (totalKm * (1 - progressRatio)).toFixed(1));
  const remainingMins = Math.max(1, Math.round((activeTrip?.estimatedMinutes || 38) * (1 - progressRatio)));

  // Simulated GPS driving ticker
  useEffect(() => {
    let interval = null;
    if (isNavigating) {
      const stepIntervalMs = Math.max(750, 2800 / simSpeed);
      interval = setInterval(() => {
        setCurrentStepIdx((prev) => {
          if (prev >= waypoints.length - 1) {
            setIsNavigating(false);
            if (onMilestoneUpdate) {
              onMilestoneUpdate('arrived_at_destination');
            }
            return prev;
          }
          setLiveSpeed(Math.floor(40 + Math.random() * 18));
          return prev + 1;
        });
      }, stepIntervalMs);
    }
    return () => clearInterval(interval);
  }, [isNavigating, simSpeed, waypoints.length, onMilestoneUpdate]);

  // Turn maneuver icon selector
  const getManeuverIcon = (maneuver = '') => {
    const lower = maneuver.toLowerCase();
    if (lower.includes('right')) return <ArrowUpRight className="w-5 h-5 text-white" />;
    if (lower.includes('left')) return <ArrowUpLeft className="w-5 h-5 text-white" />;
    if (lower.includes('arrival')) return <CheckCircle2 className="w-5 h-5 text-white" />;
    return <ArrowUp className="w-5 h-5 text-white" />;
  };

  // Google Maps Universal Deep Link
  const googleMapsUrl = `https://www.google.com/maps/dir/?api=1&origin=${originLat},${originLng}&destination=${destLat},${destLng}&travelmode=driving`;

  const routePolyline = waypoints.map((w) => [w.lat, w.lng]);
  const completedPolyline = waypoints.slice(0, currentStepIdx + 1).map((w) => [w.lat, w.lng]);
  const bounds = [
    [originLat, originLng],
    [destLat, destLng],
    ...routePolyline,
  ];

  return (
    <div className="relative w-full rounded-3xl overflow-hidden border border-slate-200/90 shadow-lg bg-slate-100 select-none">
      {/* FLOATING TOP-LEFT DIRECTION CARD (COMPACT BLUE-BOX AREA MARKED BY USER) */}
      <div className="absolute top-3 left-3 sm:top-4 sm:left-4 z-[500] pointer-events-auto max-w-[280px] sm:max-w-xs md:max-w-sm">
        <div className="bg-white/95 backdrop-blur-md rounded-2xl p-3 sm:p-3.5 shadow-xl border border-slate-200/90 text-slate-900">
          <div className="flex items-start gap-2.5">
            {/* Maneuver Turn Icon */}
            <div className="w-10 h-10 rounded-xl bg-emerald-600 text-white flex items-center justify-center shrink-0 shadow-md shadow-emerald-600/20 mt-0.5">
              {getManeuverIcon(activeWaypoint.maneuver)}
            </div>

            {/* Direction Guidance */}
            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-1.5 flex-wrap">
                <span className="text-[10px] font-black uppercase tracking-wider text-emerald-800 bg-emerald-50 px-2 py-0.5 rounded-md border border-emerald-200/80 flex items-center gap-1">
                  <Radio className="w-2.5 h-2.5 text-emerald-600 animate-pulse" />
                  <span>{lang === 'hi' ? 'अगला मोड़' : 'Next Turn'}</span>
                </span>
                <span className="text-[10px] px-1.5 py-0.5 rounded-md bg-slate-100 text-slate-600 font-mono font-bold border border-slate-200">
                  {currentStepIdx + 1}/{waypoints.length}
                </span>
              </div>

              <h4 className="font-extrabold text-xs sm:text-sm text-slate-900 leading-snug mt-1 tracking-tight">
                {activeWaypoint.instruction}
              </h4>
              <p className="text-[11px] text-slate-500 font-medium truncate flex items-center gap-1 mt-0.5">
                <MapPin className="w-3 h-3 text-emerald-600 shrink-0" />
                <span className="truncate">{activeWaypoint.street}</span>
              </p>
            </div>
          </div>
        </div>
      </div>

      {/* FULL-HEIGHT MAP VIEWPORT (First Map: Clean OpenStreetMap Default Tiles) */}
      <div style={{ height: '520px', width: '100%' }} className="relative z-0">
        <MapContainer
          center={[originLat, originLng]}
          zoom={12}
          scrollWheelZoom={true}
          style={{ height: '100%', width: '100%' }}
        >
          {/* First Map: OpenStreetMap (Standard & Familiar) */}
          <TileLayer
            attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
            url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
            maxZoom={19}
          />

          {/* Clean Route Polyline: Soft Outer Glow */}
          <Polyline
            positions={routePolyline}
            color="#2563eb"
            weight={10}
            opacity={0.18}
            lineCap="round"
            lineJoin="round"
          />

          {/* Planned Highway Route Line (Solid Royal Blue) */}
          <Polyline
            positions={routePolyline}
            color="#2563eb"
            weight={5}
            opacity={0.85}
            lineCap="round"
            lineJoin="round"
          />

          {/* Traversed / Live Driven Track (Solid Emerald Green) */}
          <Polyline
            positions={completedPolyline}
            color="#059669"
            weight={5.5}
            opacity={1}
            lineCap="round"
            lineJoin="round"
          />

          {/* Origin / Farm Pickup Pin */}
          {/* Origin / Farm or Hub Pickup Pin */}
          <Marker
            position={[originLat, originLng]}
            icon={createCustomIcon('pickup', activeTrip?.origin?.title?.slice(0, 20) || (isDeliveryJobMode ? 'Hub Pickup' : 'Farm Pickup'))}
          />

          {/* Destination Delivery Hub or Buyer Pin */}
          <Marker
            position={[destLat, destLng]}
            icon={createCustomIcon('destination', activeTrip?.destination?.title?.slice(0, 20) || (isDeliveryJobMode ? 'Buyer Doorstep' : 'Delivery Hub'))}
          />

          {/* Animated Transporter Truck Pin */}
          <Marker
            position={[vehiclePos.lat, vehiclePos.lng]}
            icon={createCustomIcon('vehicle')}
          />

          <MapController
            vehiclePos={vehiclePos}
            shouldRecenter={shouldRecenter}
            onRecenterComplete={() => setShouldRecenter(false)}
            bounds={bounds}
          />
        </MapContainer>
      </div>

      {/* FLOATING TOP-RIGHT ACTIONS (GOOGLE MAPS REDIRECT + MAP TOOLS) */}
      <div className="absolute right-3 top-3 sm:right-4 sm:top-4 z-[500] flex flex-col gap-2 pointer-events-auto">
        {/* Google Maps Redirect Icon Button (No Text - Like Google Maps) */}
        <a
          href={googleMapsUrl}
          target="_blank"
          rel="noopener noreferrer"
          className="w-9 h-9 sm:w-10 sm:h-10 rounded-xl bg-white/95 hover:bg-white active:scale-90 border border-slate-200/90 shadow-md flex items-center justify-center transition-all cursor-pointer group"
          title="Open in Google Maps App"
        >
          <svg className="w-5 h-5 group-hover:scale-110 transition-transform" viewBox="0 0 24 24" fill="none">
            <path d="M12 2C8.13 2 5 5.13 5 9C5 14.25 12 22 12 22C12 22 19 14.25 19 9C19 5.13 15.87 2 12 2Z" fill="#EA4335"/>
            <circle cx="12" cy="9" r="3" fill="#FFFFFF"/>
            <circle cx="12" cy="9" r="1.8" fill="#4285F4"/>
          </svg>
        </a>

        {/* Recenter Button */}
        <button
          type="button"
          onClick={() => setShouldRecenter(true)}
          className="w-9 h-9 sm:w-10 sm:h-10 rounded-xl bg-white/95 hover:bg-white text-slate-700 hover:text-emerald-700 border border-slate-200/90 flex items-center justify-center shadow-md transition-all active:scale-95 cursor-pointer"
          title="Center on Vehicle"
        >
          <Compass className="w-4 h-4 sm:w-5 sm:h-5 text-emerald-600" />
        </button>

        {/* Speed Multiplier */}
        <button
          type="button"
          onClick={() => setSimSpeed((prev) => (prev === 1 ? 2 : prev === 2 ? 5 : 1))}
          className="w-9 h-9 sm:w-10 sm:h-10 rounded-xl bg-white/95 hover:bg-white text-slate-800 border border-slate-200/90 flex items-center justify-center shadow-md text-xs font-black transition-all active:scale-95 cursor-pointer font-mono"
          title="Toggle Simulation Speed"
        >
          <span className="text-emerald-700">{simSpeed}x</span>
        </button>

        {/* Audio Mute toggle */}
        <button
          type="button"
          onClick={() => setSoundEnabled(!soundEnabled)}
          className="w-9 h-9 sm:w-10 sm:h-10 rounded-xl bg-white/95 hover:bg-white text-slate-600 border border-slate-200/90 flex items-center justify-center shadow-md transition-all active:scale-95 cursor-pointer"
          title={soundEnabled ? "Mute Navigation Sounds" : "Unmute Navigation Sounds"}
        >
          {soundEnabled ? (
            <Volume2 className="w-4 h-4 text-slate-700" />
          ) : (
            <VolumeX className="w-4 h-4 text-slate-400" />
          )}
        </button>
      </div>

      {/* FLOATING BOTTOM NAVIGATION DOCK (AUTHENTIC PROFESSIONAL DRIVER COCKPIT) */}
      <div className="absolute bottom-3 inset-x-3 sm:bottom-4 sm:inset-x-4 z-[500] pointer-events-auto">
        <div className="bg-white/95 backdrop-blur-xl rounded-2xl p-3 sm:p-3.5 shadow-xl border border-slate-200/90 flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3 text-slate-900">
          {/* Telemetry Stats: Est Time • Distance Left • Speed */}
          <div className="flex items-center justify-around sm:justify-start gap-4 sm:gap-6 px-1">
            {/* ETA */}
            <div>
              <span className="text-[10px] font-extrabold uppercase tracking-wider text-slate-400 block mb-0.5">
                {lang === 'hi' ? 'अनुमानित समय' : 'Est. Time'}
              </span>
              <div className="font-mono font-black text-xl sm:text-2xl text-emerald-700 leading-none">
                {remainingMins} <span className="text-xs font-sans font-bold text-emerald-600">min</span>
              </div>
            </div>

            <div className="w-px h-8 bg-slate-200"></div>

            {/* Distance Left */}
            <div>
              <span className="text-[10px] font-extrabold uppercase tracking-wider text-slate-400 block mb-0.5">
                {lang === 'hi' ? 'बची दूरी' : 'Distance'}
              </span>
              <div className="font-mono font-black text-xl sm:text-2xl text-slate-900 leading-none">
                {remainingKm} <span className="text-xs font-sans font-bold text-slate-500">km</span>
              </div>
            </div>

            <div className="w-px h-8 bg-slate-200"></div>

            {/* Live Speed */}
            <div>
              <span className="text-[10px] font-extrabold uppercase tracking-wider text-slate-400 flex items-center gap-1 mb-0.5">
                <span>{lang === 'hi' ? 'गति' : 'Speed'}</span>
                {isNavigating && <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse"></span>}
              </span>
              <div className="font-mono font-black text-xl sm:text-2xl text-slate-900 leading-none">
                {isNavigating ? liveSpeed : 0} <span className="text-xs font-sans font-bold text-slate-500">km/h</span>
              </div>
            </div>
          </div>

          {/* Action Buttons: Google Maps-style Start Navigation Icon + Reset */}
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setIsNavigating(!isNavigating)}
              className={`w-11 h-11 sm:w-12 sm:h-12 rounded-xl sm:rounded-2xl flex items-center justify-center transition-all cursor-pointer shadow-md active:scale-90 ${
                isNavigating
                  ? 'bg-amber-500 hover:bg-amber-600 text-slate-950 shadow-amber-500/25 ring-2 ring-amber-300'
                  : 'bg-emerald-600 hover:bg-emerald-700 text-white shadow-emerald-600/30'
              }`}
              title={isNavigating ? (lang === 'hi' ? 'नेविगेशन रोकें' : 'Pause Navigation') : (lang === 'hi' ? 'नेविगेशन शुरू करें' : 'Start Navigation')}
            >
              {isNavigating ? (
                <Pause className="w-5 h-5 fill-current" />
              ) : (
                <Navigation className="w-5 h-5 fill-current rotate-45" />
              )}
            </button>

            {/* Reset button */}
            <button
              type="button"
              onClick={() => {
                setCurrentStepIdx(0);
                setIsNavigating(false);
                setShouldRecenter(true);
              }}
              className="w-11 h-11 sm:w-12 sm:h-12 rounded-xl sm:rounded-2xl bg-slate-100 hover:bg-slate-200 text-slate-600 border border-slate-200/80 flex items-center justify-center transition-all cursor-pointer active:scale-90"
              title="Reset Route"
            >
              <RotateCcw className="w-4 h-4 sm:w-5 sm:h-5" />
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
