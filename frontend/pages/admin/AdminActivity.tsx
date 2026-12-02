import React, { useEffect, useState } from 'react';
import { LogIn, ShieldAlert, UserCheck, ClipboardList } from 'lucide-react';
import { api } from '../../utils/api';
import { PageHeader, Card, Stat, ActivityList, ExportButton, Loading, ErrorBox, Segmented, describeActivity, num } from '../../components/admin/ui';

const FILTERS = [
  { value: '', label: 'Everything' },
  { value: 'login', label: 'Sign-ins' },
  { value: 'login_failed', label: 'Failed sign-ins' },
  { value: 'admin', label: 'Admin changes' },
  { value: 'impersonate_start', label: 'Impersonation' },
];

const AdminActivity: React.FC = () => {
  const [filter, setFilter] = useState('');
  const [rows, setRows] = useState<any[] | null>(null);
  const [summary, setSummary] = useState<any>(null);
  const [error, setError] = useState('');

  const load = async () => {
    setError('');
    setRows(null);
    try {
      const res: any = await api.get(`/admin/activity?limit=300${filter ? `&action=${filter}` : ''}`);
      setRows(res.data || []);
      setSummary(res.summary);
    } catch (e: any) {
      setError(e.message || 'Failed to load activity');
    }
  };

  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [filter]);

  if (error) return <ErrorBox message={error} onRetry={load} />;

  return (
    <div className="space-y-6">
      <PageHeader title="Activity" subtitle="Who signed in, what admins changed, and when someone viewed the app as another user." />

      {summary && (
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          <Stat label="Sign-ins this week" icon={LogIn} value={num(summary.signIns7d)} />
          <Stat
            label="Failed sign-ins this week"
            icon={ShieldAlert}
            tone={summary.failed7d > 5 ? 'bad' : summary.failed7d ? 'warn' : 'default'}
            value={num(summary.failed7d)}
            hint={summary.failed7d > 5 ? 'Unusually high. Check for wrong passwords or misuse' : 'Wrong email or password'}
          />
          <Stat label="Admin changes (30 days)" icon={ClipboardList} value={num(summary.adminChanges30d)} hint="Accounts, plans and payments" />
          <Stat label="Impersonations (30 days)" icon={UserCheck} value={num(summary.impersonations30d)} />
        </div>
      )}

      <Card
        bodyClassName="px-5 pb-3"
        title="Activity log"
        subtitle="Kept for 180 days"
        actions={
          <ExportButton
            filename="hellotenant-activity.csv"
            rows={(rows || []).map((a) => ({
              when: a.createdAt,
              what: describeActivity(a),
              type: a.action,
              by: a.user?.email || a.email || '',
              about: a.target?.email || '',
              viaImpersonation: a.impersonatedBy?.email || '',
            }))}
          />
        }
      >
        <div className="py-3">
          <Segmented value={filter} onChange={setFilter} options={FILTERS} />
        </div>
        {rows === null ? <Loading /> : <ActivityList items={rows} />}
      </Card>
    </div>
  );
};

export default AdminActivity;
