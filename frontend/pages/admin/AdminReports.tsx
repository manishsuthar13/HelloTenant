import React, { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { IndianRupee, Users, Building2, RefreshCw } from 'lucide-react';
import { api } from '../../utils/api';
import {
  PageHeader,
  Card,
  Stat,
  Tabs,
  BarChart,
  DonutChart,
  BreakdownBars,
  Funnel,
  Progress,
  DataTable,
  ExportButton,
  Loading,
  ErrorBox,
  Badge,
  UserCell,
  Empty,
  COLORS,
  SERIES_COLORS,
  inr,
  inrShort,
  num,
} from '../../components/admin/ui';

type TabId = 'revenue' | 'engagement' | 'portfolio';
const TABS: TabId[] = ['revenue', 'engagement', 'portfolio'];

const useReport = (kind: TabId, active: boolean) => {
  const [data, setData] = useState<any>(null);
  const [error, setError] = useState('');
  const load = async () => {
    setError('');
    setData(null);
    try {
      const res: any = await api.get(`/admin/reports/${kind}`);
      setData(res.data);
    } catch (e: any) {
      setError(e.message || 'Failed to load report');
    }
  };
  useEffect(() => {
    if (active && !data) load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [active]);
  return { data, error, reload: load };
};

const Insight: React.FC<{ children: React.ReactNode }> = ({ children }) => (
  <p className="text-sm text-slate-600 bg-primary-50/60 border border-primary-100 rounded-lg px-4 py-3">{children}</p>
);

/* ---------------- Revenue ---------------- */

const RevenueReport: React.FC<{ d: any }> = ({ d }) => {
  const k = d.kpis;
  const last = d.monthly[d.monthly.length - 1];
  const upgrades12 = d.monthly.reduce((s: number, m: any) => s + m.upgrades, 0);
  const churn12 = d.monthly.reduce((s: number, m: any) => s + m.churned, 0);
  return (
    <div className="space-y-4">
      <Insight>
        {k.payingOwners
          ? <>
              {num(k.payingOwners)} of {num(k.totalOwners)} owners pay for HelloTenant ({k.conversionPct}%). They bring in{' '}
              <strong>{inr(k.mrr)}</strong> a month, about {inr(k.arpu)} each. Over the last 12 months {num(upgrades12)} owners upgraded to a paid plan and{' '}
              {num(churn12)} stopped paying.
            </>
          : <>No owner is paying yet. Move an owner to a paid plan from Subscriptions, then record their payment, to start tracking revenue.</>}
      </Insight>

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <Stat label="Monthly recurring revenue" value={inr(k.mrr)} tone="good" hint={`${inr(k.arr)} per year`} />
        <Stat label="Average per paying owner" value={inr(k.arpu)} hint="per month" help="MRR divided by the number of paying owners." />
        <Stat label="Collected in last 12 months" value={inr(k.revenue12m)} hint={`This month: ${inr(last?.revenue || 0)}`} />
        <Stat label="Collected all time" value={inr(k.lifetime)} hint={`${k.yearlyShare}% of payers are on yearly billing`} />
      </div>

      <Card title="Money collected per month" subtitle="Subscription payments recorded, last 12 months" actions={<ExportButton filename="revenue-by-month.csv" rows={d.monthly} />}>
        <BarChart data={d.monthly} xKey="month" format={inr} axisFormat={inrShort} series={[{ key: 'revenue', label: 'Collected', color: COLORS.green }]} />
      </Card>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <Card title="Upgrades vs. lost subscribers" subtitle="Owners who moved to a paid plan, and paid subscriptions that were cancelled or not renewed">
          <BarChart
            data={d.monthly}
            xKey="month"
            series={[
              { key: 'upgrades', label: 'Upgraded to paid', color: COLORS.blue },
              { key: 'churned', label: 'Stopped paying', color: COLORS.rose },
            ]}
          />
        </Card>
        <Card title="Where recurring revenue comes from" subtitle="Monthly value of active subscriptions, by plan">
          <DonutChart
            format={inr}
            centerLabel="per month"
            items={d.byPlan.filter((p: any) => p.mrr > 0).map((p: any, i: number) => ({ label: `${p.plan} (${p.payingOwners})`, value: p.mrr, color: SERIES_COLORS[i] }))}
          />
        </Card>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <Card title="Paid plans" bodyClassName="pt-3 pb-2">
          <DataTable
            rows={d.byPlan}
            rowKey={(r: any) => r.plan}
            empty="No paid plans"
            columns={[
              { key: 'plan', label: 'Plan', render: (r: any) => <span className="font-medium text-slate-900">{r.plan}</span> },
              { key: 'payingOwners', label: 'Paying owners', align: 'right' },
              { key: 'mrr', label: 'Monthly value', align: 'right', render: (r: any) => inr(r.mrr) },
              { key: 'revenue12m', label: 'Collected (12 mo)', align: 'right', render: (r: any) => inr(r.revenue12m) },
            ]}
          />
        </Card>
        <Card title="How owners pay you" subtitle="Last 12 months">
          <BreakdownBars
            format={inr}
            showShare
            color={COLORS.violet}
            items={d.byMethod.map((m: any) => ({ label: String(m.method).replace('_', ' '), value: m.total, sub: `${m.count} payment${m.count === 1 ? '' : 's'}` }))}
          />
        </Card>
      </div>
    </div>
  );
};

/* ---------------- Engagement ---------------- */

const EngagementReport: React.FC<{ d: any }> = ({ d }) => {
  const reachedRent = d.funnel[3]?.owners || 0;
  const dormant = d.segments[3].owners + d.segments[4].owners;
  return (
    <div className="space-y-4">
      <Insight>
        {d.totalOwners
          ? <>
              Of {num(d.totalOwners)} owners, <strong>{num(reachedRent)}</strong> have reached the point of collecting rent in HelloTenant.{' '}
              {dormant ? <>{num(dormant)} haven't been active in 90 days or have never signed in, so they may need a nudge.</> : <>Nobody has gone dormant.</>}{' '}
              {d.nearLimit.length ? <>{num(d.nearLimit.length)} owners are close to their plan limit and are good candidates for an upgrade.</> : null}
            </>
          : <>No owners yet.</>}
      </Insight>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <Card title="Getting started" subtitle="How far owners have come in setting up HelloTenant">
          <Funnel steps={d.funnel.map((f: any) => ({ step: f.step, value: f.owners }))} />
        </Card>
        <Card title="How recently owners were active" subtitle="Based on each owner's last visit">
          <DonutChart
            centerLabel="owners"
            items={d.segments.map((s: any, i: number) => ({
              label: s.label,
              value: s.owners,
              color: [COLORS.green, COLORS.sky, COLORS.amber, COLORS.rose, COLORS.slate][i],
            }))}
          />
        </Card>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <Card title="Feature adoption" subtitle="Share of owners who have used each part of the app at least once">
          <BreakdownBars max={100} format={(n) => `${n}%`} items={d.adoption.map((a: any) => ({ label: a.feature, value: a.pct, sub: `${a.owners} owners` }))} />
        </Card>
        <Card title="Owner sign-ins per month" subtitle="Total sign-ins and how many different owners signed in">
          <BarChart
            data={d.signIns}
            xKey="month"
            series={[
              { key: 'signIns', label: 'Sign-ins', color: COLORS.blue },
              { key: 'owners', label: 'Different owners', color: COLORS.sky },
            ]}
          />
        </Card>
      </div>

      <Card
        title="Owners close to their plan limit"
        subtitle="Using 80% or more of the properties or tenants their plan allows. Good candidates for an upgrade."
        bodyClassName="pt-3 pb-2"
        actions={
          <ExportButton
            filename="owners-near-limit.csv"
            rows={d.nearLimit.map((r: any) => ({
              owner: r.name,
              email: r.email,
              plan: r.plan,
              properties: r.properties,
              maxProperties: r.maxProperties ?? 'unlimited',
              tenants: r.tenants,
              maxTenants: r.maxTenants ?? 'unlimited',
            }))}
          />
        }
      >
        <DataTable
          rows={d.nearLimit}
          empty="No owner is near their limit"
          columns={[
            { key: 'name', label: 'Owner', render: (r: any) => <UserCell name={r.name} email={r.email} /> },
            { key: 'plan', label: 'Plan', render: (r: any) => <Badge>{r.plan}</Badge> },
            { key: 'p', label: 'Properties', render: (r: any) => <Progress value={r.properties} max={r.maxProperties} /> },
            { key: 't', label: 'Active tenants', render: (r: any) => <Progress value={r.tenants} max={r.maxTenants} /> },
          ]}
        />
      </Card>
    </div>
  );
};

/* ---------------- Portfolio ---------------- */

const TYPE_LABEL: Record<string, string> = { pg: 'PG', apartment: 'Apartment', house: 'House', commercial: 'Commercial', other: 'Other' };

const PortfolioReport: React.FC<{ d: any }> = ({ d }) => {
  const k = d.kpis;
  return (
    <div className="space-y-4">
      <Insight>
        Owners on HelloTenant manage <strong>{num(k.units)}</strong> units with {num(k.activeTenants)} tenants ({k.occupancyPct}% occupied), worth{' '}
        <strong>{inr(k.rentRoll)}</strong> in rent every month.{' '}
        {k.dueThisMonth ? <>{k.collectionRatePct}% of this month's rent has been collected so far.</> : <>No rent has been billed for this month yet.</>}{' '}
        {k.overdue ? <>{inr(k.overdue)} is overdue across all owners.</> : null}
      </Insight>

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <Stat label="Monthly rent roll" value={inr(k.rentRoll)} hint="Rent of everyone living in a unit" />
        <Stat label="Occupancy" value={`${k.occupancyPct}%`} tone={k.occupancyPct >= 80 ? 'good' : k.occupancyPct >= 50 ? 'default' : 'warn'} hint={`${num(k.activeTenants)} of ${num(k.units)} units`} />
        <Stat
          label="This month's rent collected"
          value={`${k.collectionRatePct}%`}
          tone={k.collectionRatePct >= 80 ? 'good' : 'warn'}
          hint={`${inr(k.paidThisMonth)} of ${inr(k.dueThisMonth)} due`}
        />
        <Stat label="Overdue" value={inr(k.overdue)} tone={k.overdue ? 'bad' : 'default'} hint="Unpaid past the due date" />
      </div>

      <Card title="Rent billed vs. money collected" subtitle="Rent due each month, and rent, fees and electricity marked paid that month" actions={<ExportButton filename="billed-vs-collected.csv" rows={d.monthly} />}>
        <BarChart
          data={d.monthly}
          xKey="month"
          format={inr}
          axisFormat={inrShort}
          series={[
            { key: 'billed', label: 'Rent billed', color: COLORS.slate },
            { key: 'collected', label: 'Collected', color: COLORS.green },
          ]}
        />
      </Card>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <Card title="Occupancy by property type" bodyClassName="pt-3 pb-2">
          {!d.byType.length ? (
            <Empty>No properties yet</Empty>
          ) : (
            <DataTable
              rows={d.byType}
              rowKey={(r: any) => r.type}
              columns={[
                { key: 'type', label: 'Type', render: (r: any) => <span className="font-medium text-slate-900">{TYPE_LABEL[r.type] || r.type}</span> },
                { key: 'properties', label: 'Properties', align: 'right' },
                { key: 'units', label: 'Units', align: 'right' },
                { key: 'tenants', label: 'Tenants', align: 'right' },
                { key: 'occupancyPct', label: 'Occupied', align: 'right', render: (r: any) => (r.units ? `${r.occupancyPct}%` : '—') },
              ]}
            />
          )}
        </Card>
        <Card title="Tenant records completeness" subtitle="Share of current tenants with each detail filled in. Useful for KYC and emergencies.">
          <BreakdownBars
            max={100}
            color={COLORS.green}
            format={(n) => `${n}%`}
            items={d.kyc.map((x: any) => ({ label: x.label, value: x.pct, sub: `${num(x.complete)} of ${num(x.total)}` }))}
          />
        </Card>
      </div>

      <Card
        title="Largest owners"
        subtitle="By monthly rent roll"
        bodyClassName="pt-3 pb-2"
        actions={<ExportButton filename="largest-owners.csv" rows={d.topOwners} />}
      >
        <DataTable
          rows={d.topOwners}
          rowKey={(r: any) => r.email}
          empty="No tenants yet"
          columns={[
            { key: 'name', label: 'Owner', render: (r: any) => <UserCell name={r.name} email={r.email} /> },
            { key: 'properties', label: 'Properties', align: 'right' },
            { key: 'tenants', label: 'Tenants', align: 'right' },
            { key: 'rentRoll', label: 'Monthly rent', align: 'right', render: (r: any) => inr(r.rentRoll) },
            {
              key: 'overdue',
              label: 'Overdue',
              align: 'right',
              render: (r: any) => <span className={r.overdue ? 'text-rose-700 font-medium' : 'text-slate-400'}>{r.overdue ? inr(r.overdue) : 'None'}</span>,
            },
          ]}
        />
      </Card>
    </div>
  );
};

/* ---------------- page ---------------- */

const AdminReports: React.FC = () => {
  const [params, setParams] = useSearchParams();
  const initial = (params.get('tab') as TabId) || 'revenue';
  const [tab, setTabState] = useState<TabId>(TABS.includes(initial) ? initial : 'revenue');
  const setTab = (t: TabId) => {
    setTabState(t);
    setParams({ tab: t }, { replace: true });
  };
  const reports = {
    revenue: useReport('revenue', tab === 'revenue'),
    engagement: useReport('engagement', tab === 'engagement'),
    portfolio: useReport('portfolio', tab === 'portfolio'),
  };
  const current = reports[tab];

  return (
    <div className="space-y-6">
      <PageHeader
        title="Reports"
        subtitle="In-depth view of revenue, how owners use HelloTenant, and the rental business on the platform"
        actions={
          <button
            onClick={current.reload}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-md text-sm font-medium text-slate-700 bg-white border border-slate-300 hover:bg-slate-50"
          >
            <RefreshCw className="h-4 w-4" />
            Refresh
          </button>
        }
      />
      <Tabs
        active={tab}
        onChange={(t) => setTab(t as TabId)}
        tabs={[
          { id: 'revenue', label: 'Revenue', icon: IndianRupee },
          { id: 'engagement', label: 'Owners & engagement', icon: Users },
          { id: 'portfolio', label: 'Rental portfolio', icon: Building2 },
        ]}
      />
      {current.error ? (
        <ErrorBox message={current.error} onRetry={current.reload} />
      ) : !current.data ? (
        <Loading />
      ) : tab === 'revenue' ? (
        <RevenueReport d={current.data} />
      ) : tab === 'engagement' ? (
        <EngagementReport d={current.data} />
      ) : (
        <PortfolioReport d={current.data} />
      )}
    </div>
  );
};

export default AdminReports;
