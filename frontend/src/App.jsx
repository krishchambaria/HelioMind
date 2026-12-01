import { useState, useCallback, useEffect } from 'react';
import { Navigate, Route, Routes, useLocation } from 'react-router-dom';

import { useAuth } from './hooks/useAuth';
import ProtectedRoute from './authentication/ProtectedRoute';
import PublicOnlyRoute from './authentication/PublicOnlyRoute';
import MainLayout from './layouts/MainLayout';

import Dashboard from './pages/Dashboard';
import ForgotPassword from './pages/ForgotPassword';
import LiveMonitoring from './pages/LiveMonitoring';
import Landing from './pages/Landing';
import Login from './pages/Login';
import Prediction from './pages/Prediction';
import Profile from './pages/Profile';
import Register from './pages/Register';
import ResetPassword from './pages/ResetPassword';

// Solar Loading Screen
import SolarLoader from './components/SolarLoader/SolarLoader';

export default function App() {
  const { user, loading: authLoading } = useAuth();
  const { pathname } = useLocation();

  // The intro is only for a logged-out visitor who lands on "/". It is never
  // shown on a protected URL, and never before the Supabase session is restored.
  const [introPending, setIntroPending] = useState(() => window.location.pathname === '/');

  useEffect(() => {
    if (!authLoading && (user || pathname !== '/')) setIntroPending(false);
  }, [authLoading, user, pathname]);

  const loading = introPending && !authLoading && !user;

  const handleLoadingComplete = useCallback(() => {
    setIntroPending(false);
  }, []);

  return (
    <>
      {/* Existing HelioMind Website */}
      <div className={loading ? 'app-hidden' : 'app-visible'}>
        <Routes>
          <Route element={<PublicOnlyRoute />}>
            <Route path="/" element={<Landing />} />
            <Route path="/login" element={<Login />} />
            <Route path="/register" element={<Register />} />
            <Route path="/forgot-password" element={<ForgotPassword />} />
          </Route>

          <Route path="/reset-password" element={<ResetPassword />} />

          <Route element={<ProtectedRoute />}>
            <Route element={<MainLayout />}>
              <Route path="/dashboard" element={<Dashboard />} />
              <Route path="/live-monitoring" element={<LiveMonitoring />} />
              <Route path="/prediction" element={<Prediction />} />
              <Route path="/profile" element={<Profile />} />
            </Route>
          </Route>

          <Route path="*" element={<Navigate to="/dashboard" replace />} />
        </Routes>
      </div>

      {/* 3D Solar Loading Screen */}
      {loading && (
        <SolarLoader onComplete={handleLoadingComplete} />
      )}
    </>
  );
}