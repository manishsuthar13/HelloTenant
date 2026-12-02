import React from 'react';
import { HashRouter as Router, Routes, Route, Navigate } from 'react-router-dom';
import { AuthProvider, useAuth } from './context/AuthContext';
import { ToastProvider } from './components/Toast';
import Login from './pages/Login';
import Dashboard from './pages/Dashboard';
import Properties from './pages/Properties';
import Tenants from './pages/Tenants';
import Payments from './pages/Payments';
import Expenses from './pages/Expenses';
import Electricity from './pages/Electricity';
import Inventory from './pages/Inventory';
import Reports from './pages/Reports';
import Settings from './pages/Settings';
import AdminDashboard from './pages/admin/AdminDashboard';
import AdminUsers from './pages/admin/AdminUsers';
import AdminSubscriptions from './pages/admin/AdminSubscriptions';
import AdminPlans from './pages/admin/AdminPlans';
import AdminProperties from './pages/admin/AdminProperties';
import AdminTenants from './pages/admin/AdminTenants';
import AdminActivity from './pages/admin/AdminActivity';
import AdminReports from './pages/admin/AdminReports';
import Layout from './components/Layout';


type Access = 'any' | 'owner' | 'admin';

const ProtectedRoute: React.FC<{ children: React.ReactNode; access?: Access }> = ({ children, access = 'any' }) => {
  const { user, isAuthenticated, isLoading } = useAuth();

  if (isLoading) {
    return (
      <div className="flex items-center justify-center min-h-screen">
        <div className="text-lg">Loading...</div>
      </div>
    );
  }

  if (!isAuthenticated) {
    return <Navigate to="/login" replace />;
  }

  // Admin accounts have no property data of their own; owners can't see admin pages.
  if (access === 'owner' && user?.role === 'admin') return <Navigate to="/admin" replace />;
  if (access === 'admin' && user?.role !== 'admin') return <Navigate to="/" replace />;

  return <Layout>{children}</Layout>;
};

const ownerPages: [string, React.ReactNode][] = [
  ['/', <Dashboard />],
  ['/properties', <Properties />],
  ['/tenants', <Tenants />],
  ['/payments', <Payments />],
  ['/expenses', <Expenses />],
  ['/electricity', <Electricity />],
  ['/inventory', <Inventory />],
  ['/reports', <Reports />],
];

const adminPages: [string, React.ReactNode][] = [
  ['/admin', <AdminDashboard />],
  ['/admin/users', <AdminUsers />],
  ['/admin/subscriptions', <AdminSubscriptions />],
  ['/admin/plans', <AdminPlans />],
  ['/admin/properties', <AdminProperties />],
  ['/admin/tenants', <AdminTenants />],
  ['/admin/activity', <AdminActivity />],
  ['/admin/reports', <AdminReports />],
];

const AppRoutes = () => {
  return (
    <Routes>
      <Route path="/login" element={<Login />} />

      {ownerPages.map(([path, el]) => (
        <React.Fragment key={path}>
          <Route path={path} element={<ProtectedRoute access="owner">{el}</ProtectedRoute>} />
        </React.Fragment>
      ))}

      {adminPages.map(([path, el]) => (
        <React.Fragment key={path}>
          <Route path={path} element={<ProtectedRoute access="admin">{el}</ProtectedRoute>} />
        </React.Fragment>
      ))}

      <Route path="/settings" element={<ProtectedRoute><Settings /></ProtectedRoute>} />
      <Route path="/owners" element={<Navigate to="/admin/users" replace />} />
      <Route path="/admin/usage" element={<Navigate to="/admin/activity" replace />} />
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
};

const App: React.FC = () => {
  return (
    <ToastProvider>
      <AuthProvider>
        <Router>
          <AppRoutes />
        </Router>
      </AuthProvider>
    </ToastProvider>
  );
};

export default App;