import React, { useState } from 'react';
import { MapPin, Navigation, CheckCircle2, AlertCircle } from 'lucide-react';

export default function AddressFormSection({ 
  address = {}, 
  onChange, 
  errors = {},
  lang = 'en' 
}) {
  const [isLocating, setIsLocating] = useState(false);
  const [locationSuccess, setLocationSuccess] = useState(false);

  const handleChange = (field, value) => {
    onChange({
      ...address,
      [field]: value
    });
  };

  // Auto-detect GPS Coordinates for MongoDB 2dsphere location.coordinates [lng, lat]
  const handleGetLocation = () => {
    if (!navigator.geolocation) {
      alert('Geolocation is not supported by your browser');
      return;
    }

    setIsLocating(true);
    setLocationSuccess(false);

    navigator.geolocation.getCurrentPosition(
      (position) => {
        const { longitude, latitude } = position.coords;
        onChange({
          ...address,
          location: {
            type: 'Point',
            coordinates: [parseFloat(longitude.toFixed(6)), parseFloat(latitude.toFixed(6))]
          }
        });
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
            coordinates: [78.9629, 20.5937]
          }
        });
      },
      { enableHighAccuracy: true, timeout: 10000 }
    );
  };

  const hasCoords = address.location?.coordinates && address.location.coordinates.length === 2;

  return (
    <div className="space-y-4">
      {/* Section Header with GPS Button */}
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

        {/* GPS Location Button */}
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
              : (lang === 'hi' ? 'GPS स्थान जोड़ें' : 'Auto-detect GPS Location')}
          </span>
        </button>
      </div>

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
