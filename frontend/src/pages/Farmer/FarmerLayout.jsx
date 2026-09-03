import React, { useState, useEffect } from 'react';
import { NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import { 
  User, 
  Sprout, 
  TrendingUp, 
  ClipboardList, 
  Menu, 
  X, 
  LogOut, 
  ShieldCheck, 
  Bell, 
  ChevronRight, 
  HelpCircle,
  Sparkles
} from 'lucide-react';
import LanguageSelect from '../../components/LanguageSelect';
import HelpModal from '../../components/HelpModal';
import { farmerTranslations } from '../../utils/farmerTranslations';

export default function FarmerLayout() {
  const [isSidebarOpen, setIsSidebarOpen] = useState(false);
  const [isHelpOpen, setIsHelpOpen] = useState(false);
  const [lang, setLang] = useState('en'); // Pure English by default
  const location = useLocation();
  const navigate = useNavigate();

  // Retrieve user session info from localStorage if present
  let profileData = null;
  try {
    const raw = localStorage.getItem('khetsetu_user_profile');
    if (raw) profileData = JSON.parse(raw);
  } catch (e) {
    console.warn(e);
  }

  // Active translation dictionary
  const t = farmerTranslations[lang] || farmerTranslations.en;

  const isFpo = profileData?.frontendRole === 'fpo';
  const roleName = isFpo ? t.fpoPortalName : t.portalName;
  const userName = profileData?.profileData?.fullName || profileData?.profileData?.fpoName || (lang === 'hi' ? 'किसान मित्र' : 'Kisan Mitra');
  const userPhone = profileData?.phone || '9876543210';

  // Navigation Items
  const navItems = [
    {
      to: '/farmer/profile',
      label: t.nav.profile,
      icon: User,
      badge: t.nav.profileBadge
    },
    {
      to: '/farmer/my-crops',
      label: t.nav.myCrops,
      icon: Sprout,
      badge: t.nav.cropsBadge
    },
    {
      to: '/farmer/demand-forecast',
      label: t.nav.demandForecast,
      icon: TrendingUp,
      badge: t.nav.forecastBadge
    },
    {
      to: '/farmer/orders',
      label: t.nav.orders,
      icon: ClipboardList,
      badge: t.nav.ordersBadge
    }
  ];

  // Close mobile sidebar on route change
  useEffect(() => {
    setIsSidebarOpen(false);
  }, [location.pathname]);

  const handleLogout = () => {
    navigate('/login');
  };

  // Active sub-page title for breadcrumb
  const currentPath = location.pathname.split('/').filter(Boolean).pop() || 'profile';
  const pageTitleMap = {
    'profile': t.nav.profile,
    'my-crops': t.nav.myCrops,
    'demand-forecast': t.nav.demandForecast,
    'orders': t.nav.orders
  };
  const currentTitle = pageTitleMap[currentPath] || t.nav.profile;

  return (
    <div className="min-h-screen bg-[#f7faf7] text-slate-800 flex flex-col font-sans">
      {/* MOBILE BACKDROP OVERLAY */}
      {isSidebarOpen && (
        <div 
          className="fixed inset-0 bg-slate-900/50 backdrop-blur-xs z-40 lg:hidden transition-opacity"
          onClick={() => setIsSidebarOpen(false)}
        />
      )}

      {/* TOPBAR (DESKTOP & MOBILE) */}
      <header className="sticky top-0 z-30 bg-white/90 backdrop-blur-md border-b border-emerald-100/80 px-4 lg:px-6 py-3 flex items-center justify-between shadow-xs">
        <div className="flex items-center gap-3">
          {/* Hamburger toggle button */}
          <button
            onClick={() => setIsSidebarOpen(!isSidebarOpen)}
            className="p-2 rounded-xl text-slate-700 hover:text-[#2e7d32] hover:bg-emerald-50 focus:outline-none focus:ring-2 focus:ring-emerald-500 lg:hidden transition-colors cursor-pointer"
            aria-label="Toggle navigation menu"
          >
            {isSidebarOpen ? <X className="w-6 h-6" /> : <Menu className="w-6 h-6" />}
          </button>

          {/* Logo on Top Header for small/mobile screens */}
          <div className="flex items-center gap-2 lg:hidden">
            <div className="w-8 h-8 rounded-xl bg-emerald-100 flex items-center justify-center text-[#2e7d32] font-black text-sm">
              🌾
            </div>
            <div className="flex flex-col">
              <span className="font-extrabold text-slate-900 text-lg leading-tight flex items-center">
                <span>Khet</span>
                <span className="text-[#2e7d32]">Setu</span>
              </span>
              <span className="text-[10px] text-emerald-700 font-semibold leading-none">{roleName}</span>
            </div>
          </div>

          {/* Breadcrumb path for Desktop */}
          <div className="hidden lg:flex items-center gap-2 text-sm text-slate-500">
            <span className="font-medium text-emerald-800 flex items-center gap-1.5 bg-emerald-50 px-3 py-1 rounded-lg border border-emerald-100">
              <ShieldCheck className="w-4 h-4 text-emerald-600" />
              <span>{roleName}</span>
            </span>
            <ChevronRight className="w-4 h-4 text-slate-300" />
            <span className="font-semibold text-slate-800">
              {currentTitle}
            </span>
          </div>
        </div>

        {/* Top Header Actions */}
        <div className="flex items-center gap-2 sm:gap-3">
          {/* Language Selector */}
          <div className="block">
            <LanguageSelect currentLang={lang} onSelectLanguage={setLang} variant="light" />
          </div>

          {/* Help Button */}
          <button
            onClick={() => setIsHelpOpen(true)}
            className="p-2 rounded-xl text-slate-600 hover:text-emerald-700 hover:bg-emerald-50 transition-colors flex items-center gap-1.5 text-xs font-medium cursor-pointer"
            title={t.help}
          >
            <HelpCircle className="w-5 h-5 text-emerald-600" />
            <span className="hidden md:inline">{t.help}</span>
          </button>

          {/* Quick Notification Bell */}
          <button 
            className="relative p-2 rounded-xl text-slate-600 hover:text-emerald-700 hover:bg-emerald-50 transition-colors cursor-pointer"
            title="Notifications"
          >
            <Bell className="w-5 h-5" />
            <span className="absolute top-1.5 right-1.5 w-2 h-2 bg-emerald-500 rounded-full ring-2 ring-white"></span>
          </button>

          {/* User Mini Profile Badge */}
          <div className="hidden sm:flex items-center gap-2.5 pl-2 border-l border-slate-200">
            <div className="w-8 h-8 rounded-full bg-[#2e7d32] text-white flex items-center justify-center font-bold text-xs shadow-sm">
              {userName.charAt(0).toUpperCase()}
            </div>
            <div className="flex flex-col text-left">
              <span className="text-xs font-bold text-slate-900 leading-tight max-w-[120px] truncate">{userName}</span>
              <span className="text-[10px] text-slate-500 font-mono">+91 {userPhone.slice(-4).padStart(10, '•')}</span>
            </div>
          </div>
        </div>
      </header>

      <div className="flex flex-1 relative">
        {/* SIDEBAR NAVIGATION MENU */}
        <aside
          className={`
            fixed top-0 bottom-0 left-0 z-50 w-72 bg-white border-r border-emerald-100 flex flex-col justify-between
            transition-transform duration-300 ease-in-out shadow-lg lg:shadow-none lg:static lg:translate-x-0
            ${isSidebarOpen ? 'translate-x-0' : '-translate-x-full'}
          `}
        >
          {/* Top Logo Section */}
          <div className="p-5 border-b border-emerald-50 flex items-center justify-between">
            <div className="flex items-center gap-3">
              <div className="p-2 bg-emerald-50 rounded-xl border border-emerald-100 shadow-xs">
                <svg className="w-8 h-8" viewBox="0 0 48 48" fill="none">
                  <path d="M6 34C14 26 34 26 42 34" stroke="#2e7d32" strokeWidth="3.5" strokeLinecap="round" />
                  <path d="M10 39C16 33 32 33 38 39" stroke="#388e3c" strokeWidth="3" strokeLinecap="round" />
                  <path d="M24 28V15" stroke="#2e7d32" strokeWidth="3" strokeLinecap="round" />
                  <path d="M24 20C17 19 14 11 20 9C26 7 24 18 24 20Z" fill="#43a047" />
                  <path d="M24 15C29 12 36 14 34 8C31 2 24 11 24 15Z" fill="#2e7d32" />
                  <circle cx="24" cy="4" r="1.5" fill="#f59e0b" />
                </svg>
              </div>
              <div>
                <h1 className="font-bold text-xl text-[#1e3a1e] tracking-tight flex items-center">
                  <span>Khet</span>
                  <span className="text-[#2e7d32]">Setu</span>
                </h1>
                <p className="text-[11px] font-semibold text-emerald-700 -mt-0.5">
                  {roleName}
                </p>
              </div>
            </div>

            {/* Mobile close button */}
            <button
              onClick={() => setIsSidebarOpen(false)}
              className="lg:hidden p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100"
            >
              <X className="w-5 h-5" />
            </button>
          </div>

          {/* Navigation Links */}
          <div className="flex-1 overflow-y-auto px-4 py-6 space-y-1.5 custom-scrollbar">
            <div className="px-3 mb-2 text-[11px] font-bold uppercase tracking-wider text-slate-400">
              {lang === 'hi' ? 'नेविगेशन मेनू' : 'Navigation Menu'}
            </div>

            {navItems.map((item) => {
              const Icon = item.icon;
              return (
                <NavLink
                  key={item.to}
                  to={item.to}
                  className={({ isActive }) => `
                    flex items-center justify-between px-3.5 py-3 rounded-xl font-medium text-sm transition-all group
                    ${
                      isActive
                        ? 'bg-[#2e7d32] text-white shadow-md shadow-emerald-900/20 font-semibold'
                        : 'text-slate-600 hover:bg-emerald-50/80 hover:text-emerald-900'
                    }
                  `}
                >
                  {({ isActive }) => (
                    <>
                      <div className="flex items-center gap-3">
                        <div
                          className={`p-1.5 rounded-lg transition-colors ${
                            isActive ? 'bg-white/20 text-white' : 'bg-slate-100 text-slate-600 group-hover:bg-emerald-100 group-hover:text-emerald-800'
                          }`}
                        >
                          <Icon className="w-4 h-4" />
                        </div>
                        <span className="leading-tight">{item.label}</span>
                      </div>

                      {item.badge && (
                        <span
                          className={`text-[10px] px-2 py-0.5 rounded-full font-bold transition-colors ${
                            isActive
                              ? 'bg-emerald-800 text-emerald-100'
                              : 'bg-emerald-50 text-emerald-700 border border-emerald-200/60 group-hover:bg-emerald-100'
                          }`}
                        >
                          {item.badge}
                        </span>
                      )}
                    </>
                  )}
                </NavLink>
              );
            })}

            {/* Quick Helper Box inside Sidebar */}
            <div className="mt-8 p-4 rounded-2xl bg-gradient-to-br from-emerald-50 to-emerald-100/60 border border-emerald-200/70 text-emerald-900">
              <div className="flex items-center gap-2 text-xs font-bold text-emerald-800 mb-1">
                <Sparkles className="w-4 h-4 text-emerald-600" />
                <span>{t.needHelpTitle}</span>
              </div>
              <p className="text-[11px] text-emerald-700 leading-relaxed mb-3">
                {t.needHelpDesc}
              </p>
              <button 
                onClick={() => setIsHelpOpen(true)}
                className="w-full py-1.5 px-3 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white font-semibold text-xs transition-colors cursor-pointer"
              >
                {t.helplineBtn}
              </button>
            </div>
          </div>

          {/* Bottom Profile and Logout Section */}
          <div className="p-4 border-t border-emerald-50 bg-slate-50/50">
            <div className="flex items-center justify-between p-2.5 rounded-xl bg-white border border-slate-200/80 shadow-xs mb-2">
              <div className="flex items-center gap-2.5 overflow-hidden">
                <div className="w-8 h-8 rounded-full bg-emerald-600 text-white flex items-center justify-center font-bold text-xs shrink-0">
                  {userName.charAt(0).toUpperCase()}
                </div>
                <div className="truncate text-left">
                  <p className="text-xs font-bold text-slate-800 truncate">{userName}</p>
                  <p className="text-[10px] text-emerald-700 font-semibold">{roleName}</p>
                </div>
              </div>

              <span className="w-2.5 h-2.5 rounded-full bg-emerald-500 ring-4 ring-emerald-100"></span>
            </div>

            <button
              onClick={handleLogout}
              className="w-full flex items-center justify-center gap-2 py-2 px-3 rounded-xl text-slate-600 hover:text-red-700 hover:bg-red-50 text-xs font-semibold transition-colors cursor-pointer"
            >
              <LogOut className="w-3.5 h-3.5" />
              <span>{t.logout}</span>
            </button>
          </div>
        </aside>

        {/* MAIN CONTENT WORKSPACE */}
        <main className="flex-1 p-4 sm:p-6 lg:p-8 max-w-7xl mx-auto w-full">
          <Outlet context={{ lang, setLang, t }} />
        </main>
      </div>

      {/* Global Help Modal */}
      <HelpModal isOpen={isHelpOpen} onClose={() => setIsHelpOpen(false)} currentLang={lang} />
    </div>
  );
}
