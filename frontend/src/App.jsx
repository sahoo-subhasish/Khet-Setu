import React from 'react';
import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import LoginPage from './pages/auth/login';
import ProfileCompletion from './pages/auth/profilecompletion';
import FarmerLayout from './pages/Farmer/FarmerLayout';
import FarmerProfile from './pages/Farmer/FarmerProfile';
import MyCrops from './pages/Farmer/MyCrops';
import DemandForecast from './pages/Farmer/DemandForecast';
import OrderStatus from './pages/Farmer/OrderStatus';
import DealerLayout from './pages/Dealer/DealerLayout';
import DealerProducts from './pages/Dealer/DealerProducts';
import DealerProductDetail from './pages/Dealer/DealerProductDetail';
import DealerCheckout from './pages/Dealer/DealerCheckout';
import DealerOrders from './pages/Dealer/DealerOrders';
import HubLayout from './pages/Hub/HubLayout';
import HubInventory from './pages/Hub/HubInventory';
import HubOrders from './pages/Hub/HubOrders';
import TransporterLayout from './pages/Transporter/TransporterLayout';
import TransporterDashboard from './pages/Transporter/TransporterDashboard';
import PastTrips from './pages/Transporter/PastTrips';
import TransporterEarnings from './pages/Transporter/TransporterEarnings';
import TransporterProfile from './pages/Transporter/TransporterProfile';

class ErrorBoundary extends React.Component {
  constructor(props) {
    super(props);
    this.state = { hasError: false, error: null };
  }

  static getDerivedStateFromError(error) {
    return { hasError: true, error };
  }

  componentDidCatch(error, errorInfo) {
    console.error('⚠️ KhetSetu UI Error Boundary Caught An Error:', error, errorInfo);
  }

  handleReload = () => {
    try {
      const keysToSanitize = ['khetsetu_seller_orders_cache', 'khetsetu_dealer_orders'];
      keysToSanitize.forEach((k) => {
        const val = localStorage.getItem(k);
        if (val) {
          try {
            const parsed = JSON.parse(val);
            if (!Array.isArray(parsed)) {
              localStorage.removeItem(k);
            }
          } catch (e) {
            localStorage.removeItem(k);
          }
        }
      });
    } catch (e) {}

    this.setState({ hasError: false, error: null });

    const currentPath = window.location.pathname;
    let userRole = '';
    try {
      const prof = localStorage.getItem('khetsetu_user_profile');
      if (prof) {
        const parsed = JSON.parse(prof);
        userRole = parsed.frontendRole || parsed.role || '';
      }
    } catch (e) {}

    if (currentPath.startsWith('/dealer') || currentPath.startsWith('/buyer') || ['dealer', 'individual_buyer', 'industrial_buyer'].includes(userRole)) {
      window.location.href = currentPath.startsWith('/dealer') ? currentPath : '/dealer/products';
    } else if (currentPath.startsWith('/hub') || userRole === 'hub') {
      window.location.href = currentPath.startsWith('/hub') ? currentPath : '/hub/inventory';
    } else {
      window.location.href = currentPath.startsWith('/farmer') ? currentPath : '/farmer/profile';
    }
  };

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen w-full flex items-center justify-center bg-[#f8faf8] p-6 font-sans">
          <div className="max-w-md w-full bg-white rounded-3xl p-6 sm:p-8 shadow-xl border border-slate-200 text-center space-y-4">
            <div className="w-14 h-14 rounded-2xl bg-emerald-50 text-emerald-700 border border-emerald-100 flex items-center justify-center mx-auto text-2xl font-bold shadow-2xs">
              🌾
            </div>
            <h2 className="text-xl sm:text-2xl font-black text-slate-900 tracking-tight">
              KhetSetu Dashboard
            </h2>
            <p className="text-xs sm:text-sm text-slate-500 leading-relaxed font-medium">
              A temporary display update occurred. Click below to refresh your session cleanly.
            </p>
            {this.state.error?.message && (
              <p className="text-[11px] font-mono text-amber-700 bg-amber-50 p-2 rounded-xl border border-amber-200 truncate">
                {this.state.error.message}
              </p>
            )}
            <div className="pt-2">
              <button
                onClick={this.handleReload}
                className="w-full py-3.5 px-6 rounded-2xl bg-[#2e7d32] hover:bg-[#236026] text-white font-bold text-sm shadow-md shadow-emerald-900/20 transition-all cursor-pointer"
              >
                Reload Dashboard
              </button>
            </div>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}

function App() {
  // Callback when profile is completed and submitted
  const handleProfileSubmit = (profilePayload) => {
    console.log('🚀 Profile Payload Ready for Backend API:', profilePayload);
  };

  return (
    <ErrorBoundary>
      <BrowserRouter>
      <div className="w-full min-h-screen">
        <Routes>
          {/* Login & OTP Verification Route */}
          <Route path="/" element={<LoginPage />} />
          <Route path="/login" element={<LoginPage />} />

          {/* Profile Completion & Role Specific Forms Route */}
          <Route
            path="/profile-completion"
            element={<ProfileCompletion onProfileSubmit={handleProfileSubmit} accountName="KhetSetu" />}
          />
          {/* Fallback alias route */}
          <Route
            path="/role-selection"
            element={<ProfileCompletion onProfileSubmit={handleProfileSubmit} accountName="KhetSetu" />}
          />

          {/* Farmer & FPO Dashboard Routes with Sidebar Navigation */}
          <Route path="/farmer" element={<FarmerLayout />}>
            <Route index element={<Navigate to="/farmer/profile" replace />} />
            <Route path="profile" element={<FarmerProfile />} />
            <Route path="my-crops" element={<MyCrops />} />
            <Route path="demand-forecast" element={<DemandForecast />} />
            <Route path="orders" element={<OrderStatus />} />
          </Route>

          {/* Dealer & Buyer Dashboard Routes (2 Options: Products & My Orders) */}
          <Route path="/dealer" element={<DealerLayout />}>
            <Route index element={<Navigate to="/dealer/products" replace />} />
            <Route path="products" element={<DealerProducts />} />
            <Route path="product-detail" element={<DealerProductDetail />} />
            <Route path="checkout" element={<DealerCheckout />} />
            <Route path="orders" element={<DealerOrders />} />
            <Route path="profile" element={<Navigate to="/dealer/products" replace />} />
          </Route>

          {/* Aliases for core roles (Farmer/FPO -> Farmer Portal, Buyer -> Dealer Portal) */}
          <Route path="/fpo" element={<Navigate to="/farmer/profile" replace />} />
          <Route path="/fpo/*" element={<Navigate to="/farmer/profile" replace />} />
          <Route path="/buyer" element={<Navigate to="/dealer/products" replace />} />
          <Route path="/buyer/orders" element={<Navigate to="/dealer/orders" replace />} />
          <Route path="/buyer/products" element={<Navigate to="/dealer/products" replace />} />
          <Route path="/buyer/checkout" element={<Navigate to="/dealer/checkout" replace />} />
          <Route path="/buyer/*" element={<Navigate to="/dealer/products" replace />} />

          {/* Hub Manager Dashboard Routes (2 Options: Hub Inventory & Orders) */}
          <Route path="/hub" element={<HubLayout />}>
            <Route index element={<Navigate to="/hub/inventory" replace />} />
            <Route path="inventory" element={<HubInventory />} />
            <Route path="orders" element={<HubOrders />} />
          </Route>

          {/* Transporter Dashboard Routes */}
          <Route path="/transporter" element={<TransporterLayout />}>
            <Route index element={<TransporterDashboard />} />
            <Route path="trips" element={<PastTrips />} />
            <Route path="earnings" element={<TransporterEarnings />} />
            <Route path="profile" element={<TransporterProfile />} />
          </Route>

          {/* Aliases for Transporter and Hub Manager */}
          <Route path="/delivery" element={<Navigate to="/transporter" replace />} />
          <Route path="/delivery/*" element={<Navigate to="/transporter" replace />} />
          <Route path="/hubManager" element={<Navigate to="/hub/inventory" replace />} />
          <Route path="/hubManager/*" element={<Navigate to="/hub/inventory" replace />} />
          <Route path="/hub-manager" element={<Navigate to="/hub/inventory" replace />} />
          <Route path="/hub-manager/*" element={<Navigate to="/hub/inventory" replace />} />

          {/* Catch-all redirect to login */}
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </div>
    </BrowserRouter>
  </ErrorBoundary>
  );
}

export default App;
