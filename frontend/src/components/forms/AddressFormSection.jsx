import React, { useState, useRef } from 'react';
import { MapPin, Navigation, CheckCircle2, AlertCircle, Map } from 'lucide-react';
import LocationPickerMap from './LocationPickerMap';

export default function AddressFormSection({ 
  address = {}, 
  onChange, 
  errors = {},
  lang = 'en' 
}) {
  const [isLocating, setIsLocating] = useState(false);
  const [isGeocoding, setIsGeocoding] = useState(false);
  const [locationSuccess, setLocationSuccess] = useState(false);
  const [showMap, setShowMap] = useState(false);

  const debounceTimerRef = useRef(null);

  // Forward Geocoding: Look up coordinates when user types written address
  const fetchForwardGeocode = async (addressObj) => {
    const { addressLine, village, taluka, district, state, pincode } = addressObj;
    // Combine full address details (Quarter / Sector / Street, Village / Locality, Taluka, District, State, Pincode)
    const parts = [addressLine, village, taluka, district, state, pincode, 'India'].filter(Boolean);

    if (parts.length < 2) return; // Require at least 2 parts (e.g. Sector/City + District/State) for accuracy

    const searchQuery = parts.join(', ');
    try {
      setIsGeocoding(true);
      const response = await fetch(
        `https://nominatim.openstreetmap.org/search?format=json&q=${encodeURIComponent(searchQuery)}&limit=1`
      );
      if (!response.ok) return;
      const data = await response.json();

      // If full address query doesn't match, fallback to broader query (village/city + district + state + pincode)
      let match = data && data.length > 0 ? data[0] : null;
      if (!match && addressLine && (village || district)) {
        const fallbackParts = [village, taluka, district, state, pincode, 'India'].filter(Boolean);
        const fallbackQuery = fallbackParts.join(', ');
        const fallbackRes = await fetch(
          `https://nominatim.openstreetmap.org/search?format=json&q=${encodeURIComponent(fallbackQuery)}&limit=1`
        );
        if (fallbackRes.ok) {
          const fallbackData = await fallbackRes.json();
          if (fallbackData && fallbackData.length > 0) {
            match = fallbackData[0];
          }
        }
      }

      if (match) {
        const { lat, lon } = match;
        const newCoords = [parseFloat(parseFloat(lon).toFixed(6)), parseFloat(parseFloat(lat).toFixed(6))];

        onChange({
          ...addressObj,
          location: {
            type: 'Point',
            coordinates: newCoords,
          },
        });
        setLocationSuccess(true);
        setTimeout(() => setLocationSuccess(false), 3000);
      }
    } catch (err) {
      console.warn('Forward geocoding search failed:', err);
    } finally {
      setIsGeocoding(false);
    }
  };

  const handleChange = (field, value) => {
    const updatedAddress = {
      ...address,
      [field]: value
    };
    onChange(updatedAddress);

    // Trigger debounced forward geocoding search (800ms delay)
    if (debounceTimerRef.current) clearTimeout(debounceTimerRef.current);
    debounceTimerRef.current = setTimeout(() => {
      fetchForwardGeocode(updatedAddress);
    }, 800);
  };

  // Reverse Geocoding using OpenStreetMap Nominatim API
  const fetchReverseGeocode = async (lng, lat) => {
    try {
      setIsGeocoding(true);
      const response = await fetch(
        `https://nominatim.openstreetmap.org/reverse?format=jsonv2&lat=${lat}&lon=${lng}`
      );
      if (!response.ok) return null;
      const data = await response.json();
      if (!data || !data.address) return null;

      const addr = data.address;
      const road = addr.road || addr.pedestrian || addr.suburb || addr.neighbourhood || '';
      const houseNumber = addr.house_number || '';
      const street = [houseNumber, road].filter(Boolean).join(', ');
      
      const villageName = addr.village || addr.suburb || addr.town || addr.city_district || addr.city || '';
      const talukaName = addr.subdistrict || addr.tehsil || addr.county || '';
      const districtName = addr.state_district || addr.district || addr.county || addr.city || '';
      const stateName = addr.state || '';
      const pincodeNum = addr.postcode ? addr.postcode.replace(/\D/g, '').slice(0, 6) : '';

      return {
        addressLine: street || (data.display_name ? data.display_name.split(',')[0] : ''),
        village: villageName,
        taluka: talukaName,
        district: districtName,
        state: stateName,
        pincode: pincodeNum,
      };
    } catch (err) {
      console.warn('Reverse geocoding failed:', err);
      return null;
    } finally {
      setIsGeocoding(false);
    }
  };

  const handleSelectMapCoordinates = async (coords) => {
    if (debounceTimerRef.current) clearTimeout(debounceTimerRef.current);
    const [lng, lat] = coords;
    const fetchedAddress = await fetchReverseGeocode(lng, lat);

    const updatedAddress = {
      ...address,
      location: {
        type: 'Point',
        coordinates: coords,
      },
    };

    if (fetchedAddress) {
      if (fetchedAddress.addressLine) updatedAddress.addressLine = fetchedAddress.addressLine;
      if (fetchedAddress.village) updatedAddress.village = fetchedAddress.village;
      if (fetchedAddress.taluka) updatedAddress.taluka = fetchedAddress.taluka;
      if (fetchedAddress.district) updatedAddress.district = fetchedAddress.district;
      if (fetchedAddress.state) updatedAddress.state = fetchedAddress.state;
      if (fetchedAddress.pincode) updatedAddress.pincode = fetchedAddress.pincode;
    }

    onChange(updatedAddress);
    setLocationSuccess(true);
    setTimeout(() => setLocationSuccess(false), 4000);
  };

  // Auto-detect GPS Coordinates for MongoDB 2dsphere location.coordinates [lng, lat]
  const handleGetLocation = () => {
    if (debounceTimerRef.current) clearTimeout(debounceTimerRef.current);
    if (!navigator.geolocation) {
      alert('Geolocation is not supported by your browser');
      return;
    }

    setIsLocating(true);
    setLocationSuccess(false);

    navigator.geolocation.getCurrentPosition(
      async (position) => {
        const { longitude, latitude } = position.coords;
        const coords = [parseFloat(longitude.toFixed(6)), parseFloat(latitude.toFixed(6))];
        const fetchedAddress = await fetchReverseGeocode(longitude, latitude);

        const updatedAddress = {
          ...address,
          location: {
            type: 'Point',
            coordinates: coords,
          },
        };

        if (fetchedAddress) {
          if (fetchedAddress.addressLine) updatedAddress.addressLine = fetchedAddress.addressLine;
          if (fetchedAddress.village) updatedAddress.village = fetchedAddress.village;
          if (fetchedAddress.taluka) updatedAddress.taluka = fetchedAddress.taluka;
          if (fetchedAddress.district) updatedAddress.district = fetchedAddress.district;
          if (fetchedAddress.state) updatedAddress.state = fetchedAddress.state;
          if (fetchedAddress.pincode) updatedAddress.pincode = fetchedAddress.pincode;
        }

        onChange(updatedAddress);
        setIsLocating(false);
        setLocationSuccess(true);
        setTimeout(() => setLocationSuccess(false), 4000);
      },
      (error) => {
        console.warn('Geolocation error:', error);
        setIsLocating(false);
        // Fallback coordinates (India center default)
        onChange({
          ...address,
          location: {
            type: 'Point',
            coordinates: [78.9629, 20.5937],
          },
        });
      },
      { enableHighAccuracy: true, timeout: 10000 }
    );
  };

  const hasCoords = address.location?.coordinates && address.location.coordinates.length === 2;

  return (
    <div className="space-y-4">
      {/* Section Header with GPS & Map Buttons */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-3 border-b border-slate-200/80">
        <div className="flex items-center gap-2.5">
          <div className="w-8 h-8 rounded-lg bg-emerald-100/80 text-emerald-800 flex items-center justify-center shrink-0">
            <MapPin className="w-4 h-4" />
          </div>
          <div>
            <h3 className="text-sm font-extrabold text-slate-900 leading-tight">
              {lang === 'hi' ? 'पता एवं स्थान विवरण (अनिवार्य)' : 'Address & Location Details (Mandatory)'} *
            </h3>
            <p className="text-[11px] text-slate-500">
              {lang === 'hi' ? 'मानकीकृत पता (Standardized Address)' : 'Standardized operational address'}
            </p>
          </div>
        </div>

        {/* Location Actions: GPS Detect & Interactive Map Pin */}
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setShowMap(!showMap)}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold transition-all cursor-pointer shrink-0 ${
              showMap
                ? 'bg-slate-900 text-white'
                : 'bg-slate-100 text-slate-700 hover:bg-slate-200 border border-slate-300'
            }`}
          >
            <Map className="w-3.5 h-3.5" />
            <span>{showMap ? (lang === 'hi' ? 'मानचित्र बंद करें' : 'Hide Map') : (lang === 'hi' ? 'नक्शे पर चुनें' : 'Pin on Map')}</span>
          </button>

          <button
            type="button"
            onClick={handleGetLocation}
            disabled={isLocating}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold transition-all cursor-pointer shrink-0 ${
              hasCoords || locationSuccess
                ? 'bg-[#2e7d32] text-white shadow-2xs'
                : 'bg-emerald-50 text-[#2e7d32] border border-emerald-200 hover:bg-emerald-100'
            }`}
          >
            <Navigation className={`w-3.5 h-3.5 ${isLocating ? 'animate-spin' : ''}`} />
            <span>
              {isLocating
                ? (lang === 'hi' ? 'स्थान खोज रहे हैं...' : 'Detecting GPS...')
                : hasCoords
                ? `GPS: ${address.location.coordinates[1].toFixed(2)}°N, ${address.location.coordinates[0].toFixed(2)}°E ✓`
                : (lang === 'hi' ? 'GPS स्थान जोड़ें' : 'Auto-detect GPS')}
            </span>
          </button>
        </div>
      </div>

      {/* Reverse Geocoding Status Banner */}
      {isGeocoding && (
        <div className="text-[11px] font-bold text-emerald-800 bg-emerald-50 px-3.5 py-2 rounded-xl border border-emerald-200/80 flex items-center gap-2 animate-pulse">
          <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 animate-spin" />
          <span>
            {lang === 'hi'
              ? 'मानचित्र स्थान से पता ऑटो-फिल किया जा रहा है...'
              : 'Auto-filling address fields from selected map location...'}
          </span>
        </div>
      )}

      {/* Interactive OpenStreetMap Picker */}
      {showMap && (
        <LocationPickerMap
          initialCoordinates={address.location?.coordinates}
          onSelectCoordinates={handleSelectMapCoordinates}
          lang={lang}
        />
      )}

      {/* Address Form Inputs */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5">
        {/* Address Line */}
        <div className="sm:col-span-2 lg:col-span-3">
          <label className="block text-[11px] font-bold text-slate-700 uppercase tracking-wider mb-1">
            {lang === 'hi' ? 'पता / गली / मोहल्ला (Address Line)' : 'Street / House / Address Line'} *
          </label>
          <input
            type="text"
            required
            value={address.addressLine || ''}
            onChange={(e) => handleChange('addressLine', e.target.value)}
            placeholder={lang === 'hi' ? 'उदा. मकान सं. 45, मुख्य मार्ग' : 'e.g. Plot No. 12, Main Road'}
            className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-sm font-medium text-slate-900 focus:bg-white focus:border-[#2e7d32] focus:ring-2 focus:ring-emerald-500/20 focus:outline-none transition-all placeholder-slate-400"
          />
          {errors.addressLine && (
            <p className="text-[11px] text-red-600 mt-1 flex items-center gap-1">
              <AlertCircle className="w-3 h-3" /> {errors.addressLine}
            </p>
          )}
        </div>

        {/* Village / Area */}
        <div>
          <label className="block text-[11px] font-bold text-slate-700 uppercase tracking-wider mb-1">
            {lang === 'hi' ? 'गाँव / क्षेत्र (Village / Area)' : 'Village / Locality'} *
          </label>
          <input
            type="text"
            required
            value={address.village || ''}
            onChange={(e) => handleChange('village', e.target.value)}
            placeholder={lang === 'hi' ? 'गाँव का नाम' : 'Village Name'}
            className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-sm font-medium text-slate-900 focus:bg-white focus:border-[#2e7d32] focus:ring-2 focus:ring-emerald-500/20 focus:outline-none transition-all placeholder-slate-400"
          />
          {errors.village && (
            <p className="text-[11px] text-red-600 mt-1 flex items-center gap-1">
              <AlertCircle className="w-3 h-3" /> {errors.village}
            </p>
          )}
        </div>

        {/* Taluka / Tehsil */}
        <div>
          <label className="block text-[11px] font-bold text-slate-700 uppercase tracking-wider mb-1">
            {lang === 'hi' ? 'तालुका / तहसील (Taluka / Tehsil)' : 'Taluka / Sub-district'}
          </label>
          <input
            type="text"
            value={address.taluka || ''}
            onChange={(e) => handleChange('taluka', e.target.value)}
            placeholder={lang === 'hi' ? 'तालुका / तहसील' : 'Taluka'}
            className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-sm font-medium text-slate-900 focus:bg-white focus:border-[#2e7d32] focus:ring-2 focus:ring-emerald-500/20 focus:outline-none transition-all placeholder-slate-400"
          />
        </div>

        {/* District */}
        <div>
          <label className="block text-[11px] font-bold text-slate-700 uppercase tracking-wider mb-1">
            {lang === 'hi' ? 'जिला (District)' : 'District'} *
          </label>
          <input
            type="text"
            required
            value={address.district || ''}
            onChange={(e) => handleChange('district', e.target.value)}
            placeholder={lang === 'hi' ? 'जिला का नाम' : 'District'}
            className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-sm font-medium text-slate-900 focus:bg-white focus:border-[#2e7d32] focus:ring-2 focus:ring-emerald-500/20 focus:outline-none transition-all placeholder-slate-400"
          />
          {errors.district && (
            <p className="text-[11px] text-red-600 mt-1 flex items-center gap-1">
              <AlertCircle className="w-3 h-3" /> {errors.district}
            </p>
          )}
        </div>

        {/* State */}
        <div>
          <label className="block text-[11px] font-bold text-slate-700 uppercase tracking-wider mb-1">
            {lang === 'hi' ? 'राज्य (State)' : 'State'} *
          </label>
          <input
            type="text"
            required
            value={address.state || ''}
            onChange={(e) => handleChange('state', e.target.value)}
            placeholder={lang === 'hi' ? 'उदा. पंजाब, हरियाणा, उत्तर प्रदेश' : 'State'}
            className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-sm font-medium text-slate-900 focus:bg-white focus:border-[#2e7d32] focus:ring-2 focus:ring-emerald-500/20 focus:outline-none transition-all placeholder-slate-400"
          />
          {errors.state && (
            <p className="text-[11px] text-red-600 mt-1 flex items-center gap-1">
              <AlertCircle className="w-3 h-3" /> {errors.state}
            </p>
          )}
        </div>

        {/* Pincode */}
        <div>
          <label className="block text-[11px] font-bold text-slate-700 uppercase tracking-wider mb-1">
            {lang === 'hi' ? 'पिन कोड (Pincode)' : 'Pincode'} *
          </label>
          <input
            type="text"
            required
            maxLength={6}
            value={address.pincode || ''}
            onChange={(e) => handleChange('pincode', e.target.value.replace(/\D/g, '').slice(0, 6))}
            placeholder="110001"
            className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-sm font-bold text-slate-900 focus:bg-white focus:border-[#2e7d32] focus:ring-2 focus:ring-emerald-500/20 focus:outline-none transition-all placeholder-slate-400 font-mono"
          />
          {errors.pincode && (
            <p className="text-[11px] text-red-600 mt-1 flex items-center gap-1">
              <AlertCircle className="w-3 h-3" /> {errors.pincode}
            </p>
          )}
        </div>
      </div>
    </div>
  );
}
