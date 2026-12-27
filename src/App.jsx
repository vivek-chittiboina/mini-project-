import React from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { AuthProvider } from './context/AuthContext';
import ProtectedRoute from './components/ProtectedRoute';
import Layout from './components/Layout';
import Login from './pages/Login';
import Register from './pages/Register';
import Dashboard from './pages/Dashboard';
import EnrollFace from './pages/EnrollFace';
import Attendance from './pages/Attendance';
import History from './pages/History';

function ProtectedPage({ children }) {
  return (
    <ProtectedRoute>
      <Layout>{children}</Layout>
    </ProtectedRoute>
  );
}

export default function App() {
  return (
    <AuthProvider>
      <BrowserRouter>
        <Routes>
          {/* Public Routes */}
          <Route path="/login" element={<Login />} />
          <Route path="/register" element={<Register />} />

          {/* Protected Routes */}
          <Route
            path="/dashboard"
            element={
              <ProtectedPage>
                <Dashboard />
              </ProtectedPage>
            }
          />
          <Route
            path="/enroll"
            element={
              <ProtectedPage>
                <EnrollFace />
              </ProtectedPage>
            }
          />
          <Route
            path="/enroll/:studentId"
            element={
              <ProtectedPage>
                <EnrollFace />
              </ProtectedPage>
            }
          />
          <Route
            path="/attendance"
            element={
              <ProtectedPage>
                <Attendance />
              </ProtectedPage>
            }
          />
          <Route
            path="/history"
            element={
              <ProtectedPage>
                <History />
              </ProtectedPage>
            }
          />

          {/* Default & Fallback Redirects */}
          <Route path="/" element={<Navigate to="/dashboard" replace />} />
          <Route path="*" element={<Navigate to="/dashboard" replace />} />
        </Routes>
      </BrowserRouter>
    </AuthProvider>
  );
}
