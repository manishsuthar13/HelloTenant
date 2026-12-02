import React, { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Users, CreditCard, IndianRupee, Activity, AlertCircle, Building2, ArrowRight, UserPlus } from 'lucide-react';
import { api } from '../../utils/api';
import { useAuth } from '../../context/AuthContext';
import {
  PageHeader,
  Stat,
  Card,
  BarChart,
  DonutChart,
  Loading,
  ErrorBox,
  Badge,
  SubStatus,
  UserCell,
  Empty,
  COLORS,
  SERIES_COLORS,
  inr,
  num,
  timeAgo,
  change,
} from '../../components/admin/ui';

const AdminDashboard: React.FC = () => {
  const { user } = useAuth();
  const navigate = useNavigate();
  const [data, setData] = useState<any>(null);
  const [error, setError] = useState('');

  const load = async () => {
    setError('');
    try {
      const res: any = await api.get('/admin/overview');
      setData(res.data);
    } catch (e: any) {
      setError(e.message || 'Failed to load dashboard');
    }
  };

  useEffect(() => {
    load();
  }, []);

  if (error) return <ErrorBox message={error} onRetry={load} />;
  if (!data) return <Loading />;

  const { owners, subscriptions: subs, revenue, planMix, signups, attention, recentSignups, portfolio } = data;
  const greeting = (() => {
    const h = new Date().getHours();
    return h < 12 ? 'Good morning' : h < 17 ? 'Good afternoon' : 'Good evening';
  })();

  return (
    <div className="space-y-6">
      <PageHeader
        title={`${greeting}, ${user?.name?.split(' ')[0] || 'Admin'}`}
        subtitle="Here's how HelloTenant is doing today."
        actions={
          <Link
            to="/admin/users?new=1"
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-md text-sm font-medium text-white bg-primary-600 hover:bg-primary-700 shadow-sm"
          >
            <UserPlus className="h-4 w-4" />
            Add owner
          </Link>
        }
      />

      {/* Headline numbers: each answers a different question */}
      <div className="grid grid-cols-2 xl:grid-cols-4 gap-4">
        <Stat
          label="Property owners"
          icon={Users}
          tone="brand"
          value={num(owners.total)}
          hint={`${owners.newThisMonth} joined this month`}
          delta={change(owners.newThisMonth, owners.newLastMonth)}
          deltaLabel="new vs last month"
        />
        <Stat
          label="Paying owners"
          icon={CreditCard}
          tone="good"
          value={num(subs.paying)}
          hint={`${subs.payingPct}% of owners · ${subs.trial} on trial`}
          help="Owners on a paid plan whose subscription is active right now."
        />
        <Stat
          label="Monthly recurring revenue"
          icon={IndianRupee}
          tone="good"
          value={inr(revenue.mrr)}
          hint={`${inr(revenue.arr)} a year at this rate`}
          help="What active paid subscriptions bring in per month. Yearly plans count as 1/12 of their price."
        />
        <Stat
          label="Collected this month"
          icon={IndianRupee}
          value={inr(revenue.thisMonth)}
          delta={change(revenue.thisMonth, revenue.lastMonth)}
          hint={!revenue.lastMonth ? `${inr(revenue.lastMonth)} last month` : undefined}
          help="Subscription payments recorded this calendar month."
        />
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        <Card title="Owners by plan" subtitle="Everyone with an account, by the plan they're on" className="lg:col-span-1">
          <DonutChart
            centerLabel="owners"
            items={planMix.map((p: any, i: number) => ({
              label: p.name,
              value: p.owners,
              color: p.paid ? SERIES_COLORS[i % SERIES_COLORS.length] : COLORS.slate,
            }))}
          />
        </Card>
        <Card title="New owners" subtitle="Sign-ups per month, by whether they chose a paid plan" className="lg:col-span-2">
          <BarChart
            stacked
            data={signups}
            xKey="month"
            series={[
              { key: 'paid', label: 'Paid plan', color: COLORS.blue },
              { key: 'free', label: 'Free plan', color: COLORS.slate },
            ]}
          />
        </Card>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-5 gap-4">
        <Card
          title="Needs your attention"
          subtitle="Paid subscriptions that are ending soon or have lapsed"
          className="lg:col-span-3"
          bodyClassName="px-5 pb-4 pt-2"
          actions={
            <Link to="/admin/subscriptions" className="text-xs font-medium text-primary-600 hover:text-primary-700 inline-flex items-center gap-1">
              All subscriptions <ArrowRight className="h-3 w-3" />
            </Link>
          }
        >
          {!attention.length ? (
            <Empty>Nothing needs attention. All paid subscriptions are current.</Empty>
          ) : (
            <ul className="divide-y divide-slate-100">
              {attention.map((a: any) => (
                <li key={a._id} className="py-2.5 flex items-center justify-between gap-3">
                  <UserCell name={a.name} email={a.email} />
                  <div className="flex items-center gap-2 shrink-0">
                    <span className="text-xs text-slate-500 hidden sm:inline">{a.plan}</span>
                    <Badge tone={a.status === 'expired' ? 'red' : a.status === 'trial' ? 'violet' : 'amber'}>{a.reason}</Badge>
                    <button
                      onClick={() => navigate(`/admin/subscriptions?owner=${a._id}`)}
                      className="text-xs font-medium text-primary-600 hover:text-primary-700"
                    >
                      Manage
                    </button>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </Card>

        <div className="lg:col-span-2 space-y-4">
          <Card title="Account health">
            <dl className="grid grid-cols-2 gap-4 text-sm">
              <div>
                <dt className="text-slate-500 flex items-center gap-1.5">
                  <Activity className="h-3.5 w-3.5" /> Active in last 30 days
                </dt>
                <dd className="text-xl font-semibold text-slate-900 tabular-nums">{num(owners.active30d)}</dd>
              </div>
              <div>
                <dt className="text-slate-500 flex items-center gap-1.5">
                  <AlertCircle className="h-3.5 w-3.5" /> Not seen in 30 days
                </dt>
                <dd className={`text-xl font-semibold tabular-nums ${owners.notActive30d ? 'text-amber-700' : 'text-slate-900'}`}>
                  {num(owners.notActive30d)}
                </dd>
              </div>
              <div>
                <dt className="text-slate-500">Lapsed subscriptions</dt>
                <dd className="text-xl font-semibold text-slate-900 tabular-nums">{num(subs.expired + subs.cancelled)}</dd>
              </div>
              <div>
                <dt className="text-slate-500">Deactivated accounts</dt>
                <dd className="text-xl font-semibold text-slate-900 tabular-nums">{num(owners.inactiveAccounts)}</dd>
              </div>
            </dl>
          </Card>

          <Card title="On the platform">
            <div className="flex items-center gap-3">
              <span className="rounded-lg p-2 bg-primary-50 text-primary-600">
                <Building2 className="h-5 w-5" />
              </span>
              <p className="text-sm text-slate-600">
                <span className="font-semibold text-slate-900">{num(portfolio.properties)}</span> properties with{' '}
                <span className="font-semibold text-slate-900">{num(portfolio.units)}</span> units, housing{' '}
                <span className="font-semibold text-slate-900">{num(portfolio.activeTenants)}</span> tenants
                <span className="text-slate-500"> ({portfolio.occupancyPct}% occupied)</span>.
              </p>
            </div>
            <Link to="/admin/reports?tab=portfolio" className="mt-3 inline-flex items-center gap-1 text-xs font-medium text-primary-600 hover:text-primary-700">
              Rental portfolio report <ArrowRight className="h-3 w-3" />
            </Link>
          </Card>
        </div>
      </div>

      <Card
        title="Latest sign-ups"
        bodyClassName="px-5 pb-3 pt-2"
        actions={
          <Link to="/admin/users" className="text-xs font-medium text-primary-600 hover:text-primary-700 inline-flex items-center gap-1">
            All users <ArrowRight className="h-3 w-3" />
          </Link>
        }
      >
        {!recentSignups.length ? (
          <Empty>No owners yet. Add your first owner to get started.</Empty>
        ) : (
          <ul className="grid sm:grid-cols-2 lg:grid-cols-3 gap-x-6 divide-y sm:divide-y-0 divide-slate-100">
            {recentSignups.map((o: any) => (
              <li key={o._id} className="py-2.5 flex items-center justify-between gap-3 min-w-0">
                <UserCell name={o.name} email={`${o.plan} · joined ${timeAgo(o.createdAt)}`} />
                <SubStatus status={o.status} />
              </li>
            ))}
          </ul>
        )}
      </Card>
    </div>
  );
};

export default AdminDashboard;
