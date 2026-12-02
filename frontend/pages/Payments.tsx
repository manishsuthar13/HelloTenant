import React, { useEffect, useMemo, useState } from 'react';
import { Filter, Download, CheckCircle, Clock, Plus, X, Calendar } from 'lucide-react';
import { formatCurrency, formatDate } from '../utils';
import { Fee, Payment, Tenant } from '../types';
import { exportPaymentsReport } from '../pdfUtils';
import { useToast } from '../components/Toast';
import { api } from '../utils/api';

const mapPaymentType = (paymentType?: string): Payment['type'] => {
  switch (paymentType) {
    case 'rent':
      return 'Rent';
    case 'deposite':
      return 'Deposit';
    case 'maintenance':
      return 'Maintenance';
    case 'electricity':
      return 'Electricity';
    default:
      return 'Other Fee';
  }
};

const mapPaymentStatus = (status?: string): Payment['status'] => {
  if (status === 'paid') return 'Paid';
  if (status === 'overdue') return 'Overdue';
  return 'Pending';
};

const Payments: React.FC = () => {
  const { showToast } = useToast();
  const [payments, setPayments] = useState<Payment[]>([]);
  const [tenants, setTenants] = useState<Tenant[]>([]);
  const [fees, setFees] = useState<Fee[]>([]);
  const [filterStatus, setFilterStatus] = useState<'All' | 'Paid' | 'Overdue' | 'Pending'>('All');
  const [showFees, setShowFees] = useState(false);

  const [isGenerateOpen, setIsGenerateOpen] = useState(false);
  const [generateMonth, setGenerateMonth] = useState<number>(() => new Date().getMonth() + 1);
  const [generateYear, setGenerateYear] = useState<number>(() => new Date().getFullYear());

  const [isFeeModalOpen, setIsFeeModalOpen] = useState(false);
  const [feeForm, setFeeForm] = useState({
    tenantId: '',
    feeType: 'Joining Fee' as Fee['feeType'],
    amount: '',
    dueDate: new Date().toISOString().split('T')[0],
    description: '',
  });

  const loadAll = async () => {
    try {
      const [pRes, tRes, fRes]: any = await Promise.all([api.get('/payments'), api.get('/tenants'), api.get('/fees')]);

      const mappedPayments: Payment[] = (pRes?.data || []).map((p: any) => {
        const status = mapPaymentStatus(p.status);
        const dueDate = (p.dueDate || p.createdAt || new Date().toISOString()).split('T')[0];
        const baseAmount = Number(p.amount || 0);
        const penaltyAmount = Number(p.penaltyAmount || 0);
        const totalAmount = Number(p.totalAmount ?? baseAmount + penaltyAmount);
        return {
          id: p._id,
          tenantId: p.tenant?._id || p.tenant,
          tenantName: p.tenant?.fullName || p.tenantSnapshot?.fullName || '',
          type: mapPaymentType(p.paymentType),
          originalAmount: baseAmount,
          penaltyAmount,
          totalAmount,
          dueDate,
          paymentDate: status === 'Paid' ? (p.updatedAt || dueDate) : undefined,
          status,
          method: undefined,
          overdueDays: Number(p.overdueDays || 0),
        };
      });

      const mappedTenants: Tenant[] = (tRes?.data || []).map((t: any) => ({
        id: t._id,
        name: t.fullName,
        mobile: t.mobile,
        email: t.email || undefined,
        address: t.Address || undefined,
        propertyId: t.property?._id || t.property,
        roomNumber: t.roomNumber,
        rentAmount: Number(t.monthlyRent || 0),
        deposit: Number(t.securityDeposite || 0),
        leaseStart: (t.leaseStart || new Date().toISOString()).split('T')[0],
        leaseEnd: t.leaseEnd ? String(t.leaseEnd).split('T')[0] : undefined,
        moveInDate: t.moveIn ? String(t.moveIn).split('T')[0] : undefined,
        status: t.status === 'active' ? 'Active' : 'Inactive',
        aadharNumber: t.AadharNo || undefined,
        aadharCard: t.aadharPhoto?.url || undefined,
        emergencyContactName: t.emergencyContact?.name || undefined,
        emergencyContactPhone: t.emergencyContact?.mobile || undefined,
        notes: t.notes || undefined,
        photoUrl: t.tenantPhoto?.url || undefined,
        createdAt: t.createdAt,
      }));

      const mappedFees: Fee[] = (fRes?.data || []).map((f: any) => ({
        id: f._id,
        tenantId: f.tenant?._id || f.tenant,
        tenantName: f.tenant?.fullName || '',
        feeType: (f.feeType || 'Custom') as any,
        amount: Number(f.amount || 0),
        dueDate: (f.dueDate || f.createdAt || new Date().toISOString()).split('T')[0],
        paymentDate: undefined,
        paymentMethod: undefined,
        status: f.status === 'paid' ? 'Paid' : f.status === 'overdue' ? 'Overdue' : 'Pending',
        description: f.description || undefined,
        createdAt: f.createdAt,
      }));

      setPayments(mappedPayments);
      setTenants(mappedTenants);
      setFees(mappedFees);
    } catch (e: any) {
      showToast(e.message || 'Failed to load payments', 'error');
    }
  };

  useEffect(() => {
    loadAll();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const filteredPayments = useMemo(() => {
    return payments.filter(p => (filterStatus === 'All' ? true : p.status === filterStatus));
  }, [payments, filterStatus]);

  const totals = useMemo(() => {
    const paid = payments.filter(p => p.status === 'Paid').reduce((a, p) => a + p.totalAmount, 0);
    const pendingPayments = payments.filter(p => p.status !== 'Paid').reduce((a, p) => a + p.totalAmount, 0);

    const paidFees = fees.filter(f => f.status === 'Paid').reduce((a, f) => a + f.amount, 0);
    const pendingFees = fees.filter(f => f.status !== 'Paid').reduce((a, f) => a + f.amount, 0);

    return {
      paid: paid + paidFees,
      pending: pendingPayments + pendingFees,
      pendingPayments,
      pendingFees,
    };
  }, [payments, fees]);

  const updateStatus = async (payment: Payment, status: 'paid' | 'pending' | 'overdue') => {
    try {
      await api.put(`/payments/${payment.id}/status`, { status });
      setPayments(prev => prev.map(p => (p.id === payment.id ? { ...p, status: mapPaymentStatus(status) } : p)));
      showToast('Payment updated', 'success');
    } catch (e: any) {
      showToast(e.message || 'Failed to update payment', 'error');
    }
  };

  const handleGenerate = async () => {
    try {
      const res: any = await api.post('/payments/generate', { month: generateMonth, year: generateYear });
      showToast(res?.message || 'Rents generated', 'success');
      setIsGenerateOpen(false);
      await loadAll();
    } catch (e: any) {
      showToast(e.message || 'Failed to generate rents', 'error');
    }
  };

  const handleAddFee = async () => {
    if (!feeForm.tenantId || !feeForm.amount) {
      showToast('Please fill required fields', 'error');
      return;
    }
    if (Number(feeForm.amount) <= 0) {
      showToast('Amount must be greater than 0', 'error');
      return;
    }

    try {
      await api.post('/fees', {
        tenant: feeForm.tenantId,
        feeType: feeForm.feeType,
        amount: Number(feeForm.amount),
        dueDate: feeForm.dueDate,
        description: feeForm.description || undefined,
        status: 'pending',
      });
      showToast('Fee added', 'success');
      setIsFeeModalOpen(false);
      setFeeForm({
        tenantId: '',
        feeType: 'Joining Fee',
        amount: '',
        dueDate: new Date().toISOString().split('T')[0],
        description: '',
      });
      await loadAll();
    } catch (e: any) {
      showToast(e.message || 'Failed to add fee', 'error');
    }
  };

  const updateFeeStatus = async (fee: Fee, status: 'paid' | 'pending' | 'overdue') => {
    try {
      await api.put(`/fees/${fee.id}/status`, { status });
      setFees(prev =>
        prev.map(f => (f.id === fee.id ? { ...f, status: status === 'paid' ? 'Paid' : status === 'overdue' ? 'Overdue' : 'Pending' } : f))
      );
      showToast('Fee updated', 'success');
    } catch (e: any) {
      showToast(e.message || 'Failed to update fee', 'error');
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Payments</h1>
          <p className="text-sm text-slate-500">Rents and payment statuses</p>
        </div>
        <div className="flex gap-2 print:hidden">
          <button
            onClick={() => exportPaymentsReport(filteredPayments)}
            className="inline-flex items-center px-3 py-2 border border-slate-300 shadow-sm text-sm leading-4 font-medium rounded-md text-slate-700 bg-white hover:bg-slate-50"
          >
            <Download className="mr-2 h-4 w-4" />
            Export
          </button>
          <button
            onClick={() => setIsGenerateOpen(true)}
            className="inline-flex items-center px-3 py-2 border border-transparent rounded-md shadow-sm text-sm font-medium text-white bg-primary-600 hover:bg-primary-700"
          >
            <Calendar className="mr-2 h-4 w-4" />
            Generate Monthly Rents
          </button>
          <button
            onClick={() => setIsFeeModalOpen(true)}
            className="inline-flex items-center px-3 py-2 border border-transparent rounded-md shadow-sm text-sm font-medium text-white bg-indigo-600 hover:bg-indigo-700"
          >
            <Plus className="mr-2 h-4 w-4" />
            Add Fee
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-5 sm:grid-cols-2">
        <div className="bg-white overflow-hidden shadow rounded-lg">
          <div className="p-5 flex items-center">
            <CheckCircle className="h-6 w-6 text-emerald-600" />
            <div className="ml-4">
              <div className="text-sm text-slate-500">Collected</div>
              <div className="text-lg font-bold text-slate-900">{formatCurrency(totals.paid)}</div>
            </div>
          </div>
        </div>
        <div className="bg-white overflow-hidden shadow rounded-lg">
          <div className="p-5 flex items-center">
            <Clock className="h-6 w-6 text-amber-600" />
            <div className="ml-4">
              <div className="text-sm text-slate-500">Pending / Overdue</div>
              <div className="text-lg font-bold text-slate-900">{formatCurrency(totals.pending)}</div>
              <div className="text-xs text-slate-500 mt-1">
                Payments: {formatCurrency(totals.pendingPayments)} · Fees: {formatCurrency(totals.pendingFees)}
              </div>
            </div>
          </div>
        </div>
      </div>

      <div className="flex items-center space-x-2 overflow-x-auto pb-2 print:hidden">
        <Filter className="h-5 w-5 text-slate-400 mr-2" />
        {(['All', 'Pending', 'Overdue', 'Paid'] as const).map(s => (
          <button
            key={s}
            onClick={() => setFilterStatus(s)}
            className={`px-3 py-1 rounded-full text-sm font-medium ${
              filterStatus === s ? 'bg-primary-100 text-primary-800' : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
            }`}
          >
            {s}
          </button>
        ))}
        <button
          onClick={() => setShowFees(v => !v)}
          className="ml-auto text-sm text-primary-600 hover:text-primary-700 font-medium"
        >
          {showFees ? 'Hide Fees' : 'Show Fees'} ({fees.length})
        </button>
      </div>

      <div className="bg-white shadow overflow-hidden sm:rounded-lg">
        <div className="px-4 py-5 sm:px-6 border-b border-slate-200">
          <h3 className="text-lg leading-6 font-medium text-slate-900">Payments</h3>
        </div>
        <div className="overflow-x-auto">
          <table className="min-w-full divide-y divide-slate-200">
            <thead className="bg-slate-50">
              <tr>
                <th className="px-6 py-3 text-left text-xs font-medium text-slate-500 uppercase tracking-wider">
                  Tenant / Type
                </th>
                <th className="px-6 py-3 text-left text-xs font-medium text-slate-500 uppercase tracking-wider">
                  Due
                </th>
                <th className="px-6 py-3 text-left text-xs font-medium text-slate-500 uppercase tracking-wider">
                  Amount
                </th>
                <th className="px-6 py-3 text-left text-xs font-medium text-slate-500 uppercase tracking-wider">
                  Status
                </th>
                <th className="relative px-6 py-3 print:hidden">
                  <span className="sr-only">Actions</span>
                </th>
              </tr>
            </thead>
            <tbody className="bg-white divide-y divide-slate-200">
              {filteredPayments.map(p => (
                <tr key={p.id} className={p.status === 'Overdue' ? 'bg-rose-50' : ''}>
                  <td className="px-6 py-4 whitespace-nowrap">
                    <div className="text-sm font-medium text-slate-900">{p.tenantName || '—'}</div>
                    <div className="text-sm text-slate-500">{p.type}</div>
                  </td>
                  <td className="px-6 py-4 whitespace-nowrap text-sm text-slate-600">{formatDate(p.dueDate)}</td>
                  <td className="px-6 py-4 whitespace-nowrap text-sm font-medium text-slate-900">
                    {formatCurrency(p.totalAmount)}
                  </td>
                  <td className="px-6 py-4 whitespace-nowrap">
                    <span
                      className={`px-2 inline-flex text-xs leading-5 font-semibold rounded-full ${
                        p.status === 'Paid'
                          ? 'bg-green-100 text-green-800'
                          : p.status === 'Overdue'
                            ? 'bg-rose-100 text-rose-800'
                            : 'bg-amber-100 text-amber-800'
                      }`}
                    >
                      {p.status}
                    </span>
                  </td>
                  <td className="px-6 py-4 whitespace-nowrap text-right text-sm font-medium print:hidden">
                    {p.status !== 'Paid' ? (
                      <button
                        onClick={() => updateStatus(p, 'paid')}
                        className="text-emerald-600 hover:text-emerald-700"
                      >
                        Mark Paid
                      </button>
                    ) : (
                      <button
                        onClick={() => updateStatus(p, 'pending')}
                        className="text-amber-600 hover:text-amber-700"
                      >
                        Mark Unpaid
                      </button>
                    )}
                  </td>
                </tr>
              ))}
              {filteredPayments.length === 0 && (
                <tr>
                  <td className="px-6 py-10 text-center text-sm text-slate-500" colSpan={5}>
                    No payments found.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      {showFees && (
        <div className="bg-white shadow overflow-hidden sm:rounded-lg">
          <div className="px-4 py-5 sm:px-6 border-b border-slate-200">
            <h3 className="text-lg leading-6 font-medium text-slate-900">Fees</h3>
          </div>
          <div className="overflow-x-auto">
            <table className="min-w-full divide-y divide-slate-200">
              <thead className="bg-slate-50">
                <tr>
                  <th className="px-6 py-3 text-left text-xs font-medium text-slate-500 uppercase tracking-wider">
                    Tenant / Fee Type
                  </th>
                  <th className="px-6 py-3 text-left text-xs font-medium text-slate-500 uppercase tracking-wider">
                    Due
                  </th>
                  <th className="px-6 py-3 text-left text-xs font-medium text-slate-500 uppercase tracking-wider">
                    Amount
                  </th>
                  <th className="px-6 py-3 text-left text-xs font-medium text-slate-500 uppercase tracking-wider">
                    Status
                  </th>
                  <th className="relative px-6 py-3 print:hidden">
                    <span className="sr-only">Actions</span>
                  </th>
                </tr>
              </thead>
              <tbody className="bg-white divide-y divide-slate-200">
                {fees.map(f => (
                  <tr key={f.id}>
                    <td className="px-6 py-4 whitespace-nowrap">
                      <div className="text-sm font-medium text-slate-900">{f.tenantName || '—'}</div>
                      <div className="text-sm text-slate-500">{f.feeType}</div>
                      {f.description && <div className="text-xs text-slate-400 mt-1">{f.description}</div>}
                    </td>
                    <td className="px-6 py-4 whitespace-nowrap text-sm text-slate-600">{formatDate(f.dueDate)}</td>
                    <td className="px-6 py-4 whitespace-nowrap text-sm font-medium text-slate-900">
                      {formatCurrency(f.amount)}
                    </td>
                    <td className="px-6 py-4 whitespace-nowrap">
                      <span
                        className={`px-2 inline-flex text-xs leading-5 font-semibold rounded-full ${
                          f.status === 'Paid'
                            ? 'bg-green-100 text-green-800'
                            : f.status === 'Overdue'
                              ? 'bg-rose-100 text-rose-800'
                              : 'bg-amber-100 text-amber-800'
                        }`}
                      >
                        {f.status}
                      </span>
                    </td>
                    <td className="px-6 py-4 whitespace-nowrap text-right text-sm font-medium print:hidden">
                      {f.status !== 'Paid' ? (
                        <button
                          onClick={() => updateFeeStatus(f, 'paid')}
                          className="text-emerald-600 hover:text-emerald-700"
                        >
                          Mark Paid
                        </button>
                      ) : (
                        <button
                          onClick={() => updateFeeStatus(f, 'pending')}
                          className="text-amber-600 hover:text-amber-700"
                        >
                          Mark Unpaid
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
                {fees.length === 0 && (
                  <tr>
                    <td className="px-6 py-10 text-center text-sm text-slate-500" colSpan={5}>
                      No fees found.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Generate rents modal */}
      {isGenerateOpen && (
        <div className="fixed inset-0 z-50 overflow-y-auto" role="dialog" aria-modal="true">
          <div className="flex items-end justify-center min-h-screen pt-4 px-4 pb-20 text-center sm:block sm:p-0">
            <div className="fixed inset-0 bg-slate-500 bg-opacity-75 transition-opacity" onClick={() => setIsGenerateOpen(false)} />
            <div className="inline-block align-bottom bg-white rounded-lg text-left overflow-hidden shadow-xl transform transition-all sm:my-8 sm:align-middle sm:max-w-lg sm:w-full">
              <div className="bg-white px-4 pt-5 pb-4 sm:p-6 sm:pb-4">
                <div className="flex justify-between items-center mb-4">
                  <h3 className="text-lg leading-6 font-medium text-slate-900">Generate monthly rents</h3>
                  <button onClick={() => setIsGenerateOpen(false)} className="text-slate-400 hover:text-slate-500">
                    <X className="h-6 w-6" />
                  </button>
                </div>
                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <label className="block text-sm font-medium text-slate-700">Month</label>
                    <input
                      type="number"
                      min={1}
                      max={12}
                      value={generateMonth}
                      onChange={e => setGenerateMonth(Number(e.target.value))}
                      className="mt-1 block w-full border border-slate-300 rounded-md shadow-sm py-2 px-3 focus:ring-primary-500 focus:border-primary-500 sm:text-sm"
                    />
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-slate-700">Year</label>
                    <input
                      type="number"
                      min={2000}
                      value={generateYear}
                      onChange={e => setGenerateYear(Number(e.target.value))}
                      className="mt-1 block w-full border border-slate-300 rounded-md shadow-sm py-2 px-3 focus:ring-primary-500 focus:border-primary-500 sm:text-sm"
                    />
                  </div>
                </div>
              </div>
              <div className="bg-slate-50 px-4 py-3 sm:px-6 sm:flex sm:flex-row-reverse">
                <button
                  type="button"
                  className="w-full inline-flex justify-center rounded-md border border-transparent shadow-sm px-4 py-2 bg-primary-600 text-base font-medium text-white hover:bg-primary-700 sm:ml-3 sm:w-auto sm:text-sm"
                  onClick={handleGenerate}
                >
                  Generate
                </button>
                <button
                  type="button"
                  className="mt-3 w-full inline-flex justify-center rounded-md border border-slate-300 shadow-sm px-4 py-2 bg-white text-base font-medium text-slate-700 hover:bg-slate-50 sm:mt-0 sm:ml-3 sm:w-auto sm:text-sm"
                  onClick={() => setIsGenerateOpen(false)}
                >
                  Cancel
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Add fee modal */}
      {isFeeModalOpen && (
        <div className="fixed inset-0 z-50 overflow-y-auto" role="dialog" aria-modal="true">
          <div className="flex items-end justify-center min-h-screen pt-4 px-4 pb-20 text-center sm:block sm:p-0">
            <div className="fixed inset-0 bg-slate-500 bg-opacity-75 transition-opacity" onClick={() => setIsFeeModalOpen(false)} />
            <div className="inline-block align-bottom bg-white rounded-lg text-left overflow-hidden shadow-xl transform transition-all sm:my-8 sm:align-middle sm:max-w-lg sm:w-full">
              <div className="bg-white px-4 pt-5 pb-4 sm:p-6 sm:pb-4">
                <div className="flex justify-between items-center mb-4">
                  <h3 className="text-lg leading-6 font-medium text-slate-900">Add fee</h3>
                  <button onClick={() => setIsFeeModalOpen(false)} className="text-slate-400 hover:text-slate-500">
                    <X className="h-6 w-6" />
                  </button>
                </div>
                <div className="space-y-4">
                  <div>
                    <label className="block text-sm font-medium text-slate-700">Tenant</label>
                    <select
                      className="mt-1 block w-full border border-slate-300 rounded-md shadow-sm py-2 px-3 focus:ring-primary-500 focus:border-primary-500 sm:text-sm"
                      value={feeForm.tenantId}
                      onChange={e => setFeeForm({ ...feeForm, tenantId: e.target.value })}
                    >
                      <option value="">Select Tenant</option>
                      {tenants
                        .filter((t) => t.status === 'Active')
                        .map((t) => (
                        <option key={t.id} value={t.id}>
                          {t.name} (Room {t.roomNumber})
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="grid grid-cols-2 gap-4">
                    <div>
                      <label className="block text-sm font-medium text-slate-700">Fee Type</label>
                      <select
                        className="mt-1 block w-full border border-slate-300 rounded-md shadow-sm py-2 px-3 focus:ring-primary-500 focus:border-primary-500 sm:text-sm"
                        value={feeForm.feeType}
                        onChange={e => setFeeForm({ ...feeForm, feeType: e.target.value as Fee['feeType'] })}
                      >
                        <option value="Joining Fee">Joining Fee</option>
                        <option value="Aana Jaana Entry">Aana Jaana Entry</option>
                        <option value="Aana Jaana Exit">Aana Jaana Exit</option>
                        <option value="Late Payment Fee">Late Payment Fee</option>
                        <option value="Maintenance Fee">Maintenance Fee</option>
                        <option value="Utility Charge">Utility Charge</option>
                        <option value="Custom">Custom</option>
                      </select>
                    </div>
                    <div>
                      <label className="block text-sm font-medium text-slate-700">Amount (₹)</label>
                      <input
                        type="number"
                        className="mt-1 block w-full border border-slate-300 rounded-md shadow-sm py-2 px-3 focus:ring-primary-500 focus:border-primary-500 sm:text-sm"
                        value={feeForm.amount}
                        onChange={e => setFeeForm({ ...feeForm, amount: e.target.value })}
                      />
                    </div>
                  </div>

                  <div>
                    <label className="block text-sm font-medium text-slate-700">Due Date</label>
                    <input
                      type="date"
                      className="mt-1 block w-full border border-slate-300 rounded-md shadow-sm py-2 px-3 focus:ring-primary-500 focus:border-primary-500 sm:text-sm"
                      value={feeForm.dueDate}
                      onChange={e => setFeeForm({ ...feeForm, dueDate: e.target.value })}
                    />
                  </div>

                  <div>
                    <label className="block text-sm font-medium text-slate-700">Description (Optional)</label>
                    <textarea
                      className="mt-1 block w-full border border-slate-300 rounded-md shadow-sm py-2 px-3 focus:ring-primary-500 focus:border-primary-500 sm:text-sm"
                      rows={3}
                      value={feeForm.description}
                      onChange={e => setFeeForm({ ...feeForm, description: e.target.value })}
                    />
                  </div>
                </div>
              </div>
              <div className="bg-slate-50 px-4 py-3 sm:px-6 sm:flex sm:flex-row-reverse">
                <button
                  type="button"
                  className="w-full inline-flex justify-center rounded-md border border-transparent shadow-sm px-4 py-2 bg-indigo-600 text-base font-medium text-white hover:bg-indigo-700 sm:ml-3 sm:w-auto sm:text-sm"
                  onClick={handleAddFee}
                >
                  Save Fee
                </button>
                <button
                  type="button"
                  className="mt-3 w-full inline-flex justify-center rounded-md border border-slate-300 shadow-sm px-4 py-2 bg-white text-base font-medium text-slate-700 hover:bg-slate-50 sm:mt-0 sm:ml-3 sm:w-auto sm:text-sm"
                  onClick={() => setIsFeeModalOpen(false)}
                >
                  Cancel
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default Payments;

