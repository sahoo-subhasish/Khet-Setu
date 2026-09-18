import React, { useState, useEffect, useRef } from 'react';
import { NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import { 
  Navigation, 
  ClipboardList, 
  CreditCard, 
  User, 
  Menu, 
  X, 
  LogOut, 
  ShieldCheck, 
  PhoneCall, 
  Bell, 
  ChevronRight, 
  ChevronLeft,
  Truck, 
  AlertTriangle,
  HelpCircle,
  Sparkles,
  LifeBuoy
} from 'lucide-react';
import LanguageSelect from '../../components/LanguageSelect';
import HelpModal from '../../components/HelpModal';
import { transporterTranslations } from '../../utils/transporterTranslations';
import { apiFetch } from '../../utils/apiClient';

export default function TransporterLayout() {
  const [isSidebarOpen, setIsSidebarOpen] = useState(false);
  const [isSidebarCollapsed, setIsSidebarCollapsed] = useState(false);
  const [isHelpOpen, setIsHelpOpen] = useState(false);
  const [driverStatus, setDriverStatus] = useState('available'); // 'available' | 'on_trip' | 'offline'
  const [lang, setLang] = useState('en');
  const [showSosAlert, setShowSosAlert] = useState(false);
  const [driverProfile, setDriverProfile] = useState(null);

  const location = useLocation();
  const navigate = useNavigate();
  const mainRef = useRef(null);

  // Retrieve user session info from localStorage if present
  let profileData = null;
  try {
    const raw = localStorage.getItem('khetsetu_user_profile');
    if (raw) profileData = JSON.parse(raw);
  } catch (e) {
    console.warn(e);
  }

  const [liveProfile, setLiveProfile] = useState(null);

  useEffect(() => {
    apiFetch('/api/transporter/profile')
      .then((res) => res.json())
      .then((data) => {
        if (data.success && data.profile) {
          setDriverProfile(data.profile);
          if (data.profile.currentStatus) setDriverStatus(data.profile.currentStatus);
        }
      })
      .catch((err) => console.warn('Layout profile fetch warning:', err.message));

    apiFetch('/api/profile/me')
      .then((res) => res.json())
      .then((data) => {
        if (data.user || data.roleProfile) setLiveProfile(data);
      })
      .catch((err) => console.warn('Live profile fetch warning:', err.message));
  }, []);

  // Active translation dictionary
  const t = transporterTranslations[lang] || transporterTranslations.en;

  const actualUser = liveProfile?.user || profileData?.user || profileData;
  const actualRoleProfile = liveProfile?.roleProfile || profileData?.roleProfile || profileData?.profileData;

  const rawTransporterName = 
    driverProfile?.fullName || 
    actualRoleProfile?.fullName || 
    actualUser?.fullName || 
    actualUser?.name || 
    actualUser?.companyName || 
    profileData?.fullName || 
    profileData?.name;

  const userName = (rawTransporterName && typeof rawTransporterName === 'string' && rawTransporterName.trim())
    ? rawTransporterName.trim()
    : 'Certified Transporter';

  const vehicleNumber = driverProfile?.vehicleDetails?.vehicleNumber || profileData?.profileData?.vehicleDetails?.vehicleNumber || 'Unregistered Vehicle';

  // Navigation Items
  const navItems = [
    {
      to: '/transporter',
      exact: true,
      label: t.nav.activeNavigation,
      icon: Navigation,
    },
    {
      to: '/transporter/trips',
      label: t.nav.pastTrips,
      icon: ClipboardList,
    },
    {
      to: '/transporter/earnings',
      label: t.nav.earnings,
      icon: CreditCard,
    },
    {
      to: '/transporter/profile',
      label: t.nav.profile,
      icon: User,
    },
  ];

  // Close mobile sidebar and reset scroll on route change
  useEffect(() => {
    setIsSidebarOpen(false);
    if (mainRef.current) {
      mainRef.current.scrollTo({ top: 0, behavior: 'instant' });
    }
  }, [location.pathname]);

  const handleLogout = () => {
    navigate('/login');
  };

  // Active sub-page title for breadcrumb
  const currentPath = location.pathname.split('/').filter(Boolean).pop() || '';
  const pageTitleMap = {
    'transporter': t.nav.activeNavigation,
    'trips': t.nav.pastTrips,
    'earnings': t.nav.earnings,
    'profile': t.nav.profile,
  };
  const currentTitle = pageTitleMap[currentPath] || t.nav.activeNavigation;

  return (
    <div className="h-screen flex bg-[#f8faf8] text-slate-800 font-sans overflow-hidden">
      {/* MOBILE BACKDROP OVERLAY */}
      {isSidebarOpen && (
        <div 
          className="fixed inset-0 bg-slate-900/40 backdrop-blur-xs z-40 lg:hidden transition-opacity"
          onClick={() => setIsSidebarOpen(false)}
        />
      )}

      {/* FULL-HEIGHT LEFT SIDEBAR */}
      <aside
        className={`
          fixed inset-y-0 left-0 z-50 bg-white border-r border-slate-200/80 flex flex-col justify-between
          transition-all duration-300 ease-in-out shadow-2xl lg:shadow-none
          lg:static lg:h-full lg:shrink-0
          ${isSidebarCollapsed ? 'w-64 lg:w-20' : 'w-64 xl:w-72'}
          ${isSidebarOpen ? 'translate-x-0' : '-translate-x-full lg:translate-x-0'}
        `}
      >
        {/* Sidebar Header */}
        <div className={`p-4 border-b border-slate-100 flex items-center shrink-0 ${isSidebarCollapsed ? 'lg:justify-center lg:px-2' : 'justify-between'}`}>
          <div className="flex items-center gap-3 overflow-hidden">
            <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-emerald-600 to-emerald-800 flex items-center justify-center text-white shadow-xs shrink-0">
              <Truck className="w-5 h-5" />
            </div>
            
            {!isSidebarCollapsed && (
              <div className="hidden lg:block truncate">
                <h1 className="font-black text-lg text-slate-900 tracking-tight leading-none flex items-center">
                  <span>Khet</span>
                  <span className="text-emerald-700">Setu</span>
                </h1>
                <span className="inline-flex items-center px-1.5 py-0.5 mt-1 rounded-md bg-emerald-50 text-emerald-900 text-[10px] font-extrabold tracking-wide border border-emerald-200">
                  {t.badge}
                </span>
              </div>
            )}

            {/* Mobile Header Title */}
            <div className="lg:hidden truncate">
              <h1 className="font-black text-lg text-slate-900 tracking-tight leading-none flex items-center">
                <span>Khet</span>
                <span className="text-emerald-700">Setu</span>
              </h1>
              <span className="inline-flex items-center px-1.5 py-0.5 mt-1 rounded-md bg-emerald-50 text-emerald-900 text-[10px] font-extrabold tracking-wide border border-emerald-200">
                {t.badge}
              </span>
            </div>
          </div>

          {/* Desktop Collapse Toggle Button */}
          {!isSidebarCollapsed && (
            <button
              onClick={() => setIsSidebarCollapsed(true)}
              className="hidden lg:flex p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 transition-colors cursor-pointer"
              title="Minimize Sidebar"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
          )}

          {/* Mobile close button */}
          <button
            onClick={() => setIsSidebarOpen(false)}
            className="lg:hidden p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>


        {/* Navigation Links */}
        <div className="flex-1 overflow-y-auto px-3 py-3 space-y-1.5 custom-scrollbar">
          {!isSidebarCollapsed && (
            <div className="px-3 mb-2 text-[11px] font-extrabold uppercase tracking-wider text-slate-400">
              {lang === 'hi' ? 'नेविगेशन' : 'Navigation'}
            </div>
          )}

          {navItems.map((item) => {
            const Icon = item.icon;
            return (
              <NavLink
                key={item.to}
                to={item.to}
                end={item.exact}
                title={isSidebarCollapsed ? item.label : undefined}
                className={({ isActive }) => `
                  group relative flex items-center rounded-xl text-sm font-semibold transition-all duration-150
                  ${isSidebarCollapsed ? 'justify-center p-2.5' : 'px-3.5 py-2.5 gap-3'}
                  ${
                    isActive
                      ? 'bg-emerald-50/90 text-emerald-950 shadow-xs border border-emerald-200/70 font-bold'
                      : 'text-slate-600 hover:text-emerald-900 hover:bg-slate-50 border border-transparent font-medium'
                  }
                `}
              >
                {({ isActive }) => (
                  <>
                    {isActive && !isSidebarCollapsed && (
                      <span className="absolute left-0 top-1/2 -translate-y-1/2 w-1 h-5 bg-emerald-600 rounded-r-full" />
                    )}
                    <div
                      className={`p-1.5 rounded-lg transition-all ${
                        isActive
                          ? 'bg-emerald-600 text-white shadow-xs'
                          : 'bg-slate-100 text-slate-500 group-hover:bg-emerald-100 group-hover:text-emerald-700'
                      }`}
                    >
                      <Icon className="w-4 h-4" />
                    </div>
                    {!isSidebarCollapsed && (
                      <span className="leading-tight truncate flex-1 flex items-center justify-between">
                        <span>{item.label}</span>
                        {item.badge && (
                          <span className="px-2 py-0.5 text-[10px] font-black bg-emerald-600 text-white rounded-full">
                            {item.badge}
                          </span>
                        )}
                      </span>
                    )}
                  </>
                )}
              </NavLink>
            );
          })}

          {/* Quick Dispatch Support Card (Expanded Mode) */}
          {!isSidebarCollapsed && (
            <div className="pt-3 mt-3 border-t border-slate-100">
              <div className="p-3.5 rounded-2xl bg-gradient-to-br from-emerald-50/90 via-white to-emerald-50/50 border border-emerald-200/70 text-emerald-950 shadow-xs">
                <div className="flex items-center gap-1.5 text-xs font-bold text-emerald-800 mb-1">
                  <LifeBuoy className="w-3.5 h-3.5 text-emerald-600" />
                  <span>{t.nav.quickHelp}</span>
                </div>
                <p className="text-[11px] text-slate-600 leading-relaxed mb-2.5 font-normal">
                  {t.nav.helplineDesc}
                </p>
                <a
                  href="tel:18005438738"
                  className="w-full py-2 px-3 rounded-xl bg-emerald-700 hover:bg-emerald-800 active:scale-[0.98] text-white font-bold text-xs transition-all shadow-sm flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <PhoneCall className="w-3.5 h-3.5" />
                  <span>{lang === 'hi' ? 'कंट्रोल रूम कॉल' : 'Dispatch Desk'}</span>
                </a>
              </div>
            </div>
          )}
        </div>

        {/* Sidebar Footer: Clean Logout */}
        <div className="p-3 border-t border-slate-100 shrink-0">
          <button
            onClick={handleLogout}
            title={isSidebarCollapsed ? t.nav.logout : undefined}
            className={`w-full flex items-center rounded-xl text-slate-600 hover:text-red-700 hover:bg-red-50/80 border border-slate-200/80 hover:border-red-200/80 bg-white font-semibold text-xs sm:text-sm transition-all duration-150 shadow-xs cursor-pointer group ${
              isSidebarCollapsed ? 'justify-center p-2.5' : 'justify-center gap-2 py-2 px-3'
            }`}
          >
            <LogOut className="w-4 h-4 text-slate-400 group-hover:text-red-600 transition-colors" />
            {!isSidebarCollapsed && <span>{t.nav.logout}</span>}
          </button>
        </div>
      </aside>

      {/* RIGHT CONTENT COLUMN */}
      <div className="flex-1 h-full flex flex-col overflow-hidden bg-[#f8faf8]">
        {/* TOP APP BAR STICKY HEADER */}
        <header className="h-16 shrink-0 bg-white/90 backdrop-blur-md border-b border-slate-200/80 px-4 lg:px-6 flex items-center justify-between shadow-xs z-20 sticky top-0">
          <div className="flex items-center gap-3">
            {/* Mobile Hamburger */}
            <button
              onClick={() => setIsSidebarOpen(true)}
              className="p-2 rounded-xl text-slate-700 hover:text-emerald-700 hover:bg-emerald-50 lg:hidden transition-colors cursor-pointer"
              aria-label="Toggle navigation menu"
            >
              <Menu className="w-6 h-6" />
            </button>

            {/* Desktop Sidebar Collapse Toggle */}
            <button
              onClick={() => setIsSidebarCollapsed(!isSidebarCollapsed)}
              className="hidden lg:flex p-2 rounded-xl text-slate-600 hover:text-emerald-800 hover:bg-emerald-50 transition-colors cursor-pointer"
              title={isSidebarCollapsed ? "Expand Sidebar" : "Minimize Sidebar"}
            >
              <Menu className="w-4 h-4" />
            </button>

            {/* Mobile Logo */}
            <div className="flex items-center gap-2 lg:hidden">
              <span className="font-black text-slate-900 text-base flex items-center">
                <span>Khet</span>
                <span className="text-emerald-700">Setu</span>
              </span>
            </div>

            {/* Breadcrumb Path for Desktop */}
            <div className="hidden lg:flex items-center gap-2 text-sm text-slate-500 pl-1">
              <span className="font-semibold text-emerald-900 flex items-center gap-1.5 bg-emerald-50 px-2.5 py-1 rounded-lg border border-emerald-100">
                <ShieldCheck className="w-4 h-4 text-emerald-600" />
                <span>{t.portalName}</span>
              </span>
              <ChevronRight className="w-4 h-4 text-slate-300" />
              <span className="font-bold text-slate-900">
                {currentTitle}
              </span>
            </div>
          </div>

          {/* Top Header Actions */}
          <div className="flex items-center gap-2 sm:gap-3">
            {/* Emergency SOS Button */}
            <button
              type="button"
              onClick={() => setShowSosAlert(true)}
              className="px-2.5 sm:px-3 py-1.5 rounded-xl bg-red-50 hover:bg-red-100 border border-red-200 text-red-700 font-extrabold text-xs flex items-center gap-1.5 transition-all cursor-pointer shadow-2xs"
              title={t.sosTooltip}
            >
              <AlertTriangle className="w-3.5 h-3.5 text-red-600 animate-pulse" />
              <span className="hidden sm:inline">{t.sosButton}</span>
            </button>

            {/* Language Selector */}
            <LanguageSelect currentLang={lang} onSelectLanguage={setLang} variant="light" />

            {/* Notification Bell */}
            <button 
              className="relative p-2 rounded-xl text-slate-600 hover:text-emerald-700 hover:bg-emerald-50 transition-colors cursor-pointer border border-transparent hover:border-emerald-200"
              title="Notifications"
            >
              <Bell className="w-4 h-4" />
              <span className="absolute top-1.5 right-1.5 w-2 h-2 bg-emerald-500 rounded-full ring-2 ring-white"></span>
            </button>

            {/* Driver Mini Profile Badge */}
            <button
              onClick={() => navigate('/transporter/profile')}
              className="flex items-center gap-2 pl-2 sm:border-l border-slate-200 hover:opacity-85 transition-all cursor-pointer group"
              title="View Driver Profile"
            >
              <div className="w-8 h-8 rounded-full bg-emerald-700 text-white flex items-center justify-center font-black text-xs shadow-xs group-hover:bg-emerald-800 transition-colors shrink-0">
                {userName.charAt(0)}
              </div>
              <div className="hidden sm:flex flex-col text-left">
                <span className="text-xs font-bold text-slate-800 truncate max-w-[180px] group-hover:text-emerald-800 transition-colors">
                  {userName}
                </span>
                <span className="text-[10px] text-slate-500 font-mono leading-none mt-0.5">
                  {vehicleNumber}
                </span>
              </div>
            </button>
          </div>
        </header>

        {/* SOS MODAL NOTIFICATION */}
        {showSosAlert && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/70 backdrop-blur-xs animate-in fade-in duration-200">
            <div className="bg-white rounded-3xl max-w-md w-full p-6 shadow-2xl border border-red-200 space-y-4">
              <div className="w-14 h-14 rounded-2xl bg-red-100 text-red-600 flex items-center justify-center mx-auto">
                <AlertTriangle className="w-8 h-8 animate-bounce" />
              </div>
              <div className="text-center">
                <h3 className="text-lg font-black text-slate-900">
                  {lang === 'hi' ? 'आपातकालीन लॉजिस्टिक्स सहायता (SOS)' : 'Emergency Logistics SOS Triggered'}
                </h3>
                <p className="text-xs text-slate-600 mt-1">
                  {lang === 'hi'
                    ? 'आपका जीपीएस निर्देशांक व वाहन विवरण तुरंत खेत-सेतु 24/7 केंद्रीय डिस्पैच डेस्क को प्रेषित किया जा रहा है।'
                    : 'Your live GPS coordinates & vehicle details are being dispatched to Khet-Setu 24/7 Command Control Room.'}
                </p>
              </div>

              <div className="p-3.5 rounded-2xl bg-red-50 border border-red-200 text-xs font-mono text-slate-800 space-y-1">
                <div>Vehicle: {vehicleNumber}</div>
                <div>Driver: {userName}</div>
                <div>Live Corridor: NH-60 (Nashik-Pune Transit)</div>
              </div>

              <div className="flex items-center gap-2 pt-2">
                <a
                  href="tel:18005438738"
                  className="flex-1 py-3 px-4 rounded-xl bg-red-600 hover:bg-red-700 text-white font-extrabold text-xs flex items-center justify-center gap-2 cursor-pointer shadow-md"
                >
                  <PhoneCall className="w-4 h-4" />
                  <span>{lang === 'hi' ? 'कंट्रोल रूम कॉल करें' : 'Call 1800-KHET-SETU'}</span>
                </a>
                <button
                  type="button"
                  onClick={() => setShowSosAlert(false)}
                  className="px-4 py-3 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold text-xs cursor-pointer"
                >
                  {lang === 'hi' ? 'रद्द करें' : 'Dismiss'}
                </button>
              </div>
            </div>
          </div>
        )}

        {/* SCROLLABLE MAIN WORKSPACE */}
        <main 
          ref={mainRef}
          className="flex-1 h-full overflow-y-auto overflow-x-hidden custom-scrollbar bg-[#f8faf8] focus:outline-none"
        >
          <div className="p-4 sm:p-6 lg:p-8 max-w-7xl mx-auto w-full">
            <Outlet context={{ lang, setLang, t, driverStatus, setDriverStatus }} />
          </div>
        </main>
      </div>

      {/* Global Help Modal */}
      <HelpModal isOpen={isHelpOpen} onClose={() => setIsHelpOpen(false)} currentLang={lang} />
    </div>
  );
}
