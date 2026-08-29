import React from 'react';
import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import LoginPage from './pages/auth/login';
import ProfileCompletion from './pages/auth/profilecompletion';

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

          {/* Catch-all redirect to login */}
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </div>
    </BrowserRouter>
  );
}

export default App;
