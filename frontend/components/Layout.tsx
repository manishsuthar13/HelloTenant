import React, { useState } from 'react';
import { Menu, User, UserCheck, LogOut } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { api } from '../utils/api';
import Sidebar from './Sidebar';
import { useAuth } from '../context/AuthContext';

interface LayoutProps {
  children: React.ReactNode;
}

const Layout: React.FC<LayoutProps> = ({ children }) => {
  const [isSidebarOpen, setIsSidebarOpen] = useState(false);
  const [leaving, setLeaving] = useState(false);
  const { user, impersonator, isImpersonating, stopImpersonation } = useAuth();
  const navigate = useNavigate();

  const returnToAdmin = async () => {
    setLeaving(true);
    // Record the end of the session; switch back even if this call fails.
    await api.post('/auth/impersonation/stop', {}).catch(() => {});
    setLeaving(false);
    stopImpersonation();
    navigate('/admin', { replace: true });
  };

  return (
    <div className="flex h-screen bg-slate-50 overflow-hidden print:h-auto print:overflow-visible">
      <Sidebar isOpen={isSidebarOpen} onClose={() => setIsSidebarOpen(false)} />

      <div className="flex flex-col flex-1 w-0 overflow-hidden print:overflow-visible print:h-auto">
        {isImpersonating && (
          <div className="flex flex-wrap items-center justify-between gap-2 px-4 lg:px-8 py-2 bg-amber-400 text-amber-950 text-sm print:hidden">
            <span className="inline-flex items-center gap-2 min-w-0">
              <UserCheck className="h-4 w-4 shrink-0" />
              <span className="truncate">
                Viewing as <strong>{user?.name}</strong> ({user?.email}). Changes you make are saved to this account.
              </span>
            </span>
            <button
              type="button"
              onClick={returnToAdmin}
              disabled={leaving}
              className="inline-flex items-center gap-1.5 px-3 py-1 rounded-md bg-amber-950 text-amber-50 text-xs font-medium hover:bg-amber-900 disabled:opacity-60"
            >
              <LogOut className="h-3.5 w-3.5" />
              Return to {impersonator?.name || 'admin'}
            </button>
          </div>
        )}
        {/* Top Header */}
        <header className="flex items-center justify-between h-16 px-6 bg-white border-b border-slate-200 shadow-sm lg:px-8 print:hidden">
          <button
            className="p-2 -ml-2 text-slate-500 rounded-md lg:hidden hover:bg-slate-100"
            onClick={() => setIsSidebarOpen(true)}
          >
            <Menu className="w-6 h-6" />
          </button>

          <div className="flex justify-end w-full">
            <div className="flex items-center space-x-3">
              <div className="text-right hidden sm:block">
                <p className="text-sm font-medium text-slate-900">{user?.name}</p>
                <p className="text-xs text-slate-500">
                  {user?.role === 'admin' ? 'Administrator' : 'Property Owner'}
                </p>
              </div>
              <div className="w-8 h-8 bg-primary-100 rounded-full flex items-center justify-center text-primary-600">
                <User className="w-5 h-5" />
              </div>
            </div>
          </div>
        </header>

        {/* Main Content */}
        <main className="flex-1 overflow-y-auto p-4 lg:p-8 print:overflow-visible print:h-auto">
          {children}
        </main>
      </div>
    </div>
  );
};

export default Layout;