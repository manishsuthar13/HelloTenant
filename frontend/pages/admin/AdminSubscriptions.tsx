import React, { useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { CreditCard, Receipt, IndianRupee, Clock, XCircle, Sparkles } from 'lucide-react';
import { api } from '../../utils/api';
import { useToast } from '../../components/Toast';
import ConfirmDialog from '../../components/ConfirmDialog';
import {
  PageHeader,
  Card,
  Stat,
  Tabs,
  DataTable,
  ExportButton,
  Loading,
  ErrorBox,
  SubStatus,
  Badge,
  Modal,
  ModalActions,
  Field,
  Segmented,
  SearchInput,
  UserCell,
  inputCls,
  inr,
  num,
  date,
} from '../../components/admin/ui';

type Row = {
  _id: string;
  name: string;
  email: string;
  planId: string | null;
  planName: string;
  paid: boolean;
  status: string;
  cycle: 'monthly' | 'yearly';
  price: number;
  startedAt?: string;
  currentPeriodEnd?: string | null;
  daysLeft: number | null;
  mrr: number;
  totalPaid: number;
  lastPaymentAt?: string | null;
};
type Plan = { _id: string; name: string; monthlyPrice: number; yearlyPrice: number; isActive: boolean };

const today = () => new Date().toISOString().slice(0, 10);
const METHODS = [
  ['upi', 'UPI'],
  ['bank_transfer', 'Bank transfer'],
  ['cash', 'Cash'],
  ['card', 'Card'],
  ['cheque', 'Cheque'],
  ['other', 'Other'],
];

const endsLabel = (r: Row) => {
  if (!r.paid) return <span className="text-slate-400">No end date</span>;
  if (!r.currentPeriodEnd) return '—';
  const d = r.daysLeft ?? 0;
  const tone = r.status === 'expired' ? 'text-rose-700' : d <= 7 ? 'text-amber-700' : 'text-slate-500';
  const rel = r.status === 'cancelled' ? 'cancelled' : d < 0 ? `${Math.abs(d)}d ago` : d === 0 ? 'today' : `in ${d}d`;
  return (
    <span>
      {date(r.currentPeriodEnd)} <span className={`text-xs ${tone}`}>({rel})</span>
    </span>
  );
};

const AdminSubscriptions: React.FC = () => {
  const { showToast } = useToast();
  const [params, setParams] = useSearchParams();
  const [tab, setTab] = useState<'subscriptions' | 'payments'>('subscriptions');
  const [data, setData] = useState<{ rows: Row[]; summary: any } | null>(null);
  const [plans, setPlans] = useState<Plan[]>([]);
  const [payments, setPayments] = useState<any[] | null>(null);
  const [error, setError] = useState('');
  const [filter, setFilter] = useState('paid');
  const [search, setSearch] = useState('');

  const [manage, setManage] = useState<Row | null>(null);
  const [mode, setMode] = useState<'payment' | 'plan'>('payment');
  const [payForm, setPayForm] = useState({ amount: '', method: 'upi', paidAt: today(), reference: '', note: '' });
  const [planForm, setPlanForm] = useState({ planId: '', cycle: 'monthly', status: 'trial', price: '' });
  const [saving, setSaving] = useState(false);
  const [cancelTarget, setCancelTarget] = useState<Row | null>(null);

  const load = async () => {
    setError('');
    try {
      const [s, p]: any = await Promise.all([api.get('/admin/subscriptions'), api.get('/admin/plans')]);
      setData(s.data);
      setPlans(p.data || []);
      return s.data as { rows: Row[] };
    } catch (e: any) {
      setError(e.message || 'Failed to load subscriptions');
    }
  };

  const loadPayments = async () => {
    try {
      const res: any = await api.get('/admin/subscriptions/payments');
      setPayments(res.data || []);
    } catch {
      setPayments([]);
    }
  };

  useEffect(() => {
    load().then((d) => {
      const id = params.get('owner');
      const row = id && d?.rows.find((r) => String(r._id) === id);
      if (row) openManage(row);
      if (id) {
        params.delete('owner');
        setParams(params, { replace: true });
      }
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (tab === 'payments' && payments === null) loadPayments();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tab]);

  const openManage = (r: Row) => {
    setManage(r);
    setMode(r.paid ? 'payment' : 'plan');
    setPayForm({ amount: String(r.price || ''), method: 'upi', paidAt: today(), reference: '', note: '' });
    setPlanForm({ planId: r.planId || '', cycle: r.cycle, status: r.paid && r.status === 'active' ? 'active' : 'trial', price: '' });
  };

  const rows = useMemo(() => {
    if (!data) return [];
    const q = search.trim().toLowerCase();
    return data.rows.filter((r) => {
      const f =
        filter === 'all' ||
        (filter === 'paid' && r.paid && r.status === 'active') ||
        (filter === 'free' && !r.paid) ||
        (filter !== 'paid' && filter !== 'free' && r.status === filter);
      return f && (!q || r.name.toLowerCase().includes(q) || r.email.toLowerCase().includes(q));
    });
  }, [data, filter, search]);

  const submitPayment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!manage) return;
    setSaving(true);
    try {
      await api.post(`/admin/subscriptions/${manage._id}/payments`, payForm);
      showToast(`Payment recorded. ${manage.name}'s ${manage.planName} plan is active.`, 'success');
      setManage(null);
      setPayments(null);
      await load();
    } catch (err: any) {
      showToast(err.message || 'Could not record payment', 'error');
    } finally {
      setSaving(false);
    }
  };

  const submitPlan = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!manage) return;
    setSaving(true);
    try {
      await api.put(`/admin/subscriptions/${manage._id}`, planForm);
      showToast(`${manage.name}'s plan updated`, 'success');
      setManage(null);
      await load();
    } catch (err: any) {
      showToast(err.message || 'Could not change plan', 'error');
    } finally {
      setSaving(false);
    }
  };

  const confirmCancel = async () => {
    if (!cancelTarget) return;
    try {
      await api.post(`/admin/subscriptions/${cancelTarget._id}/cancel`, {});
      showToast(`${cancelTarget.name}'s subscription was cancelled`, 'success');
      setCancelTarget(null);
      setManage(null);
      await load();
    } catch (err: any) {
      showToast(err.message || 'Could not cancel', 'error');
    }
  };

  if (error) return <ErrorBox message={error} onRetry={load} />;
  if (!data) return <Loading />;
  const s = data.summary;
  const chosenPlan = plans.find((p) => p._id === planForm.planId);
  const chosenPaid = !!chosenPlan && chosenPlan.monthlyPrice + chosenPlan.yearlyPrice > 0;
  const nextEnd = (() => {
    if (!manage?.paid) return null;
    const paidAt = new Date(payForm.paidAt || today());
    const curEnd = manage.currentPeriodEnd ? new Date(manage.currentPeriodEnd) : null;
    const start = manage.status === 'active' && curEnd && curEnd > paidAt ? curEnd : paidAt;
    const end = new Date(start);
    if (manage.cycle === 'yearly') end.setFullYear(end.getFullYear() + 1);
    else end.setMonth(end.getMonth() + 1);
    return end.toISOString();
  })();

  return (
    <div className="space-y-6">
      <PageHeader title="Subscriptions" subtitle="Who pays for HelloTenant, when their plan renews, and the payments you've received." />

      <div className="grid grid-cols-2 lg:grid-cols-5 gap-4">
        <Stat label="Recurring / month" icon={IndianRupee} tone="good" value={inr(s.mrr)} help="Monthly recurring revenue (MRR) from active paid subscriptions." />
        <Stat label="Paying" icon={CreditCard} value={num(s.paying)} hint={`${num(s.free)} on the free plan`} />
        <Stat label="On trial" icon={Sparkles} tone={s.trial ? 'brand' : 'default'} value={num(s.trial)} hint="Haven't paid yet" />
        <Stat label="Expired" icon={Clock} tone={s.expired ? 'bad' : 'default'} value={num(s.expired)} hint="Ran out without renewal" />
        <Stat label="Collected this month" icon={Receipt} value={inr(s.collectedThisMonth)} hint={`${num(s.cancelled)} cancelled overall`} />
      </div>

      <Tabs
        active={tab}
        onChange={(t) => setTab(t as any)}
        tabs={[
          { id: 'subscriptions', label: 'Subscriptions', icon: CreditCard },
          { id: 'payments', label: 'Payment history', icon: Receipt },
        ]}
      />

      {tab === 'subscriptions' && (
        <Card bodyClassName="p-0">
          <div className="flex flex-col lg:flex-row lg:items-center gap-3 p-4 border-b border-slate-100">
            <SearchInput value={search} onChange={setSearch} placeholder="Search owners" />
            <div className="flex flex-wrap items-center gap-2 lg:ml-auto">
              <Segmented
                value={filter}
                onChange={setFilter}
                options={[
                  { value: 'paid', label: `Paying (${s.paying})` },
                  { value: 'trial', label: `Trial (${s.trial})` },
                  { value: 'expired', label: `Expired (${s.expired})` },
                  { value: 'cancelled', label: `Cancelled (${s.cancelled})` },
                  { value: 'free', label: `Free (${s.free})` },
                  { value: 'all', label: 'All' },
                ]}
              />
              <ExportButton
                filename="hellotenant-subscriptions.csv"
                rows={rows.map((r) => ({
                  owner: r.name,
                  email: r.email,
                  plan: r.planName,
                  status: r.status,
                  billing: r.paid ? r.cycle : 'free',
                  price: r.price,
                  monthlyValue: Math.round(r.mrr),
                  endsOn: r.currentPeriodEnd || '',
                  totalPaid: r.totalPaid,
                  lastPayment: r.lastPaymentAt || '',
                }))}
              />
            </div>
          </div>
          <DataTable<Row>
            rows={rows}
            onRowClick={openManage}
            empty="No subscriptions in this view"
            columns={[
              { key: 'name', label: 'Owner', render: (r) => <UserCell name={r.name} email={r.email} /> },
              { key: 'plan', label: 'Plan', render: (r) => <span className="font-medium text-slate-800">{r.planName}</span> },
              { key: 'status', label: 'Status', render: (r) => <SubStatus status={r.status} /> },
              {
                key: 'billing',
                label: 'Billing',
                render: (r) => (r.paid ? `${inr(r.price)} / ${r.cycle === 'yearly' ? 'yr' : 'mo'}` : <span className="text-slate-400">Free</span>),
              },
              { key: 'ends', label: 'Paid until / ends', render: endsLabel },
              { key: 'totalPaid', label: 'Total paid', align: 'right', render: (r) => inr(r.totalPaid) },
              {
                key: 'a',
                label: '',
                align: 'right',
                render: (r) => (
                  <button
                    onClick={(e) => {
                      e.stopPropagation();
                      openManage(r);
                    }}
                    className="text-xs font-medium text-primary-600 hover:text-primary-700"
                  >
                    Manage
                  </button>
                ),
              },
            ]}
          />
        </Card>
      )}

      {tab === 'payments' && (
        <Card
          title="Payments received"
          subtitle="Every subscription payment recorded on HelloTenant"
          bodyClassName="pt-3 pb-2"
          actions={
            <ExportButton
              filename="hellotenant-subscription-payments.csv"
              rows={(payments || []).map((p) => ({
                date: p.paidAt,
                owner: p.owner?.name || '',
                email: p.owner?.email || '',
                plan: p.planName,
                cycle: p.cycle,
                amount: p.amount,
                method: p.method,
                reference: p.reference || '',
                coversFrom: p.periodStart,
                coversTo: p.periodEnd,
                recordedBy: p.recordedBy?.name || '',
              }))}
            />
          }
        >
          {payments === null ? (
            <Loading />
          ) : (
            <DataTable
              rows={payments}
              empty="No payments recorded yet"
              columns={[
                { key: 'paidAt', label: 'Date', render: (p: any) => date(p.paidAt) },
                { key: 'owner', label: 'Owner', render: (p: any) => <UserCell name={p.owner?.name || 'Deleted owner'} email={p.owner?.email} /> },
                { key: 'plan', label: 'Plan', render: (p: any) => `${p.planName} · ${p.cycle}` },
                { key: 'period', label: 'Covers', render: (p: any) => `${date(p.periodStart)} – ${date(p.periodEnd)}` },
                { key: 'method', label: 'Method', render: (p: any) => <Badge>{String(p.method).replace('_', ' ')}</Badge> },
                { key: 'reference', label: 'Reference', render: (p: any) => p.reference || <span className="text-slate-400">—</span> },
                { key: 'amount', label: 'Amount', align: 'right', render: (p: any) => <span className="font-medium text-slate-900">{inr(p.amount)}</span> },
              ]}
            />
          )}
        </Card>
      )}

      {manage && (
        <Modal
          title={manage.name}
          subtitle={`${manage.planName} plan · ${manage.paid ? `${inr(manage.price)} per ${manage.cycle === 'yearly' ? 'year' : 'month'}` : 'free'}`}
          onClose={() => setManage(null)}
        >
          <div className="flex items-center justify-between gap-3 mb-4">
            <SubStatus status={manage.status} />
            <span className="text-xs text-slate-500">
              {manage.paid && manage.currentPeriodEnd ? <>Current period ends {date(manage.currentPeriodEnd)}</> : 'No renewal needed'}
            </span>
          </div>

          <Segmented
            value={mode}
            onChange={(v) => setMode(v as any)}
            options={[
              ...(manage.paid ? [{ value: 'payment', label: 'Record payment' }] : []),
              { value: 'plan', label: 'Change plan' },
            ]}
          />

          {mode === 'payment' && manage.paid && (
            <form onSubmit={submitPayment} className="space-y-3 mt-4">
              <div className="grid grid-cols-2 gap-3">
                <Field label="Amount (₹)">
                  <input type="number" min="0" className={inputCls} value={payForm.amount} onChange={(e) => setPayForm((f) => ({ ...f, amount: e.target.value }))} />
                </Field>
                <Field label="Paid on">
                  <input type="date" className={inputCls} value={payForm.paidAt} onChange={(e) => setPayForm((f) => ({ ...f, paidAt: e.target.value }))} />
                </Field>
                <Field label="Method">
                  <select className={inputCls} value={payForm.method} onChange={(e) => setPayForm((f) => ({ ...f, method: e.target.value }))}>
                    {METHODS.map(([v, l]) => (
                      <option key={v} value={v}>
                        {l}
                      </option>
                    ))}
                  </select>
                </Field>
                <Field label="Reference (optional)">
                  <input className={inputCls} placeholder="UTR / receipt no." value={payForm.reference} onChange={(e) => setPayForm((f) => ({ ...f, reference: e.target.value }))} />
                </Field>
              </div>
              <Field label="Note (optional)">
                <input className={inputCls} value={payForm.note} onChange={(e) => setPayForm((f) => ({ ...f, note: e.target.value }))} />
              </Field>
              {nextEnd && (
                <p className="text-xs text-slate-600 bg-emerald-50 rounded-md p-2.5">
                  This activates the plan and extends it by one {manage.cycle === 'yearly' ? 'year' : 'month'}, until <strong>{date(nextEnd)}</strong>.
                </p>
              )}
              <ModalActions onCancel={() => setManage(null)} saving={saving} submitLabel="Record payment" />
            </form>
          )}

          {mode === 'plan' && (
            <form onSubmit={submitPlan} className="space-y-3 mt-4">
              <div className="grid grid-cols-2 gap-3">
                <Field label="Plan">
                  <select className={inputCls} value={planForm.planId} onChange={(e) => setPlanForm((f) => ({ ...f, planId: e.target.value, price: '' }))}>
                    {plans
                      .filter((p) => p.isActive || p._id === manage.planId)
                      .map((p) => (
                        <option key={p._id} value={p._id}>
                          {p.name}
                          {p.monthlyPrice + p.yearlyPrice > 0 ? '' : ' (free)'}
                        </option>
                      ))}
                  </select>
                </Field>
                {chosenPaid && (
                  <Field label="Billing">
                    <select className={inputCls} value={planForm.cycle} onChange={(e) => setPlanForm((f) => ({ ...f, cycle: e.target.value, price: '' }))}>
                      <option value="monthly">Monthly · {inr(chosenPlan!.monthlyPrice)}</option>
                      <option value="yearly">Yearly · {inr(chosenPlan!.yearlyPrice)}</option>
                    </select>
                  </Field>
                )}
              </div>
              {chosenPaid && (
                <>
                  <Field label="Start as">
                    <Segmented
                      value={planForm.status}
                      onChange={(v) => setPlanForm((f) => ({ ...f, status: v }))}
                      options={[
                        { value: 'trial', label: '14-day trial' },
                        { value: 'active', label: 'Active (already paid)' },
                      ]}
                    />
                  </Field>
                  <Field label="Custom price (optional)" hint="Leave blank to use the plan's list price. Use this for discounts.">
                    <input
                      type="number"
                      min="0"
                      className={inputCls}
                      placeholder={String(planForm.cycle === 'yearly' ? chosenPlan!.yearlyPrice : chosenPlan!.monthlyPrice)}
                      value={planForm.price}
                      onChange={(e) => setPlanForm((f) => ({ ...f, price: e.target.value }))}
                    />
                  </Field>
                </>
              )}
              {!chosenPaid && (
                <p className="text-xs text-slate-600 bg-slate-50 rounded-md p-2.5">Free plans never expire. The owner keeps all their data, within the free plan's limits.</p>
              )}
              <ModalActions onCancel={() => setManage(null)} saving={saving} submitLabel="Save plan" />
            </form>
          )}

          {manage.paid && manage.status !== 'cancelled' && (
            <div className="mt-4 pt-4 border-t border-slate-100 flex justify-between items-center gap-3">
              <p className="text-xs text-slate-500">Stops the paid plan now. The owner moves to free-plan limits.</p>
              <button onClick={() => setCancelTarget(manage)} className="inline-flex items-center gap-1 text-xs font-medium text-rose-600 hover:text-rose-700 whitespace-nowrap">
                <XCircle className="h-3.5 w-3.5" /> Cancel subscription
              </button>
            </div>
          )}
        </Modal>
      )}

      <ConfirmDialog
        isOpen={!!cancelTarget}
        title="Cancel this subscription?"
        message={cancelTarget ? `${cancelTarget.name} will lose ${cancelTarget.planName} features right away and fall back to the free plan's limits. Their data stays safe.` : ''}
        confirmText="Cancel subscription"
        type="danger"
        onCancel={() => setCancelTarget(null)}
        onConfirm={confirmCancel}
      />
    </div>
  );
};

export default AdminSubscriptions;
