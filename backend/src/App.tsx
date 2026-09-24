/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React from 'react';
import { BrowserRouter, Routes, Route, Navigate } from 'react-router';
import Login from './pages/Login';
import PublicResults from './pages/PublicResults';
import AdminDashboard from './pages/AdminDashboard';
import ExamBuilder from './pages/ExamBuilder';
import StudentDashboard from './pages/StudentDashboard';
import ExamRoom from './pages/ExamRoom';
import AppWrapper from './components/AppWrapper';
import { getAuthUser } from './utils';

import { Toaster } from 'react-hot-toast';

const ProtectedRoute = ({ children, allowedRole }: { children: React.ReactNode, allowedRole: string }) => {
  const user = getAuthUser();
  if (!user) return <Navigate to="/" replace />;
  const isUserAdmin = user?.role === 'admin' || user?.role === 'SuperAdmin' || (!!user?.email && !user?.enrollment_number);
  const currentRoleType = isUserAdmin ? 'admin' : 'student';
  if (currentRoleType !== allowedRole) {
    return <Navigate to={isUserAdmin ? '/admin' : '/student'} replace />;
  }
  return <>{children}</>;
};

export default function App() {
  // Force reload
  return (
    <BrowserRouter>
      <AppWrapper>
      <Toaster 
        position="top-right" 
        toastOptions={{
          success: {
            style: {
              background: '#10b981',
              color: '#fff',
            },
            iconTheme: {
              primary: '#fff',
              secondary: '#10b981',
            },
          },
          error: {
            style: {
              background: '#ef4444',
              color: '#fff',
            },
            iconTheme: {
              primary: '#fff',
              secondary: '#ef4444',
            },
          },
        }}
      />
      <Routes>
        <Route path="/" element={<Login />} />
        <Route path="/results" element={<PublicResults />} />
        
        {/* Admin Routes */}
        <Route path="/admin" element={
          <ProtectedRoute allowedRole="admin">
            <AdminDashboard />
          </ProtectedRoute>
        } />
        <Route path="/admin/exam/:id" element={
          <ProtectedRoute allowedRole="admin">
            <ExamBuilder />
          </ProtectedRoute>
        } />

        {/* Student Routes */}
        <Route path="/student" element={
          <ProtectedRoute allowedRole="student">
            <StudentDashboard />
          </ProtectedRoute>
        } />
        <Route path="/student/exam/:id" element={
          <ProtectedRoute allowedRole="student">
            <AppWrapper><ExamRoom /></AppWrapper>
          </ProtectedRoute>
        } />
              <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
          </AppWrapper>
    </BrowserRouter>
  );
}
