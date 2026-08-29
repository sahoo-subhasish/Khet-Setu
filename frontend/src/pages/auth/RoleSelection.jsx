import React, { useState } from 'react';
import { useNavigate, useLocation } from 'react-router-dom';
import { 
  Check, 
  ArrowRight, 
  Sprout, 
  Users, 
  Store, 
  Truck, 
  Warehouse
} from 'lucide-react';
import LanguageSelect from '../../components/LanguageSelect';
import { translations } from '../../utils/translations';

export default function RoleSelection({ 
  onContinue,
  accountName = 'KhetSetu'
}) {
  const navigate = useNavigate();
  const location = useLocation();

  // Retrieve data passed from Login page via React Router state
  const routerState = location.state || {};
  const initialPhone = routerState.phoneNumber || '';
  const initialLang = routerState.language || routerState.currentLang || 'hi';

  const [selectedRole, setSelectedRole] = useState('farmer');
  const [lang, setLang] = useState(initialLang);

  const t = translations[lang] || translations.hi;
  const roleT = t.roleSelection || translations.hi.roleSelection;
  const rolesData = roleT.roles || {};

  // 5 Roles definition with icon & config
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
      title: rolesData.dealer?.title || 'Dealer (डीलर व व्यापारी)',
      desc: rolesData.dealer?.desc || 'खाद-बीज, कृषि उपकरण या मंडी व्यापार',
      badge: rolesData.dealer?.badge || 'व्यापार'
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

  // Helper to ensure KhetSetu / accountName is green in ALL languages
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

  // Assemble the complete profile data object for backend submission
  const handleContinueClick = () => {
    const selectedRoleItem = roleList.find((r) => r.id === selectedRole);

    const profileData = {
      phoneNumber: initialPhone,
      phoneCountryCode: '+91',
      isPhoneVerified: true,
      selectedRole: selectedRole,
      roleDetails: {
        id: selectedRole,
        title: selectedRoleItem?.title,
        badge: selectedRoleItem?.badge
      },
      preferredLanguage: lang,
      profileCompletionStep: 'ROLE_SELECTED',
      createdAt: new Date().toISOString()
    };

    console.log('📦 Profile Completion Object (Ready for Backend):', profileData);

    // Save to localStorage as well for session persistence
    try {
      localStorage.setItem('khetsetu_profile_data', JSON.stringify(profileData));
    } catch (e) {
      console.warn('Storage warning:', e);
    }

    if (onContinue) {
      onContinue(profileData);
    }
  };

  return (
    <div className="w-full min-h-screen lg:h-screen lg:max-h-screen bg-gradient-to-b from-[#f8faf7] via-white to-[#f0f5ee] text-slate-900 font-['Outfit',_'Noto_Sans_Devanagari',_sans-serif] flex flex-col justify-between items-center px-4 py-4 sm:px-8 sm:py-6 lg:overflow-hidden relative selection:bg-emerald-600 selection:text-white">
      
      {/* Top Right: Language Switcher Dropdown (Clean & Minimal) */}
      <div className="w-full max-w-3xl flex items-center justify-end z-20 shrink-0">
        <LanguageSelect
          currentLang={lang}
          onSelectLanguage={(newLang) => setLang(newLang)}
        />
      </div>

      {/* Main Role Selection Container */}
      <main className="w-full max-w-2xl mx-auto my-auto py-1 flex flex-col justify-center">
        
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
          <h2 className="text-xs sm:text-sm font-bold text-slate-800 flex items-center justify-center sm:justify-start gap-1.5">
            <span>{roleT.question}</span>
          </h2>
        </div>

        {/* 5 Roles Selection Grid */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 sm:gap-3 mb-4 sm:mb-5">
          {roleList.map((role) => {
            const isSelected = selectedRole === role.id;
            const IconComponent = role.icon;

            return (
              <div
                key={role.id}
                onClick={() => setSelectedRole(role.id)}
                className={`relative flex items-center gap-3 p-3 sm:p-3.5 rounded-xl border-2 cursor-pointer transition-all duration-150 select-none ${
                  isSelected
                    ? 'bg-emerald-50/90 border-[#2e7d32] shadow-xs ring-2 ring-emerald-600/15'
                    : 'bg-white border-slate-200 hover:border-emerald-300 hover:bg-emerald-50/20'
                }`}
              >
                {/* Check / Radio Circle */}
                <div
                  className={`w-5 h-5 rounded-full shrink-0 flex items-center justify-center transition-all duration-150 ${
                    isSelected
                      ? 'bg-[#2e7d32] text-white shadow-xs'
                      : 'border-2 border-slate-300 bg-white'
                  }`}
                >
                  {isSelected && <Check className="w-3 h-3 stroke-[3]" />}
                </div>

                {/* Role Icon & Content */}
                <div className="flex-1 min-w-0">
                  <div className="flex items-center justify-between gap-1.5">
                    <div className="flex items-center gap-2 truncate">
                      <div className={`p-1 rounded-lg shrink-0 ${isSelected ? 'bg-emerald-600 text-white' : 'bg-emerald-100 text-emerald-800'}`}>
                        <IconComponent className="w-3.5 h-3.5" />
                      </div>
                      <span className="text-sm sm:text-base font-bold text-slate-900 truncate leading-tight">
                        {role.title}
                      </span>
                    </div>

                    {role.badge && (
                      <span className={`text-[9px] sm:text-[10px] font-bold uppercase tracking-wider px-1.5 py-0.5 rounded shrink-0 ${
                        isSelected 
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

        {/* Continue Action Button */}
        <button
          type="button"
          onClick={handleContinueClick}
          className="w-full py-3.5 px-6 rounded-xl bg-[#2e7d32] hover:bg-[#256628] active:scale-[0.99] text-white font-bold text-sm sm:text-base shadow-md shadow-emerald-900/15 hover:shadow-emerald-900/25 transition-all flex items-center justify-center gap-2 cursor-pointer"
        >
          <span>{roleT.continueBtn}</span>
          <ArrowRight className="w-4 h-4" />
        </button>
      </main>

      {/* Footer */}
      <footer className="w-full max-w-2xl mx-auto text-center text-[11px] text-slate-400 py-1 shrink-0">
        <span>© {new Date().getFullYear()} {accountName}. All rights reserved.</span>
      </footer>
    </div>
  );
}
