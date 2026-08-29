import React from 'react';
import { Sprout, CreditCard, Layers, AlertCircle, Building2, User, Navigation, CheckCircle2, MapPin } from 'lucide-react';
import AddressFormSection from './AddressFormSection';
import FileUploadSection from './FileUploadSection';

export default function FarmerForm({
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

  const docOptions = [
    { value: 'aadhaar_card', label: lang === 'hi' ? 'आधार कार्ड (Aadhaar Card)' : 'Aadhaar Card' },
    { value: 'kisan_credit_card', label: lang === 'hi' ? 'किसान क्रेडिट कार्ड (Kisan Credit Card)' : 'Kisan Credit Card (KCC)' },
    { value: 'land_record_7_12', label: lang === 'hi' ? 'भूमि अभिलेख / 7/12 खतौनी (7/12 Land Record)' : 'Land Record (7/12 / Khasra)' },
    { value: 'soil_health_card', label: lang === 'hi' ? 'मृदा स्वास्थ्य कार्ड (Soil Health Card)' : 'Soil Health Card' }
  ];

  const hasGps = formData.address?.location?.coordinates && formData.address.location.coordinates.length === 2;

  return (
    <div className="w-full grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
      {/* LEFT COLUMN: Farmer Info, Landholding & Verification */}
      <div className="lg:col-span-6 lg:pr-8 lg:border-r lg:border-slate-200/80 space-y-6">
        {/* Farm & Identity Details */}
        <div className="space-y-4">
          <div className="flex items-center gap-2.5 pb-2 border-b border-slate-200/80">
            <div className="w-8 h-8 rounded-lg bg-emerald-100/80 text-emerald-800 flex items-center justify-center shrink-0">
              <Sprout className="w-4 h-4" />
            </div>
            <div>
              <h3 className="text-sm font-extrabold text-slate-900 leading-tight">
                {lang === 'hi' ? 'किसान एवं कृषि भूमि विवरण' : 'Farmer & Landholding Details'}
              </h3>
              <p className="text-[11px] text-slate-500">
                {lang === 'hi' ? 'नाम, खेत का आकार, आधार संख्या एवं GPS आधारित हब' : 'Farmer name, landholding size, Aadhaar & GPS-linked hub'}
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            {/* Farmer Full Name */}
            <div className="sm:col-span-2">
              <label className="block text-[11px] font-bold text-slate-700 uppercase tracking-wider mb-1">
                {lang === 'hi' ? 'किसान का पूरा नाम (Farmer Name)' : 'Farmer Full Name'} *
              </label>
              <input
                type="text"
                required
                value={formData.fullName || ''}
                onChange={(e) => handleFieldChange('fullName', e.target.value)}
                placeholder={lang === 'hi' ? 'उदा. गुरप्रीत सिंह / रामेश्वर पाटिल' : 'e.g. Gurpreet Singh'}
                className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-sm font-medium text-slate-900 focus:bg-white focus:border-[#2e7d32] focus:ring-2 focus:ring-emerald-500/20 focus:outline-none transition-all placeholder-slate-400"
              />
              {errors.fullName && (
                <p className="text-[11px] text-red-600 mt-1 flex items-center gap-1">
                  <AlertCircle className="w-3 h-3" /> {errors.fullName}
                </p>
              )}
            </div>

            {/* Farm Size & Unit */}
            <div>
              <label className="block text-[11px] font-bold text-slate-700 uppercase tracking-wider mb-1">
                {lang === 'hi' ? 'खेत का आकार (Farm Size)' : 'Farm Size'} *
              </label>
              <div className="flex items-center gap-2">
                <input
                  type="number"
                  step="0.1"
                  min="0.1"
                  required
                  value={formData.farmSize || ''}
                  onChange={(e) => handleFieldChange('farmSize', parseFloat(e.target.value) || '')}
                  placeholder="5.0"
                  className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-sm font-bold text-slate-900 focus:bg-white focus:border-[#2e7d32] focus:ring-2 focus:ring-emerald-500/20 focus:outline-none transition-all"
                />
                <select
                  value={formData.farmSizeUnit || 'acre'}
                  onChange={(e) => handleFieldChange('farmSizeUnit', e.target.value)}
                  className="px-3 py-2.5 bg-slate-100 border border-slate-200 rounded-xl text-sm font-bold text-slate-800 focus:bg-white focus:border-[#2e7d32] focus:outline-none cursor-pointer shrink-0"
                >
                  <option value="acre">{lang === 'hi' ? 'एकड़' : 'Acre'}</option>
                  <option value="hectare">{lang === 'hi' ? 'हेक्टेयर' : 'Hectare'}</option>
                </select>
              </div>
              {errors.farmSize && (
                <p className="text-[11px] text-red-600 mt-1 flex items-center gap-1">
                  <AlertCircle className="w-3 h-3" /> {errors.farmSize}
                </p>
              )}
            </div>

            {/* Aadhaar Number (12 digits) */}
            <div>
              <label className="block text-[11px] font-bold text-slate-700 uppercase tracking-wider mb-1">
                {lang === 'hi' ? 'आधार नंबर (12-Digit Aadhaar)' : 'Aadhaar Number (12 Digits)'} *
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
              {errors.aadhaarNumber && (
                <p className="text-[11px] text-red-600 mt-1 flex items-center gap-1">
                  <AlertCircle className="w-3 h-3" /> {errors.aadhaarNumber}
                </p>
              )}
            </div>

            {/* Assigned Hub: Auto-assigned via GPS */}
            <div className="sm:col-span-2">
              <label className="block text-[11px] font-bold text-slate-700 uppercase tracking-wider mb-1">
                {lang === 'hi' ? 'निकटतम मंडी / कृषि हब (Assigned Hub)' : 'Assigned Mandi / Hub'}
              </label>
              <div className="flex items-center justify-between p-3 rounded-xl bg-emerald-50/90 border border-emerald-200/90 text-emerald-950">
                <div className="flex items-center gap-2.5">
                  <div className="w-7 h-7 rounded-lg bg-[#2e7d32] text-white flex items-center justify-center shrink-0">
                    <Navigation className="w-3.5 h-3.5" />
                  </div>
                  <div>
                    <div className="text-xs font-extrabold flex items-center gap-1.5 text-emerald-950">
                      <span>{lang === 'hi' ? 'GPS द्वारा स्वतः निर्धारित हब' : 'Auto-assigned via GPS Location'}</span>
                      <span className="px-1.5 py-0.5 rounded text-[9px] font-extrabold uppercase bg-emerald-200 text-emerald-900 border border-emerald-300">
                        {lang === 'hi' ? 'स्वचालित' : 'Auto GPS'}
                      </span>
                    </div>
                    <p className="text-[10px] text-emerald-800 font-medium mt-0.5 leading-snug">
                      {hasGps
                        ? (lang === 'hi' 
                            ? `आपके खेत के GPS (${formData.address.location.coordinates[1].toFixed(2)}°N, ${formData.address.location.coordinates[0].toFixed(2)}°E) से निकटतम हब स्वतः मैप है।`
                            : `Nearest Mandi Hub mapped to farm GPS (${formData.address.location.coordinates[1].toFixed(2)}°N, ${formData.address.location.coordinates[0].toFixed(2)}°E).`)
                        : (lang === 'hi'
                            ? 'आपके पते व GPS निर्देशांकों के आधार पर निकटतम हब स्वतः चुना जाएगा।'
                            : 'Nearest hub will be allocated based on farm GPS & Pincode.')}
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

        {/* Document Verification Section */}
        <div className="pt-4 border-t border-slate-200/80">
          <FileUploadSection
            docTypeOptions={docOptions}
            verification={formData.verification || { docType: 'aadhaar_card' }}
            onChange={handleVerificationChange}
            errors={errors}
            lang={lang}
          />
        </div>
      </div>

      {/* RIGHT COLUMN: Standardized Address Section */}
      <div className="lg:col-span-6 lg:pl-2">
        <AddressFormSection
          address={formData.address || {}}
          onChange={handleAddressChange}
          errors={errors}
          lang={lang}
        />
      </div>
    </div>
  );
}
