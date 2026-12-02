import React, { useState, useEffect } from 'react';
import { Users, Building2, IndianRupee, AlertTriangle, TrendingUp, TrendingDown, Zap } from 'lucide-react';
import { formatCurrency } from '../utils';
import { useAuth } from '../context/AuthContext';
import { useNavigate } from 'react-router-dom';
import { api } from '../utils/api';

interface DashboardStats {
  monthlyRental: number;
  activeTenants: number;
  totalProperties: number;
  totalIncome: number;
  totalExpenses: number;
  netProfit: number;
  overdueRent: number;
  incomingDueNext7Days: {
    tenantName: string;
    roomNumber: string;
    amount: number;
    dueDate: string;
  }[];
  incomingDueNext7DaysTotal?: number;
  vacancyData: Array<{
    _id: string;
    name: string;
    vacancy: number;
    totalUnits: number;
  }>;
  electricityStats: {
    totalUnits: number;
    pendingBills: number;
  };
}

const Dashboard: React.FC = () => {
  const navigate = useNavigate();
  const { user, logout } = useAuth();
  const [stats, setStats] = useState<DashboardStats | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    const fetchDashboardData = async () => {
      try {
        setLoading(true);
        const response = await api.get('/dashboard/stats');
        
        if (response.success && response.data) {
          setStats(response.data);
        } else {
          throw new Error(response.message || 'Failed to load dashboard');
        }
      } catch (err: any) {
        console.error('Dashboard error:', err);
        setError(err.message || 'Failed to load dashboard data');
      } finally {
        setLoading(false);
      }
    };

    if (user) {
      fetchDashboardData();
    }
  }, [user]);

  // Refresh data every 5 minutes
  useEffect(() => {
    const interval = setInterval(() => {
      if (user && !loading) {
        // Trigger re-fetch
        window.location.reload();
      }
    }, 5 * 60 * 1000);

    return () => clearInterval(interval);
  }, [user, loading]);

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <div className="text-lg text-slate-600">Loading dashboard...</div>
      </div>
    );
  }

  if (error) {
    return (
      <div className="min-h-screen flex flex-col items-center justify-center p-8">
        <div className="text-rose-600 mb-4">⚠️ {error}</div>
        <button 
          onClick={() => window.location.reload()}
          className="px-4 py-2 bg-rose-600 text-white rounded-lg hover:bg-rose-700"
        >
          Retry
        </button>
      </div>
    );
  }

  if (!stats) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <div className="text-slate-600">No data available</div>
      </div>
    );
  }

  // Destructure stats for easy access
  const {
    monthlyRental,
    activeTenants,
    totalProperties,
    totalIncome,
    totalExpenses,
    netProfit,
    overdueRent,
    incomingDueNext7Days,
    incomingDueNext7DaysTotal,
    vacancyData,
    electricityStats
  } = stats;

  // Calculate occupancy from vacancy data
  const totalUnits = vacancyData.reduce((sum, prop) => sum + prop.totalUnits, 0);
  const totalVacancy = vacancyData.reduce((sum, prop) => sum + prop.vacancy, 0);
  const occupancyRate = totalUnits > 0 ? Math.round(((totalUnits - totalVacancy) / totalUnits) * 100) : 0;

  return (
    <div className="space-y-6">
      <div className="flex justify-between items-center">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">
            Welcome back, <span className="text-primary-600">{user?.name}</span>!
          </h1>
        </div>
      </div>

      {/* Stats Grid - BACKEND DATA */}
      <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-4">
        {/* Total Monthly Rent */}
        <div className="bg-white overflow-hidden shadow rounded-lg">
          <div className="p-5">
            <div className="flex items-center">
              <div className="flex-shrink-0">
                <IndianRupee className="h-6 w-6 text-emerald-600" />
              </div>
              <div className="ml-5 w-0 flex-1">
                <dl>
                  <dt className="text-sm font-medium text-slate-500 truncate">Monthly Rental</dt>
                  <dd>
                    <div className="text-lg font-bold text-slate-900">
                      {formatCurrency(monthlyRental)}
                    </div>
                  </dd>
                </dl>
              </div>
            </div>
          </div>
          <div className="bg-emerald-50 px-5 py-3">
            <div className="text-sm text-emerald-700 flex items-center">
              <TrendingUp className="w-4 h-4 mr-1" />
              <span>Active tenants rent</span>
            </div>
          </div>
        </div>

        {/* Active Tenants */}
        <div className="bg-white overflow-hidden shadow rounded-lg">
          <div className="p-5">
            <div className="flex items-center">
              <div className="flex-shrink-0">
                <Users className="h-6 w-6 text-primary-600" />
              </div>
              <div className="ml-5 w-0 flex-1">
                <dl>
                  <dt className="text-sm font-medium text-slate-500 truncate">Active Tenants</dt>
                  <dd>
                    <div className="text-lg font-bold text-slate-900">{activeTenants}</div>
                  </dd>
                </dl>
              </div>
            </div>
          </div>
          <div className="bg-primary-50 px-5 py-3">
            <div className="text-sm text-primary-700">
              {occupancyRate}% Occupancy ({totalUnits - totalVacancy}/{totalUnits} units)
            </div>
          </div>
        </div>

        {/* Overdue */}
        <div className="bg-white overflow-hidden shadow rounded-lg border-l-4 border-rose-500">
          <div className="p-5">
            <div className="flex items-center">
              <div className="flex-shrink-0">
                <AlertTriangle className="h-6 w-6 text-rose-600" />
              </div>
              <div className="ml-5 w-0 flex-1">
                <dl>
                  <dt className="text-sm font-medium text-slate-500 truncate">Overdue Rent</dt>
                  <dd>
                    <div className="text-lg font-bold text-rose-600">
                      {formatCurrency(overdueRent)}
                    </div>
                  </dd>
                </dl>
              </div>
            </div>
          </div>
          <div className="bg-rose-50 px-5 py-3">
            <div className="text-sm text-rose-700">
              Past due payments
            </div>
          </div>
        </div>

        {/* Properties */}
        <div className="bg-white overflow-hidden shadow rounded-lg">
          <div className="p-5">
            <div className="flex items-center">
              <div className="flex-shrink-0">
                <Building2 className="h-6 w-6 text-indigo-600" />
              </div>
              <div className="ml-5 w-0 flex-1">
                <dl>
                  <dt className="text-sm font-medium text-slate-500 truncate">Total Properties</dt>
                  <dd>
                    <div className="text-lg font-bold text-slate-900">{totalProperties}</div>
                  </dd>
                </dl>
              </div>
            </div>
          </div>
          <div className="bg-indigo-50 px-5 py-3">
            <div className="text-sm text-indigo-700">
              Active properties
            </div>
          </div>
        </div>
      </div>

      {/* Financial Summary */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-5">
        <div className="bg-white overflow-hidden shadow rounded-lg">
          <div className="p-5">
            <div className="flex items-center">
              <div className="flex-shrink-0">
                <TrendingUp className="h-6 w-6 text-emerald-600" />
              </div>
              <div className="ml-5 w-0 flex-1">
                <dl>
                  <dt className="text-sm font-medium text-slate-500 truncate">Total Income</dt>
                  <dd>
                    <div className="text-lg font-bold text-slate-900">
                      {formatCurrency(totalIncome)}
                    </div>
                  </dd>
                </dl>
              </div>
            </div>
          </div>
        </div>

        <div className="bg-white overflow-hidden shadow rounded-lg">
          <div className="p-5">
            <div className="flex items-center">
              <div className="flex-shrink-0">
                <TrendingDown className="h-6 w-6 text-rose-600" />
              </div>
              <div className="ml-5 w-0 flex-1">
                <dl>
                  <dt className="text-sm font-medium text-slate-500 truncate">Total Expenses</dt>
                  <dd>
                    <div className="text-lg font-bold text-slate-900">
                      {formatCurrency(totalExpenses)}
                    </div>
                  </dd>
                </dl>
              </div>
            </div>
          </div>
        </div>

        <div className="bg-white overflow-hidden shadow rounded-lg">
          <div className="p-5">
            <div className="flex items-center">
              <div className="flex-shrink-0">
                <IndianRupee className="h-6 w-6 text-indigo-600" />
              </div>
              <div className="ml-5 w-0 flex-1">
                <dl>
                  <dt className="text-sm font-medium text-slate-500 truncate">Net Profit/Loss</dt>
                  <dd>
                    <div className={`text-lg font-bold ${netProfit >= 0 ? 'text-emerald-600' : 'text-rose-600'}`}>
                      {formatCurrency(netProfit)}
                    </div>
                  </dd>
                </dl>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Electricity Stats */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
        <div className="bg-white overflow-hidden shadow rounded-lg p-6">
          <div className="flex items-center">
            <Zap className="h-8 w-8 text-amber-600" />
            <div className="ml-4">
              <h3 className="text-lg font-medium text-slate-900">Electricity</h3>
              <p className="text-sm text-slate-500">Usage & Bills</p>
            </div>
          </div>
          <div className="mt-4 grid grid-cols-2 gap-4 text-sm">
            <div>
              <div className="font-bold text-slate-900">{electricityStats.totalUnits}</div>
              <div className="text-slate-500">Total Units</div>
            </div>
            <div>
              <div className="font-bold text-rose-600">{electricityStats.pendingBills}</div>
              <div className="text-slate-500">Pending Bills</div>
            </div>
          </div>
        </div>

        {/* Incoming Due */}
        <div className="bg-white overflow-hidden shadow rounded-lg p-6">
          <div className="flex items-center">
            <AlertTriangle className="h-8 w-8 text-amber-600" />
            <div className="ml-4">
              <h3 className="text-lg font-medium text-slate-900">Incoming Due (7 days)</h3>
              <p className="text-sm text-slate-500">Next payments</p>
            </div>
          </div>
          <div className="mt-4 space-y-2 text-sm">
            {incomingDueNext7Days.length === 0 && (
              <div className="text-slate-500">No rent due in the next 7 days.</div>
            )}
            {incomingDueNext7Days.slice(0, 5).map((p, idx) => (
              <div key={idx} className="flex justify-between">
                <div className="text-slate-900 font-medium">
                  {p.tenantName || '—'}{' '}
                  <span className="text-slate-500 text-xs">(Room {p.roomNumber || '-'})</span>
                </div>
                <div className="text-slate-900 font-semibold">
                  {formatCurrency(p.amount)}
                </div>
              </div>
            ))}
            {incomingDueNext7DaysTotal !== undefined && incomingDueNext7Days.length > 0 && (
              <div className="pt-2 border-t border-slate-200 flex justify-between text-xs text-slate-600">
                <span>Total</span>
                <span>{formatCurrency(incomingDueNext7DaysTotal)}</span>
              </div>
            )}
          </div>
        </div>

        {/* Quick Stats */}
        <div className="bg-white overflow-hidden shadow rounded-lg p-6">
          <h3 className="text-lg font-medium text-slate-900 mb-4">Property Vacancy</h3>
          <div className="space-y-2">
            {vacancyData.slice(0, 3).map((property) => (
              <div key={property._id} className="flex justify-between text-sm">
                <span className="text-slate-900 font-medium">{property.name}</span>
                <span className="text-slate-500">
                  {property.vacancy}/{property.totalUnits} vacant
                </span>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Quick Actions */}
      <div className="bg-white shadow rounded-lg p-6">
        <h3 className="text-lg font-medium text-slate-900 mb-4">Quick Actions</h3>
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
          <button 
            onClick={() => navigate('/tenants')}
            className="flex flex-col items-center justify-center p-4 bg-primary-50 rounded-lg hover:bg-primary-100 transition-colors group"
          >
            <Users className="h-8 w-8 text-primary-600 mb-2 group-hover:scale-110 transition-transform" />
            <span className="text-sm font-medium text-primary-700">Manage Tenants</span>
          </button>
          <button 
            onClick={() => navigate('/payments')}
            className="flex flex-col items-center justify-center p-4 bg-emerald-50 rounded-lg hover:bg-emerald-100 transition-colors group"
          >
            <IndianRupee className="h-8 w-8 text-emerald-600 mb-2 group-hover:scale-110 transition-transform" />
            <span className="text-sm font-medium text-emerald-700">Payments</span>
          </button>
          <button 
            onClick={() => navigate('/properties')}
            className="flex flex-col items-center justify-center p-4 bg-indigo-50 rounded-lg hover:bg-indigo-100 transition-colors group"
          >
            <Building2 className="h-8 w-8 text-indigo-600 mb-2 group-hover:scale-110 transition-transform" />
            <span className="text-sm font-medium text-indigo-700">Properties</span>
          </button>
          <button 
            onClick={() => navigate('/electricity')}
            className="flex flex-col items-center justify-center p-4 bg-amber-50 rounded-lg hover:bg-amber-100 transition-colors group"
          >
            <Zap className="h-8 w-8 text-amber-600 mb-2 group-hover:scale-110 transition-transform" />
            <span className="text-sm font-medium text-amber-700">Electricity</span>
          </button>
        </div>
      </div>
    </div>
  );
};

export default Dashboard;