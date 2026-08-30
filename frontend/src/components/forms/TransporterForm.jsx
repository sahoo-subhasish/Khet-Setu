import React from 'react';
import { Truck, CreditCard, ShieldCheck, Gauge, AlertCircle, Activity, Navigation, CheckCircle2 } from 'lucide-react';
import AddressFormSection from './AddressFormSection';
import FileUploadSection from './FileUploadSection';

export default function TransporterForm({
  formData = {},
  onChange,
  errors = {},
  lang = 'hi'
}) {
  const handleFieldChange = (field, value) => {
    onChange({
      ...formData,
      [field]: value
    });
  };

  const handleVehicleChange = (field, value) => {
    onChange({
      ...formData,
      vehicleDetails: {
        ...(formData.vehicleDetails || {}),
        [field]: value
      }
    });
  };

  const handleAddressChange = (newAddress) => {
    onChange({
      ...formData,
      address: newAddress
    });
  };

  const handleVerificationChange = (newVerification) => {
    onChange({
      ...formData,
      verification: newVerification
    });
  };

  const vehicleTypes = [
    { value: 'pickup_van', label: lang === 'hi' ? 'पिकअप वैन / बोलेरो मैक्सी' : 'Pickup Van (Bolero/Tata Yodha)' },
    { value: 'mini_truck', label: lang === 'hi' ? 'छोटा हाथी / मिनी ट्रक' : 'Mini Truck (Tata Ace / Ashok Leyland)' },
    { value: 'tractor', label: lang === 'hi' ? 'ट्रैक्टर ट्रॉली' : 'Tractor Trolley' },
    { value: 'heavy_truck', label: lang === 'hi' ? 'बड़ा ट्रक / कंटेनर (6-10 Wheeler)' : 'Heavy Commercial Truck' },
    { value: 'two_wheeler', label: lang === 'hi' ? 'दोपहिया वाहन' : 'Two Wheeler' },
    { value: 'other', label: lang === 'hi' ? 'अन्य कृषि वाहन' : 'Other Farm Transport' }
  ];

  const docOptions = [
    { value: 'driving_license', label: lang === 'hi' ? 'ड्राइविंग लाइसेंस (Driving License)' : 'Commercial Driving License' },
    { value: 'vehicle_rc', label: lang === 'hi' ? 'वाहन आरसी (Vehicle Registration RC)' : 'Vehicle Registration Certificate (RC)' },
    { value: 'aadhaar_card', label: lang === 'hi' ? 'चालक आधार कार्ड (Aadhaar Card)' : 'Driver Aadhaar Card' },
    { value: 'vehicle_insurance', label: lang === 'hi' ? 'वाहन बीमा (Vehicle Insurance)' : 'Vehicle Commercial Insurance' }
  ];

  const vehicle = formData.vehicleDetails || {};
  const hasGps = formData.address?.location?.coordinates && formData.address.location.coordinates.length === 2;

  return (
    <div className="w-full grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
      {/* LEFT COLUMN: Driver Identity + Vehicle Specs */}
      <div className="lg:col-span-6 lg:pr-8 lg:border-r lg:border-slate-200/80 space-y-6">
        {/* Driver License & Identity */}
        <div className="space-y-4">
          <div className="flex items-center gap-2.5 pb-2 border-b border-slate-200/80">
            <div className="w-8 h-8 rounded-lg bg-emerald-100/80 text-emerald-800 flex items-center justify-center shrink-0">
              <CreditCard className="w-4 h-4" />
            </div>
            <div>
              <h3 className="text-sm font-extrabold text-slate-900 leading-tight">
                {lang === 'hi' ? '1. ड्राइवर एवं पहचान विवरण' : '1. Driver Identification Details'}
              </h3>
              <p className="text-[11px] text-slate-500">
                {lang === 'hi' ? 'वैध ड्राइविंग लाइसेंस व 12-अंकीय आधार नंबर' : 'Valid DL number & 12-digit Aadhaar credentials'}
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            {/* Driver / Transporter Full Name */}
            <div className="sm:col-span-2">
              <label className="block text-[11px] font-bold text-slate-700 uppercase tracking-wider mb-1">
                {lang === 'hi' ? 'ट्रांसपोर्टर / ड्राइवर का पूरा नाम (Full Name)' : 'Transporter / Driver Full Name'} *
              </label>
              <input
                type="text"
                required
                value={formData.fullName || ''}
                onChange={(e) => handleFieldChange('fullName', e.target.value)}
                placeholder={lang === 'hi' ? 'उदा. सुखविंदर सिंह' : 'e.g. Sukhwinder Singh'}
                className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-sm font-medium text-slate-900 focus:bg-white focus:border-[#2e7d32] focus:ring-2 focus:ring-emerald-500/20 focus:outline-none transition-all placeholder-slate-400"
              />
              {errors.fullName && (
                <p className="text-[11px] text-red-600 mt-1 flex items-center gap-1">
                  <AlertCircle className="w-3 h-3" /> {errors.fullName}
                </p>
              )}
            </div>

            {/* Driving License Number */}
            <div>
              <label className="block text-[11px] font-bold text-slate-700 uppercase tracking-wider mb-1">
                {lang === 'hi' ? 'ड्राइविंग लाइसेंस नंबर (DL)' : 'Driving License (DL) Number'} *
              </label>
              <input
                type="text"
                required
                value={formData.drivingLicenseNumber || ''}
                onChange={(e) => handleFieldChange('drivingLicenseNumber', e.target.value.toUpperCase().replace(/[^0-9A-Z\-\s]/g, ''))}
                placeholder="DL-1420110012345"
                className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-sm font-bold text-slate-900 tracking-wider focus:bg-white focus:border-[#2e7d32] focus:ring-2 focus:ring-emerald-500/20 focus:outline-none transition-all font-mono uppercase"
              />
              {errors.drivingLicenseNumber && (
                <p className="text-[11px] text-red-600 mt-1 flex items-center gap-1">
                  <AlertCircle className="w-3 h-3" /> {errors.drivingLicenseNumber}
                </p>
              )}
            </div>

            {/* Aadhaar Number */}
            <div>
              <label className="block text-[11px] font-bold text-slate-700 uppercase tracking-wider mb-1">
                {lang === 'hi' ? 'आधार नंबर (12-Digit Aadhaar)' : 'Driver Aadhaar (12 Digits)'} *
              </label>
              <div className="relative">
                <input
                  type="text"
                  required
                  maxLength={14}
                  value={formData.aadhaarNumber || ''}
                  onChange={(e) => {
                    const raw = e.target.value.replace(/\D/g, '').slice(0, 12);
                    const formatted = raw.replace(/(\d{4})(?=\d)/g, '$1 ');
                    handleFieldChange('aadhaarNumber', formatted);
                  }}
                  placeholder="1234 5678 9012"
                  className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-sm font-bold text-slate-900 tracking-wider focus:bg-white focus:border-[#2e7d32] focus:ring-2 focus:ring-emerald-500/20 focus:outline-none transition-all font-mono"
                />
                <div className="absolute right-3 top-1/2 -translate-y-1/2 text-xs font-semibold text-slate-400">
                  {(formData.aadhaarNumber || '').replace(/\s/g, '').length}/12
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* Vehicle Details */}
        <div className="space-y-4 pt-4 border-t border-slate-200/80">
          <div className="flex items-center gap-2.5 pb-2 border-b border-slate-200/80">
            <div className="w-8 h-8 rounded-lg bg-emerald-100/80 text-emerald-800 flex items-center justify-center shrink-0">
              <Truck className="w-4 h-4" />
            </div>
            <div>
              <h3 className="text-sm font-extrabold text-slate-900 leading-tight">
                {lang === 'hi' ? '2. वाहन, क्षमता एवं बेस हब विवरण' : '2. Vehicle Specs & Base Hub'}
              </h3>
              <p className="text-[11px] text-slate-500">
                {lang === 'hi' ? 'वाहन नंबर, प्रकार, पेलोड क्षमता व GPS हब' : 'Vehicle specs, payload capacity & GPS base hub'}
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            {/* Vehicle Type */}
            <div className="sm:col-span-2">
              <label className="block text-[11px] font-bold text-slate-700 uppercase tracking-wider mb-1">
                {lang === 'hi' ? 'वाहन का प्रकार (Vehicle Type)' : 'Vehicle Type'} *
              </label>
              <select
                value={vehicle.vehicleType || 'pickup_van'}
                onChange={(e) => handleVehicleChange('vehicleType', e.target.value)}
                className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-sm font-semibold text-slate-800 focus:bg-white focus:border-[#2e7d32] focus:ring-2 focus:ring-emerald-500/20 focus:outline-none transition-all cursor-pointer"
              >
                {vehicleTypes.map((v) => (
                  <option key={v.value} value={v.value}>
                    {v.label}
                  </option>
                ))}
              </select>
            </div>

            {/* Vehicle Number */}
            <div>
              <label className="block text-[11px] font-bold text-slate-700 uppercase tracking-wider mb-1">
                {lang === 'hi' ? 'वाहन नंबर (RC Number)' : 'Vehicle Registration Plate'} *
              </label>
              <input
                type="text"
                required
                value={vehicle.vehicleNumber || ''}
                onChange={(e) => handleVehicleChange('vehicleNumber', e.target.value.toUpperCase().replace(/[^0-9A-Z\s]/g, ''))}
                placeholder="PB 02 AB 1234"
                className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-sm font-bold text-slate-900 tracking-wider focus:bg-white focus:border-[#2e7d32] focus:ring-2 focus:ring-emerald-500/20 focus:outline-none transition-all font-mono uppercase"
              />
              {errors.vehicleNumber && (
                <p className="text-[11px] text-red-600 mt-1 flex items-center gap-1">
                  <AlertCircle className="w-3 h-3" /> {errors.vehicleNumber}
                </p>
              )}
            </div>

            {/* Payload Capacity */}
            <div>
              <label className="block text-[11px] font-bold text-slate-700 uppercase tracking-wider mb-1">
                {lang === 'hi' ? 'वजन क्षमता (Payload Capacity)' : 'Payload Capacity (Kg)'}
              </label>
              <div className="relative">
                <input
                  type="number"
                  min="0"
                  value={vehicle.payloadCapacityKg || ''}
                  onChange={(e) => handleVehicleChange('payloadCapacityKg', parseFloat(e.target.value) || 0)}
                  placeholder="1500"
                  className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-sm font-bold text-slate-900 focus:bg-white focus:border-[#2e7d32] focus:ring-2 focus:ring-emerald-500/20 focus:outline-none transition-all font-mono"
                />
                <span className="absolute right-3 top-1/2 -translate-y-1/2 text-xs font-bold text-slate-400">
                  Kg
                </span>
              </div>
            </div>

            {/* Current Status */}
            <div className="sm:col-span-2">
              <label className="block text-[11px] font-bold text-slate-700 uppercase tracking-wider mb-1">
                {lang === 'hi' ? 'वर्तमान स्थिति (Current Status)' : 'Current Availability Status'}
              </label>
              <select
                value={formData.currentStatus || 'available'}
                onChange={(e) => handleFieldChange('currentStatus', e.target.value)}
                className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-sm font-semibold text-slate-800 focus:bg-white focus:border-[#2e7d32] focus:ring-2 focus:ring-emerald-500/20 focus:outline-none transition-all cursor-pointer"
              >
                <option value="available">🟢 {lang === 'hi' ? 'उपलब्ध (Available for Trips)' : 'Available for Trips'}</option>
                <option value="on_trip">🟡 {lang === 'hi' ? 'ट्रिप पर (On Trip)' : 'On Trip'}</option>
                <option value="offline">⚪ {lang === 'hi' ? 'ऑफलाइन (Offline)' : 'Offline'}</option>
              </select>
            </div>

            {/* Assigned Hub: Auto-assigned via GPS */}
            <div className="sm:col-span-2">
              <label className="block text-[11px] font-bold text-slate-700 uppercase tracking-wider mb-1">
                {lang === 'hi' ? 'बेस लॉजिस्टिक्स हब (Base Logistics Hub)' : 'Base Logistics Hub'}
              </label>
              <div className="flex items-center justify-between p-3 rounded-xl bg-emerald-50/90 border border-emerald-200/90 text-emerald-950">
                <div className="flex items-center gap-2.5">
                  <div className="w-7 h-7 rounded-lg bg-[#2e7d32] text-white flex items-center justify-center shrink-0">
                    <Navigation className="w-3.5 h-3.5" />
                  </div>
                  <div>
                    <div className="text-xs font-extrabold flex items-center gap-1.5 text-emerald-950">
                      <span>{lang === 'hi' ? 'GPS द्वारा स्वतः निर्धारित बेस हब' : 'Auto-assigned via GPS Location'}</span>
                      <span className="px-1.5 py-0.5 rounded text-[9px] font-extrabold uppercase bg-emerald-200 text-emerald-900 border border-emerald-300">
                        {lang === 'hi' ? 'स्वचालित' : 'Auto GPS'}
                      </span>
                    </div>
                    <p className="text-[10px] text-emerald-800 font-medium mt-0.5 leading-snug">
                      {hasGps
                        ? (lang === 'hi' 
                            ? `आपके बेस GPS (${formData.address.location.coordinates[1].toFixed(2)}°N, ${formData.address.location.coordinates[0].toFixed(2)}°E) से निकटतम हब स्वतः असाइन होगा।`
                            : `Automatically assigned using base GPS (${formData.address.location.coordinates[1].toFixed(2)}°N, ${formData.address.location.coordinates[0].toFixed(2)}°E).`)
                        : (lang === 'hi'
                            ? 'आपके बेस पते व लाइव GPS निर्देशांकों के आधार पर निकटतम लॉजिस्टिक्स हब स्वतः लिंक होगा।'
                            : 'Logistics hub dynamically allocated based on base GPS & Pincode.')}
                    </p>
                  </div>
                </div>
                <div className="hidden sm:flex items-center text-xs font-bold text-emerald-700 shrink-0 ml-2">
                  <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 mr-1" />
                  <span>{lang === 'hi' ? 'सक्रिय' : 'Active'}</span>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* RIGHT COLUMN: Address & Document Upload */}
      <div className="lg:col-span-6 lg:pl-2 space-y-6">
        <AddressFormSection
          address={formData.address || {}}
          onChange={handleAddressChange}
          errors={errors}
          lang={lang}
        />

        <div className="pt-4 border-t border-slate-200/80">
          <FileUploadSection
            docTypeOptions={docOptions}
            verification={formData.verification || { docType: 'driving_license' }}
            onChange={handleVerificationChange}
            errors={errors}
            lang={lang}
          />
        </div>
      </div>
    </div>
  );
}
