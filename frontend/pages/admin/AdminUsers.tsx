import React, { useEffect, useMemo, useState } from 'react';
import { useNavigate, useSearchParams, Link } from 'react-router-dom';
import { Plus, Pencil, Trash2, Archive, RotateCcw, Users as UsersIcon, UserCheck, Power } from 'lucide-react';
import { api } from '../../utils/api';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../components/Toast';
import ConfirmDialog from '../../components/ConfirmDialog';
import {
  PageHeader,
  Card,
  Tabs,
  Badge,
  SubStatus,
  Loading,
  Empty,
  DataTable,
  ExportButton,
  ActivityList,
  Stat,
  Modal,
  ModalActions,
  Field,
  Segmented,
  SearchInput,
  UserCell,
  inputCls,
  inr,
  num,
  timeAgo,
  date,
  dateTime,
} from '../../components/admin/ui';

type UserRow = {
  _id: string;
  name: string;
  email: string;
  role: 'admin' | 'owner';
  isActive?: boolean;
  createdAt?: string;
  lastLoginAt?: string | null;
  lastActiveAt?: string | null;
  loginCount?: number;
  planName?: string | null;
  paidPlan?: boolean;
  subStatus?: string | null;
  stats: { properties: number; activeTenants: number };
};

type Plan = { _id: string; name: string; monthlyPrice: number; yearlyPrice: number; isActive: boolean; isDefault: boolean };

const btn = 'inline-flex items-center gap-1 px-2 py-1 rounded-md text-xs font-medium';

const AdminUsers: React.FC = () => {
  const { user: me, startImpersonation } = useAuth();
  const navigate = useNavigate();
  const [params, setParams] = useSearchParams();
  const { showToast } = useToast();

  const [tab, setTab] = useState<'users' | 'bin'>('users');
  const [rows, setRows] = useState<UserRow[]>([]);
  const [plans, setPlans] = useState<Plan[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [roleFilter, setRoleFilter] = useState('owner');
  const [statusFilter, setStatusFilter] = useState('all');

  const [createOpen, setCreateOpen] = useState(false);
  const [createForm, setCreateForm] = useState({ name: '', email: '', password: '', role: 'owner', planId: '', cycle: 'monthly' });
  const [saving, setSaving] = useState(false);

  const [editRow, setEditRow] = useState<UserRow | null>(null);
  const [editForm, setEditForm] = useState({ name: '', email: '', password: '', role: 'owner', isActive: true });

  const [detail, setDetail] = useState<any>(null);
  const [impersonateTarget, setImpersonateTarget] = useState<{ _id: string; name: string; email: string } | null>(null);
  const [trashTarget, setTrashTarget] = useState<UserRow | null>(null);
  const [bin, setBin] = useState<{ owners: any[]; tenants: any[] } | null>(null);

  const isMe = (r: { _id: string }) => String(r._id) === String(me?.id);

  const load = async () => {
    setLoading(true);
    try {
      const [u, p]: any = await Promise.all([api.get('/admin/users'), api.get('/admin/plans')]);
      setRows(u.data || []);
      setPlans(p.data || []);
    } catch (e: any) {
      showToast(e.message || 'Failed to load users', 'error');
    } finally {
      setLoading(false);
    }
  };

  const loadBin = async () => {
    setBin(null);
    try {
      const res: any = await api.get('/auth/bin');
      setBin(res.data || { owners: [], tenants: [] });
    } catch (e: any) {
      showToast(e.message || 'Failed to load recycle bin', 'error');
      setBin({ owners: [], tenants: [] });
    }
  };

  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (params.get('new') === '1') {
      setCreateOpen(true);
      params.delete('new');
      setParams(params, { replace: true });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (tab === 'bin') loadBin();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tab]);

  const defaultPlanId = plans.find((p) => p.isDefault)?._id || '';
  useEffect(() => {
    if (!createForm.planId && defaultPlanId) setCreateForm((f) => ({ ...f, planId: defaultPlanId }));
  }, [defaultPlanId, createForm.planId]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return rows.filter(
      (r) =>
        (roleFilter === 'all' || r.role === roleFilter) &&
        (statusFilter === 'all' || (statusFilter === 'active' ? r.isActive !== false : r.isActive === false)) &&
        (!q || r.name.toLowerCase().includes(q) || r.email.toLowerCase().includes(q))
    );
  }, [rows, search, roleFilter, statusFilter]);

  const owners = rows.filter((r) => r.role === 'owner');
  const counts = {
    owners: owners.length,
    admins: rows.filter((r) => r.role === 'admin').length,
    paid: owners.filter((r) => r.paidPlan && r.subStatus === 'active').length,
    inactive: rows.filter((r) => r.isActive === false).length,
    neverSignedIn: owners.filter((r) => !r.lastLoginAt).length,
  };

  /* ---------- actions ---------- */

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!createForm.name.trim() || !createForm.email.trim() || createForm.password.length < 8) {
      showToast('Name, email and a password of at least 8 characters are required', 'error');
      return;
    }
    setSaving(true);
    try {
      await api.post('/admin/users', createForm);
      const plan = plans.find((p) => p._id === createForm.planId);
      showToast(
        createForm.role === 'admin'
          ? 'Admin created'
          : plan && plan.monthlyPrice + plan.yearlyPrice > 0
          ? `Owner created on a 14-day ${plan.name} trial`
          : 'Owner created',
        'success'
      );
      setCreateOpen(false);
      setCreateForm({ name: '', email: '', password: '', role: 'owner', planId: defaultPlanId, cycle: 'monthly' });
      await load();
    } catch (err: any) {
      showToast(err.message || 'Could not create user', 'error');
    } finally {
      setSaving(false);
    }
  };

  const openEdit = (r: UserRow) => {
    setEditRow(r);
    setEditForm({ name: r.name, email: r.email, password: '', role: r.role, isActive: r.isActive !== false });
  };

  const handleEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editRow) return;
    if (editForm.password && editForm.password.length < 8) {
      showToast('New password must be at least 8 characters (or leave it blank)', 'error');
      return;
    }
    setSaving(true);
    try {
      const body: any = { name: editForm.name, email: editForm.email, role: editForm.role, isActive: editForm.isActive };
      if (editForm.password) body.password = editForm.password;
      await api.put(`/admin/users/${editRow._id}`, body);
      showToast('Changes saved', 'success');
      setEditRow(null);
      await load();
    } catch (err: any) {
      showToast(err.message || 'Could not save changes', 'error');
    } finally {
      setSaving(false);
    }
  };

  const toggleActive = async (r: UserRow) => {
    try {
      await api.patch(`/admin/users/${r._id}/active`, { isActive: r.isActive === false });
      showToast(r.isActive === false ? `${r.name} can sign in again` : `${r.name} can no longer sign in`, 'success');
      await load();
    } catch (err: any) {
      showToast(err.message || 'Could not change status', 'error');
    }
  };

  const confirmTrash = async () => {
    if (!trashTarget) return;
    try {
      await api.delete(`/admin/users/${trashTarget._id}`);
      showToast('Owner moved to the recycle bin (restorable for 30 days)', 'success');
      setTrashTarget(null);
      await load();
    } catch (err: any) {
      showToast(err.message || 'Could not move to bin', 'error');
    }
  };

  const confirmImpersonate = async () => {
    if (!impersonateTarget) return;
    try {
      const res: any = await api.post(`/admin/users/${impersonateTarget._id}/impersonate`, {});
      const { token, user } = res.data;
      setImpersonateTarget(null);
      startImpersonation({ token, user: { id: user._id, name: user.name, email: user.email, role: user.role } });
      showToast(`You're now viewing HelloTenant as ${user.name}`, 'success');
      navigate(user.role === 'admin' ? '/admin' : '/', { replace: true });
    } catch (err: any) {
      showToast(err.message || 'Could not sign in as this user', 'error');
      setImpersonateTarget(null);
    }
  };

  const openDetail = async (r: UserRow) => {
    setDetail({ loading: true, user: r });
    try {
      const res: any = await api.get(`/admin/users/${r._id}`);
      setDetail(res.data);
    } catch (err: any) {
      showToast(err.message || 'Could not load user', 'error');
      setDetail(null);
    }
  };

  const restore = async (kind: 'owner' | 'tenant', id: string) => {
    try {
      await api.post(`/auth/bin/restore-${kind}/${id}`, {});
      showToast(`${kind === 'owner' ? 'Owner' : 'Tenant'} restored`, 'success');
      await loadBin();
      if (kind === 'owner') await load();
    } catch (err: any) {
      showToast(err.message || 'Could not restore', 'error');
    }
  };

  /* ---------- render ---------- */

  const exportRows = filtered.map((r) => ({
    name: r.name,
    email: r.email,
    role: r.role,
    account: r.isActive === false ? 'deactivated' : 'active',
    plan: r.planName || '',
    subscription: r.subStatus || '',
    properties: r.role === 'owner' ? r.stats.properties : '',
    activeTenants: r.role === 'owner' ? r.stats.activeTenants : '',
    signIns: r.loginCount || 0,
    lastSignIn: r.lastLoginAt || '',
    joined: r.createdAt || '',
  }));

  const selectablePlans = plans.filter((p) => p.isActive);
  const selectedPlan = plans.find((p) => p._id === createForm.planId);
  const selectedPaid = !!selectedPlan && selectedPlan.monthlyPrice + selectedPlan.yearlyPrice > 0;

  return (
    <div className="space-y-6">
      <PageHeader
        title="Users"
        subtitle="Everyone with a HelloTenant account. Open a user for details, or view the app as them."
        actions={
          tab === 'users' && (
            <button
              type="button"
              onClick={() => setCreateOpen(true)}
              className="inline-flex items-center px-4 py-2 rounded-md shadow-sm text-sm font-medium text-white bg-primary-600 hover:bg-primary-700"
            >
              <Plus className="-ml-1 mr-1.5 h-4 w-4" />
              New user
            </button>
          )
        }
      />

      <Tabs
        active={tab}
        onChange={(t) => setTab(t as any)}
        tabs={[
          { id: 'users', label: 'All users', icon: UsersIcon, count: rows.length },
          { id: 'bin', label: 'Recycle bin', icon: Archive },
        ]}
      />

      {tab === 'users' && (
        <>
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
            <Stat label="Owners" value={num(counts.owners)} hint={`${counts.admins} admin${counts.admins === 1 ? '' : 's'}`} />
            <Stat label="On a paid plan" value={num(counts.paid)} tone="good" hint={counts.owners ? `${Math.round((counts.paid / counts.owners) * 100)}% of owners` : undefined} />
            <Stat label="Never signed in" value={num(counts.neverSignedIn)} tone={counts.neverSignedIn ? 'warn' : 'default'} hint="Owners who haven't logged in yet" />
            <Stat label="Deactivated" value={num(counts.inactive)} hint="Can't sign in" />
          </div>

          <Card bodyClassName="p-0">
            <div className="flex flex-col lg:flex-row lg:items-center gap-3 p-4 border-b border-slate-100">
              <SearchInput value={search} onChange={setSearch} placeholder="Search by name or email" />
              <div className="flex flex-wrap gap-2 items-center lg:ml-auto">
                <Segmented
                  value={roleFilter}
                  onChange={setRoleFilter}
                  options={[
                    { value: 'owner', label: 'Owners' },
                    { value: 'admin', label: 'Admins' },
                    { value: 'all', label: 'Everyone' },
                  ]}
                />
                <Segmented
                  value={statusFilter}
                  onChange={setStatusFilter}
                  options={[
                    { value: 'all', label: 'Any status' },
                    { value: 'active', label: 'Active' },
                    { value: 'inactive', label: 'Deactivated' },
                  ]}
                />
                <ExportButton filename="hellotenant-users.csv" rows={exportRows} />
              </div>
            </div>

            {loading ? (
              <Loading />
            ) : (
              <DataTable<UserRow>
                rows={filtered}
                empty={rows.length ? 'No users match these filters' : 'No users yet'}
                columns={[
                  {
                    key: 'name',
                    label: 'User',
                    render: (r) => (
                      <button type="button" onClick={() => openDetail(r)} className="text-left hover:opacity-80">
                        <UserCell name={`${r.name}${isMe(r) ? ' (you)' : ''}`} email={r.email} />
                      </button>
                    ),
                  },
                  {
                    key: 'plan',
                    label: 'Plan',
                    render: (r) =>
                      r.role === 'admin' ? (
                        <Badge tone="blue">Admin</Badge>
                      ) : (
                        <div className="flex items-center gap-2">
                          <span className="text-slate-800">{r.planName || '—'}</span>
                          {r.paidPlan && <SubStatus status={r.subStatus} />}
                        </div>
                      ),
                  },
                  { key: 'properties', label: 'Properties', align: 'right', render: (r) => (r.role === 'owner' ? r.stats.properties : '—') },
                  { key: 'tenants', label: 'Tenants', align: 'right', render: (r) => (r.role === 'owner' ? r.stats.activeTenants : '—') },
                  {
                    key: 'lastActive',
                    label: 'Last seen',
                    render: (r) => <span title={dateTime(r.lastActiveAt)}>{timeAgo(r.lastActiveAt)}</span>,
                  },
                  {
                    key: 'account',
                    label: 'Account',
                    render: (r) => (r.isActive === false ? <Badge tone="red">Deactivated</Badge> : <Badge tone="green">Active</Badge>),
                  },
                  {
                    key: 'actions',
                    label: '',
                    align: 'right',
                    render: (r) => (
                      <div className="flex justify-end gap-1.5">
                        <button
                          type="button"
                          disabled={isMe(r) || r.isActive === false}
                          title={isMe(r) ? 'This is you' : r.isActive === false ? 'Activate the account first' : `See HelloTenant exactly as ${r.name} does`}
                          onClick={() => setImpersonateTarget(r)}
                          className={`${btn} text-white bg-primary-600 hover:bg-primary-700 disabled:bg-slate-100 disabled:text-slate-400 disabled:cursor-not-allowed`}
                        >
                          <UserCheck className="h-3.5 w-3.5" />
                          Impersonate
                        </button>
                        <button type="button" onClick={() => openEdit(r)} title="Edit" className={`${btn} text-slate-700 bg-slate-100 hover:bg-slate-200`}>
                          <Pencil className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          disabled={isMe(r)}
                          onClick={() => toggleActive(r)}
                          title={r.isActive === false ? 'Allow sign-in' : 'Block sign-in'}
                          className={`${btn} ${
                            r.isActive === false ? 'text-emerald-700 bg-emerald-50 hover:bg-emerald-100' : 'text-amber-700 bg-amber-50 hover:bg-amber-100'
                          } disabled:opacity-30 disabled:cursor-not-allowed`}
                        >
                          <Power className="h-3.5 w-3.5" />
                        </button>
                        {r.role === 'owner' && (
                          <button type="button" onClick={() => setTrashTarget(r)} title="Move to recycle bin" className={`${btn} text-rose-700 bg-rose-50 hover:bg-rose-100`}>
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        )}
                      </div>
                    ),
                  },
                ]}
              />
            )}
          </Card>
        </>
      )}

      {tab === 'bin' &&
        (!bin ? (
          <Loading />
        ) : (
          <div className="space-y-4">
            <Card title="Owners in the bin" subtitle="Deleted for good, with all their data, when the countdown reaches zero" bodyClassName="pt-3 pb-2">
              <DataTable
                rows={bin.owners}
                empty="The bin has no owners"
                columns={[
                  { key: 'name', label: 'Owner', render: (o: any) => <UserCell name={o.name} email={o.email} /> },
                  { key: 'deletedAt', label: 'Moved to bin', render: (o: any) => date(o.deletedAt) },
                  { key: 'days', label: 'Deleted in', render: (o: any) => <Badge tone="amber">{o.daysLeftInTrash} days</Badge> },
                  {
                    key: 'a',
                    label: '',
                    align: 'right',
                    render: (o: any) => (
                      <button onClick={() => restore('owner', o._id)} className={`${btn} text-primary-700 bg-primary-50 hover:bg-primary-100`}>
                        <RotateCcw className="h-3.5 w-3.5" /> Restore
                      </button>
                    ),
                  },
                ]}
              />
            </Card>
            <Card title="Tenants in the bin" bodyClassName="pt-3 pb-2">
              <DataTable
                rows={bin.tenants}
                empty="The bin has no tenants"
                columns={[
                  { key: 'fullName', label: 'Tenant' },
                  { key: 'owner', label: 'Owner', render: (t: any) => t.owner?.name || '—' },
                  { key: 'property', label: 'Property', render: (t: any) => t.property?.name || '—' },
                  { key: 'days', label: 'Deleted in', render: (t: any) => <Badge tone="amber">{t.daysLeftInTrash} days</Badge> },
                  {
                    key: 'a',
                    label: '',
                    align: 'right',
                    render: (t: any) => (
                      <button onClick={() => restore('tenant', t._id)} className={`${btn} text-primary-700 bg-primary-50 hover:bg-primary-100`}>
                        <RotateCcw className="h-3.5 w-3.5" /> Restore
                      </button>
                    ),
                  },
                ]}
              />
            </Card>
          </div>
        ))}

      {/* ---------- create ---------- */}
      {createOpen && (
        <Modal title="Add a user" subtitle="They can sign in straight away with this email and password." onClose={() => setCreateOpen(false)}>
          <form onSubmit={handleCreate} className="space-y-4">
            <Field label="Account type">
              <Segmented
                value={createForm.role}
                onChange={(v) => setCreateForm((f) => ({ ...f, role: v }))}
                options={[
                  { value: 'owner', label: 'Property owner' },
                  { value: 'admin', label: 'HelloTenant admin' },
                ]}
              />
            </Field>
            <Field label="Full name">
              <input className={inputCls} value={createForm.name} onChange={(e) => setCreateForm((f) => ({ ...f, name: e.target.value }))} />
            </Field>
            <Field label="Email">
              <input type="email" className={inputCls} value={createForm.email} onChange={(e) => setCreateForm((f) => ({ ...f, email: e.target.value }))} />
            </Field>
            <Field label="Password" hint="At least 8 characters. Share it with them securely.">
              <input
                type="password"
                autoComplete="new-password"
                className={inputCls}
                value={createForm.password}
                onChange={(e) => setCreateForm((f) => ({ ...f, password: e.target.value }))}
              />
            </Field>
            {createForm.role === 'owner' && (
              <div className="grid grid-cols-2 gap-3">
                <Field label="Plan">
                  <select className={inputCls} value={createForm.planId} onChange={(e) => setCreateForm((f) => ({ ...f, planId: e.target.value }))}>
                    {selectablePlans.map((p) => (
                      <option key={p._id} value={p._id}>
                        {p.name} {p.monthlyPrice ? `· ${inr(p.monthlyPrice)}/mo` : '· Free'}
                      </option>
                    ))}
                  </select>
                </Field>
                {selectedPaid && (
                  <Field label="Billing">
                    <select className={inputCls} value={createForm.cycle} onChange={(e) => setCreateForm((f) => ({ ...f, cycle: e.target.value }))}>
                      <option value="monthly">Monthly · {inr(selectedPlan!.monthlyPrice)}</option>
                      <option value="yearly">Yearly · {inr(selectedPlan!.yearlyPrice)}</option>
                    </select>
                  </Field>
                )}
              </div>
            )}
            {createForm.role === 'owner' && selectedPaid && (
              <p className="text-xs text-slate-600 bg-violet-50 rounded-md p-2.5">
                Paid plans start with a 14-day trial. Record their first payment under Subscriptions to activate it.
              </p>
            )}
            <ModalActions onCancel={() => setCreateOpen(false)} saving={saving} submitLabel="Create account" />
          </form>
        </Modal>
      )}

      {/* ---------- edit ---------- */}
      {editRow && (
        <Modal title={`Edit ${editRow.name}`} subtitle="Leave the password blank to keep the current one." onClose={() => setEditRow(null)}>
          <form onSubmit={handleEdit} className="space-y-4">
            {!isMe(editRow) && (
              <div className="flex flex-wrap gap-4">
                <Field label="Account type">
                  <Segmented
                    value={editForm.role}
                    onChange={(v) => setEditForm((f) => ({ ...f, role: v }))}
                    options={[
                      { value: 'owner', label: 'Owner' },
                      { value: 'admin', label: 'Admin' },
                    ]}
                  />
                </Field>
                <Field label="Sign-in">
                  <Segmented
                    value={editForm.isActive ? 'active' : 'inactive'}
                    onChange={(v) => setEditForm((f) => ({ ...f, isActive: v === 'active' }))}
                    options={[
                      { value: 'active', label: 'Allowed' },
                      { value: 'inactive', label: 'Blocked' },
                    ]}
                  />
                </Field>
              </div>
            )}
            <Field label="Full name">
              <input className={inputCls} value={editForm.name} onChange={(e) => setEditForm((f) => ({ ...f, name: e.target.value }))} />
            </Field>
            <Field label="Email">
              <input type="email" className={inputCls} value={editForm.email} onChange={(e) => setEditForm((f) => ({ ...f, email: e.target.value }))} />
            </Field>
            <Field label="New password (optional)">
              <input
                type="password"
                autoComplete="new-password"
                className={inputCls}
                value={editForm.password}
                onChange={(e) => setEditForm((f) => ({ ...f, password: e.target.value }))}
              />
            </Field>
            {editRow.role === 'owner' && editForm.role === 'admin' && (
              <p className="text-xs text-amber-800 bg-amber-50 rounded-md p-2.5">
                Admins don't have property data. This owner's properties and tenants stay saved but won't be visible until the account is switched back
                to Owner.
              </p>
            )}
            {editRow.role === 'owner' && (
              <p className="text-xs text-slate-500">
                To change their plan, go to{' '}
                <Link className="text-primary-600 font-medium" to={`/admin/subscriptions?owner=${editRow._id}`}>
                  Subscriptions
                </Link>
                .
              </p>
            )}
            <ModalActions onCancel={() => setEditRow(null)} saving={saving} submitLabel="Save changes" />
          </form>
        </Modal>
      )}

      {/* ---------- detail ---------- */}
      {detail && (
        <Modal wide title={detail.user.name} subtitle={detail.user.email} onClose={() => setDetail(null)}>
          {detail.loading ? <Loading /> : <UserDetail d={detail} onImpersonate={() => { setImpersonateTarget(detail.user); setDetail(null); }} isMe={isMe(detail.user)} />}
        </Modal>
      )}

      <ConfirmDialog
        isOpen={!!impersonateTarget}
        type="warning"
        title={`View HelloTenant as ${impersonateTarget?.name}?`}
        message={
          impersonateTarget
            ? `You'll see exactly what ${impersonateTarget.name} (${impersonateTarget.email}) sees, and anything you change is saved to their account. This lasts up to 2 hours and is recorded in the activity log. Use "Return to admin" in the yellow banner to switch back.`
            : ''
        }
        confirmText="Impersonate"
        onCancel={() => setImpersonateTarget(null)}
        onConfirm={confirmImpersonate}
      />

      <ConfirmDialog
        isOpen={!!trashTarget}
        title="Move this owner to the recycle bin?"
        message={
          trashTarget
            ? `${trashTarget.name} (${trashTarget.email}) won't be able to sign in. You can restore them within 30 days. After that, their account and all of their properties, tenants and payments are permanently deleted.`
            : ''
        }
        confirmText="Move to bin"
        type="danger"
        onCancel={() => setTrashTarget(null)}
        onConfirm={confirmTrash}
      />
    </div>
  );
};

const UserDetail: React.FC<{ d: any; onImpersonate: () => void; isMe: boolean }> = ({ d, onImpersonate, isMe }) => {
  const u = d.user;
  const s = d.subscription;
  return (
    <div className="space-y-6">
      <div className="flex flex-wrap gap-2">
        <Badge tone={u.role === 'admin' ? 'blue' : 'slate'}>{u.role === 'admin' ? 'Admin' : 'Property owner'}</Badge>
        {u.isActive === false ? <Badge tone="red">Deactivated</Badge> : <Badge tone="green">Can sign in</Badge>}
      </div>

      <dl className="grid grid-cols-2 sm:grid-cols-4 gap-4 text-sm">
        {[
          ['Joined', date(u.createdAt)],
          ['Added by', u.createdBy?.name || '—'],
          ['Last sign-in', u.lastLoginAt ? timeAgo(u.lastLoginAt) : 'Never'],
          ['Total sign-ins', num(u.loginCount || 0)],
        ].map(([k, v]) => (
          <div key={k}>
            <dt className="text-xs text-slate-500">{k}</dt>
            <dd className="font-medium text-slate-900">{v}</dd>
          </div>
        ))}
      </dl>

      {s && (
        <section className="rounded-lg border border-slate-200 p-4">
          <div className="flex items-start justify-between gap-3">
            <div>
              <h3 className="text-sm font-semibold text-slate-900 flex items-center gap-2">
                {s.plan?.name || 'No plan'} plan <SubStatus status={s.status} />
              </h3>
              <p className="text-xs text-slate-500 mt-1">
                {s.price ? `${inr(s.price)} / ${s.cycle === 'yearly' ? 'year' : 'month'}` : 'Free'}
                {s.currentPeriodEnd && (
                  <>
                    {' · '}
                    {s.status === 'trial' ? 'Trial ends' : s.status === 'expired' ? 'Ended' : 'Paid until'} {date(s.currentPeriodEnd)}
                  </>
                )}
                {' · '}Total paid {inr(s.totalPaid)}
              </p>
            </div>
            <Link to={`/admin/subscriptions?owner=${u._id}`} className="text-xs font-medium text-primary-600 hover:text-primary-700 whitespace-nowrap">
              Manage plan
            </Link>
          </div>
          {d.payments?.length > 0 && (
            <ul className="mt-3 divide-y divide-slate-100 text-sm">
              {d.payments.slice(0, 5).map((p: any) => (
                <li key={p._id} className="py-1.5 flex justify-between gap-3">
                  <span className="text-slate-600">
                    {date(p.paidAt)} · {p.planName} · {String(p.method).replace('_', ' ')}
                  </span>
                  <span className="font-medium text-slate-900 tabular-nums">{inr(p.amount)}</span>
                </li>
              ))}
            </ul>
          )}
        </section>
      )}

      {d.business && (
        <section>
          <h3 className="text-sm font-semibold text-slate-900 mb-2">Their rental business</h3>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <Stat label="Monthly rent roll" value={inr(d.business.monthlyRental)} />
            <Stat label="Active tenants" value={num(d.business.activeTenants)} />
            <Stat label="Income recorded" value={inr(d.business.totalIncome)} tone="good" />
            <Stat label="Overdue rent" value={inr(d.business.overdueRent)} tone={d.business.overdueRent ? 'warn' : 'default'} />
          </div>
        </section>
      )}

      {d.features && (
        <section>
          <h3 className="text-sm font-semibold text-slate-900 mb-2">What they use</h3>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
            {d.features.map((f: any) => (
              <div key={f.label} className={`rounded-lg border px-3 py-2 ${f.count ? 'border-slate-200' : 'border-dashed border-slate-200 bg-slate-50'}`}>
                <div className={`text-lg font-semibold tabular-nums ${f.count ? 'text-slate-900' : 'text-slate-400'}`}>{num(f.count)}</div>
                <div className="text-xs text-slate-500">{f.label}</div>
              </div>
            ))}
          </div>
        </section>
      )}

      <section>
        <h3 className="text-sm font-semibold text-slate-900 mb-1">Recent activity</h3>
        <ActivityList items={d.activity || []} compact />
      </section>

      {!isMe && u.isActive !== false && (
        <div className="flex justify-end pt-2 border-t border-slate-100">
          <button
            type="button"
            onClick={onImpersonate}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-md text-sm font-medium text-white bg-primary-600 hover:bg-primary-700"
          >
            <UserCheck className="h-4 w-4" />
            Impersonate {u.name}
          </button>
        </div>
      )}
      {d.user && !d.features && !d.subscription && u.role === 'owner' && <Empty>No data yet.</Empty>}
    </div>
  );
};

export default AdminUsers;
