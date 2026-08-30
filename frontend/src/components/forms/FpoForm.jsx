import React from 'react';
import { Users, Building2, UserCheck, ShieldCheck, AlertCircle, Navigation, CheckCircle2 } from 'lucide-react';
import AddressFormSection from './AddressFormSection';
import FileUploadSection from './FileUploadSection';

export default function FpoForm({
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

  const handleContactPersonChange = (field, value) => {
    onChange({
      ...formData,
      contactPerson: {
        ...(formData.contactPerson || {}),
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

  const docOptions = [
    { value: 'fpo_registration_certificate', label: lang === 'hi' ? 'FPO निगमन प्रमाण पत्र (Registration Certificate)' : 'FPO Incorporation Certificate' },
    { value: 'fpo_pan_card', label: lang === 'hi' ? 'FPO पैन कार्ड (FPO PAN Card)' : 'FPO PAN Card' },
    { value: 'board_resolution', label: lang === 'hi' ? 'बोर्ड संकल्प पत्र (Board Resolution)' : 'Board Resolution / MoA' }
  ];

  const contact = formData.contactPerson || {};
  const hasGps = formData.address?.location?.coordinates && formData.address.location.coordinates.length === 2;

  return (
    <div className="w-full grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
      {/* LEFT COLUMN: Organization Info + Contact Person */}
      <div className="lg:col-span-6 lg:pr-8 lg:border-r lg:border-slate-200/80 space-y-6">
        {/* FPO Organization Details */}
        <div className="space-y-4">
          <div className="flex items-center gap-2.5 pb-2 border-b border-slate-200/80">
            <div className="w-8 h-8 rounded-lg bg-emerald-100/80 text-emerald-800 flex items-center justify-center shrink-0">
              <Building2 className="w-4 h-4" />
            </div>
            <div>
              <h3 className="text-sm font-extrabold text-slate-900 leading-tight">
                {lang === 'hi' ? '1. FPO संगठन विवरण' : '1. FPO Organization Details'}
              </h3>
              <p className="text-[11px] text-slate-500">
                {lang === 'hi' ? 'पंजीकरण संख्या, किसान सदस्य संख्या, GSTIN व GPS हब' : 'Company registration, farmer membership, GSTIN & GPS hub'}
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            {/* FPO Name */}
            <div className="sm:col-span-2">
              <label className="block text-[11px] font-bold text-slate-700 uppercase tracking-wider mb-1">
                {lang === 'hi' ? 'FPO संगठन का नाम (FPO Name)' : 'FPO Organization Name'} *
              </label>
              <input
                type="text"
                required
                value={formData.fpoName || ''}
                onChange={(e) => handleFieldChange('fpoName', e.target.value)}
                placeholder={lang === 'hi' ? 'उदा. प्रगतिशील किसान उत्पादक कंपनी' : 'e.g. Kisan Farmers Producer Co. Ltd.'}
                className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-sm font-medium text-slate-900 focus:bg-white focus:border-[#2e7d32] focus:ring-2 focus:ring-emerald-500/20 focus:outline-none transition-all placeholder-slate-400"
              />
              {errors.fpoName && (
                <p className="text-[11px] text-red-600 mt-1 flex items-center gap-1">
                  <AlertCircle className="w-3 h-3" /> {errors.fpoName}
                </p>
              )}
            </div>

            {/* Registration Number */}
            <div>
              <label className="block text-[11px] font-bold text-slate-700 uppercase tracking-wider mb-1">
                {lang === 'hi' ? 'पंजीकरण संख्या (Reg Number)' : 'Registration / CIN Number'} *
              </label>
              <input
                type="text"
                required
                value={formData.registrationNumber || ''}
                onChange={(e) => handleFieldChange('registrationNumber', e.target.value.toUpperCase())}
                placeholder="U01409DL2022PTC123456"
                className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-sm font-bold text-slate-900 focus:bg-white focus:border-[#2e7d32] focus:ring-2 focus:ring-emerald-500/20 focus:outline-none transition-all font-mono uppercase"
              />
              {errors.registrationNumber && (
                <p className="text-[11px] text-red-600 mt-1 flex items-center gap-1">
                  <AlertCircle className="w-3 h-3" /> {errors.registrationNumber}
                </p>
              )}
            </div>

            {/* Total Farmers Count */}
            <div>
              <label className="block text-[11px] font-bold text-slate-700 uppercase tracking-wider mb-1">
                {lang === 'hi' ? 'कुल किसान सदस्य (Total Farmers)' : 'Total Farmer Members'}
              </label>
              <input
                type="number"
                min="0"
                value={formData.totalFarmersCount || ''}
                onChange={(e) => handleFieldChange('totalFarmersCount', parseInt(e.target.value, 10) || 0)}
                placeholder="150"
                className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-sm font-medium text-slate-900 focus:bg-white focus:border-[#2e7d32] focus:ring-2 focus:ring-emerald-500/20 focus:outline-none transition-all font-mono"
              />
            </div>

            {/* GSTIN */}
            <div>
              <label className="block text-[11px] font-bold text-slate-700 uppercase tracking-wider mb-1">
                {lang === 'hi' ? 'GSTIN नंबर (15 Chars)' : 'GSTIN Number (Optional)'}
              </label>
              <input
                type="text"
                maxLength={15}
                value={formData.gstin || ''}
                onChange={(e) => handleFieldChange('gstin', e.target.value.toUpperCase().replace(/[^0-9A-Z]/g, ''))}
                placeholder="22AAAAA0000A1Z5"
                className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-sm font-bold text-slate-900 focus:bg-white focus:border-[#2e7d32] focus:ring-2 focus:ring-emerald-500/20 focus:outline-none transition-all font-mono uppercase"
              />
            </div>

            {/* FPO Signatory Aadhaar */}
            <div>
              <label className="block text-[11px] font-bold text-slate-700 uppercase tracking-wider mb-1">
                {lang === 'hi' ? 'FPO अधिकृत आधार (Aadhaar)' : 'Signatory Aadhaar'}
              </label>
              <input
                type="text"
                maxLength={14}
                value={formData.aadhaarNumber || ''}
                onChange={(e) => {
                  const raw = e.target.value.replace(/\D/g, '').slice(0, 12);
                  const formatted = raw.replace(/(\d{4})(?=\d)/g, '$1 ');
                  handleFieldChange('aadhaarNumber', formatted);
                }}
                placeholder="1234 5678 9012"
                className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-sm font-bold text-slate-900 focus:bg-white focus:border-[#2e7d32] focus:ring-2 focus:ring-emerald-500/20 focus:outline-none transition-all font-mono"
              />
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
                            ? `FPO कार्यालय GPS (${formData.address.location.coordinates[1].toFixed(2)}°N, ${formData.address.location.coordinates[0].toFixed(2)}°E) से निकटतम मंडी हब लिंक है।`
                            : `Linked to Mandi Hub via FPO office GPS (${formData.address.location.coordinates[1].toFixed(2)}°N, ${formData.address.location.coordinates[0].toFixed(2)}°E).`)
                        : (lang === 'hi'
                            ? 'FPO पते व GPS निर्देशांकों के आधार पर निकटतम हब स्वतः मैप होगा।'
                            : 'Regional procurement hub dynamically mapped via GPS.')}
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

        {/* Contact Person Details */}
        <div className="space-y-4 pt-4 border-t border-slate-200/80">
          <div className="flex items-center gap-2.5 pb-2 border-b border-slate-200/80">
            <div className="w-8 h-8 rounded-lg bg-emerald-100/80 text-emerald-800 flex items-center justify-center shrink-0">
              <UserCheck className="w-4 h-4" />
            </div>
            <div>
              <h3 className="text-sm font-extrabold text-slate-900 leading-tight">
                {lang === 'hi' ? '2. मुख्य संपर्क व्यक्ति (Contact Person)' : '2. Key Contact Person Details'}
              </h3>
              <p className="text-[11px] text-slate-500">
                {lang === 'hi' ? 'FPO निदेशक, सीईओ अथवा अधिकृत प्रतिनिधि' : 'Director, CEO or authorized representative'}
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <div>
              <label className="block text-[11px] font-bold text-slate-700 uppercase tracking-wider mb-1">
                {lang === 'hi' ? 'नाम (Name)' : 'Full Name'} *
              </label>
              <input
                type="text"
                required
                value={contact.name || ''}
                onChange={(e) => handleContactPersonChange('name', e.target.value)}
                placeholder="राजेश शर्मा"
                className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-sm font-medium text-slate-900 focus:bg-white focus:border-[#2e7d32] focus:ring-2 focus:ring-emerald-500/20 focus:outline-none transition-all placeholder-slate-400"
              />
            </div>

            <div>
              <label className="block text-[11px] font-bold text-slate-700 uppercase tracking-wider mb-1">
                {lang === 'hi' ? 'पद (Designation)' : 'Designation'}
              </label>
              <input
                type="text"
                value={contact.designation || ''}
                onChange={(e) => handleContactPersonChange('designation', e.target.value)}
                placeholder="Managing Director / CEO"
                className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-sm font-medium text-slate-900 focus:bg-white focus:border-[#2e7d32] focus:ring-2 focus:ring-emerald-500/20 focus:outline-none transition-all placeholder-slate-400"
              />
            </div>

            <div>
              <label className="block text-[11px] font-bold text-slate-700 uppercase tracking-wider mb-1">
                {lang === 'hi' ? 'मोबाइल नंबर (Phone)' : 'Phone Number'}
              </label>
              <input
                type="tel"
                maxLength={10}
                value={contact.phone || ''}
                onChange={(e) => handleContactPersonChange('phone', e.target.value.replace(/\D/g, '').slice(0, 10))}
                placeholder="9876543210"
                className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-sm font-medium text-slate-900 focus:bg-white focus:border-[#2e7d32] focus:ring-2 focus:ring-emerald-500/20 focus:outline-none transition-all font-mono"
              />
              {errors.contactPhone && (
                <p className="text-[11px] text-red-600 mt-1 flex items-center gap-1 font-sans font-semibold">
                  <AlertCircle className="w-3 h-3" /> {errors.contactPhone}
                </p>
              )}
            </div>

            <div>
              <label className="block text-[11px] font-bold text-slate-700 uppercase tracking-wider mb-1">
                {lang === 'hi' ? 'आधार नंबर (12 Digits)' : 'Aadhaar (12 Digits)'} *
              </label>
              <input
                type="text"
                required
                maxLength={14}
                value={contact.aadhaarNumber || ''}
                onChange={(e) => {
                  const raw = e.target.value.replace(/\D/g, '').slice(0, 12);
                  const formatted = raw.replace(/(\d{4})(?=\d)/g, '$1 ');
                  handleContactPersonChange('aadhaarNumber', formatted);
                }}
                placeholder="1234 5678 9012"
                className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-sm font-bold text-slate-900 focus:bg-white focus:border-[#2e7d32] focus:ring-2 focus:ring-emerald-500/20 focus:outline-none transition-all font-mono"
              />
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
            verification={formData.verification || { docType: 'fpo_registration_certificate' }}
            onChange={handleVerificationChange}
            errors={errors}
            lang={lang}
          />
        </div>
      </div>
    </div>
  );
}
