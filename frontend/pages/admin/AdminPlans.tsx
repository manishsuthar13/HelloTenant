import React, { useEffect, useState } from 'react';
import { Plus, Pencil, Check, Archive, ArchiveRestore, Star } from 'lucide-react';
import { api } from '../../utils/api';
import { useToast } from '../../components/Toast';
import { PageHeader, Loading, ErrorBox, Badge, Modal, ModalActions, Field, inputCls, inr, num } from '../../components/admin/ui';

type Plan = {
  _id: string;
  name: string;
  description: string;
  monthlyPrice: number;
  yearlyPrice: number;
  maxProperties: number | null;
  maxTenants: number | null;
  features: string[];
  isDefault: boolean;
  isActive: boolean;
  paid: boolean;
  subscribers: number;
  trials: number;
  lapsed: number;
  mrr: number;
  revenue: number;
};

const emptyForm = { name: '', description: '', monthlyPrice: '', yearlyPrice: '', maxProperties: '', maxTenants: '', features: '' };
const limitText = (n: number | null, noun: string) => (n === null || n === undefined ? `Unlimited ${noun}` : `Up to ${num(n)} ${noun}`);

const AdminPlans: React.FC = () => {
  const { showToast } = useToast();
  const [plans, setPlans] = useState<Plan[] | null>(null);
  const [error, setError] = useState('');
  const [editing, setEditing] = useState<Plan | 'new' | null>(null);
  const [form, setForm] = useState(emptyForm);
  const [saving, setSaving] = useState(false);

  const load = async () => {
    setError('');
    try {
      const res: any = await api.get('/admin/plans');
      setPlans(res.data || []);
    } catch (e: any) {
      setError(e.message || 'Failed to load plans');
    }
  };

  useEffect(() => {
    load();
  }, []);

  const open = (p: Plan | 'new') => {
    setEditing(p);
    setForm(
      p === 'new'
        ? emptyForm
        : {
            name: p.name,
            description: p.description || '',
            monthlyPrice: String(p.monthlyPrice || 0),
            yearlyPrice: String(p.yearlyPrice || 0),
            maxProperties: p.maxProperties === null ? '' : String(p.maxProperties),
            maxTenants: p.maxTenants === null ? '' : String(p.maxTenants),
            features: (p.features || []).join('\n'),
          }
    );
  };

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.name.trim()) return showToast('Give the plan a name', 'error');
    setSaving(true);
    const body = { ...form, features: form.features.split('\n') };
    try {
      if (editing === 'new') await api.post('/admin/plans', body);
      else if (editing) await api.put(`/admin/plans/${editing._id}`, body);
      showToast(editing === 'new' ? 'Plan created' : 'Plan saved', 'success');
      setEditing(null);
      await load();
    } catch (err: any) {
      showToast(err.message || 'Could not save plan', 'error');
    } finally {
      setSaving(false);
    }
  };

  const toggleArchive = async (p: Plan) => {
    try {
      await api.put(`/admin/plans/${p._id}`, { isActive: !p.isActive });
      showToast(p.isActive ? `${p.name} archived. Existing subscribers keep it.` : `${p.name} is available again`, 'success');
      await load();
    } catch (err: any) {
      showToast(err.message || 'Could not update plan', 'error');
    }
  };

  if (error) return <ErrorBox message={error} onRetry={load} />;
  if (!plans) return <Loading />;

  const isDefault = editing && editing !== 'new' && editing.isDefault;

  return (
    <div className="space-y-6">
      <PageHeader
        title="Plans"
        subtitle="What owners can subscribe to. Limits apply automatically when owners add properties or tenants."
        actions={
          <button
            onClick={() => open('new')}
            className="inline-flex items-center px-4 py-2 rounded-md shadow-sm text-sm font-medium text-white bg-primary-600 hover:bg-primary-700"
          >
            <Plus className="-ml-1 mr-1.5 h-4 w-4" />
            New plan
          </button>
        }
      />

      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
        {plans.map((p) => (
          <div
            key={p._id}
            className={`bg-white rounded-xl border shadow-sm flex flex-col ${p.isActive ? 'border-slate-200' : 'border-dashed border-slate-300 opacity-75'}`}
          >
            <div className="p-5 border-b border-slate-100">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <h2 className="text-lg font-semibold text-slate-900 flex items-center gap-2">
                    {p.name}
                    {p.isDefault && (
                      <span title="Owners fall back to this plan when a paid plan lapses">
                        <Star className="h-4 w-4 text-amber-500 fill-amber-400" />
                      </span>
                    )}
                  </h2>
                  {p.description && <p className="text-sm text-slate-500 mt-0.5">{p.description}</p>}
                </div>
                {!p.isActive && <Badge>Archived</Badge>}
              </div>
              <div className="mt-4">
                {p.paid ? (
                  <>
                    <span className="text-3xl font-bold text-slate-900">{inr(p.monthlyPrice)}</span>
                    <span className="text-sm text-slate-500"> / month</span>
                    <p className="text-xs text-slate-500 mt-0.5">
                      or {inr(p.yearlyPrice)} / year
                      {p.monthlyPrice > 0 && p.yearlyPrice > 0 && p.yearlyPrice < p.monthlyPrice * 12 && (
                        <span className="text-emerald-600 font-medium"> · saves {Math.round((1 - p.yearlyPrice / (p.monthlyPrice * 12)) * 100)}%</span>
                      )}
                    </p>
                  </>
                ) : (
                  <>
                    <span className="text-3xl font-bold text-slate-900">Free</span>
                    <p className="text-xs text-slate-500 mt-0.5">Never expires</p>
                  </>
                )}
              </div>
            </div>

            <div className="p-5 space-y-2 flex-1">
              <div className="flex flex-wrap gap-1.5 pb-2">
                <Badge tone="blue">{limitText(p.maxProperties, p.maxProperties === 1 ? 'property' : 'properties')}</Badge>
                <Badge tone="blue">{limitText(p.maxTenants, 'active tenants')}</Badge>
              </div>
              {(p.features || []).map((f) => (
                  <p key={f} className="flex items-start gap-2 text-sm text-slate-700">
                    <Check className="h-4 w-4 text-emerald-500 shrink-0 mt-0.5" />
                    {f}
                  </p>
                ))}
            </div>

            <div className="px-5 py-4 bg-slate-50/70 rounded-b-xl border-t border-slate-100">
              <dl className="grid grid-cols-3 gap-2 text-center">
                <div>
                  <dt className="text-[11px] text-slate-500">Subscribers</dt>
                  <dd className="text-base font-semibold text-slate-900 tabular-nums">{num(p.subscribers)}</dd>
                </div>
                <div>
                  <dt className="text-[11px] text-slate-500">Monthly value</dt>
                  <dd className="text-base font-semibold text-slate-900 tabular-nums">{p.paid ? inr(p.mrr) : '—'}</dd>
                </div>
                <div>
                  <dt className="text-[11px] text-slate-500">Earned to date</dt>
                  <dd className="text-base font-semibold text-slate-900 tabular-nums">{p.paid ? inr(p.revenue) : '—'}</dd>
                </div>
              </dl>
              {(p.trials > 0 || p.lapsed > 0) && (
                <p className="text-xs text-slate-500 text-center mt-2">
                  {p.trials > 0 && `${p.trials} on trial`}
                  {p.trials > 0 && p.lapsed > 0 && ' · '}
                  {p.lapsed > 0 && `${p.lapsed} lapsed`}
                </p>
              )}
              <div className="flex justify-center gap-2 mt-3">
                <button onClick={() => open(p)} className="inline-flex items-center gap-1 px-3 py-1.5 rounded-md text-xs font-medium bg-white border border-slate-300 text-slate-700 hover:bg-slate-50">
                  <Pencil className="h-3.5 w-3.5" /> Edit
                </button>
                {!p.isDefault && (
                  <button
                    onClick={() => toggleArchive(p)}
                    className="inline-flex items-center gap-1 px-3 py-1.5 rounded-md text-xs font-medium bg-white border border-slate-300 text-slate-700 hover:bg-slate-50"
                  >
                    {p.isActive ? <Archive className="h-3.5 w-3.5" /> : <ArchiveRestore className="h-3.5 w-3.5" />}
                    {p.isActive ? 'Archive' : 'Restore'}
                  </button>
                )}
              </div>
            </div>
          </div>
        ))}
      </div>

      {editing && (
        <Modal
          title={editing === 'new' ? 'New plan' : `Edit ${editing.name}`}
          subtitle={
            editing !== 'new' && editing.subscribers
              ? 'Price changes apply to new subscriptions. Existing subscribers keep the price they signed up at.'
              : undefined
          }
          onClose={() => setEditing(null)}
        >
          <form onSubmit={save} className="space-y-3">
            <Field label="Name">
              <input className={inputCls} value={form.name} onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))} />
            </Field>
            <Field label="Short description">
              <input className={inputCls} value={form.description} onChange={(e) => setForm((f) => ({ ...f, description: e.target.value }))} />
            </Field>
            <div className="grid grid-cols-2 gap-3">
              <Field label="Monthly price (₹)" hint={isDefault ? 'The fallback plan stays free' : '0 = free'}>
                <input
                  type="number"
                  min="0"
                  disabled={!!isDefault}
                  className={`${inputCls} disabled:bg-slate-50`}
                  value={form.monthlyPrice}
                  onChange={(e) => setForm((f) => ({ ...f, monthlyPrice: e.target.value }))}
                />
              </Field>
              <Field label="Yearly price (₹)">
                <input
                  type="number"
                  min="0"
                  disabled={!!isDefault}
                  className={`${inputCls} disabled:bg-slate-50`}
                  value={form.yearlyPrice}
                  onChange={(e) => setForm((f) => ({ ...f, yearlyPrice: e.target.value }))}
                />
              </Field>
              <Field label="Max properties" hint="Blank = unlimited">
                <input type="number" min="0" className={inputCls} value={form.maxProperties} onChange={(e) => setForm((f) => ({ ...f, maxProperties: e.target.value }))} />
              </Field>
              <Field label="Max active tenants" hint="Blank = unlimited">
                <input type="number" min="0" className={inputCls} value={form.maxTenants} onChange={(e) => setForm((f) => ({ ...f, maxTenants: e.target.value }))} />
              </Field>
            </div>
            <Field label="Features shown on the plan" hint="One per line">
              <textarea rows={4} className={inputCls} value={form.features} onChange={(e) => setForm((f) => ({ ...f, features: e.target.value }))} />
            </Field>
            <ModalActions onCancel={() => setEditing(null)} saving={saving} submitLabel={editing === 'new' ? 'Create plan' : 'Save plan'} />
          </form>
        </Modal>
      )}
    </div>
  );
};

export default AdminPlans;
