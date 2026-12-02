import React, { useState, useEffect } from 'react';
import { Plus, Zap, History, Save, AlertCircle, Download } from 'lucide-react';
import { SubMeterReading, Tenant } from '../types';
import { formatCurrency, formatDate } from '../utils';
import { useToast } from '../components/Toast';
import { exportElectricityReport } from '../pdfUtils';
import { api } from '../utils/api';

const Electricity: React.FC = () => {
  const { showToast } = useToast();
  const [readings, setReadings] = useState<SubMeterReading[]>([]);
  const [tenants, setTenants] = useState<Tenant[]>([]);
  const [isAddModalOpen, setIsAddModalOpen] = useState(false);

  useEffect(() => {
    const mapTenant = (t: any): Tenant => ({
      id: t._id,
      name: t.fullName,
      mobile: t.mobile,
      email: t.email,
      address: t.Address,
      propertyId: t.property?._id || t.property,
      roomNumber: t.roomNumber,
      rentAmount: Number(t.monthlyRent || 0),
      deposit: Number(t.securityDeposite || 0),
      leaseStart: (t.leaseStart || new Date().toISOString()).split('T')[0],
      leaseEnd: t.leaseEnd ? String(t.leaseEnd).split('T')[0] : undefined,
      moveInDate: t.moveIn ? String(t.moveIn).split('T')[0] : undefined,
      status: t.status === 'active' ? 'Active' : 'Inactive',
      aadharNumber: t.AadharNo,
      aadharCard: t.aadharPhoto?.url,
      emergencyContactName: t.emergencyContact?.name,
      emergencyContactPhone: t.emergencyContact?.mobile,
      notes: t.notes,
      photoUrl: t.tenantPhoto?.url,
      createdAt: t.createdAt,
    });

    const mapReading = (r: any): SubMeterReading => {
      const created = (r.createdAt || new Date().toISOString()).split('T')[0];
      const status: SubMeterReading['status'] = r.status === 'paid' ? 'Paid' : 'Billed';
      return {
        id: r._id,
        tenantId: r.tenant?._id || r.tenant,
        tenantName: r.tenant?.fullName || '',
        roomNumber: r.tenant?.roomNumber || '',
        previousReading: Number(r.previousReading || 0),
        currentReading: Number(r.currentReading || 0),
        unitsConsumed: Number(r.consumption ?? (Number(r.currentReading || 0) - Number(r.previousReading || 0))),
        ratePerUnit: Number(r.ratePerUnit || 0),
        totalAmount: Number(r.billAmount ?? 0),
        readingDate: created,
        status,
      };
    };

    const load = async () => {
      try {
        const [tRes, rRes]: any = await Promise.all([api.get('/tenants'), api.get('/electricity')]);
        setTenants((tRes?.data || []).map(mapTenant));
        setReadings((rRes?.data || []).map(mapReading));
      } catch (e: any) {
        showToast(e.message || 'Failed to load electricity data', 'error');
      }
    };

    load();
  }, []);

  // Form State
  const [selectedTenantId, setSelectedTenantId] = useState('');
  const [prevReading, setPrevReading] = useState<number | ''>('');
  const [currReading, setCurrReading] = useState<number | ''>('');
  const [rate, setRate] = useState(9); // Default from settings
  const [settings, setSettings] = useState<any>(null);

  useEffect(() => {
    const load = async () => {
      try {
        const res: any = await api.get('/settings');
        if (res?.data) {
          setSettings(res.data);
          if (res.data?.electricityRate !== undefined && res.data?.electricityRate !== null) {
            const next = Number(res.data.electricityRate);
            if (!Number.isNaN(next) && next > 0) setRate(next);
          }
        }
      } catch {
        // keep defaults
      }
    };
    load();
  }, []);

  const handleTenantChange = (e: React.ChangeEvent<HTMLSelectElement>) => {
    const tenantId = e.target.value;
    setSelectedTenantId(tenantId);
    
    // Auto-fill previous reading from last entry if exists
    const lastReading = readings
      .filter(r => r.tenantId === tenantId)
      .sort((a, b) => new Date(b.readingDate).getTime() - new Date(a.readingDate).getTime())[0];
      
    if (lastReading) {
      setPrevReading(lastReading.currentReading);
    } else {
      setPrevReading('');
    }
  };

  const handleSave = async () => {
    if (!selectedTenantId || prevReading === '' || currReading === '') {
      showToast('Please fill in all required fields', 'error');
      return;
    }

    const tenant = tenants.find(t => t.id === selectedTenantId);
    if (!tenant) {
      showToast('Please select a valid tenant', 'error');
      return;
    }

    // Validate readings
    if (Number(prevReading) < 0 || Number(currReading) < 0) {
      showToast('Readings cannot be negative', 'error');
      return;
    }

    const units = Number(currReading) - Number(prevReading);
    if (units < 0) {
      showToast('Current reading must be greater than previous reading', 'error');
      return;
    }

    if (units > 10000) {
      showToast('Units consumed seems unusually high. Please verify readings.', 'warning');
    }

    // Validate rate
    if (rate <= 0) {
      showToast('Rate per unit must be greater than 0', 'error');
      return;
    }

    try {
      const res: any = await api.post('/electricity', {
        tenant: selectedTenantId,
        previousReading: Number(prevReading),
        currentReading: Number(currReading),
        ratePerUnit: rate,
      });

      const r = res?.data;
      const created = (r?.createdAt || new Date().toISOString()).split('T')[0];
      const mapped: SubMeterReading = {
        id: r._id,
        tenantId: r.tenant?._id || selectedTenantId,
        tenantName: r.tenant?.fullName || tenant.name,
        roomNumber: r.tenant?.roomNumber || tenant.roomNumber,
        previousReading: Number(r.previousReading || prevReading),
        currentReading: Number(r.currentReading || currReading),
        unitsConsumed: Number(r.consumption ?? units),
        ratePerUnit: Number(r.ratePerUnit || rate),
        totalAmount: Number(r.billAmount ?? units * rate),
        readingDate: created,
        status: r.status === 'paid' ? 'Paid' : 'Billed',
      };

      setReadings(prev => [mapped, ...prev]);
      setIsAddModalOpen(false);

      // Reset Form
      setSelectedTenantId('');
      setPrevReading('');
      setCurrReading('');
      showToast('Meter reading recorded successfully', 'success');
    } catch (e: any) {
      showToast(e.message || 'Failed to record meter reading', 'error');
    }
  };

  const calculateUnits = () => {
    if (prevReading !== '' && currReading !== '') {
      return Number(currReading) - Number(prevReading);
    }
    return 0;
  };

  const calculateBill = () => {
    return calculateUnits() * rate;
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Electricity Management</h1>
          <p className="text-sm text-slate-500">Record sub-meter readings and generate bills</p>
        </div>
        <div className="flex gap-2 print:hidden">
          <button 
            onClick={() => exportElectricityReport(readings)}
            className="inline-flex items-center px-3 py-2 border border-slate-300 shadow-sm text-sm leading-4 font-medium rounded-md text-slate-700 bg-white hover:bg-slate-50"
          >
            <Download className="mr-2 h-4 w-4" />
            Export PDF
          </button>
          <button 
            onClick={() => setIsAddModalOpen(true)}
            className="inline-flex items-center px-4 py-2 border border-transparent rounded-md shadow-sm text-sm font-medium text-white bg-amber-600 hover:bg-amber-700"
          >
            <Plus className="-ml-1 mr-2 h-5 w-5" />
            New Meter Reading
          </button>
        </div>
      </div>

      {/* Stats Cards */}
      <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3">
        <div className="bg-white overflow-hidden shadow rounded-lg">
          <div className="p-5">
            <div className="flex items-center">
              <div className="flex-shrink-0">
                <Zap className="h-6 w-6 text-amber-500" />
              </div>
              <div className="ml-5 w-0 flex-1">
                <dl>
                  <dt className="text-sm font-medium text-slate-500 truncate">Total Units (This Month)</dt>
                  <dd>
                    <div className="text-lg font-bold text-slate-900">
                      {(() => {
                        const now = new Date();
                        const y = now.getFullYear();
                        const m = now.getMonth();
                        return readings
                          .filter(r => {
                            const d = new Date(r.readingDate);
                            return d.getFullYear() === y && d.getMonth() === m;
                          })
                          .reduce((acc, curr) => acc + curr.unitsConsumed, 0);
                      })()}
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
                <History className="h-6 w-6 text-blue-500" />
              </div>
              <div className="ml-5 w-0 flex-1">
                <dl>
                  <dt className="text-sm font-medium text-slate-500 truncate">Pending Bills</dt>
                  <dd>
                    <div className="text-lg font-bold text-slate-900">
                      {formatCurrency(readings.filter(r => r.status === 'Billed').reduce((acc, curr) => acc + curr.totalAmount, 0))}
                    </div>
                  </dd>
                </dl>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Readings Table */}
      <div className="bg-white shadow overflow-hidden sm:rounded-lg">
        <div className="px-4 py-5 sm:px-6 border-b border-slate-200">
          <h3 className="text-lg leading-6 font-medium text-slate-900">Reading History</h3>
        </div>
        <div className="overflow-x-auto">
          <table className="min-w-full divide-y divide-slate-200">
            <thead className="bg-slate-50">
              <tr>
                <th scope="col" className="px-6 py-3 text-left text-xs font-medium text-slate-500 uppercase tracking-wider">Date</th>
                <th scope="col" className="px-6 py-3 text-left text-xs font-medium text-slate-500 uppercase tracking-wider">Tenant / Room</th>
                <th scope="col" className="px-6 py-3 text-left text-xs font-medium text-slate-500 uppercase tracking-wider">Readings (Prev &rarr; Curr)</th>
                <th scope="col" className="px-6 py-3 text-left text-xs font-medium text-slate-500 uppercase tracking-wider">Consumption</th>
                <th scope="col" className="px-6 py-3 text-left text-xs font-medium text-slate-500 uppercase tracking-wider">Bill Amount</th>
                <th scope="col" className="px-6 py-3 text-left text-xs font-medium text-slate-500 uppercase tracking-wider">Status</th>
              </tr>
            </thead>
            <tbody className="bg-white divide-y divide-slate-200">
              {readings.map((reading) => (
                <tr key={reading.id}>
                  <td className="px-6 py-4 whitespace-nowrap text-sm text-slate-500">
                    {formatDate(reading.readingDate)}
                  </td>
                  <td className="px-6 py-4 whitespace-nowrap">
                    <div className="text-sm font-medium text-slate-900">{reading.tenantName}</div>
                    <div className="text-sm text-slate-500">Room {reading.roomNumber}</div>
                  </td>
                  <td className="px-6 py-4 whitespace-nowrap text-sm text-slate-500">
                    {reading.previousReading} &rarr; <span className="font-medium text-slate-900">{reading.currentReading}</span>
                  </td>
                  <td className="px-6 py-4 whitespace-nowrap text-sm text-slate-900">
                    {reading.unitsConsumed} Units
                  </td>
                  <td className="px-6 py-4 whitespace-nowrap text-sm font-medium text-slate-900">
                    {formatCurrency(reading.totalAmount)}
                    <span className="text-xs font-normal text-slate-500 ml-1">(@ ₹{reading.ratePerUnit}/unit)</span>
                  </td>
                  <td className="px-6 py-4 whitespace-nowrap">
                  <div className="flex items-center gap-2">
  <span className={`px-2 inline-flex text-xs leading-5 font-semibold rounded-full ${
    reading.status === 'Paid' 
      ? 'bg-green-100 text-green-800' 
      : 'bg-yellow-100 text-yellow-800'
  }`}>
    {reading.status}
  </span>

  {reading.status === 'Billed' ? (
    <button
      onClick={async () => {
        try {
          await api.put(`/electricity/${reading.id}`, { status: 'paid' });
          setReadings(prev => prev.map(r => (r.id === reading.id ? { ...r, status: 'Paid' } : r)));
          showToast('Bill marked as paid', 'success');
        } catch (e: any) {
          showToast(e.message || 'Failed to update bill status', 'error');
        }
      }}
      className="text-xs text-emerald-600 hover:text-emerald-700 font-medium"
    >
      Mark Paid
    </button>
  ) : (
    <button
      onClick={async () => {
        try {
          await api.put(`/electricity/${reading.id}`, { status: 'unpaid' });
          setReadings(prev => prev.map(r => (r.id === reading.id ? { ...r, status: 'Billed' } : r)));
          showToast('Bill marked as unpaid', 'success');
        } catch (e: any) {
          showToast(e.message || 'Failed to update bill status', 'error');
        }
      }}
      className="text-xs text-amber-600 hover:text-amber-700 font-medium"
    >
      Mark Unpaid
    </button>
  )}
</div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Add Reading Modal */}
      {isAddModalOpen && (
        <div className="fixed inset-0 z-50 overflow-y-auto" aria-labelledby="modal-title" role="dialog" aria-modal="true">
          <div className="flex items-end justify-center min-h-screen pt-4 px-4 pb-20 text-center sm:block sm:p-0">
            <div className="fixed inset-0 bg-slate-500 bg-opacity-75 transition-opacity" onClick={() => setIsAddModalOpen(false)}></div>
            <span className="hidden sm:inline-block sm:align-middle sm:h-screen" aria-hidden="true">&#8203;</span>
            <div className="inline-block align-bottom bg-white rounded-lg text-left overflow-hidden shadow-xl transform transition-all sm:my-8 sm:align-middle sm:max-w-lg sm:w-full">
              <div className="bg-white px-4 pt-5 pb-4 sm:p-6 sm:pb-4">
                <div className="sm:flex sm:items-start">
                  <div className="mx-auto flex-shrink-0 flex items-center justify-center h-12 w-12 rounded-full bg-amber-100 sm:mx-0 sm:h-10 sm:w-10">
                    <Zap className="h-6 w-6 text-amber-600" />
                  </div>
                  <div className="mt-3 text-center sm:mt-0 sm:ml-4 sm:text-left w-full">
                    <h3 className="text-lg leading-6 font-medium text-slate-900" id="modal-title">
                      Enter Meter Reading
                    </h3>
                    <div className="mt-4 space-y-4">
                      <div>
                        <label className="block text-sm font-medium text-slate-700">Select Tenant / Room</label>
                        <select 
                          className="mt-1 block w-full pl-3 pr-10 py-2 text-base border-slate-300 focus:outline-none focus:ring-amber-500 focus:border-amber-500 sm:text-sm rounded-md border"
                          value={selectedTenantId}
                          onChange={handleTenantChange}
                        >
                          <option value="">Select a tenant</option>
                          {tenants
                            .filter((t) => t.status === 'Active')
                            .map((t) => (
                            <option key={t.id} value={t.id}>{t.name} (Room {t.roomNumber})</option>
                          ))}
                        </select>
                      </div>

                      <div className="grid grid-cols-2 gap-4">
                        <div>
                          <label className="block text-sm font-medium text-slate-700">Previous Reading</label>
                          <input 
                            type="number" 
                            className="mt-1 block w-full border border-slate-300 rounded-md shadow-sm py-2 px-3 focus:outline-none focus:ring-amber-500 focus:border-amber-500 sm:text-sm"
                            placeholder="0"
                            value={prevReading}
                            onChange={(e) => setPrevReading(Number(e.target.value))}
                          />
                        </div>
                        <div>
                          <label className="block text-sm font-medium text-slate-700">Current Reading</label>
                          <input 
                            type="number" 
                            className="mt-1 block w-full border border-slate-300 rounded-md shadow-sm py-2 px-3 focus:outline-none focus:ring-amber-500 focus:border-amber-500 sm:text-sm"
                            placeholder="0"
                            value={currReading}
                            onChange={(e) => setCurrReading(Number(e.target.value))}
                          />
                        </div>
                      </div>

                      <div>
                         <label className="block text-sm font-medium text-slate-700">Rate per Unit (₹)</label>
                         <input 
                            type="number" 
                            className="mt-1 block w-full border border-slate-300 rounded-md shadow-sm py-2 px-3 focus:outline-none focus:ring-amber-500 focus:border-amber-500 sm:text-sm"
                            value={rate}
                            onChange={(e) => setRate(Number(e.target.value))}
                          />
                      </div>

                      {calculateUnits() > 0 && (
                        <div className="bg-amber-50 p-4 rounded-md border border-amber-100">
                          <div className="flex justify-between items-center mb-1">
                            <span className="text-sm text-amber-700">Units Consumed:</span>
                            <span className="font-bold text-amber-900">{calculateUnits()}</span>
                          </div>
                          <div className="flex justify-between items-center border-t border-amber-200 pt-2">
                            <span className="text-sm font-bold text-amber-800">Total Bill:</span>
                            <span className="text-lg font-bold text-amber-900">{formatCurrency(calculateBill())}</span>
                          </div>
                        </div>
                      )}
                      
                      {calculateUnits() < 0 && (
                        <div className="flex items-center p-2 bg-rose-50 text-rose-700 text-sm rounded">
                          <AlertCircle className="w-4 h-4 mr-2" />
                          Current reading cannot be less than previous.
                        </div>
                      )}

                    </div>
                  </div>
                </div>
              </div>
              <div className="bg-slate-50 px-4 py-3 sm:px-6 sm:flex sm:flex-row-reverse">
                <button 
                  type="button" 
                  className="w-full inline-flex justify-center rounded-md border border-transparent shadow-sm px-4 py-2 bg-amber-600 text-base font-medium text-white hover:bg-amber-700 sm:ml-3 sm:w-auto sm:text-sm disabled:opacity-50"
                  onClick={handleSave}
                  disabled={!selectedTenantId || calculateUnits() <= 0}
                >
                  <Save className="w-4 h-4 mr-2" />
                  Generate Bill
                </button>
                <button 
                  type="button" 
                  className="mt-3 w-full inline-flex justify-center rounded-md border border-slate-300 shadow-sm px-4 py-2 bg-white text-base font-medium text-slate-700 hover:bg-slate-50 sm:mt-0 sm:ml-3 sm:w-auto sm:text-sm"
                  onClick={() => setIsAddModalOpen(false)}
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

export default Electricity;