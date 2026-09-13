import React, { useState, useRef, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { ArrowRight, RotateCcw, CheckCircle2, AlertCircle, Edit3, HelpCircle, Loader2 } from 'lucide-react';
import KhetSetuLogo from '../../components/KhetSetuLogo';
import LanguageSelect from '../../components/LanguageSelect';
import HeroIllustration from '../../components/HeroIllustration';
import HelpModal from '../../components/HelpModal';
import { translations } from '../../utils/translations';
import { apiFetch, getAuthToken } from '../../utils/apiClient';
import { getRoleRedirectPath } from '../../utils/roleRedirect';

export default function LoginPage({ onLoginSuccess, initialLang = 'en' }) {
  const navigate = useNavigate();
  const [currentLang, setCurrentLang] = useState(initialLang);
  const [step, setStep] = useState('phone'); // Initial state: ask mobile number first
  const [phoneNumber, setPhoneNumber] = useState('');
  const [otp, setOtp] = useState(['', '', '', '', '', '']);
  const [demoOtp, setDemoOtp] = useState('849204');
  const [timer, setTimer] = useState(30);
  const [isTimerActive, setIsTimerActive] = useState(true);
  const [isLoading, setIsLoading] = useState(false);
  const [errorMessage, setErrorMessage] = useState('');
  const [toast, setToast] = useState(null);
  const [isHelpOpen, setIsHelpOpen] = useState(false);
  const [selectedRole, setSelectedRole] = useState('farmer'); // 'farmer' | 'transporter' | 'hub' | 'dealer'

  const otpInputsRef = useRef([]);

  // Active translation dictionary
  const t = translations[currentLang] || translations.hi;
  const authT = t.auth;

  // Auto-detect existing active user role from DB/session on mount
  useEffect(() => {
    const detectExistingActiveRole = async () => {
      try {
        const rawProfile = localStorage.getItem('khetsetu_user_profile');
        if (rawProfile) {
          const parsed = JSON.parse(rawProfile);
          const existingRole = parsed.role || parsed.frontendRole;
          if (existingRole) {
            const mappedRole = existingRole === 'delivery_agent' || existingRole === 'transporter'
              ? 'transporter'
              : (existingRole === 'industrial_buyer' || existingRole === 'individual_buyer' || existingRole === 'dealer')
                ? 'dealer'
                : (existingRole === 'hub')
                  ? 'hub'
                  : existingRole;

            if (['farmer', 'fpo', 'transporter', 'hub', 'dealer'].includes(mappedRole)) {
              setSelectedRole(mappedRole);
            }
          }
        }

        const token = getAuthToken();
        if (token) {
          const res = await apiFetch('/api/profile/me');
          if (res.ok) {
            const profileJson = await res.json();
            if (profileJson && profileJson.user && profileJson.user.role) {
              const dbRole = profileJson.user.role;
              const mappedRole = (dbRole === 'delivery_agent' || dbRole === 'transporter')
                ? 'transporter'
                : (dbRole === 'industrial_buyer' || dbRole === 'individual_buyer' || dbRole === 'dealer')
                  ? 'dealer'
                  : (dbRole === 'hub')
                    ? 'hub'
                    : dbRole;

              if (['farmer', 'fpo', 'transporter', 'hub', 'dealer'].includes(mappedRole)) {
                setSelectedRole(mappedRole);
              }
            }
          }
        }
      } catch (e) {
        console.warn('Role auto-detect notice:', e);
      }
    };
    detectExistingActiveRole();
  }, []);

  // Countdown timer for Resend OTP
  useEffect(() => {
    let interval = null;
    if (step === 'otp' && isTimerActive && timer > 0) {
      interval = setInterval(() => {
        setTimer((prev) => prev - 1);
      }, 1000);
    } else if (timer === 0) {
      setIsTimerActive(false);
      clearInterval(interval);
    }
    return () => clearInterval(interval);
  }, [step, isTimerActive, timer]);

  // Toast notification helper
  const showToast = (message, type = 'info') => {
    setToast({ message, type });
    setTimeout(() => {
      setToast(null);
    }, 4000);
  };

  // Handle phone submission (Step 1 -> Step 2)
  const handlePhoneSubmit = async (e) => {
    e.preventDefault();
    setErrorMessage('');

    const cleanPhone = phoneNumber.replace(/\D/g, '');
    if (cleanPhone.length !== 10 || !/^[6-9]\d{9}$/.test(cleanPhone)) {
      setErrorMessage(currentLang === 'hi' ? 'कृपया 6-9 से शुरू होने वाला 10-अंकीय मान्य मोबाइल नंबर दर्ज करें' : 'Please enter a valid 10-digit mobile number starting with 6, 7, 8, or 9');
      return;
    }

    setIsLoading(true);
    try {
      const res = await fetch('/api/auth/send-otp', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ phone: cleanPhone }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(data.message || `Server responded with status ${res.status}`);
      }

      // Auto-select DB active role if user already exists in database
      if (data.frontendRole || data.role) {
        const dbActiveFeRole = data.frontendRole || (data.role === 'delivery_agent' ? 'transporter' : (['industrial_buyer', 'individual_buyer'].includes(data.role) ? 'dealer' : data.role));
        if (['farmer', 'fpo', 'transporter', 'hub', 'dealer'].includes(dbActiveFeRole)) {
          setSelectedRole(dbActiveFeRole);
          showToast(
            currentLang === 'hi'
              ? `स्मार्ट लॉगिन: डेटाबेस से आपकी पंजीकृत भूमिका (${dbActiveFeRole}) स्वतः चुनी गई!`
              : `Smart Login: Auto-selected your registered active role (${dbActiveFeRole}) from DB!`,
            'success'
          );
        }
      }

      setStep('otp');
      setOtp(['', '', '', '', '', '']);
      if (data.otp || data.devOtp) {
        setDemoOtp(data.otp || data.devOtp);
      }
      setTimer(30);
      setIsTimerActive(true);
      showToast(authT.toasts.otpSent, 'success');
      setTimeout(() => {
        otpInputsRef.current[0]?.focus();
      }, 100);
    } catch (err) {
      console.error('Send OTP Error:', err);
      setErrorMessage(err.message || 'Failed to send OTP. Please check the phone number.');
    } finally {
      setIsLoading(false);
    }
  };

  // Handle OTP digit changes
  const handleOtpChange = (index, value) => {
    setErrorMessage('');
    const numericValue = value.replace(/\D/g, '');

    if (numericValue.length > 1) {
      handleOtpPaste(numericValue);
      return;
    }

    const newOtp = [...otp];
    newOtp[index] = numericValue;
    setOtp(newOtp);

    // Auto-advance to next input
    if (numericValue && index < 5) {
      otpInputsRef.current[index + 1]?.focus();
    }
  };

  // Handle OTP backspace navigation
  const handleKeyDown = (index, e) => {
    if (e.key === 'Backspace' && !otp[index] && index > 0) {
      otpInputsRef.current[index - 1]?.focus();
    }
  };

  // Handle pasting 6-digit OTP
  const handleOtpPaste = (pastedData) => {
    const digits = pastedData.replace(/\D/g, '').slice(0, 6).split('');
    const newOtp = ['', '', '', '', '', ''];
    digits.forEach((digit, i) => {
      if (i < 6) newOtp[i] = digit;
    });
    setOtp(newOtp);
    const nextIndex = Math.min(digits.length, 5);
    otpInputsRef.current[nextIndex]?.focus();
  };

  // Resend OTP
  const handleResendOtp = async () => {
    if (isTimerActive && timer > 0) return;
    setTimer(30);
    setIsTimerActive(true);
    setOtp(['', '', '', '', '', '']);
    setErrorMessage('');

    try {
      const res = await fetch('/api/auth/send-otp', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ phone: phoneNumber }),
      });
      const data = await res.json().catch(() => ({}));
      if (data.otp || data.devOtp) {
        setDemoOtp(data.otp || data.devOtp);
      }
    } catch (err) {
      const newGeneratedOtp = Math.floor(100000 + Math.random() * 900000).toString();
      setDemoOtp(newGeneratedOtp);
    }
    showToast(authT.toasts.otpResent, 'success');
    otpInputsRef.current[0]?.focus();
  };



  // Submit OTP Verification
  const handleVerifyOtp = async (e) => {
    e.preventDefault();
    setErrorMessage('');
    const fullOtp = otp.join('');

    if (fullOtp.length < 6) {
      setErrorMessage(authT.errors.incompleteOtp);
      return;
    }

    setIsLoading(true);

    try {
      const res = await fetch('/api/auth/verify-otp', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          phone: phoneNumber,
          otp: fullOtp,
          role: selectedRole === 'transporter' ? 'delivery_agent' : selectedRole
        }),
      });

      const data = await res.json().catch(() => ({}));

      if (!res.ok) {
        throw new Error(data.message || authT.errors.incorrectOtp || `Error: ${res.status}`);
      }

      if (data.token) {
        try {
          localStorage.setItem('khetsetu_auth_token', data.token);
        } catch (err) {
          console.warn('Token storage error:', err);
        }
      }

      // Determine user role directly from verify-otp payload
      const userRole = data.role || data.user?.role || 'farmer';
      const feRole =
        userRole === 'industrial_buyer' || userRole === 'individual_buyer'
          ? 'dealer'
          : (userRole === 'delivery_agent' || userRole === 'transporter')
            ? 'transporter'
            : userRole === 'hub'
              ? 'hub'
              : userRole;

      const isCoreRole = [
        'farmer',
        'fpo',
        'dealer',
        'industrial_buyer',
        'individual_buyer',
        'hub',
        'delivery_agent',
        'transporter'
      ].includes(userRole) || [
        'farmer',
        'fpo',
        'dealer',
        'hub',
        'transporter'
      ].includes(feRole);

      let targetRedirect = isCoreRole
        ? getRoleRedirectPath(userRole)
        : '/profile-completion';

      // Always populate local storage profile session for seamless UI fallback
      try {
        localStorage.setItem('khetsetu_user_profile', JSON.stringify({
          phone: phoneNumber,
          frontendRole: feRole === 'fpo' ? 'fpo' : (feRole === 'farmer' ? 'farmer' : feRole),
          role: userRole,
          profileCompleted: true,
          profileData: { fullName: data.name || (feRole === 'farmer' ? 'Kisan Mitra' : 'User') },
        }));
      } catch (storageErr) {
        console.warn('Storage warning:', storageErr);
      }

      // Non-blocking background profile enrichment from /api/profile/me if available
      apiFetch('/api/profile/me')
        .then((res) => (res.ok ? res.json() : null))
        .then((profileJson) => {
          if (profileJson) {
            const roleProfile = profileJson.roleProfile || {};
            const rawUserName = profileJson.user?.name || '';
            const hasCustomName = Boolean(rawUserName && !/^User\s*\d*$/i.test(rawUserName) && rawUserName !== 'KhetSetu User');

            const hasProfileBuilt = Boolean(
              roleProfile && (
                roleProfile._id ||
                hasCustomName ||
                roleProfile.fullName ||
                roleProfile.farmName ||
                roleProfile.fpoName ||
                roleProfile.companyName ||
                roleProfile.hubName ||
                roleProfile.drivingLicenseNumber ||
                roleProfile.address?.addressLine ||
                roleProfile.address?.village ||
                roleProfile.address?.district ||
                roleProfile.address?.state
              )
            );

            const isKnownRole = [
              'farmer',
              'fpo',
              'dealer',
              'industrial_buyer',
              'individual_buyer',
              'hub',
              'delivery_agent',
              'transporter'
            ].includes(userRole);

            if (hasProfileBuilt && isKnownRole) {
              try {
                localStorage.setItem('khetsetu_user_profile', JSON.stringify({
                  phone: phoneNumber,
                  frontendRole: feRole === 'fpo' ? 'fpo' : (feRole === 'farmer' ? 'farmer' : feRole),
                  role: userRole,
                  profileCompleted: true,
                  profileData: roleProfile,
                  user: profileJson.user
                }));
              } catch (storageErr) {
                console.warn('Storage warning:', storageErr);
              }
            }
          }
        })
        .catch(() => {});

      showToast(authT.toasts.loginSuccess, 'success');
      if (onLoginSuccess) {
        onLoginSuccess({ phoneNumber, currentLang, userData: data });
      }

      if (targetRedirect === '/profile-completion') {
        navigate('/profile-completion', {
          state: { phoneNumber, language: currentLang, userData: data }
        });
      } else {
        navigate(targetRedirect);
      }
    } catch (err) {
      console.error('Verify OTP Error:', err);
      setErrorMessage(err.message || authT.errors.incorrectOtp || 'Invalid or expired OTP. Please try again.');
    } finally {
      setIsLoading(false);
    }
  };

  // Cancel / Back action
  const handleCancel = () => {
    setOtp(['', '', '', '', '', '']);
    setErrorMessage('');
    setStep('phone');
  };

  // Formatted masked phone number
  const formattedPhone = phoneNumber.length === 10
    ? `+91 ${phoneNumber.slice(0, 5)} ${phoneNumber.slice(5)}`
    : `+91 ${phoneNumber || '98765 43210'}`;

  return (
    <div className="w-full min-h-screen lg:h-screen bg-white font-['Outfit',_'Noto_Sans_Devanagari',_sans-serif] selection:bg-emerald-600 selection:text-white lg:overflow-hidden">
      {/* Floating Toast Notification */}
      {toast && (
        <div className="fixed top-6 left-1/2 -translate-x-1/2 z-50 flex items-center gap-2.5 px-5 py-3.5 rounded-2xl bg-slate-900/95 text-white backdrop-blur-md shadow-2xl border border-white/20 text-sm font-medium animate-in fade-in slide-in-from-top-4 duration-200">
          {toast.type === 'success' ? (
            <CheckCircle2 className="w-5 h-5 text-emerald-400 shrink-0" />
          ) : (
            <AlertCircle className="w-5 h-5 text-amber-400 shrink-0" />
          )}
          <span>{toast.message}</span>
        </div>
      )}

      {/* Main Full-Bleed Layout: 2 Columns on Desktop/Laptop, 1 Column on Mobile */}
      <div className="w-full h-full min-h-screen lg:min-h-0 grid grid-cols-1 lg:grid-cols-2">

        {/* LEFT COLUMN: Agricultural Hero Banner (Visible on Laptop / Desktop screens) */}
        <div className="hidden lg:block w-full h-full relative overflow-hidden">
          <HeroIllustration t={t} currentLang={currentLang} />
        </div>

        {/* RIGHT COLUMN: Clean Auth & Login Screen (Full width on mobile, right 50% on laptop) */}
        <div className="w-full h-full min-h-screen lg:min-h-0 flex flex-col justify-between p-6 sm:p-10 lg:p-10 xl:p-14 bg-white relative overflow-y-auto custom-scrollbar">

          {/* Top Bar: Custom Language Selection Dropdown aligned to the top right */}
          <div className="w-full flex items-center justify-end">
            <LanguageSelect
              currentLang={currentLang}
              onSelectLanguage={(langId) => {
                setCurrentLang(langId);
              }}
            />
          </div>

          {/* Center Auth Form Container */}
          <div className="w-full max-w-md mx-auto my-auto py-6">
            {/* KhetSetu Brand Logo */}
            <div className="text-center mb-8 sm:mb-10">
              <KhetSetuLogo
                iconSize="w-14 h-14"
                titleSize="text-3xl sm:text-4xl"
                taglineSize="text-xs sm:text-sm"
                tagline={t.brandTagline}
              />
            </div>

            {/* STEP 1: Enter Mobile Number (Initial Screen) */}
            {step === 'phone' && (
              <div className="animate-in fade-in duration-300">
                <div className="text-center mb-7">
                  <h2 className="text-2xl sm:text-3xl font-extrabold text-slate-900 tracking-tight">
                    {authT.step1Title}
                  </h2>
                  <p className="text-sm text-slate-500 mt-2 max-w-sm mx-auto leading-relaxed">
                    {authT.step1Subtitle}
                  </p>
                </div>

                <form onSubmit={handlePhoneSubmit} className="space-y-5">
                  <div>
                    <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-2">
                      {authT.phoneLabel}
                    </label>
                    <div className="relative flex items-center">
                      <div className="absolute left-3.5 flex items-center gap-1.5 pointer-events-none text-slate-700 font-semibold text-base border-r border-slate-200 pr-2.5">
                        <span>🇮🇳</span>
                        <span>+91</span>
                      </div>
                      <input
                        type="tel"
                        maxLength={10}
                        value={phoneNumber}
                        onChange={(e) => setPhoneNumber(e.target.value.replace(/\D/g, ''))}
                        placeholder={authT.phonePlaceholder}
                        className="w-full pl-22 pr-4 py-4 bg-slate-50 border-2 border-slate-200 rounded-2xl text-lg font-bold text-slate-900 tracking-wider placeholder-slate-400 focus:bg-white focus:border-[#2e7d32] focus:outline-none focus:ring-4 focus:ring-emerald-600/15 transition-all"
                        autoFocus
                      />
                    </div>
                  </div>

                  {errorMessage && (
                    <div className="flex items-center gap-2 p-3.5 bg-red-50 text-red-700 text-xs sm:text-sm rounded-xl border border-red-200">
                      <AlertCircle className="w-4 h-4 shrink-0" />
                      <span>{errorMessage}</span>
                    </div>
                  )}

                  {/* Primary Action Button */}
                  <button
                    type="submit"
                    disabled={isLoading || phoneNumber.length < 10}
                    className="w-full py-4 px-6 rounded-2xl bg-[#2e7d32] hover:bg-[#256628] active:scale-[0.99] disabled:bg-slate-300 disabled:cursor-not-allowed text-white font-bold text-base shadow-lg shadow-emerald-900/20 hover:shadow-emerald-900/30 transition-all flex items-center justify-center gap-2 cursor-pointer"
                  >
                    {isLoading ? (
                      <>
                        <Loader2 className="w-5 h-5 animate-spin" />
                        <span>प्रतीक्षा करें...</span>
                      </>
                    ) : (
                      <>
                        <span>{authT.getOtpBtn}</span>
                        <ArrowRight className="w-5 h-5" />
                      </>
                    )}
                  </button>
                </form>
              </div>
            )}

            {/* STEP 2: OTP Verification Screen (As shown in the image mockup) */}
            {step === 'otp' && (
              <div className="animate-in fade-in duration-300">
                {/* Heading & Subtitle */}
                <div className="text-center mb-7 sm:mb-8">
                  <h2 className="text-2xl sm:text-3xl font-extrabold text-slate-900 tracking-tight">
                    {authT.step2Title}
                  </h2>
                  <p className="text-xs sm:text-sm text-slate-600 mt-2 max-w-sm mx-auto leading-relaxed">
                    {authT.step2Subtitle}
                  </p>

                  {/* Phone Badge & Edit Action */}
                  <div className="flex flex-col items-center gap-2 mt-3.5">
                    <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-emerald-50 text-emerald-800 text-xs font-semibold border border-emerald-200/80">
                      <span>{authT.sentTo}</span>
                      <span className="font-mono font-bold text-slate-900">{formattedPhone}</span>
                      <button
                        type="button"
                        onClick={() => setStep('phone')}
                        className="text-emerald-700 hover:text-emerald-900 flex items-center gap-1 underline font-semibold ml-1 cursor-pointer"
                      >
                        <Edit3 className="w-3 h-3" />
                        <span>{authT.changePhone}</span>
                      </button>
                    </div>

                    {/* Auto-Displayed Demo OTP Banner for testing without SIM */}
                    {demoOtp && (
                      <div className="w-full flex flex-col sm:flex-row items-center justify-between gap-3 p-3.5 px-4 rounded-2xl bg-amber-50 border-2 border-amber-300/90 text-amber-950 text-xs sm:text-sm font-semibold shadow-xs animate-in fade-in zoom-in-95 duration-200">
                        <div className="flex items-center gap-2">
                          <span className="text-lg">🔑</span>
                          <span>{currentLang === 'hi' ? 'डेमो ओटीपी (Demo OTP):' : 'Demo OTP:'}</span>
                          <span className="font-mono font-extrabold text-base sm:text-lg tracking-widest text-amber-950 bg-amber-200/90 px-3 py-1 rounded-xl border border-amber-400 shadow-2xs">
                            {demoOtp}
                          </span>
                        </div>

                        {/* 1-Click Auto-Fill Button */}
                        <button
                          type="button"
                          onClick={() => handleOtpPaste(demoOtp)}
                          className="px-3.5 py-1.5 rounded-xl bg-[#2e7d32] hover:bg-[#236026] active:scale-95 text-white text-xs font-bold transition-all shadow-xs cursor-pointer shrink-0 flex items-center gap-1.5"
                        >
                          <span>⚡ {currentLang === 'hi' ? 'स्वतः भरें (Auto-Fill)' : 'Auto-Fill OTP'}</span>
                        </button>
                      </div>
                    )}
                  </div>
                </div>

                <form onSubmit={handleVerifyOtp} className="space-y-5">
                  {/* Role Selector Chips */}
                  <div className="space-y-1.5 text-center">
                    <label className="text-xs font-bold text-slate-500 uppercase tracking-wider block">
                      {currentLang === 'hi' ? 'अपनी भूमिका चुनें (Select Account Role):' : 'Select Account Login Role:'}
                    </label>
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                      {[
                        { id: 'farmer', label: currentLang === 'hi' ? '🧑‍🌾 किसान' : '🧑‍🌾 Farmer / FPO' },
                        { id: 'transporter', label: currentLang === 'hi' ? '🚛 ट्रांसपोर्टर' : '🚛 Transporter' },
                        { id: 'hub', label: currentLang === 'hi' ? '🏢 मंडी हब' : '🏢 Mandi Hub' },
                        { id: 'dealer', label: currentLang === 'hi' ? '🛒 व्यापारी' : '🛒 Buyer / Dealer' },
                      ].map((r) => (
                        <button
                          key={r.id}
                          type="button"
                          onClick={() => setSelectedRole(r.id)}
                          className={`py-2 px-2 rounded-xl border text-xs font-extrabold transition-all cursor-pointer ${
                            selectedRole === r.id
                              ? 'bg-emerald-700 text-white border-emerald-800 shadow-sm scale-[1.02]'
                              : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
                          }`}
                        >
                          {r.label}
                        </button>
                      ))}
                    </div>
                  </div>

                  {/* 6 OTP Input Boxes matching backend standard */}
                  <div className="flex items-center justify-center gap-2 sm:gap-3">
                    {otp.map((digit, index) => (
                      <input
                        key={index}
                        ref={(el) => (otpInputsRef.current[index] = el)}
                        type="text"
                        inputMode="numeric"
                        pattern="[0-9]*"
                        maxLength={1}
                        value={digit}
                        onChange={(e) => handleOtpChange(index, e.target.value)}
                        onKeyDown={(e) => handleKeyDown(index, e)}
                        onFocus={(e) => e.target.select()}
                        className={`w-11 h-14 sm:w-13 sm:h-16 text-center text-xl sm:text-2xl font-extrabold rounded-2xl border-2 transition-all duration-200 focus:outline-none ${digit
                          ? 'border-[#2e7d32] bg-emerald-50/40 text-emerald-950 shadow-sm'
                          : 'border-slate-300 bg-white text-slate-900 hover:border-slate-400'
                          } focus:border-[#2e7d32] focus:ring-4 focus:ring-emerald-600/15`}
                        aria-label={`OTP Digit ${index + 1}`}
                      />
                    ))}
                  </div>

                  {errorMessage && (
                    <div className="flex items-center justify-center gap-2 p-3 bg-red-50 text-red-700 text-xs sm:text-sm rounded-xl border border-red-200">
                      <AlertCircle className="w-4 h-4 shrink-0" />
                      <span>{errorMessage}</span>
                    </div>
                  )}

                  {/* Resend OTP Row matching screenshot */}
                  <div className="text-center text-xs sm:text-sm text-slate-600">
                    <span>{authT.resendPrompt} </span>
                    {isTimerActive && timer > 0 ? (
                      <span className="font-semibold text-slate-500">
                        {authT.resendIn} (00:{timer < 10 ? `0${timer}` : timer})
                      </span>
                    ) : (
                      <button
                        type="button"
                        onClick={handleResendOtp}
                        className="font-bold text-[#2e7d32] hover:text-[#1b4320] hover:underline inline-flex items-center gap-1 cursor-pointer transition-colors"
                      >
                        <RotateCcw className="w-3.5 h-3.5" />
                        <span>{authT.resendAction}</span>
                      </button>
                    )}
                  </div>

                  {/* Action Buttons matching screenshot: Submit (सबमिट करें) & Cancel (रद्द करें) */}
                  <div className="space-y-3 pt-2">
                    {/* Primary Button: सबमिट करें */}
                    <button
                      type="submit"
                      disabled={isLoading}
                      className="w-full py-4 px-6 rounded-2xl bg-[#2e7d32] hover:bg-[#256628] active:scale-[0.99] text-white font-bold text-base shadow-lg shadow-emerald-900/20 hover:shadow-emerald-900/30 transition-all flex items-center justify-center gap-2 cursor-pointer"
                    >
                      {isLoading ? (
                        <>
                          <Loader2 className="w-5 h-5 animate-spin" />
                          <span>सत्यापित हो रहा है...</span>
                        </>
                      ) : (
                        <span>{authT.submitBtn}</span>
                      )}
                    </button>

                    {/* Secondary Button: रद्द करें */}
                    <button
                      type="button"
                      onClick={handleCancel}
                      className="w-full py-3.5 px-6 rounded-2xl bg-white hover:bg-slate-50 active:scale-[0.99] text-[#2e7d32] font-bold text-base border-2 border-[#2e7d32] transition-all flex items-center justify-center cursor-pointer"
                    >
                      {authT.cancelBtn}
                    </button>
                  </div>
                </form>
              </div>
            )}
          </div>

          {/* Bottom Help Link matching screenshot */}
          <div className="w-full text-center mt-6 pt-4 border-t border-slate-100">
            <p className="text-xs sm:text-sm text-slate-600">
              <span>{authT.helpPrompt} </span>
              <button
                type="button"
                onClick={() => setIsHelpOpen(true)}
                className="font-bold text-[#2e7d32] hover:text-[#1b4320] hover:underline inline-flex items-center gap-1 cursor-pointer transition-colors"
              >
                <HelpCircle className="w-3.5 h-3.5" />
                <span>{authT.helpAction}</span>
              </button>
            </p>
          </div>

        </div>
      </div>

      {/* Help & Support Modal */}
      <HelpModal
        isOpen={isHelpOpen}
        onClose={() => setIsHelpOpen(false)}
        t={t}
      />
    </div>
  );
}
