import React from 'react';
import { Store, Building, TrendingUp, AlertCircle, Building2, User, FileText, CheckCircle2 } from 'lucide-react';
import AddressFormSection from './AddressFormSection';
import FileUploadSection from './FileUploadSection';

export default function BuyerForm({
  formData = {},
  onChange,
  errors = {},
  lang = 'hi'
}) {
  const dealerType = formData.dealerType || 'individual'; // 'individual' | 'industrial'

  const handleFieldChange = (field, value) => {
    onChange({
      ...formData,
      [field]: value
    });
  };

  const handleDealerTypeSwitch = (type) => {
    onChange({
      ...formData,
      dealerType: type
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

  const businessTypes = [
    { value: 'food_processing', label: lang === 'hi' ? 'खाद्य प्रसंस्करण उद्योग (Food Processing)' : 'Food Processing Unit' },
    { value: 'textile_mill', label: lang === 'hi' ? 'टेक्सटाइल / कॉटन मिल (Textile Mill)' : 'Textile / Ginning Mill' },
    { value: 'exporter', label: lang === 'hi' ? 'कृषि निर्यातक (Agri Exporter)' : 'Commodity Exporter' },
    { value: 'wholesaler', label: lang === 'hi' ? 'थोक व्यापारी / आढ़तिया (Wholesaler / Trader)' : 'Wholesaler / Bulk Trader' },
    { value: 'feed_manufacturer', label: lang === 'hi' ? 'पशु आहार निर्माता (Feed Manufacturer)' : 'Cattle & Poultry Feed Manufacturer' },
    { value: 'other', label: lang === 'hi' ? 'अन्य औद्योगिक खरीदार (Other)' : 'Other Agri Buyer' }
  ];

  const industrialDocOptions = [
    { value: 'gst_certificate', label: lang === 'hi' ? 'GST पंजीकरण प्रमाण पत्र (GST Certificate)' : 'GST Registration Certificate' },
    { value: 'trade_license', label: lang === 'hi' ? 'ट्रेड लाइसेंस / APMC मंडी लाइसेंस' : 'Trade License / Mandi License' },
    { value: 'fssai_license', label: lang === 'hi' ? 'FSSAI खाद्य लाइसेंस (FSSAI License)' : 'FSSAI Food License' },
    { value: 'pan_card', label: lang === 'hi' ? 'कंपनी / फर्म पैन कार्ड (Company PAN)' : 'Company / Firm PAN Card' }
  ];

  return (
    <div className="w-full grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
      {/* LEFT COLUMN: Category Selector + Specific Profile */}
      <div className="lg:col-span-6 lg:pr-8 lg:border-r lg:border-slate-200/80 space-y-6">
        
        {/* Category Switcher: Clean inline selector */}
        <div className="space-y-2 pb-5 border-b border-slate-200/80">
          <label className="block text-[11px] font-bold text-slate-700 uppercase tracking-wider">
            {lang === 'hi' ? 'खरीदार / डीलर का प्रकार चुनें (Buyer Type)' : 'Select Buyer Type'} *
          </label>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            {/* Individual Buyer Option */}
            <button
              type="button"
              onClick={() => handleDealerTypeSwitch('individual')}
              className={`flex items-center gap-3 p-3 rounded-xl border-2 transition-all text-left cursor-pointer ${
                dealerType === 'individual'
                  ? 'bg-emerald-50/90 border-[#2e7d32] text-emerald-950 ring-2 ring-emerald-600/15 shadow-2xs'
                  : 'bg-slate-50 border-slate-200 text-slate-600 hover:border-emerald-300 hover:bg-slate-100/60'
              }`}
            >
              <div className={`w-8 h-8 rounded-lg flex items-center justify-center shrink-0 ${
                dealerType === 'individual' ? 'bg-[#2e7d32] text-white' : 'bg-slate-200 text-slate-600'
              }`}>
                <User className="w-4 h-4" />
              </div>
              <div className="min-w-0">
                <p className="text-xs font-extrabold leading-tight truncate">
                  {lang === 'hi' ? 'व्यक्तिगत खरीदार' : 'Individual Buyer'}
                </p>
                <p className="text-[10px] text-slate-500 truncate mt-0.5">
                  {lang === 'hi' ? 'सीधी खरीद व उपभोक्ता' : 'Direct consumer profile'}
                </p>
              </div>
            </button>

            {/* Industrial Buyer Option */}
            <button
              type="button"
              onClick={() => handleDealerTypeSwitch('industrial')}
              className={`flex items-center gap-3 p-3 rounded-xl border-2 transition-all text-left cursor-pointer ${
                dealerType === 'industrial'
                  ? 'bg-emerald-50/90 border-[#2e7d32] text-emerald-950 ring-2 ring-emerald-600/15 shadow-2xs'
                  : 'bg-slate-50 border-slate-200 text-slate-600 hover:border-emerald-300 hover:bg-slate-100/60'
              }`}
            >
              <div className={`w-8 h-8 rounded-lg flex items-center justify-center shrink-0 ${
                dealerType === 'industrial' ? 'bg-[#2e7d32] text-white' : 'bg-slate-200 text-slate-600'
              }`}>
                <Building className="w-4 h-4" />
              </div>
              <div className="min-w-0">
                <p className="text-xs font-extrabold leading-tight truncate">
                  {lang === 'hi' ? 'औद्योगिक खरीदार / मिल' : 'Industrial Buyer / Mill'}
                </p>
                <p className="text-[10px] text-slate-500 truncate mt-0.5">
                  {lang === 'hi' ? 'GSTIN, प्रोसेसिंग मिल, बल्क खरीद' : 'GSTIN, food processing, bulk trade'}
                </p>
              </div>
            </button>
          </div>
        </div>

        {/* INDIVIDUAL BUYER FORM */}
        {dealerType === 'individual' && (
          <div className="space-y-4">
            <div className="flex items-center gap-2.5 pb-2 border-b border-slate-200/80">
              <div className="w-8 h-8 rounded-lg bg-emerald-100/80 text-emerald-800 flex items-center justify-center shrink-0">
                <User className="w-4 h-4" />
              </div>
              <div>
                <h3 className="text-sm font-extrabold text-slate-900 leading-tight">
                  {lang === 'hi' ? 'व्यक्तिगत खरीदार प्रोफाइल' : 'Individual Buyer Profile'}
                </h3>
                <p className="text-[11px] text-slate-500">
                  {lang === 'hi' ? 'खरीदार का नाम एवं पहचान विवरण' : 'Individual buyer credentials & identification'}
                </p>
              </div>
            </div>

            {/* Full Name */}
            <div>
              <label className="block text-[11px] font-bold text-slate-700 uppercase tracking-wider mb-1">
                {lang === 'hi' ? 'खरीदार का पूरा नाम (Full Name)' : 'Buyer Full Name'} *
              </label>
              <input
                type="text"
                required
                value={formData.fullName || ''}
                onChange={(e) => handleFieldChange('fullName', e.target.value)}
                placeholder={lang === 'hi' ? 'उदा. अमित कुमार' : 'e.g. Amit Kumar'}
                className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-sm font-medium text-slate-900 focus:bg-white focus:border-[#2e7d32] focus:ring-2 focus:ring-emerald-500/20 focus:outline-none transition-all placeholder-slate-400"
              />
              {errors.fullName && (
                <p className="text-[11px] text-red-600 mt-1 flex items-center gap-1">
                  <AlertCircle className="w-3 h-3" /> {errors.fullName}
                </p>
              )}
            </div>
          </div>
        )}

        {/* INDUSTRIAL BUYER FORM */}
        {dealerType === 'industrial' && (
          <div className="space-y-6">
            <div className="space-y-4">
              <div className="flex items-center gap-2.5 pb-2 border-b border-slate-200/80">
                <div className="w-8 h-8 rounded-lg bg-emerald-100/80 text-emerald-800 flex items-center justify-center shrink-0">
                  <Building2 className="w-4 h-4" />
                </div>
                <div>
                  <h3 className="text-sm font-extrabold text-slate-900 leading-tight">
                    {lang === 'hi' ? 'औद्योगिक खरीदार व कंपनी विवरण' : 'Industrial Enterprise Profile'}
                  </h3>
                  <p className="text-[11px] text-slate-500">
                    {lang === 'hi' ? 'कंपनी नाम, GSTIN, उद्योग प्रकार एवं आवश्यकताएं' : 'Company name, GSTIN, industry category & raw material demand'}
                  </p>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                {/* Company / Business Name */}
                <div className="sm:col-span-2">
                  <label className="block text-[11px] font-bold text-slate-700 uppercase tracking-wider mb-1">
                    {lang === 'hi' ? 'कंपनी / मिल का नाम (Company Name)' : 'Company / Mill / Enterprise Name'} *
                  </label>
                  <input
                    type="text"
                    required
                    value={formData.companyName || ''}
                    onChange={(e) => handleFieldChange('companyName', e.target.value)}
                    placeholder={lang === 'hi' ? 'उदा. तिरुपति एग्रो फूड्स प्रा. लि.' : 'e.g. Royal Agri Agro Industries Ltd.'}
                    className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-sm font-medium text-slate-900 focus:bg-white focus:border-[#2e7d32] focus:ring-2 focus:ring-emerald-500/20 focus:outline-none transition-all placeholder-slate-400"
                  />
                  {errors.companyName && (
                    <p className="text-[11px] text-red-600 mt-1 flex items-center gap-1">
                      <AlertCircle className="w-3 h-3" /> {errors.companyName}
                    </p>
                  )}
                </div>

                {/* Business Type Dropdown */}
                <div className="sm:col-span-2">
                  <label className="block text-[11px] font-bold text-slate-700 uppercase tracking-wider mb-1">
                    {lang === 'hi' ? 'उद्योग का प्रकार (Industry Type)' : 'Industry / Processing Type'} *
                  </label>
                  <select
                    value={formData.businessType || 'food_processing'}
                    onChange={(e) => handleFieldChange('businessType', e.target.value)}
                    className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-sm font-semibold text-slate-800 focus:bg-white focus:border-[#2e7d32] focus:ring-2 focus:ring-emerald-500/20 focus:outline-none transition-all cursor-pointer"
                  >
                    {businessTypes.map((b) => (
                      <option key={b.value} value={b.value}>
                        {b.label}
                      </option>
                    ))}
                  </select>
                </div>

                {/* GSTIN Number (Required 15 chars) */}
                <div>
                  <label className="block text-[11px] font-bold text-slate-700 uppercase tracking-wider mb-1">
                    {lang === 'hi' ? 'GSTIN नंबर (15 Chars)' : 'GSTIN Number (15 Digits)'} *
                  </label>
                  <input
                    type="text"
                    required
                    maxLength={15}
                    value={formData.gstin || ''}
                    onChange={(e) => handleFieldChange('gstin', e.target.value.toUpperCase().replace(/[^0-9A-Z]/g, ''))}
                    placeholder="22AAAAA0000A1Z5"
                    className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-sm font-bold text-slate-900 focus:bg-white focus:border-[#2e7d32] focus:ring-2 focus:ring-emerald-500/20 focus:outline-none transition-all font-mono uppercase"
                  />
                  {errors.gstin && (
                    <p className="text-[11px] text-red-600 mt-1 flex items-center gap-1">
                      <AlertCircle className="w-3 h-3" /> {errors.gstin}
                    </p>
                  )}
                </div>

                {/* Registration Number */}
                <div>
                  <label className="block text-[11px] font-bold text-slate-700 uppercase tracking-wider mb-1">
                    {lang === 'hi' ? 'CIN / MSME पंजीकरण नंबर' : 'Company CIN / MSME Reg'}
                  </label>
                  <input
                    type="text"
                    value={formData.registrationNumber || ''}
                    onChange={(e) => handleFieldChange('registrationNumber', e.target.value.toUpperCase())}
                    placeholder="UDYAM-DL-01-0012345"
                    className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-sm font-bold text-slate-900 focus:bg-white focus:border-[#2e7d32] focus:ring-2 focus:ring-emerald-500/20 focus:outline-none transition-all font-mono uppercase"
                  />
                </div>

                {/* Monthly Requirement in Quintals */}
                <div className="sm:col-span-2">
                  <label className="block text-[11px] font-bold text-slate-700 uppercase tracking-wider mb-1">
                    {lang === 'hi' ? 'मासिक कच्चा माल मांग (Monthly Requirement)' : 'Monthly Raw Material Requirement'}
                  </label>
                  <div className="relative">
                    <input
                      type="number"
                      min="0"
                      value={formData.monthlyRequirementQuintals || ''}
                      onChange={(e) => handleFieldChange('monthlyRequirementQuintals', parseFloat(e.target.value) || 0)}
                      placeholder="500"
                      className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-sm font-medium text-slate-900 focus:bg-white focus:border-[#2e7d32] focus:ring-2 focus:ring-emerald-500/20 focus:outline-none transition-all font-mono"
                    />
                    <span className="absolute right-3 top-1/2 -translate-y-1/2 text-xs font-bold text-slate-400">
                      {lang === 'hi' ? 'क्विंटल' : 'Qtl'}
                    </span>
                  </div>
                </div>
              </div>
            </div>

            {/* Document Upload for Industrial Buyer */}
            <div className="pt-4 border-t border-slate-200/80">
              <FileUploadSection
                docTypeOptions={industrialDocOptions}
                verification={formData.verification || { docType: 'gst_certificate' }}
                onChange={handleVerificationChange}
                errors={errors}
                lang={lang}
              />
            </div>
          </div>
        )}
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
