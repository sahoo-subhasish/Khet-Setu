import React, { useState, useEffect } from 'react';
import { MapContainer, TileLayer, Marker, Popup, Polyline, useMap } from 'react-leaflet';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import { 
  List,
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
  Radio,
  Phone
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

const PINCODE_GEO_MAP = {
  '751030': { lat: 20.2568, lng: 85.7825 }, // Khandagiri / Baramunda (Pranati Jena)
  '754005': { lat: 20.3955, lng: 85.8267 }, // Nandankanan / Raghunathpur (Gurpreet Singh)
  '751024': { lat: 20.3520, lng: 85.8167 }, // Patia / KIIT, Bhubaneswar, Odisha
  '751003': { lat: 20.2780, lng: 85.7890 }, // Ghatikia / CRPF, Khordha, Odisha
  '751001': { lat: 20.2961, lng: 85.8246 }, // Master Canteen / Station, Bhubaneswar
  '751002': { lat: 20.2500, lng: 85.8333 }, // Bapuji Nagar / Old Town, Odisha
  '751007': { lat: 20.2850, lng: 85.8450 }, // Saheed Nagar
  '751010': { lat: 20.3010, lng: 85.8290 }, // Jaydev Vihar / Nayapalli
  '752054': { lat: 20.1700, lng: 85.7000 }, // Jatni / Khordha Road
  '752055': { lat: 20.1800, lng: 85.6200 }, // Pitapalli / Khordha
  '752001': { lat: 19.8135, lng: 85.8312 }, // Puri, Odisha
  '753001': { lat: 20.4625, lng: 85.8828 }, // Cuttack, Odisha
  '759001': { lat: 20.6593, lng: 85.5978 }, // Dhenkanal, Odisha
  '768001': { lat: 21.4669, lng: 83.9812 }, // Sambalpur, Odisha
};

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

const resolveGeoCoordinates = (targetObj, fallbackLng = 85.8246, fallbackLat = 20.2961) => {
  if (!targetObj) return { lat: fallbackLat, lng: fallbackLng };

  // 1. Explicit non-zero GPS coordinates FIRST (excluding old dummy fallback [73.9854, 20.1741])
  const loc = targetObj?.address?.location?.coordinates || targetObj?.location?.coordinates || targetObj?.coordinates || targetObj?.location;
  if (Array.isArray(loc) && loc.length === 2) {
    const lng = Number(loc[0]);
    const lat = Number(loc[1]);
    if (!isNaN(lng) && !isNaN(lat) && (lng !== 0 || lat !== 0) && (Math.abs(lng - 73.9854) > 0.05 || Math.abs(lat - 20.1741) > 0.05)) {
      return { lat, lng };
    }
  }

  const fullText = JSON.stringify(targetObj).toLowerCase();

  // 2. If long/lat is NOT given (or invalid/fallback), check 6-digit Pincode SECOND
  const pincodeMatch = fullText.match(/\b(7[0-9]{5})\b/);
  if (pincodeMatch && PINCODE_GEO_MAP[pincodeMatch[1]]) {
    return PINCODE_GEO_MAP[pincodeMatch[1]];
  }

  // 3. District & Landmark keyword matching THIRD
  if (fullText.includes('khandagiri') || fullText.includes('baramunda') || fullText.includes('751030')) {
    return { lat: 20.2568, lng: 85.7825 };
  }
  if (fullText.includes('nandankanan') || fullText.includes('raghunathpur') || fullText.includes('754005')) {
    return { lat: 20.3955, lng: 85.8267 };
  }
  if (fullText.includes('patia') || fullText.includes('kiit') || fullText.includes('751024')) {
    return { lat: 20.3520, lng: 85.8167 };
  }
  if (fullText.includes('ghatikia') || fullText.includes('751003')) {
    return { lat: 20.2780, lng: 85.7890 };
  }
  if (fullText.includes('khordha') || fullText.includes('bhubaneswar') || fullText.includes('odisha')) {
    return { lat: 20.2961, lng: 85.8246 };
  }
  if (fullText.includes('cuttack')) return { lat: 20.4625, lng: 85.8828 };
  if (fullText.includes('puri')) return { lat: 19.8135, lng: 85.8312 };
  if (fullText.includes('dhenkanal')) return { lat: 20.6593, lng: 85.5978 };

  // 4. Mandi Hub Default Fallback
  return { lat: fallbackLat, lng: fallbackLng };
};

export default function TransporterNavMap({
  activeTrip,
  completedFarmerIds = [],
  lang = 'en',
  onMilestoneUpdate,
  onOpenOtpModal,
}) {
  const rawWaypoints = activeTrip?.waypoints || [];

  const originResolved = resolveGeoCoordinates(activeTrip?.origin, 85.8246, 20.2961);
  const destResolved = resolveGeoCoordinates(activeTrip?.destination, 85.8500, 20.3100);
  const transporterResolved = resolveGeoCoordinates(activeTrip?.transporterLocation || activeTrip?.driverLocation, null, null);

  // Route ALWAYS originates from the Transporter's Garage / Base Address if available, otherwise from origin
  const startLat = (transporterResolved && transporterResolved.lat) ? transporterResolved.lat : originResolved.lat;
  const startLng = (transporterResolved && transporterResolved.lng) ? transporterResolved.lng : originResolved.lng;

  const originLat = originResolved.lat;
  const originLng = originResolved.lng;

  let destLat = destResolved.lat;
  let destLng = destResolved.lng;

  // Safeguard: If origin and destination are identical or too close, offset destination slightly for distinct map pin placement
  if (Math.abs(originLat - destLat) < 0.0002 && Math.abs(originLng - destLng) < 0.0002) {
    destLat = originLat - 0.015;
    destLng = originLng - 0.015;
  }

  // Simulation & Map state
  const [currentStepIdx, setCurrentStepIdx] = useState(0);
  const [isNavigating, setIsNavigating] = useState(false);
  const [isRoutePlanOpen, setIsRoutePlanOpen] = useState(false);
  const [simSpeed, setSimSpeed] = useState(1); // 1x, 2x, 5x
  const [shouldRecenter, setShouldRecenter] = useState(false);
  const [liveSpeed, setLiveSpeed] = useState(44); // km/h
  const [soundEnabled, setSoundEnabled] = useState(true);

  const isDeliveryJobMode = activeTrip?.jobMode === 'delivery' || activeTrip?.legType === 'last_mile';
  const optRoute = activeTrip?.optimizedRoute;
  const optGeoCoords = optRoute?.mapGeometry?.coordinates;
  const rawOptStops = optRoute?.stops || [];

  // Filter out farmer pickup locations whose OTP PIN has already been verified
  const optStops = rawOptStops.filter(st => (!completedFarmerIds.includes(st.id) && !completedFarmerIds.includes(st.itemId) && !completedFarmerIds.includes(st.farmerId)));
  const farmerOptStops = optStops.filter(st => st.type !== 'depot' && st.type !== 'hub' && st.id !== 'TRANSPORTER_START');

  const pendingFarmerPickupsList = (activeTrip?.farmerPickups || [])
    .filter(f => !completedFarmerIds.includes(f.id) && !completedFarmerIds.includes(f.itemId) && !completedFarmerIds.includes(f.farmerId));

  // Consolidated active uncollected farmer stops (ML / TSP prioritized order)
  const activeFarmerStops = (farmerOptStops && farmerOptStops.length > 0)
    ? farmerOptStops
    : pendingFarmerPickupsList;

  // Build interactive farmer map pins with authentic coordinates
  const farmerMapPins = activeFarmerStops.map((f, i) => {
    const coords = resolveGeoCoordinates(f, originLng + 0.008 * (i + 1), originLat + 0.008 * (i + 1));
    return {
      id: f.itemId || f.id || `farmer_${i + 1}`,
      itemId: f.itemId || f.id,
      farmerId: f.id || f.farmerId,
      farmerName: f.farmerName || f.name?.replace(/\([^)]*\)/, '').trim() || `Farmer #${i + 1}`,
      farmerPhone: f.farmerPhone || '9876543210',
      address: f.address || f.farmerAddress || f.name || `Farm Site #${i + 1}`,
      cropName: f.cropName || 'Fresh Produce',
      quantityKg: f.quantityKg || f.demand || 100,
      pickupOtp: f.pickupOtp || activeTrip?.farmPickupOtp || generateRandomOtp(activeTrip?.orderCustomId || activeTrip?.orderId || activeTrip?.id, 'farm'),
      lat: Number(f.lat) || coords.lat,
      lng: Number(f.lon) || Number(f.lng) || coords.lng,
      rawObj: f,
    };
  });

  const hasPendingFarmerPickups = !isDeliveryJobMode && farmerMapPins.length > 0;

  const isHubPickupPendingForLastMile = isDeliveryJobMode && (activeTrip?.legStatus === 'assigned' || !['picked_up', 'in_transit', 'arrived_at_destination', 'out_for_delivery'].includes(activeTrip?.legStatus));

  // Generate realistic fallback waypoints (originating from Transporter Base Address -> Farmer 1 -> Farmer 2 -> Destination Hub)
  const waypoints = isDeliveryJobMode
    ? (isHubPickupPendingForLastMile ? [
        { 
          lat: startLat, 
          lng: startLng, 
          maneuver: 'Depart Transporter Base', 
          instruction: 'Stage 1: Depart Transporter Location — Proceed to Mandi Hub Gate', 
          street: activeTrip?.transporterLocation?.title || 'Transporter Base Operations Garage' 
        },
        { 
          lat: originLat, 
          lng: originLng, 
          maneuver: 'Arrive at Hub Gate', 
          instruction: 'Arrive at Mandi Hub Outbound Gate for Cargo Pickup', 
          street: activeTrip?.origin?.title || 'Destination Regional Mandi Hub Gate' 
        }
      ] : [
        { 
          lat: originLat, 
          lng: originLng, 
          maneuver: 'Depart Mandi Hub', 
          instruction: 'Stage 2: Out for Delivery — Proceed to Buyer Doorstep', 
          street: activeTrip?.origin?.title || 'Mandi Hub Outbound Gate' 
        },
        { 
          lat: destLat, 
          lng: destLng, 
          maneuver: 'Arrive at Buyer Doorstep', 
          instruction: 'Arrive at Buyer Commercial Address for Open-Box Inspection & OTP', 
          street: activeTrip?.destination?.title || 'Buyer Doorstep Commercial Location' 
        }
      ])
    : (hasPendingFarmerPickups)
      ? [
          {
            lat: startLat,
            lng: startLng,
            maneuver: 'Depart Transporter Base',
            instruction: 'Depart Transporter Location towards First Farmer Pickup Stop',
            street: activeTrip?.transporterLocation?.title || 'Transporter Base Operations Garage'
          },
          ...farmerMapPins.map((fp, i) => ({
            lat: fp.lat,
            lng: fp.lng,
            maneuver: `Stop #${i + 1}: Farm Pickup`,
            instruction: `Collect ${fp.quantityKg || 100} kg produce from ${fp.farmerName}`,
            street: fp.address || fp.farmerName
          })),
          {
            lat: destLat,
            lng: destLng,
            maneuver: 'Arrive at Mandi Hub Gate',
            instruction: 'All Farm Cargo Collected — Proceed to Mandi Hub Unloading Gate',
            street: activeTrip?.destination?.title || activeTrip?.origin?.title || 'Destination Mandi Hub Unloading Gate'
          }
        ]
      : (!hasPendingFarmerPickups && !isDeliveryJobMode ? [
          { 
            lat: startLat, 
            lng: startLng, 
            maneuver: 'Depart Location', 
            instruction: 'All Farmer Pickups Verified — Proceed Directly to Mandi Hub', 
            street: 'State Freight Highway Corridor' 
          },
          { 
            lat: destLat, 
            lng: destLng, 
            maneuver: 'Arrive at Mandi Hub', 
            instruction: 'Arrive at Destination Mandi Hub Unloading Gate', 
            street: activeTrip?.destination?.title || 'Destination Terminal Mandi Hub' 
          }
        ] : ((rawWaypoints && rawWaypoints.length >= 2) ? rawWaypoints : [
          { 
            lat: startLat, 
            lng: startLng, 
            maneuver: 'Depart Transporter Base', 
            instruction: 'Start pickup at Farm Site', 
            street: activeTrip?.transporterLocation?.title || 'Transporter Base Depot' 
          },
          { 
            lat: destLat, 
            lng: destLng, 
            maneuver: 'Arrive at Destination', 
            instruction: 'Arrive at Destination Unloading Gate', 
            street: activeTrip?.destination?.title || 'Destination Terminal Mandi Hub' 
          }
        ]));

  // Dynamic driveable road routing state (OpenStreetMap OSRM API engine)
  const [driveableRoadPolyline, setDriveableRoadPolyline] = useState(null);
  const [osrmDriveableWaypoints, setOsrmDriveableWaypoints] = useState(null);

  useEffect(() => {
    let isMounted = true;
    const fetchRealDriveableRoute = async () => {
      try {
        let stopCoords = [];
        if (isDeliveryJobMode) {
          if (isHubPickupPendingForLastMile) {
            // Stage 1: Transporter Address -> Mandi Hub Outbound Gate
            stopCoords = [`${startLng},${startLat}`, `${originLng},${originLat}`];
          } else {
            // Stage 2: Mandi Hub Gate / Transporter Address -> Buyer Doorstep Address
            stopCoords = [`${originLng},${originLat}`, `${destLng},${destLat}`];
          }
        } else if (hasPendingFarmerPickups && farmerMapPins && farmerMapPins.length >= 1) {
          // First-Mile: Driver -> Farmer Stop 1 -> Farmer Stop 2 ... -> Destination Mandi Hub
          const farmerCoords = farmerMapPins.map(fp => `${fp.lng},${fp.lat}`);
          stopCoords = [`${startLng},${startLat}`, ...farmerCoords, `${destLng},${destLat}`];
        } else {
          // Transporter Address -> Mandi Hub Gate
          stopCoords = [`${startLng},${startLat}`, `${destLng},${destLat}`];
        }

        if (stopCoords.length < 2) return;

        const url = `https://router.project-osrm.org/route/v1/driving/${stopCoords.join(';')}?overview=full&geometries=geojson&steps=true`;
        const res = await fetch(url);
        if (!res.ok) return;

        const data = await res.json();
        if (data && data.code === 'Ok' && Array.isArray(data.routes) && data.routes[0]) {
          const routeData = data.routes[0];
          const rawCoords = routeData.geometry?.coordinates || [];
          const poly = rawCoords.map(c => [c[1], c[0]]);

          const extractedSteps = [];
          if (Array.isArray(routeData.legs)) {
            routeData.legs.forEach((leg) => {
              if (Array.isArray(leg.steps)) {
                leg.steps.forEach((step) => {
                  if (step.maneuver) {
                    const mType = (step.maneuver.type || 'proceed').toUpperCase();
                    const mMod = step.maneuver.modifier ? ` ${step.maneuver.modifier.toUpperCase()}` : '';
                    extractedSteps.push({
                      lat: step.maneuver.location ? step.maneuver.location[1] : originLat,
                      lng: step.maneuver.location ? step.maneuver.location[0] : originLng,
                      maneuver: `${mType}${mMod}`,
                      instruction: step.maneuver.instruction || `Proceed along ${step.name || 'Agri Transit Highway'}`,
                      street: step.name || 'Agri Transit Highway'
                    });
                  }
                });
              }
            });
          }

          if (isMounted) {
            if (poly.length > 0) setDriveableRoadPolyline(poly);
            if (extractedSteps.length > 0) setOsrmDriveableWaypoints(extractedSteps);
          }
        }
      } catch (err) {
        console.warn('⚡ OSRM driveable routing notice:', err.message);
      }
    };

    fetchRealDriveableRoute();
    return () => { isMounted = false; };
  }, [hasPendingFarmerPickups, farmerMapPins.length, completedFarmerIds.join(','), originLat, originLng, destLat, destLng]);

  const activeWaypointsList = (osrmDriveableWaypoints && osrmDriveableWaypoints.length >= 2) ? osrmDriveableWaypoints : waypoints;

  const activeWaypoint = activeWaypointsList[currentStepIdx] || activeWaypointsList[0] || {
    lat: originLat,
    lng: originLng,
    maneuver: 'Start Navigation',
    instruction: isDeliveryJobMode ? 'Begin trip towards buyer delivery location' : 'Begin trip towards destination hub gate',
    street: isDeliveryJobMode ? 'Buyer Commercial Route' : 'Agri Transit Highway',
  };

  const vehiclePos = { lat: activeWaypoint.lat, lng: activeWaypoint.lng };

  // Calculate remaining distance & ETA dynamically
  const progressRatio = activeWaypointsList.length > 1 ? currentStepIdx / (activeWaypointsList.length - 1) : 0;
  const totalKm = optRoute?.summary?.totalDistanceKm || activeTrip?.distanceKm || 22.4;
  const remainingKm = Math.max(0, (totalKm * (1 - progressRatio)).toFixed(1));
  const remainingMins = Math.max(1, Math.round((activeTrip?.estimatedMinutes || 38) * (1 - progressRatio)));

  // Simulated GPS driving ticker
  useEffect(() => {
    let interval = null;
    if (isNavigating) {
      const stepIntervalMs = Math.max(750, 2800 / simSpeed);
      interval = setInterval(() => {
        setCurrentStepIdx((prev) => {
          if (prev >= activeWaypointsList.length - 1) {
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
  }, [isNavigating, simSpeed, activeWaypointsList.length, onMilestoneUpdate]);

  // Turn maneuver icon selector
  const getManeuverIcon = (maneuver = '') => {
    const lower = maneuver.toLowerCase();
    if (lower.includes('right')) return <ArrowUpRight className="w-5 h-5 text-white" />;
    if (lower.includes('left')) return <ArrowUpLeft className="w-5 h-5 text-white" />;
    if (lower.includes('arrival')) return <CheckCircle2 className="w-5 h-5 text-white" />;
    return <ArrowUp className="w-5 h-5 text-white" />;
  };

  // Google Maps Universal Deep Link (routing from transporter's current position to target stop/hub)
  const currentNavLat = (activeWaypoint && activeWaypoint.lat) || originLat;
  const currentNavLng = (activeWaypoint && activeWaypoint.lng) || originLng;
  const googleMapsUrl = `https://www.google.com/maps/dir/?api=1&origin=${currentNavLat},${currentNavLng}&destination=${destLat},${destLng}&travelmode=driving`;

  const routePolyline = (driveableRoadPolyline && driveableRoadPolyline.length > 0)
    ? driveableRoadPolyline
    : ((hasPendingFarmerPickups && optGeoCoords && Array.isArray(optGeoCoords) && optGeoCoords.length > 0)
        ? optGeoCoords.map(c => [Number(c[1]), Number(c[0])])
        : waypoints.map((w) => [w.lat, w.lng]));

  const completedPolyline = routePolyline.slice(0, Math.max(1, Math.floor((currentStepIdx / (activeWaypointsList.length - 1 || 1)) * routePolyline.length)));
  const bounds = [
    [currentNavLat, currentNavLng],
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
                  {currentStepIdx + 1}/{activeWaypointsList.length}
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

          {/* Mandi Hub Outbound Gate Pin for Last-Mile Stage 1 */}
          {(isDeliveryJobMode && isHubPickupPendingForLastMile) && (
            <Marker
              position={[originLat, originLng]}
              icon={createCustomIcon('pickup', activeTrip?.origin?.title || activeTrip?.origin?.name || 'Mandi Hub Outbound Gate')}
            />
          )}

          {/* OR-Tools Multi-Stop Intermediate Pickup Markers (Strictly for First-Mile Farm Pickups Only) */}
          {!isDeliveryJobMode && hasPendingFarmerPickups && farmerMapPins.map((fp, idx) => (
            <Marker
              key={fp.itemId || fp.id || idx}
              position={[fp.lat, fp.lng]}
              icon={createCustomIcon('pickup', `[Stop #${idx + 1}] ${fp.farmerName}`)}
            >
              <Popup className="farmer-map-popup">
                <div className="p-2 space-y-2 min-w-[220px]">
                  <div className="flex items-center justify-between pb-1 border-b border-slate-100">
                    <span className="text-[10px] font-black uppercase tracking-wider bg-emerald-100 text-emerald-950 px-2 py-0.5 rounded-md border border-emerald-300">
                      Stop #{idx + 1}: Farm Pickup
                    </span>
                    <span className="text-xs font-mono font-bold text-emerald-800 bg-emerald-50 px-2 py-0.5 rounded-md border border-emerald-200">
                      {fp.quantityKg || 100} kg
                    </span>
                  </div>
                  <div>
                    <h5 className="font-extrabold text-sm text-slate-900">{fp.farmerName}</h5>
                    <p className="text-xs text-slate-600 font-medium leading-snug mt-0.5">{fp.address}</p>
                    <p className="text-[10px] font-semibold text-slate-400 mt-0.5">
                      Crop: {fp.cropName} {fp.rawObj?.variety && `(${fp.rawObj.variety})`}
                    </p>
                  </div>
                  <div className="flex items-center gap-2 pt-1 border-t border-slate-100">
                    <a
                      href={`https://www.google.com/maps/dir/?api=1&destination=${fp.lat},${fp.lng}&travelmode=driving`}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="px-2.5 py-1.5 rounded-lg bg-blue-50 hover:bg-blue-100 text-blue-700 text-xs font-bold flex items-center gap-1 border border-blue-100"
                      title="Navigate to Farm"
                    >
                      <Navigation className="w-3 h-3 text-blue-600" />
                      <span>Nav</span>
                    </a>
                    {fp.farmerPhone && (
                      <a
                        href={`tel:${fp.farmerPhone}`}
                        className="px-2.5 py-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold flex items-center gap-1"
                      >
                        <Phone className="w-3 h-3 text-slate-500" />
                        <span>Call</span>
                      </a>
                    )}
                    <button
                      type="button"
                      onClick={() => onOpenOtpModal && onOpenOtpModal(fp)}
                      className="flex-1 py-1.5 px-3 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-black transition-all shadow-xs flex items-center justify-center gap-1 cursor-pointer active:scale-95"
                    >
                      <span>Enter OTP</span>
                    </button>
                  </div>
                </div>
              </Popup>
            </Marker>
          ))}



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

      {/* ROUTE PLAN SIDEBAR (FIRST-MILE ONLY) */}
      {!isDeliveryJobMode && hasPendingFarmerPickups && isRoutePlanOpen && (
        <div className="absolute right-3 top-16 z-[500] w-72 sm:w-80 bg-white/95 backdrop-blur-md rounded-2xl shadow-xl border border-slate-200/90 pointer-events-auto overflow-hidden flex flex-col">
          <div className="p-3 border-b border-slate-100 bg-slate-50/50 flex justify-between items-center">
            <h3 className="font-bold text-slate-800 text-sm flex items-center gap-1.5">
              <List className="w-4 h-4 text-emerald-600" />
              Optimized Route Plan
            </h3>
            <span className="text-[10px] font-black uppercase text-emerald-600 bg-emerald-50 px-2 py-0.5 rounded-full border border-emerald-200/50">
              {farmerMapPins.length} Stops
            </span>
          </div>
          <div className="p-3 max-h-[360px] overflow-y-auto space-y-3">
            {farmerMapPins.map((fp, idx) => (
              <div key={fp.itemId || fp.id || idx} className="flex gap-2">
                <div className="flex flex-col items-center mt-1">
                  <div className="w-5 h-5 rounded-full bg-emerald-100 text-emerald-700 flex items-center justify-center text-[10px] font-black border border-emerald-200 z-10 shrink-0">
                    {idx + 1}
                  </div>
                  <div className="w-px h-full bg-slate-200 mt-1 min-h-[16px]"></div>
                </div>
                <div className="flex-1 bg-slate-50 rounded-xl p-2.5 border border-slate-100 relative">
                  <div className="flex justify-between items-start">
                    <h4 className="text-xs font-bold text-slate-800">{fp.farmerName}</h4>
                    <span className="text-[9px] font-bold text-amber-600 bg-amber-50 px-1.5 py-0.5 rounded border border-amber-200/50">Pending</span>
                  </div>
                  <p className="text-[10px] text-slate-500 mt-0.5 truncate pr-6">{fp.address}</p>
                  <p className="text-[10px] font-medium text-slate-700 mt-1">
                    Collect: <span className="font-bold">{fp.quantityKg || 100} kg</span> {fp.cropName}
                  </p>
                  <a
                    href={`https://www.google.com/maps/dir/?api=1&destination=${fp.lat},${fp.lng}&travelmode=driving`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="absolute right-2 bottom-2 w-6 h-6 rounded-full bg-white border border-slate-200 shadow-sm flex items-center justify-center hover:bg-slate-50 active:scale-95 transition-all"
                    title="Navigate to Stop"
                  >
                    <Navigation className="w-3 h-3 text-blue-600" />
                  </a>
                </div>
              </div>
            ))}
            
            {/* Final Destination */}
            <div className="flex gap-2">
              <div className="flex flex-col items-center mt-1">
                <div className="w-5 h-5 rounded-full bg-blue-100 text-blue-700 flex items-center justify-center text-[10px] font-black border border-blue-200 z-10 shrink-0">
                  <CheckCircle2 className="w-3 h-3" />
                </div>
              </div>
              <div className="flex-1 bg-blue-50/50 rounded-xl p-2.5 border border-blue-100 relative">
                <div className="flex justify-between items-start">
                  <h4 className="text-xs font-bold text-slate-800">{activeTrip?.destination?.title || 'Mandi Hub'}</h4>
                  <span className="text-[9px] font-bold text-blue-600 bg-blue-100 px-1.5 py-0.5 rounded border border-blue-200/50">Dropoff</span>
                </div>
                <p className="text-[10px] text-slate-500 mt-0.5">Final Destination Hub</p>
                <a
                  href={`https://www.google.com/maps/dir/?api=1&destination=${destLat},${destLng}&travelmode=driving`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="absolute right-2 bottom-2 w-6 h-6 rounded-full bg-white border border-slate-200 shadow-sm flex items-center justify-center hover:bg-slate-50 active:scale-95 transition-all"
                  title="Navigate to Hub"
                >
                  <Navigation className="w-3 h-3 text-blue-600" />
                </a>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* FLOATING TOP-RIGHT ACTIONS (GOOGLE MAPS REDIRECT + MAP TOOLS) */}
      <div className="absolute right-3 top-3 sm:right-4 sm:top-4 z-[500] flex flex-col gap-2 pointer-events-auto">
        {/* Route Plan Toggle */}
        <button
          type="button"
          onClick={() => setIsRoutePlanOpen(!isRoutePlanOpen)}
          className="w-9 h-9 sm:w-10 sm:h-10 rounded-xl bg-white/95 hover:bg-white text-slate-700 hover:text-emerald-700 border border-slate-200/90 flex items-center justify-center shadow-md transition-all active:scale-95 cursor-pointer"
          title="Toggle Route Plan"
        >
          <List className="w-4 h-4 sm:w-5 sm:h-5 text-emerald-600" />
        </button>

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
