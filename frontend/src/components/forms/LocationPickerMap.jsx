import React, { useState, useEffect, useRef } from 'react';
import { MapContainer, TileLayer, Marker, useMapEvents, useMap } from 'react-leaflet';
import { Search, X, MapPin, Loader2 } from 'lucide-react';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';

// Fix for default Leaflet icon loading issue in React / Vite
import markerIcon2x from 'leaflet/dist/images/marker-icon-2x.png';
import markerIcon from 'leaflet/dist/images/marker-icon.png';
import markerShadow from 'leaflet/dist/images/marker-shadow.png';

delete L.Icon.Default.prototype._getIconUrl;
L.Icon.Default.mergeOptions({
  iconUrl: markerIcon,
  iconRetinaUrl: markerIcon2x,
  shadowUrl: markerShadow,
});

// Click & Drag Handler component on Map
function LocationMarker({ position, setPosition, onSelectCoordinates }) {
  const map = useMap();

  useEffect(() => {
    if (position && position[0] && position[1]) {
      map.flyTo(position, map.getZoom() < 10 ? 13 : map.getZoom());
    }
  }, [position, map]);

  useMapEvents({
    click(e) {
      const { lat, lng } = e.latlng;
      const newPos = [lat, lng];
      setPosition(newPos);
      map.flyTo(newPos, map.getZoom());
      // Return GeoJSON format: [longitude, latitude]
      onSelectCoordinates([parseFloat(lng.toFixed(6)), parseFloat(lat.toFixed(6))]);
    },
  });

  return position ? (
    <Marker
      position={position}
      draggable={true}
      eventHandlers={{
        dragend(e) {
          const marker = e.target;
          const { lat, lng } = marker.getLatLng();
          const newPos = [lat, lng];
          setPosition(newPos);
          onSelectCoordinates([parseFloat(lng.toFixed(6)), parseFloat(lat.toFixed(6))]);
        },
      }}
    />
  ) : null;
}

export default function LocationPickerMap({
  initialCoordinates = null,
  onSelectCoordinates,
  lang = 'en',
  label = null,
}) {
  // Default coordinates: Center of India [Latitude, Longitude]
  const defaultLat = initialCoordinates && initialCoordinates.length === 2 ? initialCoordinates[1] : 20.5937;
  const defaultLng = initialCoordinates && initialCoordinates.length === 2 ? initialCoordinates[0] : 78.9629;

  const [position, setPosition] = useState([defaultLat, defaultLng]);
  const [searchQuery, setSearchQuery] = useState('');
  const [searchResults, setSearchResults] = useState([]);
  const [isSearching, setIsSearching] = useState(false);
  const [showResults, setShowResults] = useState(false);

  const searchTimerRef = useRef(null);

  useEffect(() => {
    if (initialCoordinates && initialCoordinates.length === 2) {
      setPosition([initialCoordinates[1], initialCoordinates[0]]);
    }
  }, [initialCoordinates]);

  // Live location search using OpenStreetMap Nominatim
  const handleSearchInput = (val) => {
    setSearchQuery(val);
    if (!val.trim()) {
      setSearchResults([]);
      setShowResults(false);
      return;
    }

    if (searchTimerRef.current) clearTimeout(searchTimerRef.current);
    searchTimerRef.current = setTimeout(async () => {
      setIsSearching(true);
      try {
        const response = await fetch(
          `https://nominatim.openstreetmap.org/search?format=json&q=${encodeURIComponent(val)}&limit=5&countrycodes=in`
        );
        if (response.ok) {
          const data = await response.json();
          setSearchResults(data || []);
          setShowResults(true);
        }
      } catch (err) {
        console.warn('Map location search failed:', err);
      } finally {
        setIsSearching(false);
      }
    }, 350);
  };

  const handleSelectSearchResult = (result) => {
    const lat = parseFloat(result.lat);
    const lon = parseFloat(result.lon);
    const newPos = [lat, lon];

    setPosition(newPos);
    onSelectCoordinates([parseFloat(lon.toFixed(6)), parseFloat(lat.toFixed(6))]);
    setSearchQuery(result.display_name.split(',')[0]);
    setShowResults(false);
  };

  const defaultHeaderLabel = lang === 'hi' ? 'मानचित्र पर स्थान चुनें:' : 'Pin location on Map:';
  const defaultHelpText = lang === 'hi' ? 'खोजें, मानचित्र पर कहीं भी टैप करें या पिन ड्रैग करें' : 'Search, tap anywhere on map, or drag pin to set location';

  return (
    <div className="w-full rounded-2xl overflow-hidden border border-slate-200 shadow-sm bg-white mt-3">
      {/* Map Header */}
      <div className="flex items-center justify-between px-3.5 py-2 bg-slate-50 border-b border-slate-200 text-xs text-slate-700">
        <span className="font-bold flex items-center gap-1.5">
          📍 {label || defaultHeaderLabel}
        </span>
        <span className="text-[11px] text-slate-500 font-mono">
          {position[0].toFixed(4)}°N, {position[1].toFixed(4)}°E
        </span>
      </div>

      {/* Map Search Bar & Autocomplete Suggestions */}
      <div className="relative z-10 px-3 pt-2.5 pb-1 bg-white border-b border-slate-100">
        <div className="relative">
          <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none text-slate-400">
            {isSearching ? (
              <Loader2 className="w-4 h-4 animate-spin text-emerald-600" />
            ) : (
              <Search className="w-4 h-4" />
            )}
          </div>
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => handleSearchInput(e.target.value)}
            onFocus={() => searchResults.length > 0 && setShowResults(true)}
            placeholder={
              lang === 'hi'
                ? 'मानचित्र पर शहर, क्षेत्र या लैंडमार्क खोजें...'
                : 'Search city, sector, area, or landmark on map...'
            }
            className="w-full pl-9 pr-8 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs font-medium text-slate-900 focus:bg-white focus:border-[#2e7d32] focus:ring-2 focus:ring-emerald-500/20 focus:outline-none transition-all placeholder-slate-400"
          />
          {searchQuery && (
            <button
              type="button"
              onClick={() => {
                setSearchQuery('');
                setSearchResults([]);
                setShowResults(false);
              }}
              className="absolute inset-y-0 right-0 pr-3 flex items-center text-slate-400 hover:text-slate-600"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          )}
        </div>

        {/* Autocomplete Dropdown List */}
        {showResults && searchResults.length > 0 && (
          <div className="absolute left-3 right-3 top-full mt-1 bg-white border border-slate-200 rounded-xl shadow-lg max-h-48 overflow-y-auto z-50 divide-y divide-slate-100">
            {searchResults.map((item, idx) => (
              <button
                key={idx}
                type="button"
                onClick={() => handleSelectSearchResult(item)}
                className="w-full text-left px-3 py-2 hover:bg-emerald-50 transition-colors flex items-start gap-2 group cursor-pointer"
              >
                <MapPin className="w-3.5 h-3.5 text-slate-400 group-hover:text-emerald-600 shrink-0 mt-0.5" />
                <div className="min-w-0">
                  <p className="text-xs font-bold text-slate-800 truncate">
                    {item.display_name.split(',')[0]}
                  </p>
                  <p className="text-[10px] text-slate-500 truncate">
                    {item.display_name.split(',').slice(1).join(',')}
                  </p>
                </div>
              </button>
            ))}
          </div>
        )}
      </div>

      {/* Map Container */}
      <div style={{ height: '230px', width: '100%' }} className="relative z-0">
        <MapContainer
          center={position}
          zoom={initialCoordinates ? 12 : 5}
          scrollWheelZoom={false}
          style={{ height: '100%', width: '100%' }}
        >
          {/* 100% Free OpenStreetMap Tile Server */}
          <TileLayer
            attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'
            url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
          />
          <LocationMarker
            position={position}
            setPosition={setPosition}
            onSelectCoordinates={onSelectCoordinates}
          />
        </MapContainer>
      </div>

      {/* Map Help Footer */}
      <div className="px-3.5 py-2 bg-emerald-50/70 border-t border-emerald-100 text-[11px] text-[#2e7d32] font-semibold flex items-center justify-between">
        <span>
          💡 {defaultHelpText}
        </span>
      </div>
    </div>
  );
}
