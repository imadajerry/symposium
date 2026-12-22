import React, { useState } from 'react';
import { AuthProvider, DataProvider, useAuth } from './context';
import { Dashboard, LoginPage, AdminDashboard } from './pages';
import { Logo, Spinner } from './components/ui';
import './index.css';

// Protected route wrapper
const AppContent: React.FC = () => {
  const { user, isAuthenticated, isLoading } = useAuth();
  const [currentView, setCurrentView] = useState<'dashboard' | 'admin'>('dashboard');

  if (isLoading) {
    return (
      <div className="min-h-screen flex flex-col items-center justify-center gap-4">
        <Logo size="lg" />
        <Spinner />
      </div>
    );
  }

  if (!isAuthenticated) {
    return <LoginPage />;
  }

  if (currentView === 'admin' && user?.role === 'admin') {
    return <AdminDashboard onBack={() => setCurrentView('dashboard')} />;
  }

  return (
    <DataProvider>
      <Dashboard onAdminClick={() => setCurrentView('admin')} />
    </DataProvider>
  );
};

function App() {
  return (
    <AuthProvider>
      <AppContent />
    </AuthProvider>
  );
}

export default App;
