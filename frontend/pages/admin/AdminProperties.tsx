import React, { useEffect, useMemo, useState } from 'react';
import { api } from '../../utils/api';
import { PageHeader, Card, DataTable, ExportButton, Loading, ErrorBox, Badge, Segmented, SearchInput, inputCls, inr, num, date } from '../../components/admin/ui';

const TYPE_LABEL: Record<string, string> = { pg: 'PG', apartment: 'Apartment', house: 'House', commercial: 'Commercial', other: 'Other' };

const AdminProperties: React.FC = () => {
  const [rows, setRows] = useState<any[] | null>(null);
  const [error, setError] = useState('');
  const [search, setSearch] = useState('');
  const [owner, setOwner] = useState('');
  const [type, setType] = useState('all');

  const load = async () => {
    setError('');
    try {
      const res: any = await api.get('/admin/properties');
      setRows(res.data || []);
    } catch (e: any) {
      setError(e.message || 'Failed to load properties');
    }
  };
  useEffect(() => {
    load();
  }, []);

  const owners = useMemo(() => {
    const m = new Map<string, string>();
    (rows || []).forEach((r) => m.set(String(r.owner._id), r.owner.name));
    return [...m.entries()].sort((a, b) => a[1].localeCompare(b[1]));
  }, [rows]);
  const types = useMemo(() => [...new Set((rows || []).map((r) => r.type))], [rows]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return (rows || []).filter(
      (r) =>
        (!owner || String(r.owner._id) === owner) &&
        (type === 'all' || r.type === type) &&
        (!q || r.name.toLowerCase().includes(q) || (r.address || '').toLowerCase().includes(q))
    );
  }, [rows, search, owner, type]);

  if (error) return <ErrorBox message={error} onRetry={load} />;
  if (!rows) return <Loading />;

  const units = filtered.reduce((s, r) => s + r.units, 0);
  const tenants = filtered.reduce((s, r) => s + r.tenants, 0);

  return (
    <div className="space-y-6">
      <PageHeader
        title="Properties"
        subtitle={`${num(filtered.length)} properties · ${num(units)} units · ${num(tenants)} tenants${units ? ` · ${Math.round((tenants / units) * 100)}% occupied` : ''}`}
      />
      <Card bodyClassName="p-0">
        <div className="flex flex-col lg:flex-row lg:items-center gap-3 p-4 border-b border-slate-100">
          <SearchInput value={search} onChange={setSearch} placeholder="Search by name or address" />
          <div className="flex flex-wrap items-center gap-2 lg:ml-auto">
            <select value={owner} onChange={(e) => setOwner(e.target.value)} className={`${inputCls} w-auto`}>
              <option value="">All owners</option>
              {owners.map(([id, name]) => (
                <option key={id} value={id}>
                  {name}
                </option>
              ))}
            </select>
            <Segmented value={type} onChange={setType} options={[{ value: 'all', label: 'All types' }, ...types.map((t) => ({ value: t, label: TYPE_LABEL[t] || t }))]} />
            <ExportButton
              filename="hellotenant-properties.csv"
              rows={filtered.map((r) => ({
                property: r.name,
                address: r.address || '',
                type: TYPE_LABEL[r.type] || r.type,
                owner: r.owner.name,
                units: r.units,
                tenants: r.tenants,
                occupancyPct: r.occupancyPct,
                monthlyRent: r.rentRoll,
                status: r.status,
              }))}
            />
          </div>
        </div>
        <DataTable
          rows={filtered}
          empty={rows.length ? 'No properties match these filters' : 'No owner has added a property yet'}
          columns={[
            {
              key: 'name',
              label: 'Property',
              render: (r: any) => (
                <div>
                  <div className="font-medium text-slate-900">{r.name}</div>
                  <div className="text-xs text-slate-500 truncate max-w-[260px]">{r.address || 'No address'}</div>
                </div>
              ),
            },
            { key: 'type', label: 'Type', render: (r: any) => <Badge>{TYPE_LABEL[r.type] || r.type}</Badge> },
            { key: 'owner', label: 'Owner', render: (r: any) => r.owner.name },
            { key: 'units', label: 'Units', align: 'right' },
            { key: 'tenants', label: 'Tenants', align: 'right' },
            {
              key: 'occupancyPct',
              label: 'Occupancy',
              align: 'right',
              render: (r: any) => (
                <span className={r.units && r.occupancyPct < 50 ? 'text-amber-700' : ''}>{r.units ? `${r.occupancyPct}%` : '—'}</span>
              ),
            },
            { key: 'rentRoll', label: 'Monthly rent', align: 'right', render: (r: any) => inr(r.rentRoll) },
            {
              key: 'status',
              label: 'Listing',
              render: (r: any) => (r.status === 'inactive' ? <Badge>Inactive</Badge> : <Badge tone="green">Active</Badge>),
            },
            { key: 'createdAt', label: 'Added', render: (r: any) => date(r.createdAt) },
          ]}
        />
      </Card>
    </div>
  );
};

export default AdminProperties;
