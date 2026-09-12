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

function App() {
  // Callback when profile is completed and submitted
  const handleProfileSubmit = (profilePayload) => {
    console.log('🚀 Profile Payload Ready for Backend API:', profilePayload);
  };

  return (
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
  );
}

export default App;
