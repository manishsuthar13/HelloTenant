import React, { useEffect, useMemo, useState } from 'react';
import { api } from '../../utils/api';
import { PageHeader, Card, DataTable, ExportButton, Loading, ErrorBox, Badge, Segmented, SearchInput, inputCls, inr, num, date } from '../../components/admin/ui';

const AdminTenants: React.FC = () => {
  const [rows, setRows] = useState<any[] | null>(null);
  const [error, setError] = useState('');
  const [search, setSearch] = useState('');
  const [owner, setOwner] = useState('');
  const [status, setStatus] = useState('active');

  const load = async () => {
    setError('');
    try {
      const res: any = await api.get('/admin/tenants');
      setRows(res.data || []);
    } catch (e: any) {
      setError(e.message || 'Failed to load tenants');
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

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return (rows || []).filter(
      (r) =>
        (!owner || String(r.owner._id) === owner) &&
        (status === 'all' || (status === 'expired' ? r.leaseExpired : r.status === status)) &&
        (!q || r.name.toLowerCase().includes(q) || r.property.toLowerCase().includes(q) || String(r.room).toLowerCase().includes(q))
    );
  }, [rows, search, owner, status]);

  if (error) return <ErrorBox message={error} onRetry={load} />;
  if (!rows) return <Loading />;

  const active = rows.filter((r) => r.status === 'active');
  const expired = rows.filter((r) => r.leaseExpired).length;
  const rent = filtered.filter((r) => r.status === 'active').reduce((s, r) => s + r.rent, 0);

  return (
    <div className="space-y-6">
      <PageHeader
        title="Tenants"
        subtitle={`Every tenant across all owners. Personal documents (Aadhaar, phone) stay private to each owner. Showing ${num(filtered.length)}, paying ${inr(rent)} a month.`}
      />
      <Card bodyClassName="p-0">
        <div className="flex flex-col lg:flex-row lg:items-center gap-3 p-4 border-b border-slate-100">
          <SearchInput value={search} onChange={setSearch} placeholder="Search tenant, property or room" />
          <div className="flex flex-wrap items-center gap-2 lg:ml-auto">
            <select value={owner} onChange={(e) => setOwner(e.target.value)} className={`${inputCls} w-auto`}>
              <option value="">All owners</option>
              {owners.map(([id, name]) => (
                <option key={id} value={id}>
                  {name}
                </option>
              ))}
            </select>
            <Segmented
              value={status}
              onChange={setStatus}
              options={[
                { value: 'active', label: `Living (${active.length})` },
                { value: 'expired', label: `Lease ended (${expired})` },
                { value: 'inactive', label: 'Moved out' },
                { value: 'all', label: 'All' },
              ]}
            />
            <ExportButton
              filename="hellotenant-tenants.csv"
              rows={filtered.map((r) => ({
                tenant: r.name,
                owner: r.owner.name,
                property: r.property,
                room: r.room,
                monthlyRent: r.rent,
                status: r.status,
                movedIn: r.moveIn || '',
                leaseEnds: r.leaseEnd || '',
              }))}
            />
          </div>
        </div>
        <DataTable
          rows={filtered}
          empty={rows.length ? 'No tenants match these filters' : 'No tenants on HelloTenant yet'}
          columns={[
            { key: 'name', label: 'Tenant', render: (r: any) => <span className="font-medium text-slate-900">{r.name}</span> },
            { key: 'property', label: 'Property · room', render: (r: any) => `${r.property} · ${r.room}` },
            { key: 'owner', label: 'Owner', render: (r: any) => r.owner.name },
            { key: 'rent', label: 'Rent', align: 'right', render: (r: any) => inr(r.rent) },
            { key: 'moveIn', label: 'Moved in', render: (r: any) => date(r.moveIn) },
            {
              key: 'leaseEnd',
              label: 'Lease ends',
              render: (r: any) => (r.leaseEnd ? <span className={r.leaseExpired ? 'text-rose-700' : ''}>{date(r.leaseEnd)}</span> : <span className="text-slate-400">Open-ended</span>),
            },
            {
              key: 'status',
              label: 'Status',
              render: (r: any) =>
                r.status !== 'active' ? <Badge>Moved out</Badge> : r.leaseExpired ? <Badge tone="amber">Lease ended</Badge> : <Badge tone="green">Living</Badge>,
            },
          ]}
        />
      </Card>
    </div>
  );
};

export default AdminTenants;
