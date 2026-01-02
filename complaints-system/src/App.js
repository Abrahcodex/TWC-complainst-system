import React from 'react';
import { BrowserRouter as Router, Routes, Route, Navigate } from 'react-router-dom';
import { AuthProvider } from './contexts/AuthContext';
import Login from './components/auth/Login';
import SignUp from './components/auth/SignUp';
import ForgotPassword from './components/auth/ForgotPassword';
import HRDashboard from './components/dashboard/HRDashboard';
import DepartmentDashboard from './components/dashboard/DepartmentDashboard';
import ProtectedRoute from './components/auth/ProtectedRoute';
import LodgeDashboard from './components/dashboard/LodgeDashboard';

function App() {
  return (
    <AuthProvider>
      <Router>
        <div className="min-h-screen bg-gray-50">
          <Routes>
            <Route path="/login" element={<Login />} />
            <Route path="/signup" element={<SignUp />} />
            <Route path="/forgot-password" element={<ForgotPassword />} />
            <Route path="/staff-dashboard" element={
              <ProtectedRoute userType="staff">
                <LodgeDashboard />
              </ProtectedRoute>
            } />
            <Route path="/hr-dashboard" element={
              <ProtectedRoute userType="hr">
                <HRDashboard />
              </ProtectedRoute>
            } />
            <Route path="/department/:dept" element={
              <ProtectedRoute userType="hr">
                <DepartmentDashboard />
              </ProtectedRoute>
            } />
            <Route path="/lodge-dashboard" element={
              <ProtectedRoute userType="staff">
                <Navigate to="/staff-dashboard" replace />
              </ProtectedRoute>
            } />
            <Route path="/" element={<Navigate to="/login" replace />} />
          </Routes>
    </div>
      </Router>
    </AuthProvider>
  );
}

export default App;
