import React, { useState, useEffect, useRef } from 'react';
import { NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import { 
  Warehouse, 
  ClipboardList, 
  Menu, 
  X, 
  LogOut, 
  ShieldCheck, 
  Bell, 
  ChevronRight, 
  ChevronLeft,
  HelpCircle, 
  Sparkles 
} from 'lucide-react';
import LanguageSelect from '../../components/LanguageSelect';
import HelpModal from '../../components/HelpModal';
import { hubTranslations } from '../../utils/hubTranslations';
import { apiFetch } from '../../utils/apiClient';

export default function HubLayout() {
  const [isSidebarOpen, setIsSidebarOpen] = useState(false);
  const [isSidebarCollapsed, setIsSidebarCollapsed] = useState(false);
  const [isHelpOpen, setIsHelpOpen] = useState(false);
  const [lang, setLang] = useState('en');
  const location = useLocation();
  const navigate = useNavigate();
  const mainRef = useRef(null);

  // Retrieve user profile from LocalStorage & Live Backend API
  const [liveProfile, setLiveProfile] = useState(null);

  let profileData = null;
  try {
    const raw = localStorage.getItem('khetsetu_user_profile') || localStorage.getItem('user');
    if (raw) profileData = JSON.parse(raw);
  } catch (e) {
    console.warn(e);
  }

  useEffect(() => {
    const fetchLiveProfile = async () => {
      try {
        const res = await apiFetch('/api/profile/me');
        if (res.ok) {
          const data = await res.json();
          if (data.user || data.roleProfile) {
            setLiveProfile(data);
          }
        }
      } catch (err) {
        console.warn('⚠️ Live profile fetch notice:', err.message);
      }
    };
    fetchLiveProfile();
  }, []);

  // Active translation dictionary
  const t = hubTranslations[lang] || hubTranslations.en;

  const actualUser = liveProfile?.user || profileData?.user || profileData;
  const actualRoleProfile = liveProfile?.roleProfile || profileData?.roleProfile || profileData?.profileData;

  const rawName = 
    actualUser?.name ||
    actualUser?.fullName ||
    actualRoleProfile?.fullName ||
    actualRoleProfile?.managerName ||
    profileData?.profileData?.fullName ||
    profileData?.profileData?.managerName ||
    profileData?.fullName ||
    profileData?.name;

  const isGenericName = !rawName || rawName.toLowerCase().includes('hub manager') || /^user\s*\d+/i.test(rawName.trim());

  const userName = (!isGenericName && rawName.trim())
    ? rawName.trim()
    : (profileData?.profileData?.fullName || profileData?.profileData?.managerName || (lang === 'hi' ? 'हब प्रबंधक' : 'Hub Manager'));

  const rawPhone = 
    actualUser?.phone || 
    actualRoleProfile?.contactPhone || 
    actualRoleProfile?.phone || 
    profileData?.phone || 
    profileData?.profileData?.contactPhone || 
    profileData?.profileData?.phone || 
    '';

  const userPhone = rawPhone;

  const rawHubName = 
    actualRoleProfile?.hubName || 
    profileData?.profileData?.hubName || 
    profileData?.hubName || 
    actualUser?.assignedHub?.hubName || 
    actualRoleProfile?.assignedHub?.hubName;

  const hubName = (rawHubName && rawHubName.trim())
    ? rawHubName.trim()
    : (userName && userName !== 'Hub Manager' && userName !== 'हब प्रबंधक'
        ? `${userName} Central Hub`
        : (lang === 'hi' ? 'करनाल एग्री हब' : 'Karnal Agri Central Hub'));

  // Navigation Items (Strictly 2 Options: Hub Inventory & Orders)
  const navItems = [
    {
      to: '/hub/inventory',
      label: t.nav.inventory,
      icon: Warehouse,
      badge: t.nav.inventoryBadge
    },
    {
      to: '/hub/orders',
      label: t.nav.orders,
      icon: ClipboardList,
      badge: t.nav.ordersBadge
    }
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
  const currentPath = location.pathname.split('/').filter(Boolean).pop() || 'inventory';
  const pageTitleMap = {
    'inventory': t.nav.inventory,
    'orders': t.nav.orders
  };
  const currentTitle = pageTitleMap[currentPath] || t.nav.inventory;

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
        {/* Sidebar Header (Brand Logo & Collapse Toggle) */}
        <div className={`p-4 border-b border-slate-100 flex items-center shrink-0 ${isSidebarCollapsed ? 'lg:justify-center lg:px-2' : 'justify-between'}`}>
          <div className="flex items-center gap-3 overflow-hidden">
            <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-emerald-50 to-emerald-100/80 border border-emerald-200/60 flex items-center justify-center text-[#2e7d32] shadow-xs shrink-0">
              <svg className="w-6 h-6" viewBox="0 0 48 48" fill="none">
                <path d="M6 34C14 26 34 26 42 34" stroke="#2e7d32" strokeWidth="3.5" strokeLinecap="round" />
                <path d="M10 39C16 33 32 33 38 39" stroke="#388e3c" strokeWidth="3" strokeLinecap="round" />
                <path d="M24 28V15" stroke="#2e7d32" strokeWidth="3" strokeLinecap="round" />
                <path d="M24 20C17 19 14 11 20 9C26 7 24 18 24 20Z" fill="#43a047" />
                <path d="M24 15C29 12 36 14 34 8C31 2 24 11 24 15Z" fill="#2e7d32" />
                <circle cx="24" cy="4" r="1.5" fill="#f59e0b" />
              </svg>
            </div>
            
            {!isSidebarCollapsed && (
              <div className="hidden lg:block truncate">
                <h1 className="font-black text-lg text-slate-900 tracking-tight leading-none flex items-center">
                  <span>Khet</span>
                  <span className="text-emerald-700">Setu</span>
                </h1>
                <span className="inline-flex items-center px-1.5 py-0.5 mt-1 rounded-md bg-emerald-50 text-emerald-800 text-[10px] font-bold tracking-wide border border-emerald-200/60">
                  {t.portalName}
                </span>
              </div>
            )}

            {/* Mobile Header Title */}
            <div className="lg:hidden truncate">
              <h1 className="font-black text-lg text-slate-900 tracking-tight leading-none flex items-center">
                <span>Khet</span>
                <span className="text-emerald-700">Setu</span>
              </h1>
              <span className="inline-flex items-center px-1.5 py-0.5 mt-1 rounded-md bg-emerald-50 text-emerald-800 text-[10px] font-bold tracking-wide border border-emerald-200/60">
                {t.portalName}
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
            className="lg:hidden p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 transition-colors"
            aria-label="Close navigation"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Navigation Links Area (2 options: Hub Inventory and Orders) */}
        <div className="flex-1 overflow-y-auto px-3 py-4 space-y-1.5 custom-scrollbar">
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
                    {/* Active left indicator pill */}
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
                      <div className="flex-1 flex items-center justify-between min-w-0">
                        <span className="leading-tight truncate">{item.label}</span>
                        {item.badge && (
                          <span className={`text-[10px] font-bold px-1.5 py-0.5 rounded-md ${
                            isActive ? 'bg-emerald-200/80 text-emerald-900' : 'bg-slate-100 text-slate-500'
                          }`}>
                            {item.badge}
                          </span>
                        )}
                      </div>
                    )}
                  </>
                )}
              </NavLink>
            );
          })}

          {/* Quick Help Widget (Expanded) */}
          {!isSidebarCollapsed && (
            <div className="pt-3 mt-4 border-t border-slate-100">
              <div className="p-3.5 rounded-2xl bg-gradient-to-br from-emerald-50/90 via-white to-emerald-50/50 border border-emerald-200/70 text-emerald-950 shadow-xs">
                <div className="flex items-center gap-1.5 text-xs font-bold text-emerald-800 mb-1">
                  <Sparkles className="w-3.5 h-3.5 text-emerald-600" />
                  <span>{t.needHelpTitle}</span>
                </div>
                <p className="text-[11px] text-slate-600 leading-relaxed mb-2.5 font-normal">
                  {t.needHelpDesc}
                </p>
                <button 
                  onClick={() => setIsHelpOpen(true)}
                  className="w-full py-2 px-3 rounded-xl bg-emerald-700 hover:bg-emerald-800 active:scale-[0.98] text-white font-bold text-xs transition-all shadow-sm shadow-emerald-800/20 cursor-pointer flex items-center justify-center gap-1.5"
                >
                  <span>{t.helplineBtn}</span>
                </button>
              </div>
            </div>
          )}

          {/* Quick Help Icon Button (Collapsed) */}
          {isSidebarCollapsed && (
            <div className="pt-2 mt-2 border-t border-slate-100 flex justify-center">
              <button
                onClick={() => setIsHelpOpen(true)}
                title={t.help}
                className="p-2.5 rounded-xl text-emerald-700 bg-emerald-50 hover:bg-emerald-100 transition-colors cursor-pointer"
              >
                <HelpCircle className="w-5 h-5" />
              </button>
            </div>
          )}
        </div>

        {/* Sidebar Bottom Footer */}
        <div className="p-3 border-t border-slate-100 shrink-0">
          <button
            onClick={handleLogout}
            title={isSidebarCollapsed ? t.logout : undefined}
            className={`w-full flex items-center rounded-xl text-slate-600 hover:text-red-700 hover:bg-red-50/80 border border-slate-200/80 hover:border-red-200/80 bg-white font-semibold text-xs sm:text-sm transition-all duration-150 shadow-xs cursor-pointer group ${
              isSidebarCollapsed ? 'justify-center p-2.5' : 'justify-center gap-2 py-2 px-3'
            }`}
          >
            <LogOut className="w-4 h-4 text-slate-400 group-hover:text-red-600 transition-colors" />
            {!isSidebarCollapsed && <span>{t.logout}</span>}
          </button>
        </div>
      </aside>

      {/* RIGHT CONTENT COLUMN */}
      <div className="flex-1 h-full flex flex-col overflow-hidden bg-[#f8faf8]">
        {/* TOP APP BAR STICKY HEADER */}
        <header className="h-16 shrink-0 bg-white/90 backdrop-blur-md border-b border-slate-200/80 px-4 lg:px-6 flex items-center justify-between shadow-xs z-20 sticky top-0">
          <div className="flex items-center gap-3">
            {/* Mobile Hamburger Button */}
            <button
              onClick={() => setIsSidebarOpen(true)}
              className="p-2 rounded-xl text-slate-700 hover:text-emerald-700 hover:bg-emerald-50 focus:outline-none focus:ring-2 focus:ring-emerald-500 lg:hidden transition-colors cursor-pointer"
              aria-label="Toggle navigation menu"
            >
              <Menu className="w-6 h-6" />
            </button>

            {/* Desktop Sidebar Expand/Collapse Toggle */}
            <button
              onClick={() => setIsSidebarCollapsed(!isSidebarCollapsed)}
              className="hidden lg:flex p-2 rounded-xl text-slate-600 hover:text-emerald-800 hover:bg-emerald-50 transition-colors cursor-pointer"
              title={isSidebarCollapsed ? "Expand Sidebar" : "Minimize Sidebar"}
            >
              <Menu className="w-4 h-4" />
            </button>

            {/* Mobile Logo on top bar */}
            <div className="flex items-center gap-2 lg:hidden">
              <span className="font-black text-slate-900 text-base flex items-center">
                <span>Khet</span>
                <span className="text-emerald-700">Setu</span>
              </span>
            </div>

            {/* Breadcrumb path for Desktop */}
            <div className="hidden lg:flex items-center gap-2 text-sm text-slate-500 pl-1">
              <span className="font-semibold text-emerald-900 flex items-center gap-1.5 bg-emerald-50 px-2.5 py-1 rounded-lg border border-emerald-100">
                <ShieldCheck className="w-4 h-4 text-emerald-600" />
                <span>{hubName}</span>
              </span>
              <ChevronRight className="w-4 h-4 text-slate-300" />
              <span className="font-bold text-slate-900">
                {currentTitle}
              </span>
            </div>
          </div>

          {/* Top Header Actions */}
          <div className="flex items-center gap-2 sm:gap-3">
            {/* Language Selector */}
            <LanguageSelect currentLang={lang} onSelectLanguage={setLang} variant="light" />

            {/* Help Button */}
            <button
              onClick={() => setIsHelpOpen(true)}
              className="p-2 rounded-xl text-slate-600 hover:text-emerald-700 hover:bg-emerald-50 transition-colors flex items-center gap-1.5 text-xs font-semibold cursor-pointer border border-transparent hover:border-emerald-200/60"
              title={t.help}
            >
              <HelpCircle className="w-4 h-4 text-emerald-600" />
              <span className="hidden md:inline">{t.help}</span>
            </button>

            {/* Quick Notification Bell */}
            <button 
              className="relative p-2 rounded-xl text-slate-600 hover:text-emerald-700 hover:bg-emerald-50 transition-colors cursor-pointer border border-transparent hover:border-emerald-200/60"
              title="Notifications"
            >
              <Bell className="w-4 h-4" />
              <span className="absolute top-1.5 right-1.5 w-2 h-2 bg-emerald-500 rounded-full ring-2 ring-white"></span>
            </button>

            {/* User Mini Profile Badge */}
            <button
              onClick={() => navigate('/profile-completion')}
              className="flex items-center gap-2 pl-2 sm:border-l border-slate-200 hover:opacity-85 transition-all cursor-pointer group"
              title={lang === 'hi' ? 'अपनी प्रोफ़ाइल देखें और संपादित करें' : 'View & Edit Profile Details'}
            >
              <div className="w-7.5 h-7.5 sm:w-8 sm:h-8 rounded-full bg-emerald-700 text-white flex items-center justify-center font-bold text-xs shadow-xs group-hover:bg-emerald-800 transition-colors shrink-0">
                {userName.charAt(0).toUpperCase()}
              </div>
              <div className="hidden sm:flex flex-col text-left">
                <span className="text-xs font-bold text-slate-800 truncate max-w-[120px] group-hover:text-emerald-800 transition-colors">{userName}</span>
                <span className="text-[10px] text-emerald-700 font-semibold leading-none mt-0.5">{userPhone || (actualUser?.role ? actualUser.role.replace('_', ' ') : 'Hub Manager')}</span>
              </div>
            </button>
          </div>
        </header>

        {/* SCROLLABLE MAIN WORKSPACE */}
        <main 
          ref={mainRef}
          className="flex-1 h-full overflow-y-auto overflow-x-hidden custom-scrollbar bg-[#f8faf8] focus:outline-none"
        >
          <div className="p-4 sm:p-6 lg:p-8 max-w-7xl mx-auto w-full">
            <Outlet context={{ lang, setLang, t }} />
          </div>
        </main>
      </div>

      {/* Global Help Modal */}
      <HelpModal isOpen={isHelpOpen} onClose={() => setIsHelpOpen(false)} currentLang={lang} />
    </div>
  );
}
