import React, { useState } from 'react';
import {
  Warehouse,
  Phone,
  Hash,
  Boxes,
  Snowflake,
  Scale,
  Microscope,
  Package,
  CheckCircle2,
  Plus,
  X,
  Activity,
  AlertCircle,
  Building
} from 'lucide-react';
import AddressFormSection from './AddressFormSection';

export default function HubManagerForm({
  formData = {},
  onChange,
  errors = {},
  lang = 'hi'
}) {
  const [pincodeInput, setPincodeInput] = useState('');

  const handleFieldChange = (field, value) => {
    onChange({
      ...formData,
      [field]: value
    });
  };

  const handleStorageChange = (field, value) => {
    onChange({
      ...formData,
      storageCapacity: {
        ...(formData.storageCapacity || {}),
        [field]: Number(value) >= 0 ? Number(value) : 0
      }
    });
  };

  const handleAddressChange = (newAddress) => {
    onChange({
      ...formData,
      address: newAddress
    });
  };

  // Toggle Facility Enum Array
  const toggleFacility = (facilityKey) => {
    const currentFacilities = formData.facilitiesAvailable || [];
    let updated;
    if (currentFacilities.includes(facilityKey)) {
      updated = currentFacilities.filter((f) => f !== facilityKey);
    } else {
      updated = [...currentFacilities, facilityKey];
    }
    onChange({
      ...formData,
      facilitiesAvailable: updated
    });
  };

  // Served Pincodes Tag Management
  const handleAddPincode = (e) => {
    e?.preventDefault();
    const cleanPin = pincodeInput.trim().replace(/\D/g, '').slice(0, 6);
    if (cleanPin.length === 6) {
      const currentPins = formData.servedPincodes || [];
      if (!currentPins.includes(cleanPin)) {
        onChange({
          ...formData,
          servedPincodes: [...currentPins, cleanPin]
        });
      }
      setPincodeInput('');
    }
  };

  const handleRemovePincode = (pinToRemove) => {
    const currentPins = formData.servedPincodes || [];
    onChange({
      ...formData,
      servedPincodes: currentPins.filter((p) => p !== pinToRemove)
    });
  };

  const facilitiesList = [
    { id: 'cold_storage', icon: Snowflake, label: lang === 'hi' ? 'कोल्ड स्टोरेज' : 'Cold Storage' },
    { id: 'quality_grading', icon: Microscope, label: lang === 'hi' ? 'गुणवत्ता ग्रेडिंग' : 'Quality Grading' },
    { id: 'weighbridge', icon: Scale, label: lang === 'hi' ? 'धर्मकांटा / वेईब्रिज' : 'Weighbridge' },
    { id: 'packaging', icon: Package, label: lang === 'hi' ? 'पैकेजिंग यूनिट' : 'Packaging Unit' },
    { id: 'moisture_testing', icon: Microscope, label: lang === 'hi' ? 'नमी परीक्षण' : 'Moisture Testing' },
    { id: 'dry_warehouse', icon: Warehouse, label: lang === 'hi' ? 'शुष्क गोदाम' : 'Dry Warehouse' }
  ];

  const storage = formData.storageCapacity || {};
  const selectedFacilities = formData.facilitiesAvailable || [];
  const servedPincodes = formData.servedPincodes || [];

  return (
    <div className="w-full grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
      {/* LEFT COLUMN: Hub Details, Storage Capacities & Facilities */}
      <div className="lg:col-span-6 lg:pr-8 lg:border-r lg:border-slate-200/80 space-y-6">

        {/* 1. Hub Credentials & Basic Info */}
        <div className="space-y-4">
          <div className="flex items-center gap-2.5 pb-2 border-b border-slate-200/80">
            <div className="w-8 h-8 rounded-lg bg-emerald-100/80 text-emerald-800 flex items-center justify-center shrink-0">
              <Warehouse className="w-4 h-4" />
            </div>
            <div>
              <h3 className="text-sm font-extrabold text-slate-900 leading-tight">
                {lang === 'hi' ? '1. कृषि हब प्रोफाइल एवं पहचान' : '1. Hub Profile & Identification'}
              </h3>
              <p className="text-[11px] text-slate-500">
                {lang === 'hi' ? 'हब का नाम, अद्वितीय कोड, हेल्पलाइन नंबर एवं स्थिति' : 'Hub name, unique hub code, contact & active status'}
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            {/* Manager Full Name */}
            <div className="sm:col-span-2">
              <label className="block text-[11px] font-bold text-slate-700 uppercase tracking-wider mb-1">
                {lang === 'hi' ? 'हब प्रबंधक का पूरा नाम (Manager Full Name)' : 'Hub Manager Full Name'} *
              </label>
              <input
                type="text"
                required
                value={formData.fullName || ''}
                onChange={(e) => handleFieldChange('fullName', e.target.value)}
                placeholder={lang === 'hi' ? 'उदा. राजेश शर्मा' : 'e.g. Rajesh Sharma'}
                className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-sm font-medium text-slate-900 focus:bg-white focus:border-[#2e7d32] focus:ring-2 focus:ring-emerald-500/20 focus:outline-none transition-all placeholder-slate-400"
              />
              {errors.fullName && (
                <p className="text-[11px] text-red-600 mt-1 flex items-center gap-1">
                  <AlertCircle className="w-3 h-3" /> {errors.fullName}
                </p>
              )}
            </div>

            {/* Hub Name */}
            <div className="sm:col-span-2">
              <label className="block text-[11px] font-bold text-slate-700 uppercase tracking-wider mb-1">
                {lang === 'hi' ? 'हब / मंडी का नाम (Hub Name)' : 'Hub Center Name'} *
              </label>
              <input
                type="text"
                required
                value={formData.hubName || ''}
                onChange={(e) => handleFieldChange('hubName', e.target.value)}
                placeholder={lang === 'hi' ? 'उदा. करनाल मुख्य अनाज मंडी हब' : 'e.g. Karnal Agro Logistics Hub'}
                className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-sm font-medium text-slate-900 focus:bg-white focus:border-[#2e7d32] focus:ring-2 focus:ring-emerald-500/20 focus:outline-none transition-all placeholder-slate-400"
              />
              {errors.hubName && (
                <p className="text-[11px] text-red-600 mt-1 flex items-center gap-1">
                  <AlertCircle className="w-3 h-3" /> {errors.hubName}
                </p>
              )}
            </div>

            {/* Hub Code */}
            <div>
              <label className="block text-[11px] font-bold text-slate-700 uppercase tracking-wider mb-1">
                {lang === 'hi' ? 'हब कोड (Hub Code)' : 'Unique Hub Code'} *
              </label>
              <input
                type="text"
                required
                value={formData.hubCode || ''}
                onChange={(e) => handleFieldChange('hubCode', e.target.value.toUpperCase().replace(/[^0-9A-Z\-_]/g, ''))}
                placeholder="HUB-KRN-001"
                className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-sm font-bold text-slate-900 focus:bg-white focus:border-[#2e7d32] focus:ring-2 focus:ring-emerald-500/20 focus:outline-none transition-all font-mono uppercase"
              />
              {errors.hubCode && (
                <p className="text-[11px] text-red-600 mt-1 flex items-center gap-1">
                  <AlertCircle className="w-3 h-3" /> {errors.hubCode}
                </p>
              )}
            </div>

            {/* Contact Phone */}
            <div>
              <label className="block text-[11px] font-bold text-slate-700 uppercase tracking-wider mb-1">
                {lang === 'hi' ? 'संपर्क फोन (Contact Phone)' : 'Contact Phone'} *
              </label>
              <input
                type="tel"
                maxLength={10}
                value={formData.contactPhone || ''}
                onChange={(e) => handleFieldChange('contactPhone', e.target.value.replace(/\D/g, '').slice(0, 10))}
                placeholder="9876543210"
                className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-sm font-medium text-slate-900 focus:bg-white focus:border-[#2e7d32] focus:ring-2 focus:ring-emerald-500/20 focus:outline-none transition-all font-mono"
              />
              {errors.contactPhone && (
                <p className="text-[11px] text-red-600 mt-1 flex items-center gap-1 font-sans font-semibold">
                  <AlertCircle className="w-3 h-3" /> {errors.contactPhone}
                </p>
              )}
            </div>

            {/* Status */}
            <div>
              <label className="block text-[11px] font-bold text-slate-700 uppercase tracking-wider mb-1">
                {lang === 'hi' ? 'हब संचालन स्थिति (Status)' : 'Hub Operational Status'}
              </label>
              <select
                value={formData.status || 'active'}
                onChange={(e) => handleFieldChange('status', e.target.value)}
                className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-sm font-semibold text-slate-800 focus:bg-white focus:border-[#2e7d32] focus:ring-2 focus:ring-emerald-500/20 focus:outline-none transition-all cursor-pointer"
              >
                <option value="active">🟢 {lang === 'hi' ? 'सक्रिय (Active / Operational)' : 'Active (Operational)'}</option>
                <option value="maintenance">🟡 {lang === 'hi' ? 'रखरखाव (Under Maintenance)' : 'Under Maintenance'}</option>
                <option value="inactive">⚪ {lang === 'hi' ? 'निष्क्रिय (Inactive)' : 'Inactive'}</option>
              </select>
            </div>

            {/* Operating Hours (Optional) */}
            <div>
              <label className="block text-[11px] font-bold text-slate-700 uppercase tracking-wider mb-1">
                {lang === 'hi' ? 'संचालन समय (Operating Hours)' : 'Operating Hours'} <span className="text-slate-400 font-normal">(Optional)</span>
              </label>
              <input
                type="text"
                value={formData.operatingHours || ''}
                onChange={(e) => handleFieldChange('operatingHours', e.target.value)}
                placeholder="e.g. 06:00 AM - 09:00 PM"
                className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-sm font-medium text-slate-900 focus:bg-white focus:border-[#2e7d32] focus:ring-2 focus:ring-emerald-500/20 focus:outline-none transition-all placeholder-slate-400"
              />
            </div>

            {/* Loading Bays Count (Optional) */}
            <div>
              <label className="block text-[11px] font-bold text-slate-700 uppercase tracking-wider mb-1">
                {lang === 'hi' ? 'लोडिंग बे की संख्या (Loading Docks)' : 'Loading Docks / Bays'} <span className="text-slate-400 font-normal">(Optional)</span>
              </label>
              <input
                type="number"
                min="0"
                value={formData.loadingDocksCount || ''}
                onChange={(e) => handleFieldChange('loadingDocksCount', e.target.value)}
                placeholder="4"
                className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-sm font-medium text-slate-900 focus:bg-white focus:border-[#2e7d32] focus:ring-2 focus:ring-emerald-500/20 focus:outline-none transition-all font-mono"
              />
            </div>

            {/* Manager Official Email (Optional) */}
            <div>
              <label className="block text-[11px] font-bold text-slate-700 uppercase tracking-wider mb-1">
                {lang === 'hi' ? 'प्रबंधक ईमेल (Official Email)' : 'Hub Official Email'} <span className="text-slate-400 font-normal">(Optional)</span>
              </label>
              <input
                type="email"
                value={formData.managerEmail || ''}
                onChange={(e) => handleFieldChange('managerEmail', e.target.value)}
                placeholder="hub.karnal@khetsetu.in"
                className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-sm font-medium text-slate-900 focus:bg-white focus:border-[#2e7d32] focus:ring-2 focus:ring-emerald-500/20 focus:outline-none transition-all placeholder-slate-400"
              />
            </div>
          </div>
        </div>

        {/* 2. Storage Capacity Breakdown (Cold & Dry Storage in Kg) */}
        <div className="space-y-4 pt-4 border-t border-slate-200/80">
          <div className="flex items-center gap-2.5 pb-2 border-b border-slate-200/80">
            <div className="w-8 h-8 rounded-lg bg-emerald-100/80 text-emerald-800 flex items-center justify-center shrink-0">
              <Boxes className="w-4 h-4" />
            </div>
            <div>
              <h3 className="text-sm font-extrabold text-slate-900 leading-tight">
                {lang === 'hi' ? '2. भंडारण क्षमता विवरण (Storage Capacity in Kg)' : '2. Storage Capacity Breakdown (Kg)'}
              </h3>
              <p className="text-[11px] text-slate-500">
                {lang === 'hi' ? 'कोल्ड स्टोरेज एवं ड्राई वेयरहाउस क्षमता' : 'Cold storage & dry storage total and available capacities'}
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            {/* Cold Storage Total Capacity */}
            <div>
              <label className="block text-[11px] font-bold text-slate-700 uppercase tracking-wider mb-1">
                {lang === 'hi' ? 'कुल कोल्ड स्टोरेज (Cold Total Kg)' : 'Total Cold Storage (Kg)'}
              </label>
              <input
                type="number"
                min="0"
                value={storage.coldStorageCapacityKg || ''}
                onChange={(e) => handleStorageChange('coldStorageCapacityKg', e.target.value)}
                placeholder="50000"
                className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-sm font-medium text-slate-900 focus:bg-white focus:border-[#2e7d32] focus:ring-2 focus:ring-emerald-500/20 focus:outline-none transition-all font-mono"
              />
            </div>

            {/* Available Cold Storage */}
            <div>
              <label className="block text-[11px] font-bold text-slate-700 uppercase tracking-wider mb-1">
                {lang === 'hi' ? 'उपलब्ध कोल्ड स्टोरेज (Available Cold Kg)' : 'Available Cold Storage (Kg)'}
              </label>
              <input
                type="number"
                min="0"
                value={storage.availableColdStorageKg || ''}
                onChange={(e) => handleStorageChange('availableColdStorageKg', e.target.value)}
                placeholder="35000"
                className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-sm font-medium text-slate-900 focus:bg-white focus:border-[#2e7d32] focus:ring-2 focus:ring-emerald-500/20 focus:outline-none transition-all font-mono"
              />
            </div>

            {/* Dry Storage Total Capacity */}
            <div>
              <label className="block text-[11px] font-bold text-slate-700 uppercase tracking-wider mb-1">
                {lang === 'hi' ? 'कुल ड्राई स्टोरेज (Dry Total Kg)' : 'Total Dry Storage (Kg)'}
              </label>
              <input
                type="number"
                min="0"
                value={storage.dryStorageCapacityKg || ''}
                onChange={(e) => handleStorageChange('dryStorageCapacityKg', e.target.value)}
                placeholder="100000"
                className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-sm font-medium text-slate-900 focus:bg-white focus:border-[#2e7d32] focus:ring-2 focus:ring-emerald-500/20 focus:outline-none transition-all font-mono"
              />
            </div>

            {/* Available Dry Storage */}
            <div>
              <label className="block text-[11px] font-bold text-slate-700 uppercase tracking-wider mb-1">
                {lang === 'hi' ? 'उपलब्ध ड्राई स्टोरेज (Available Dry Kg)' : 'Available Dry Storage (Kg)'}
              </label>
              <input
                type="number"
                min="0"
                value={storage.availableDryStorageKg || ''}
                onChange={(e) => handleStorageChange('availableDryStorageKg', e.target.value)}
                placeholder="80000"
                className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-sm font-medium text-slate-900 focus:bg-white focus:border-[#2e7d32] focus:ring-2 focus:ring-emerald-500/20 focus:outline-none transition-all font-mono"
              />
            </div>
          </div>
        </div>

        {/* 3. Facilities Available Multi-Select */}
        <div className="space-y-3 pt-4 border-t border-slate-200/80">
          <div className="flex items-center gap-2.5 pb-2 border-b border-slate-200/80">
            <div className="w-8 h-8 rounded-lg bg-emerald-100/80 text-emerald-800 flex items-center justify-center shrink-0">
              <Building className="w-4 h-4" />
            </div>
            <div>
              <h3 className="text-sm font-extrabold text-slate-900 leading-tight">
                {lang === 'hi' ? '3. उपलब्ध सुविधाएं (Facilities Available)' : '3. Facilities Available'}
              </h3>
              <p className="text-[11px] text-slate-500">
                {lang === 'hi' ? 'हब में मौजूद कृषि एवं वेयरहाउसिंग सुविधाएं चुनें' : 'Select all available services at this hub center'}
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            {facilitiesList.map((facility) => {
              const isSelected = selectedFacilities.includes(facility.id);
              const FacilityIcon = facility.icon;

              return (
                <div
                  key={facility.id}
                  onClick={() => toggleFacility(facility.id)}
                  className={`flex items-center gap-2.5 p-2.5 rounded-xl border-2 cursor-pointer transition-all duration-150 select-none ${isSelected
                      ? 'bg-emerald-50 border-[#2e7d32] text-emerald-900 shadow-2xs'
                      : 'bg-slate-50 border-slate-200 text-slate-700 hover:border-emerald-300'
                    }`}
                >
                  <div className={`w-4 h-4 rounded flex items-center justify-center border transition-all ${isSelected ? 'bg-[#2e7d32] border-[#2e7d32] text-white' : 'border-slate-300 bg-white'
                    }`}>
                    {isSelected && <CheckCircle2 className="w-3 h-3" />}
                  </div>
                  <FacilityIcon className={`w-3.5 h-3.5 ${isSelected ? 'text-emerald-700' : 'text-slate-500'}`} />
                  <span className="text-xs font-bold leading-tight truncate">
                    {facility.label}
                  </span>
                </div>
              );
            })}
          </div>
        </div>
      </div>

      {/* RIGHT COLUMN: Standard Address & Served Pincodes */}
      <div className="lg:col-span-6 lg:pl-2 space-y-6">

        {/* Standardized Address */}
        <AddressFormSection
          address={formData.address || {}}
          onChange={handleAddressChange}
          errors={errors}
          lang={lang}
        />

        {/* Served Pincodes Tag Manager */}
        <div className="space-y-3.5 pt-4 border-t border-slate-200/80">
          <div className="flex items-center gap-2.5 pb-2 border-b border-slate-200/80">
            <div className="w-8 h-8 rounded-lg bg-emerald-100/80 text-emerald-800 flex items-center justify-center shrink-0">
              <Hash className="w-4 h-4" />
            </div>
            <div>
              <h3 className="text-sm font-extrabold text-slate-900 leading-tight">
                {lang === 'hi' ? 'सेवा क्षेत्र पिन कोड (Served Pincodes)' : 'Served Pincodes Coverage'}
              </h3>
              <p className="text-[11px] text-slate-500">
                {lang === 'hi' ? 'इस हब द्वारा कवर किए जाने वाले पिन कोड जोड़ें' : 'Add 6-digit pincodes covered by this hub terminal'}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <input
              type="text"
              maxLength={6}
              value={pincodeInput}
              onChange={(e) => setPincodeInput(e.target.value.replace(/\D/g, '').slice(0, 6))}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault();
                  handleAddPincode();
                }
              }}
              placeholder={lang === 'hi' ? '6-अंकीय पिन कोड दर्ज करें' : 'Enter 6-digit pincode'}
              className="flex-1 px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-sm font-medium text-slate-900 focus:bg-white focus:border-[#2e7d32] focus:ring-2 focus:ring-emerald-500/20 focus:outline-none transition-all font-mono"
            />
            <button
              type="button"
              onClick={handleAddPincode}
              className="px-4 py-2.5 rounded-xl bg-[#2e7d32] hover:bg-[#256628] text-white text-xs font-bold transition-all shadow-2xs flex items-center gap-1 cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>{lang === 'hi' ? 'जोड़ें' : 'Add'}</span>
            </button>
          </div>

          {/* Render Active Pincodes Badges */}
          <div className="flex flex-wrap gap-2 pt-1 min-h-[42px] p-2 bg-slate-50 rounded-xl border border-slate-200">
            {servedPincodes.length > 0 ? (
              servedPincodes.map((pin) => (
                <span
                  key={pin}
                  className="inline-flex items-center gap-1.5 px-3 py-1 rounded-lg bg-emerald-100 border border-emerald-300/80 text-emerald-900 font-mono text-xs font-bold shadow-2xs"
                >
                  <span>{pin}</span>
                  <button
                    type="button"
                    onClick={() => handleRemovePincode(pin)}
                    className="p-0.5 rounded-full hover:bg-emerald-200 text-emerald-800 transition-colors cursor-pointer"
                  >
                    <X className="w-3 h-3" />
                  </button>
                </span>
              ))
            ) : (
              <span className="text-xs text-slate-400 italic flex items-center">
                {lang === 'hi' ? 'कोई पिन कोड नहीं जोड़ा गया (उदा. 132001, 132002)' : 'No pincodes added yet (e.g. 132001, 132002)'}
              </span>
            )}
          </div>
        </div>

      </div>
    </div>
  );
}
