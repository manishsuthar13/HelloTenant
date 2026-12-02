import React from 'react';
import { Link, useLocation } from 'react-router-dom';
import {
  LayoutDashboard,
  Building2,
  Users,
  IndianRupee,
  Zap,
  LogOut,
  Box,
  Receipt,
  BarChart3,
  Settings,
  UserCog,
  Activity,
  CreditCard,
  Layers,
  Home,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';

type NavItem = { path: string; label: string; icon: React.ElementType };
type NavSection = { title?: string; items: NavItem[] };

const ADMIN_NAV: NavSection[] = [
  { items: [{ path: '/admin', label: 'Dashboard', icon: LayoutDashboard }] },
  {
    title: 'Customers',
    items: [
      { path: '/admin/users', label: 'Users', icon: UserCog },
      { path: '/admin/subscriptions', label: 'Subscriptions', icon: CreditCard },
      { path: '/admin/plans', label: 'Plans', icon: Layers },
    ],
  },
  {
    title: 'Platform',
    items: [
      { path: '/admin/properties', label: 'Properties', icon: Building2 },
      { path: '/admin/tenants', label: 'Tenants', icon: Home },
    ],
  },
  {
    title: 'Insights',
    items: [
      { path: '/admin/reports', label: 'Reports', icon: BarChart3 },
      { path: '/admin/activity', label: 'Activity', icon: Activity },
    ],
  },
  { items: [{ path: '/settings', label: 'Settings', icon: Settings }] },
];

const OWNER_NAV: NavSection[] = [
  {
    items: [
      { path: '/', label: 'Dashboard', icon: LayoutDashboard },
      { path: '/properties', label: 'Properties', icon: Building2 },
      { path: '/tenants', label: 'Tenants', icon: Users },
      { path: '/payments', label: 'Payments & Fees', icon: IndianRupee },
      { path: '/expenses', label: 'Expenses', icon: Receipt },
      { path: '/electricity', label: 'Electricity', icon: Zap },
      { path: '/inventory', label: 'Inventory', icon: Box },
      { path: '/reports', label: 'Reports', icon: BarChart3 },
      { path: '/settings', label: 'Settings', icon: Settings },
    ],
  },
];

const Sidebar: React.FC<{ isOpen: boolean; onClose: () => void }> = ({ isOpen, onClose }) => {
  const location = useLocation();
  const { logout, user, isImpersonating } = useAuth();
  const sections = user?.role === 'admin' ? ADMIN_NAV : OWNER_NAV;
  const isActive = (path: string) => location.pathname === path;

  return (
    <>
      {/* Mobile overlay */}
      <div
        className={`fixed inset-0 bg-black bg-opacity-50 z-20 lg:hidden transition-opacity duration-300 ${isOpen ? 'opacity-100' : 'opacity-0 pointer-events-none'}`}
        onClick={onClose}
      />

      <aside
        className={`fixed inset-y-0 left-0 z-30 w-64 bg-white border-r border-slate-200 flex flex-col transform transition-transform duration-300 ease-in-out lg:translate-x-0 lg:static lg:inset-0 print:hidden ${
          isOpen ? 'translate-x-0' : '-translate-x-full'
        }`}
      >
        <div className="flex items-center h-16 bg-primary-600 shadow-sm px-5 shrink-0">
          <img src="/logo.svg" alt="HelloTenant" className="h-8" />
        </div>

        {user?.role === 'admin' && (
          <div className="px-5 pt-4 pb-1">
            <span className="text-[11px] font-semibold uppercase tracking-wider text-primary-700 bg-primary-50 rounded px-2 py-0.5">Admin console</span>
          </div>
        )}

        <nav className="flex-1 overflow-y-auto px-3 py-3 space-y-4">
          {sections.map((section, i) => (
            <div key={i}>
              {section.title && <p className="px-3 mb-1 text-[11px] font-semibold uppercase tracking-wider text-slate-400">{section.title}</p>}
              <div className="space-y-0.5">
                {section.items.map((item) => {
                  const Icon = item.icon;
                  const active = isActive(item.path);
                  return (
                    <Link
                      key={item.path}
                      to={item.path}
                      onClick={onClose}
                      className={`flex items-center px-3 py-2.5 text-sm font-medium rounded-md transition-colors ${
                        active ? 'bg-primary-50 text-primary-700' : 'text-slate-600 hover:bg-slate-50 hover:text-slate-900'
                      }`}
                    >
                      <Icon className={`mr-3 h-5 w-5 ${active ? 'text-primary-600' : 'text-slate-400'}`} />
                      {item.label}
                    </Link>
                  );
                })}
              </div>
            </div>
          ))}
        </nav>

        <div className="p-3 border-t border-slate-200 shrink-0">
          <button
            onClick={logout}
            title={isImpersonating ? 'Signs out of both this account and your admin session' : undefined}
            className="flex items-center w-full px-3 py-2 text-sm font-medium text-rose-600 rounded-md hover:bg-rose-50 transition-colors"
          >
            <LogOut className="mr-3 h-5 w-5" />
            Sign out
          </button>
        </div>
      </aside>
    </>
  );
};

export default Sidebar;
