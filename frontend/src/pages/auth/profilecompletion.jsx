import React, { useState, useEffect } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import {
  Check,
  ArrowRight,
  ArrowLeft,
  Sprout,
  Users,
  Store,
  Truck,
  Warehouse,
  Sparkles,
  ShieldCheck,
  CheckCircle2,
  Send,
  Loader2,
  AlertCircle,
  ChevronDown,
  ChevronUp,
  ExternalLink,
  Trash2,
  AlertTriangle
} from 'lucide-react';
import LanguageSelect from '../../components/LanguageSelect';
import FarmerForm from '../../components/forms/FarmerForm';
import FpoForm from '../../components/forms/FpoForm';
import BuyerForm from '../../components/forms/BuyerForm';
import TransporterForm from '../../components/forms/TransporterForm';
import HubManagerForm from '../../components/forms/HubManagerForm';
import { translations } from '../../utils/translations';
import { mapRoleToBackend } from '../../utils/roleMapper';
import { apiFetch } from '../../utils/apiClient';
import { getRoleRedirectPath, getRolePortalName } from '../../utils/roleRedirect';

export default function ProfileCompletion({
  onProfileSubmit,
  accountName = 'KhetSetu'
}) {
  const navigate = useNavigate();
  const location = useLocation();

  // Retrieve data passed from Login page via React Router
  const routerState = location.state || {};
  const userPhone = routerState.phoneNumber || '9876543210';
  const initialLang = routerState.language || 'en';

  // Navigation steps: 1 = 'role_selection', 2 = 'role_form', 3 = 'completed'
  const [currentStep, setCurrentStep] = useState(1);
  const [selectedRole, setSelectedRole] = useState('farmer');
  const [lang, setLang] = useState(initialLang);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errors, setErrors] = useState({});
  const [submitError, setSubmitError] = useState('');
  const [submittedPayload, setSubmittedPayload] = useState(null);
  const [redirectCountdown, setRedirectCountdown] = useState(3);
  const [showTechnicalDetails, setShowTechnicalDetails] = useState(false);
  const [isDeleteModalOpen, setIsDeleteModalOpen] = useState(false);
  const [isDeletingAccount, setIsDeletingAccount] = useState(false);

  const handleDeleteAccount = async () => {
    setIsDeletingAccount(true);
    setSubmitError('');
    try {
      const res = await apiFetch('/api/profile/delete-account', { method: 'DELETE' });
      const data = await res.json().catch(() => ({}));
      if (res.ok && data.success) {
        localStorage.clear();
        sessionStorage.clear();
        alert(lang === 'hi' ? 'आपका खाता एवं समस्त डेटाबेस रिकॉर्ड (फसलें, ऑर्डर) सफलतापूर्वक हटा दिया गया है।' : 'Your account and all associated listings, orders, and database records have been permanently deleted.');
        navigate('/login', { replace: true });
      } else {
        setSubmitError(data.message || 'Failed to delete account from database.');
      }
    } catch (err) {
      setSubmitError(err.message || 'Account deletion failed.');
    } finally {
      setIsDeletingAccount(false);
      setIsDeleteModalOpen(false);
    }
  };

  // Unified form state with 100% field coverage across all backend Mongoose schemas
  const [formData, setFormData] = useState({
    // Standard Address (applied across all schemas)
    address: {
      addressLine: '',
      village: '',
      taluka: '',
      district: '',
      state: '',
      pincode: '',
      location: {
        type: 'Point',
        coordinates: [78.9629, 20.5937]
      }
    },
    // Farmer specific (farmerSchema)
    fullName: '',
    farmSize: '',
    farmSizeUnit: 'acre',
    aadhaarNumber: '',
    assignedHub: 'hub_auto',

    // FPO specific (fpoSchema)
    fpoName: '',
    registrationNumber: '',
    totalFarmersCount: 50,
    contactPerson: {
      name: '',
      designation: 'Managing Director',
      phone: userPhone,
      aadhaarNumber: ''
    },
    gstin: '',

    // Dealer / Buyer specific (individualBuyerSchema + industrialBuyerSchema)
    dealerType: 'individual', // 'individual' | 'industrial'
    deliveryInstructions: '',
    companyName: '',
    businessType: 'food_processing',
    monthlyRequirementQuintals: '',

    // Delivery Agent / Transporter specific (deliveryAgentSchema)
    drivingLicenseNumber: '',
    vehicleDetails: {
      vehicleType: 'pickup_van',
      vehicleNumber: '',
      payloadCapacityKg: 1500
    },
    currentStatus: 'available',

    // Hub specific (hubSchema)
    hubName: '',
    hubCode: '',
    contactPhone: userPhone,
    storageCapacity: {
      coldStorageCapacityKg: 50000,
      dryStorageCapacityKg: 100000,
      availableColdStorageKg: 35000,
      availableDryStorageKg: 80000
    },
    facilitiesAvailable: ['cold_storage', 'quality_grading', 'weighbridge', 'dry_warehouse'],
    servedPincodes: ['132001'],
    status: 'active',

    // Standard Verification Doc
    verification: {
      docType: 'aadhaar_card',
      docUrl: '',
      docName: '',
      status: 'pending'
    }
  });

  // Auto-fetch & pre-populate existing profile data if logging in with an existing phone number
  useEffect(() => {
    const fetchExistingProfile = async () => {
      try {
        const res = await apiFetch('/api/profile/me');
        if (!res.ok) return;
        const data = await res.json();

        if (data.user && data.user.role) {
          const feRole =
            data.user.role === 'individual_buyer' || data.user.role === 'industrial_buyer'
              ? 'dealer'
              : data.user.role === 'delivery_agent'
                ? 'transporter'
                : data.user.role === 'hub'
                  ? 'hubManager'
                  : data.user.role;

          setSelectedRole(feRole);
        }

        if (data.roleProfile || data.savedFields || data.user) {
          const profile = data.roleProfile || {};
          const saved = data.savedFields || {};
          const rawName = data.user?.name || '';
          const isPlaceholderName = !rawName || /^User\s*\d*$/i.test(rawName) || rawName === 'KhetSetu User';
          const validName = isPlaceholderName ? '' : rawName;

          // Automatically advance to Step 2 (Form) if editing an existing profile
          if (data.roleProfile) {
            setCurrentStep(2);
          }

          setFormData((prev) => ({
            ...prev,
            ...profile,
            fullName: profile.fullName || validName,
            aadhaarNumber: profile.aadhaarNumber || saved.aadhaarNumber || prev.aadhaarNumber,
            gstin: profile.gstin || saved.gstin || prev.gstin,
            registrationNumber: profile.registrationNumber || saved.registrationNumber || prev.registrationNumber,
            dealerType: profile.buyerType === 'industrial' ? 'industrial' : 'individual',
            address: {
              ...prev.address,
              ...(saved.address || profile.address || {}),
            },
          }));
        }
      } catch (err) {
        console.warn('Could not auto-populate profile:', err);
      }
    };

    fetchExistingProfile();
  }, []);

  // Automatically redirect to role dashboard when Step 3 is reached
  useEffect(() => {
    let timer = null;
    if (currentStep === 3) {
      if (redirectCountdown > 0) {
        timer = setTimeout(() => {
          setRedirectCountdown((prev) => prev - 1);
        }, 1000);
      } else {
        const targetPath = getRoleRedirectPath(selectedRole, formData.dealerType);
        navigate(targetPath, { replace: true });
      }
    }
    return () => {
      if (timer) clearTimeout(timer);
    };
  }, [currentStep, redirectCountdown, selectedRole, formData.dealerType, navigate]);

  const t = translations[lang] || translations.hi;
  const roleT = t.roleSelection || translations.hi.roleSelection;
  const rolesData = roleT.roles || {};

  // 5 Roles definition
  const roleList = [
    {
      id: 'farmer',
      icon: Sprout,
      title: rolesData.farmer?.title || 'Farmer (किसान)',
      desc: rolesData.farmer?.desc || 'फसल उत्पादन, सीधी बिक्री व कृषि सेवाएं',
      badge: rolesData.farmer?.badge || 'उत्पादक'
    },
    {
      id: 'fpo',
      icon: Users,
      title: rolesData.fpo?.title || 'FPO (किसान उत्पादक संगठन)',
      desc: rolesData.fpo?.desc || 'किसान समूह, सामूहिक व्यापार व इनपुट वितरण',
      badge: rolesData.fpo?.badge || 'संगठन'
    },
    {
      id: 'dealer',
      icon: Store,
      title: rolesData.dealer?.title || 'Dealer / Buyer (डीलर व खरीदार)',
      desc: rolesData.dealer?.desc || 'व्यक्तिगत या औद्योगिक कृषि उपज खरीद',
      badge: rolesData.dealer?.badge || 'खरीदार'
    },
    {
      id: 'transporter',
      icon: Truck,
      title: rolesData.transporter?.title || 'Transporter (ट्रांसपोर्टर)',
      desc: rolesData.transporter?.desc || 'कृषि वाहन, माल ढुलाई व लॉजिस्टिक्स सेवा',
      badge: rolesData.transporter?.badge || 'लॉजिस्टिक्स'
    },
    {
      id: 'hubManager',
      icon: Warehouse,
      title: rolesData.hubManager?.title || 'Hub Manager (हब प्रबंधक)',
      desc: rolesData.hubManager?.desc || 'वेयरहाउस, कलेक्शन सेंटर व मंडी हब संचालन',
      badge: rolesData.hubManager?.badge || 'प्रबंधन'
    }
  ];

  // Helper to ensure KhetSetu is highlighted in green across all languages
  const renderCongratsTitle = () => {
    const rawTitle = roleT.congratsTitle || `Congrats! Your ${accountName} account is created`;
    const target = accountName || 'KhetSetu';

    if (rawTitle.includes('KhetSetu')) {
      const parts = rawTitle.split('KhetSetu');
      return (
        <>
          {parts[0]}
          <span className="text-[#2e7d32]">{target}</span>
          {parts.slice(1).join('KhetSetu')}
        </>
      );
    } else if (rawTitle.includes(target)) {
      const parts = rawTitle.split(target);
      return (
        <>
          {parts[0]}
          <span className="text-[#2e7d32]">{target}</span>
          {parts.slice(1).join(target)}
        </>
      );
    }
    return rawTitle;
  };

  // Validate fields based on role before submitting
  const validateForm = () => {
    const errs = {};
    const cleanAadhaar = (formData.aadhaarNumber || '').replace(/\s/g, '');

    // Common Mandatory Address Validation
    if (!formData.address?.addressLine?.trim()) {
      errs.addressLine = lang === 'hi' ? 'पता दर्ज करना आवश्यक है' : 'Address line is required';
    }
    if (!formData.address?.village?.trim()) {
      errs.village = lang === 'hi' ? 'गाँव / क्षेत्र दर्ज करना आवश्यक है' : 'Village / Locality is required';
    }
    if (!formData.address?.district?.trim()) {
      errs.district = lang === 'hi' ? 'जिला दर्ज करना आवश्यक है' : 'District is required';
    }
    if (!formData.address?.state?.trim()) {
      errs.state = lang === 'hi' ? 'राज्य दर्ज करना आवश्यक है' : 'State is required';
    }
    const cleanPin = (formData.address?.pincode || '').replace(/\D/g, '');
    if (cleanPin.length !== 6) {
      errs.pincode = lang === 'hi' ? '6-अंकीय मान्य पिन कोड दर्ज करें' : 'Valid 6-digit Pincode is required';
    }

    // Role-specific validations
    if (selectedRole === 'farmer') {
      if (!formData.fullName?.trim()) errs.fullName = lang === 'hi' ? 'किसान का नाम आवश्यक है' : 'Farmer name is required';
      if (!formData.farmSize) errs.farmSize = lang === 'hi' ? 'खेत का आकार भरें' : 'Farm size is required';
      if (cleanAadhaar.length !== 12) errs.aadhaarNumber = lang === 'hi' ? '12-अंकों का मान्य आधार दर्ज करें' : '12-digit Aadhaar required';
    }

    if (selectedRole === 'fpo') {
      if (!formData.fpoName?.trim()) errs.fpoName = lang === 'hi' ? 'FPO नाम आवश्यक है' : 'FPO name required';
      if (!formData.registrationNumber?.trim()) errs.registrationNumber = lang === 'hi' ? 'पंजीकरण संख्या आवश्यक है' : 'Registration number required';
      if (!formData.contactPerson?.name?.trim()) errs.contactName = lang === 'hi' ? 'संपर्क व्यक्ति नाम आवश्यक है' : 'Contact name required';
      const cleanFpoPhone = (formData.contactPerson?.phone || '').replace(/\D/g, '');
      if (cleanFpoPhone && (cleanFpoPhone.length !== 10 || !/^[6-9]\d{9}$/.test(cleanFpoPhone))) {
        errs.contactPhone = lang === 'hi' ? '6-9 से शुरू होने वाला 10-अंकीय मान्य फोन नंबर दर्ज करें' : 'Valid 10-digit phone number starting with 6-9 required';
      }
    }

    if (selectedRole === 'dealer') {
      if (formData.dealerType === 'individual') {
        if (!formData.fullName?.trim()) errs.fullName = lang === 'hi' ? 'खरीदार का नाम आवश्यक है' : 'Buyer name is required';
      } else {
        if (!formData.companyName?.trim()) errs.companyName = lang === 'hi' ? 'कंपनी का नाम आवश्यक है' : 'Company name is required';
        if (!formData.gstin || formData.gstin.length !== 15) errs.gstin = lang === 'hi' ? '15-अक्षरों का मान्य GSTIN दर्ज करें' : 'Valid 15-char GSTIN required';
      }
    }

    if (selectedRole === 'transporter') {
      if (!formData.drivingLicenseNumber?.trim()) errs.drivingLicenseNumber = lang === 'hi' ? 'ड्राइविंग लाइसेंस दर्ज करें' : 'Driving license required';
      if (!formData.vehicleDetails?.vehicleNumber?.trim()) errs.vehicleNumber = lang === 'hi' ? 'वाहन नंबर आवश्यक है' : 'Vehicle number required';
    }

    if (selectedRole === 'hubManager') {
      if (!formData.hubName?.trim()) errs.hubName = lang === 'hi' ? 'हब नाम आवश्यक है' : 'Hub name required';
      if (!formData.hubCode?.trim()) errs.hubCode = lang === 'hi' ? 'हब कोड आवश्यक है' : 'Hub code required';
      const cleanHubPhone = (formData.contactPhone || '').replace(/\D/g, '');
      if (cleanHubPhone && (cleanHubPhone.length !== 10 || !/^[6-9]\d{9}$/.test(cleanHubPhone))) {
        errs.contactPhone = lang === 'hi' ? '6-9 से शुरू होने वाला 10-अंकीय मान्य फोन नंबर दर्ज करें' : 'Valid 10-digit phone number starting with 6-9 required';
      }
    }

    setErrors(errs);
    return Object.keys(errs).length === 0;
  };

  // Submit complete profile payload
  const handleFinalSubmit = async (e) => {
    e?.preventDefault();
    if (!validateForm()) {
      window.scrollTo({ top: 0, behavior: 'smooth' });
      return;
    }

    setIsSubmitting(true);

    // Format specific payload strictly based on mongoose schemas
    let roleSpecificData = {};

    const cleanAadhaar = (formData.aadhaarNumber || '').replace(/\s/g, '');
    const cleanGstin = (formData.gstin || '').replace(/[\s\-]/g, '').toUpperCase();

    if (selectedRole === 'farmer') {
      roleSpecificData = {
        fullName: formData.fullName,
        farmSize: Number(formData.farmSize),
        farmSizeUnit: formData.farmSizeUnit || 'acre',
        aadhaarNumber: cleanAadhaar,
        assignedHub: formData.assignedHub || undefined,
        address: formData.address,
        verification: formData.verification
      };
    } else if (selectedRole === 'fpo') {
      roleSpecificData = {
        fpoName: formData.fpoName,
        registrationNumber: formData.registrationNumber,
        totalFarmersCount: Number(formData.totalFarmersCount) || 0,
        contactPerson: {
          name: formData.contactPerson?.name,
          designation: formData.contactPerson?.designation,
          phone: formData.contactPerson?.phone,
          aadhaarNumber: (formData.contactPerson?.aadhaarNumber || '').replace(/\s/g, '')
        },
        aadhaarNumber: cleanAadhaar,
        gstin: cleanGstin || undefined,
        assignedHub: formData.assignedHub || undefined,
        address: formData.address,
        verification: formData.verification
      };
    } else if (selectedRole === 'dealer') {
      if (formData.dealerType === 'individual') {
        // Strictly matching individualBuyerSchema
        roleSpecificData = {
          buyerType: 'individual',
          fullName: formData.fullName,
          address: formData.address
        };
      } else {
        // Strictly matching industrialBuyerSchema
        roleSpecificData = {
          buyerType: 'industrial',
          companyName: formData.companyName,
          registrationNumber: formData.registrationNumber || undefined,
          gstin: cleanGstin,
          businessType: formData.businessType || 'food_processing',
          monthlyRequirementQuintals: Number(formData.monthlyRequirementQuintals) || 0,
          address: formData.address,
          verification: formData.verification
        };
      }
    } else if (selectedRole === 'transporter') {
      roleSpecificData = {
        fullName: formData.fullName,
        drivingLicenseNumber: formData.drivingLicenseNumber,
        aadhaarNumber: cleanAadhaar,
        vehicleDetails: {
          vehicleType: formData.vehicleDetails?.vehicleType || 'pickup_van',
          vehicleNumber: formData.vehicleDetails?.vehicleNumber?.toUpperCase(),
          payloadCapacityKg: Number(formData.vehicleDetails?.payloadCapacityKg) || 0
        },
        currentStatus: formData.currentStatus || 'available',
        assignedHub: formData.assignedHub || undefined,
        currentLocation: formData.address?.location || { type: 'Point', coordinates: [78.9629, 20.5937] },
        address: formData.address,
        verification: formData.verification
      };
    } else if (selectedRole === 'hubManager') {
      // Strictly matching hubSchema
      roleSpecificData = {
        fullName: formData.fullName,
        hubName: formData.hubName,
        hubCode: (formData.hubCode || '').toUpperCase().trim(),
        contactPhone: formData.contactPhone || undefined,
        address: formData.address,
        storageCapacity: {
          coldStorageCapacityKg: Number(formData.storageCapacity?.coldStorageCapacityKg) || 0,
          dryStorageCapacityKg: Number(formData.storageCapacity?.dryStorageCapacityKg) || 0,
          availableColdStorageKg: Number(formData.storageCapacity?.availableColdStorageKg) || 0,
          availableDryStorageKg: Number(formData.storageCapacity?.availableDryStorageKg) || 0
        },
        facilitiesAvailable: formData.facilitiesAvailable || [],
        servedPincodes: formData.servedPincodes || [],
        status: formData.status || 'active'
      };
    }

    const { backendRole, endpoint } = mapRoleToBackend(selectedRole, formData.dealerType);

    const finalPayload = {
      phone: userPhone,
      frontendRole: selectedRole,
      role: backendRole, // Exact backend Mongoose role enum
      targetEndpoint: endpoint, // Target REST API URL
      preferredLanguage: lang,
      profileCompleted: true,
      profileData: roleSpecificData,
      submittedAt: new Date().toISOString()
    };

    setSubmitError('');

    try {
      // 1. Update user role in MongoDB
      const roleRes = await apiFetch('/api/profile/role', {
        method: 'PUT',
        body: JSON.stringify({ role: backendRole }),
      });
      const roleData = await roleRes.json().catch(() => ({}));
      if (!roleRes.ok) {
        throw new Error(roleData.message || `Failed to update user role (${roleRes.status})`);
      }

      // 2. Save complete role document in MongoDB Atlas
      const res = await apiFetch(endpoint, {
        method: 'POST',
        body: JSON.stringify(roleSpecificData),
      });

      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(data.message || `Failed to save profile details to database (${res.status})`);
      }

      // Save to LocalStorage on clean DB save
      try {
        localStorage.setItem('khetsetu_user_profile', JSON.stringify(finalPayload));
      } catch (err) {
        console.warn('Storage warning:', err);
      }

      setSubmittedPayload(finalPayload);
      setRedirectCountdown(3);
      setCurrentStep(3); // Advance to Completion screen ONLY on clean DB save!
      if (onProfileSubmit) {
        onProfileSubmit(finalPayload);
      }
    } catch (err) {
      console.error('Profile Submission Error:', err);
      setSubmitError(err.message || 'Data could not be saved to database');
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } finally {
      setIsSubmitting(false);
    }
  };

  const selectedRoleItem = roleList.find((r) => r.id === selectedRole) || roleList[0];

  return (
    <div className="w-full min-h-screen bg-white text-slate-900 font-['Outfit',_'Noto_Sans_Devanagari',_sans-serif] flex flex-col justify-between items-center selection:bg-emerald-600 selection:text-white">

      {/* Top Header Bar: Clean Portal Navigation */}
      <header className="w-full max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-4 sm:pt-6 flex items-center justify-between z-20 shrink-0">
        {/* Step & Role Indicator */}
        <div className="flex items-center gap-2.5">
          {currentStep === 2 && (
            <button
              type="button"
              onClick={() => setCurrentStep(1)}
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-slate-50 hover:bg-slate-100 border border-slate-200 hover:border-emerald-500 text-slate-700 hover:text-emerald-800 text-xs font-bold transition-all cursor-pointer shadow-2xs"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>{lang === 'hi' ? 'भूमिका बदलें' : 'Change Role'}</span>
            </button>
          )}

          <div className="flex items-center gap-2 px-3 py-1.5 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-900 text-xs font-bold">
            <span>Step {currentStep} of 2</span>
            <span>•</span>
            <span className="text-[#2e7d32] font-extrabold">
              {currentStep === 1
                ? (lang === 'hi' ? 'भूमिका चयन' : 'Role Selection')
                : `${selectedRoleItem.title}`}
            </span>
          </div>
        </div>

        {/* Custom Language Dropdown */}
        <LanguageSelect
          currentLang={lang}
          onSelectLanguage={(newLang) => setLang(newLang)}
        />
      </header>

      {/* STEP 1: ROLE SELECTION SCREEN */}
      {currentStep === 1 && (
        <main className="w-full max-w-2xl mx-auto my-auto px-4 py-4 sm:py-6 flex flex-col justify-center animate-in fade-in zoom-in-95 duration-200">
          {/* Heading & Subtitle */}
          <div className="text-center mb-3 sm:mb-4">
            <h1 className="text-2xl sm:text-3xl font-extrabold text-slate-900 tracking-tight leading-tight">
              {renderCongratsTitle()}
            </h1>

            <p className="text-xs sm:text-sm text-slate-600 font-medium mt-1 leading-relaxed">
              {roleT.subtitle}
            </p>
          </div>

          {/* Section Question */}
          <div className="mb-2.5 text-center sm:text-left">
            <h2 className="text-xs sm:text-sm font-bold text-slate-800">
              <span>{roleT.question}</span>
            </h2>
          </div>

          {/* 5 Roles Selection Grid */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 sm:gap-3 mb-4 sm:mb-5">
            {roleList.map((role) => {
              const isSelected = selectedRole === role.id;
              const RoleIcon = role.icon;

              return (
                <div
                  key={role.id}
                  onClick={() => setSelectedRole(role.id)}
                  className={`relative flex items-center gap-3 p-3 sm:p-3.5 rounded-xl border-2 cursor-pointer transition-all duration-150 select-none ${isSelected
                      ? 'bg-emerald-50/90 border-[#2e7d32] shadow-xs ring-2 ring-emerald-600/15'
                      : 'bg-white border-slate-200 hover:border-emerald-300 hover:bg-emerald-50/20'
                    }`}
                >
                  {/* Check Circle */}
                  <div
                    className={`w-5 h-5 rounded-full shrink-0 flex items-center justify-center transition-all duration-150 ${isSelected
                        ? 'bg-[#2e7d32] text-white shadow-xs'
                        : 'border-2 border-slate-300 bg-white'
                      }`}
                  >
                    {isSelected && <Check className="w-3 h-3 stroke-[3]" />}
                  </div>

                  {/* Role Content */}
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center justify-between gap-1.5">
                      <div className="flex items-center gap-2 truncate">
                        <div className={`p-1 rounded-lg shrink-0 ${isSelected ? 'bg-emerald-600 text-white' : 'bg-emerald-100 text-emerald-800'}`}>
                          <RoleIcon className="w-3.5 h-3.5" />
                        </div>
                        <span className="text-sm sm:text-base font-bold text-slate-900 truncate leading-tight">
                          {role.title}
                        </span>
                      </div>

                      {role.badge && (
                        <span className={`text-[9px] sm:text-[10px] font-bold uppercase tracking-wider px-1.5 py-0.5 rounded shrink-0 ${isSelected
                            ? 'bg-emerald-200 text-emerald-900'
                            : 'bg-slate-100 text-slate-600'
                          }`}>
                          {role.badge}
                        </span>
                      )}
                    </div>

                    <p className="text-[11px] sm:text-xs text-slate-500 mt-0.5 truncate pl-6">
                      {role.desc}
                    </p>
                  </div>
                </div>
              );
            })}
          </div>

          {/* Continue Button */}
          <button
            type="button"
            onClick={() => setCurrentStep(2)}
            className="w-full py-3.5 px-6 rounded-xl bg-[#2e7d32] hover:bg-[#256628] active:scale-[0.99] text-white font-bold text-sm sm:text-base shadow-md shadow-emerald-900/15 hover:shadow-emerald-900/25 transition-all flex items-center justify-center gap-2 cursor-pointer"
          >
            <span>{lang === 'hi' ? 'फॉर्म भरें (Fill Profile Details)' : 'Continue to Profile Form'}</span>
            <ArrowRight className="w-4 h-4" />
          </button>
        </main>
      )}

      {/* STEP 2: EXPANSIVE FULL-WIDTH PORTAL FORM */}
      {currentStep === 2 && (
        <main className="w-full max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6 sm:py-8 flex-1 animate-in fade-in slide-in-from-right-4 duration-300">

          {/* Database Save Failure Error Banner */}
          {submitError && (
            <div className="mb-6 p-4.5 rounded-2xl bg-red-100 border-2 border-red-300 text-red-950 flex items-center gap-3.5 animate-in fade-in slide-in-from-top-2 duration-200 shadow-sm">
              <div className="w-10 h-10 rounded-xl bg-red-600 text-white flex items-center justify-center shrink-0 shadow-2xs">
                <AlertCircle className="w-6 h-6" />
              </div>
              <div className="text-xs sm:text-sm">
                <p className="font-extrabold text-red-950 text-sm sm:text-base">
                  ❌ {lang === 'hi' ? 'डेटा डेटाबेस में सहेजा नहीं गया (Data Not Saved to Database)' : 'Data Not Saved to Database'}
                </p>
                <p className="text-red-800 mt-1 font-semibold leading-relaxed">
                  {submitError}
                </p>
              </div>
            </div>
          )}

          {/* Validation Warning Alert Banner */}
          {Object.keys(errors).length > 0 && (
            <div className="mb-6 p-4 rounded-2xl bg-red-50 border-2 border-red-200 text-red-900 flex items-center gap-3 animate-in fade-in slide-in-from-top-2 duration-200 shadow-xs">
              <AlertCircle className="w-6 h-6 text-red-600 shrink-0" />
              <div className="text-xs sm:text-sm">
                <p className="font-extrabold text-red-950">
                  {lang === 'hi' ? '⚠️ कृपया जमा करने से पहले सभी अनिवार्य (*) फ़ील्ड भरें' : '⚠️ Please fill in all mandatory (*) fields before submitting!'}
                </p>
                <p className="text-red-700 mt-0.5 font-medium">
                  {lang === 'hi'
                    ? `नीचे दिए गए ${Object.keys(errors).length} आवश्यक फ़ील्ड अधूरे हैं या अमान्य हैं। कृपया उन्हें पूरा करके पुनः प्रयास करें।`
                    : `${Object.keys(errors).length} required field(s) are missing or invalid below. Submission is blocked until resolved.`}
                </p>
              </div>
            </div>
          )}

          <form onSubmit={handleFinalSubmit} className="w-full space-y-8">
            {/* Dynamic Specific Form Component */}
            {selectedRole === 'farmer' && (
              <FarmerForm
                formData={formData}
                onChange={setFormData}
                errors={errors}
                lang={lang}
              />
            )}

            {selectedRole === 'fpo' && (
              <FpoForm
                formData={formData}
                onChange={setFormData}
                errors={errors}
                lang={lang}
              />
            )}

            {selectedRole === 'dealer' && (
              <BuyerForm
                formData={formData}
                onChange={setFormData}
                errors={errors}
                lang={lang}
              />
            )}

            {selectedRole === 'transporter' && (
              <TransporterForm
                formData={formData}
                onChange={setFormData}
                errors={errors}
                lang={lang}
              />
            )}

            {selectedRole === 'hubManager' && (
              <HubManagerForm
                formData={formData}
                onChange={setFormData}
                errors={errors}
                lang={lang}
              />
            )}

            {/* Bottom Form Submission Bar on Default Background */}
            <div className="pt-6 border-t border-slate-300/80 flex flex-col sm:flex-row items-center justify-between gap-4">
              <div className="flex items-center gap-2 text-xs text-slate-500">
                <ShieldCheck className="w-4 h-4 text-emerald-600 shrink-0" />
                <span>{lang === 'hi' ? 'सभी विवरण भारतीय कृषि डिजिटल सुरक्षा मानकों के अनुसार सुरक्षित हैं।' : 'All information is encrypted and secured under AgriStack standards.'}</span>
              </div>

              <div className="flex flex-wrap items-center gap-2.5 w-full sm:w-auto">
                <button
                  type="button"
                  onClick={() => setIsDeleteModalOpen(true)}
                  className="w-full sm:w-auto py-2.5 px-4 rounded-xl bg-red-50 hover:bg-red-100 text-red-700 font-bold text-xs border border-red-200 transition-all flex items-center justify-center gap-1.5 cursor-pointer shadow-2xs"
                >
                  <Trash2 className="w-3.5 h-3.5 text-red-600" />
                  <span>{lang === 'hi' ? 'खाता हटाएं' : 'Delete Account'}</span>
                </button>

                <button
                  type="button"
                  onClick={() => setCurrentStep(1)}
                  className="w-full sm:w-auto py-2.5 px-5 rounded-xl bg-white hover:bg-slate-50 text-slate-700 font-bold text-xs border border-slate-200 transition-all flex items-center justify-center cursor-pointer shadow-2xs"
                >
                  {lang === 'hi' ? 'भूमिका बदलें' : 'Change Role'}
                </button>

                <button
                  type="submit"
                  disabled={isSubmitting}
                  className="w-full sm:w-auto py-3 px-8 rounded-xl bg-[#2e7d32] hover:bg-[#256628] active:scale-[0.99] disabled:bg-slate-300 disabled:cursor-not-allowed text-white font-bold text-sm shadow-md shadow-emerald-900/20 hover:shadow-emerald-900/30 transition-all flex items-center justify-center gap-2 cursor-pointer"
                >
                  {isSubmitting ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin" />
                      <span>{lang === 'hi' ? 'सहेजा जा रहा है...' : 'Saving...'}</span>
                    </>
                  ) : (
                    <>
                      <Send className="w-4 h-4" />
                      <span>{lang === 'hi' ? 'प्रोफाइल पूर्ण करें' : 'Submit & Complete Profile'}</span>
                    </>
                  )}
                </button>
              </div>
            </div>
          </form>
        </main>
      )}

      {/* STEP 3: SUBMISSION SUCCESS & AUTO-REDIRECT TO ROLE DASHBOARD */}
      {currentStep === 3 && (
        <main className="w-full max-w-2xl mx-auto my-auto px-4 py-8 text-center animate-in zoom-in-95 duration-300">
          <div className="w-20 h-20 bg-emerald-100 text-emerald-600 rounded-full flex items-center justify-center mx-auto mb-5 shadow-inner ring-8 ring-emerald-50">
            <CheckCircle2 className="w-12 h-12" />
          </div>

          <h2 className="text-2xl sm:text-3xl font-extrabold text-slate-900 mb-2">
            {lang === 'hi' ? 'प्रोफाइल सफलतापूर्वक पूर्ण हुआ!' : 'Profile Completed Successfully!'}
          </h2>

          <p className="text-sm text-slate-600 mb-6 max-w-md mx-auto leading-relaxed">
            {lang === 'hi'
              ? `आपका ${selectedRoleItem.title} खाता सफलतापूर्वक सेटअप हो गया है। KhetSetu प्लेटफॉर्म पर आपका स्वागत है।`
              : `Your ${selectedRoleItem.title} account has been verified and configured. Welcome to KhetSetu.`}
          </p>

          {/* Role Portal Destination Card */}
          <div className="bg-emerald-50/80 border border-emerald-200/80 rounded-2xl p-5 mb-5 text-left shadow-xs">
            <div className="flex items-center justify-between gap-3 mb-2">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-xl bg-[#2e7d32] text-white flex items-center justify-center font-bold shadow-xs">
                  <selectedRoleItem.icon className="w-5 h-5" />
                </div>
                <div>
                  <div className="text-xs font-semibold text-emerald-900 uppercase tracking-wider">
                    {lang === 'hi' ? 'गंतव्य डैशबोर्ड / Target Portal' : 'Target Dashboard'}
                  </div>
                  <div className="text-base font-extrabold text-slate-900">
                    {getRolePortalName(selectedRole, lang)}
                  </div>
                </div>
              </div>
              <span className="text-[11px] font-mono bg-white px-2.5 py-1 rounded-lg border border-emerald-300 text-emerald-800 font-bold">
                {getRoleRedirectPath(selectedRole, formData.dealerType)}
              </span>
            </div>

            {/* Auto-redirect progress notification */}
            <div className="mt-3 pt-3 border-t border-emerald-200/60 flex items-center justify-between text-xs font-medium text-emerald-800">
              <span className="flex items-center gap-1.5">
                <Sparkles className="w-3.5 h-3.5 text-emerald-600 animate-spin" />
                {lang === 'hi'
                  ? `${redirectCountdown} सेकंड में स्वतः रीडायरेक्ट हो रहा है...`
                  : `Redirecting to your dashboard in ${redirectCountdown}s...`}
              </span>
              <span className="font-bold font-mono text-emerald-900 bg-emerald-200/60 px-2 py-0.5 rounded">
                00:0{redirectCountdown}
              </span>
            </div>
          </div>

          {/* Primary Instant Proceed Button */}
          <button
            type="button"
            onClick={() => {
              const targetPath = getRoleRedirectPath(selectedRole, formData.dealerType);
              navigate(targetPath, { replace: true });
            }}
            className="w-full py-4 px-6 rounded-2xl bg-[#2e7d32] hover:bg-[#256628] text-white font-bold text-base shadow-lg shadow-emerald-900/20 hover:shadow-emerald-900/30 active:scale-[0.99] transition-all cursor-pointer flex items-center justify-center gap-2 mb-4"
          >
            <span>{lang === 'hi' ? 'तुरंत डैशबोर्ड पर जाएं (Proceed to Dashboard)' : 'Proceed to Dashboard Now'}</span>
            <ArrowRight className="w-5 h-5" />
          </button>

          {/* Collapsible Technical Payload Details */}
          <div className="mt-2 text-left">
            <button
              type="button"
              onClick={() => setShowTechnicalDetails((prev) => !prev)}
              className="text-xs text-slate-500 hover:text-slate-800 flex items-center gap-1.5 mx-auto font-medium transition-colors cursor-pointer py-1"
            >
              <span>{showTechnicalDetails ? 'तकनीकी विवरण छिपाएं (Hide Technical JSON)' : 'तकनीकी विवरण देखें (View Technical Payload)'}</span>
              {showTechnicalDetails ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
            </button>

            {showTechnicalDetails && (
              <div className="bg-slate-900 text-slate-200 rounded-2xl p-4 text-left mt-3 text-xs font-mono overflow-x-auto custom-scrollbar border border-slate-800 shadow-xl max-h-56 animate-in fade-in duration-200">
                <div className="flex items-center justify-between pb-2 mb-2 border-b border-slate-800 text-emerald-400 font-sans font-bold">
                  <span>Backend Payload Object (JSON):</span>
                  <span className="text-[10px] bg-emerald-950 text-emerald-300 px-2 py-0.5 rounded border border-emerald-800">
                    {submittedPayload?.targetEndpoint || '/api/profile/complete'}
                  </span>
                </div>
                <pre className="text-emerald-300 leading-relaxed">
                  {JSON.stringify(submittedPayload, null, 2)}
                </pre>
              </div>
            )}
          </div>
        </main>
      )}

      {/* DELETE ACCOUNT CONFIRMATION MODAL */}
      {isDeleteModalOpen && (
        <div className="fixed inset-0 bg-slate-900/65 backdrop-blur-xs flex items-center justify-center p-4 z-50 animate-in fade-in duration-200">
          <div className="bg-white rounded-3xl max-w-md w-full p-6 shadow-2xl border border-slate-200 text-center space-y-4">
            <div className="w-14 h-14 bg-red-100 text-red-600 rounded-2xl flex items-center justify-center mx-auto shadow-inner">
              <AlertTriangle className="w-8 h-8" />
            </div>
            <div>
              <h3 className="text-lg font-black text-slate-900">
                {lang === 'hi' ? 'खाता एवं समस्त डेटा स्थायी रूप से हटाएं?' : 'Delete Account & Purge All Data?'}
              </h3>
              <p className="text-xs text-slate-600 leading-relaxed mt-1.5">
                {lang === 'hi'
                  ? 'चेतावनी: यह क्रिया स्थायी है। आपकी सभी फसल सूचियां, ऑर्डर इतिहास, प्रोफाइल डेटा एवं डेटाबेस रिकॉर्ड हमेशा के लिए मिटा दिए जाएंगे।'
                  : 'Warning: This action is permanent and cannot be undone. All your crop listings, order history, profile data, and database records will be permanently purged from all databases.'}
              </p>
            </div>

            <div className="pt-2 flex items-center gap-3">
              <button
                type="button"
                onClick={() => setIsDeleteModalOpen(false)}
                disabled={isDeletingAccount}
                className="flex-1 py-3 px-4 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold text-xs transition-colors cursor-pointer"
              >
                {lang === 'hi' ? 'रद्द करें (Cancel)' : 'Cancel'}
              </button>
              <button
                type="button"
                onClick={handleDeleteAccount}
                disabled={isDeletingAccount}
                className="flex-1 py-3 px-4 rounded-xl bg-red-600 hover:bg-red-700 disabled:bg-slate-300 text-white font-extrabold text-xs shadow-md transition-all flex items-center justify-center gap-1.5 cursor-pointer"
              >
                {isDeletingAccount ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    <span>{lang === 'hi' ? 'मिटाया जा रहा है...' : 'Deleting...'}</span>
                  </>
                ) : (
                  <>
                    <Trash2 className="w-4 h-4" />
                    <span>{lang === 'hi' ? 'हां, सब मिटाएं' : 'Yes, Delete Everything'}</span>
                  </>
                )}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Global Footer */}
      <footer className="w-full max-w-7xl mx-auto text-center text-[11px] text-slate-400 py-3 px-4 shrink-0">
        <span>© {new Date().getFullYear()} {accountName} Technologies Pvt. Ltd. All rights reserved.</span>
      </footer>
    </div>
  );
}
