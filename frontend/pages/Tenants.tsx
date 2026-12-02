import React, { useState, useEffect, useRef } from 'react';
import { Plus, Search, FileText, Phone, Home, X, Mail, MapPin, User, Calendar, IndianRupee, Download, ArrowLeft } from 'lucide-react';
import { formatCurrency, formatDate } from '../utils';
import { Tenant, Property, Payment } from '../types';
import { exportPaymentReceipt, exportTenantDetails } from '../pdfUtils';
import { useToast } from '../components/Toast';
import ConfirmDialog from '../components/ConfirmDialog';
import { api, apiRequest } from '../utils/api';

const Tenants: React.FC = () => {
  const { showToast } = useToast();
  const [searchTerm, setSearchTerm] = useState('');
  const [tenants, setTenants] = useState<Tenant[]>([]);
  const [properties, setProperties] = useState<Property[]>([]);
  const [payments, setPayments] = useState<Payment[]>([]);
  const [isAddModalOpen, setIsAddModalOpen] = useState(false);
  const [editTenantId, setEditTenantId] = useState<string | null>(null);
  const [selectedTenant, setSelectedTenant] = useState<Tenant | null>(null);
  const [isRefundModalOpen, setIsRefundModalOpen] = useState(false);
  const [refundAmount, setRefundAmount] = useState('');

  const tenantPhotoInputRef = useRef<HTMLInputElement | null>(null);
  const [tenantPhotoPreview, setTenantPhotoPreview] = useState<string | undefined>(undefined);

  // Load data from localStorage
  useEffect(() => {
    const mapProperty = (p: any): Property => ({
      id: p._id,
      name: p.name,
      address: p.address,
      type: (p.type || 'Apartment') as any,
      units: p.totalUnits ?? p.units ?? 0,
      vacancy: p.vacancy ?? 0,
      listingStatus: p.status === 'inactive' ? 'Inactive' : 'Active',
      description: p.description,
      hasSubMeters: p.hasSubMeters,
      createdAt: p.createdAt,
    });

    const mapTenant = (t: any): Tenant => ({
      id: t._id,
      name: t.fullName,
      mobile: t.mobile,
      email: t.email || undefined,
      address: t.Address || undefined,
      propertyId: t.property?._id || t.property,
      roomNumber: t.roomNumber,
      rentAmount: Number(t.monthlyRent || 0),
      deposit: Number(t.securityDeposite || 0),
      depositStatus: 'Held',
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
    });

    const mapPayment = (p: any): Payment => {
      const type: Payment['type'] =
        p.paymentType === 'rent'
          ? 'Rent'
          : p.paymentType === 'deposite'
            ? 'Deposit'
            : p.paymentType === 'maintenance'
              ? 'Maintenance'
              : p.paymentType === 'electricity'
                ? 'Electricity'
                : 'Other Fee';

      const status: Payment['status'] = p.status === 'paid' ? 'Paid' : p.status === 'overdue' ? 'Overdue' : 'Pending';

      return {
        id: p._id,
        tenantId: p.tenant?._id || p.tenant,
        tenantName: p.tenant?.fullName || '',
        type,
        originalAmount: Number(p.amount || 0),
        penaltyAmount: 0,
        totalAmount: Number(p.amount || 0),
        dueDate: (p.dueDate || p.createdAt || new Date().toISOString()).split('T')[0],
        paymentDate: status === 'Paid' ? (p.updatedAt || p.dueDate || p.createdAt || '').split('T')[0] : undefined,
        status,
        method: undefined,
      };
    };

    const load = async () => {
      try {
        const [tRes, pRes, payRes]: any = await Promise.all([
          api.get('/tenants'),
          api.get('/properties'),
          api.get('/payments'),
        ]);
        setTenants((tRes?.data || []).map(mapTenant));
        setProperties((pRes?.data || []).map(mapProperty));
        setPayments((payRes?.data || []).map(mapPayment));
      } catch (e: any) {
        showToast(e.message || 'Failed to load tenants', 'error');
      }
    };

    load();
  }, []);

  // Form State
  const [formData, setFormData] = useState({
    name: '',
    mobile: '',
    email: '',
    address: '',
    propertyId: properties[0]?.id || '',
    roomNumber: '',
    rentAmount: '',
    deposit: '',
    leaseStart: new Date().toISOString().split('T')[0],
    leaseEnd: '',
    moveInDate: new Date().toISOString().split('T')[0],
    aadharNumber: '',
    emergencyContactName: '',
    emergencyContactPhone: '',
    notes: '',
    status: 'Active' as Tenant['status'],
  });

  const [aadharFile, setAadharFile] = useState<File | null>(null);

  const filteredTenants = tenants.filter(tenant => 
    tenant.name.toLowerCase().includes(searchTerm.toLowerCase()) ||
    tenant.roomNumber.toLowerCase().includes(searchTerm.toLowerCase()) ||
    tenant.mobile.includes(searchTerm)
  );

  const getTenantInitials = (fullName: string) => {
    const parts = fullName.trim().split(/\s+/).filter(Boolean);
    if (parts.length === 0) return '';
    const firstLetter = parts[0]?.[0] || '';
    const secondLetter = parts.length > 1 ? (parts[parts.length - 1]?.[0] || '') : '';
    return (firstLetter + secondLetter).toUpperCase();
  };

  const shouldShowTenantPhoto = (photoUrl?: string) => {
    if (!photoUrl) return false;
    return photoUrl.startsWith('data:image/') || photoUrl.startsWith('blob:') || photoUrl.startsWith('http');
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files[0]) {
      const file = e.target.files[0];
      if (file.size > 5 * 1024 * 1024) {
        showToast('File size must be less than 5MB', 'error');
        return;
      }
      if (!file.type.match(/^(image\/(jpeg|jpg|png|gif)|application\/pdf)$/)) {
        showToast('Please upload an image (JPG, PNG) or PDF file', 'error');
        return;
      }
      setAadharFile(file);
    }
  };

  const handleTenantPhotoChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (!e.target.files || !e.target.files[0]) {
      setTenantPhotoPreview(undefined);
      return;
    }

    const file = e.target.files[0];
    if (file.size > 5 * 1024 * 1024) {
      showToast('Image size must be less than 5MB', 'error');
      return;
    }
    if (!file.type.startsWith('image/')) {
      showToast('Please upload a valid image file', 'error');
      return;
    }

    const reader = new FileReader();
    reader.onload = () => {
      const result = reader.result;
      if (typeof result === 'string') {
        setTenantPhotoPreview(result);
      }
    };
    reader.onerror = () => {
      showToast('Failed to read image', 'error');
    };
    reader.readAsDataURL(file);
  };

  const handleTenantPhotoRemove = () => {
    setTenantPhotoPreview(undefined);
    if (tenantPhotoInputRef.current) {
      tenantPhotoInputRef.current.value = '';
    }
  };

  const openEditTenant = (tenant: Tenant) => {
    setEditTenantId(tenant.id);
    setIsAddModalOpen(true);
    setIsRefundModalOpen(false);

    // Move back to list UI so we can reuse the same modal.
    setSelectedTenant(null);

    if (tenantPhotoInputRef.current) {
      tenantPhotoInputRef.current.value = '';
    }

    setAadharFile(null);
    setTenantPhotoPreview(shouldShowTenantPhoto(tenant.photoUrl) ? tenant.photoUrl : undefined);

    setFormData({
      name: tenant.name,
      mobile: tenant.mobile,
      email: tenant.email || '',
      address: tenant.address || '',
      propertyId: tenant.propertyId,
      roomNumber: tenant.roomNumber,
      rentAmount: tenant.rentAmount.toString(),
      deposit: tenant.deposit.toString(),
      leaseStart: tenant.leaseStart,
      leaseEnd: tenant.leaseEnd || '',
      moveInDate: tenant.moveInDate || tenant.leaseStart,
      aadharNumber: tenant.aadharNumber || '',
      emergencyContactName: tenant.emergencyContactName || '',
      emergencyContactPhone: tenant.emergencyContactPhone || '',
      notes: tenant.notes || '',
      status: tenant.status,
    });
  };

  const handleSave = async () => {
    if (!formData.name || !formData.mobile || !formData.rentAmount || !formData.propertyId) {
      showToast('Please fill in all required fields', 'error');
      return;
    }

    // Validate mobile number
    const mobileRegex = /^[6-9]\d{9}$/;
    const cleanedMobile = formData.mobile.replace(/\D/g, '');
    if (!mobileRegex.test(cleanedMobile)) {
      showToast('Please enter a valid 10-digit mobile number', 'error');
      return;
    }

    // Validate email if provided
    if (formData.email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(formData.email)) {
      showToast('Please enter a valid email address', 'error');
      return;
    }

    // Validate Aadhar if provided
    if (formData.aadharNumber) {
      const aadharRegex = /^\d{12}$/;
      const cleanedAadhar = formData.aadharNumber.replace(/\D/g, '');
      if (!aadharRegex.test(cleanedAadhar)) {
        showToast('Aadhar number must be 12 digits', 'error');
        return;
      }
    }

    // Validate rent amount
    if (Number(formData.rentAmount) <= 0) {
      showToast('Rent amount must be greater than 0', 'error');
      return;
    }

    const isEditMode = editTenantId !== null;
    const existingTenant = isEditMode ? tenants.find(t => t.id === editTenantId) : undefined;

    if (isEditMode && !existingTenant) {
      showToast('Tenant not found. Please try again.', 'error');
      return;
    }

    const parsedRent = Number(formData.rentAmount);
    const parsedDeposit = Number(formData.deposit);
    const resolvedDeposit = parsedDeposit > 0 ? parsedDeposit : (existingTenant?.deposit ?? parsedRent * 2);

    const tenantPhotoUrl =
      tenantPhotoPreview !== undefined
        ? tenantPhotoPreview
        : existingTenant?.photoUrl;

    const toApiStatus = (s: Tenant['status']) => (s === 'Active' ? 'active' : 'inactive');

    const mapTenant = (t: any): Tenant => ({
      id: t._id,
      name: t.fullName,
      mobile: t.mobile,
      email: t.email || undefined,
      address: t.Address || undefined,
      propertyId: t.property?._id || t.property,
      roomNumber: t.roomNumber,
      rentAmount: Number(t.monthlyRent || 0),
      deposit: Number(t.securityDeposite || 0),
      depositStatus: t.depositStatus || 'Held',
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
    });

    try {
      if (isEditMode && existingTenant) {
        const photoInput = tenantPhotoInputRef.current?.files?.[0];
        const hasFiles = Boolean(photoInput || aadharFile);

        const payload: any = {
          fullName: formData.name,
          mobile: cleanedMobile,
          email: formData.email || undefined,
          Address: formData.address || undefined,
          property: formData.propertyId,
          roomNumber: formData.roomNumber,
          monthlyRent: parsedRent,
          securityDeposite: resolvedDeposit,
          leaseStart: formData.leaseStart,
          leaseEnd: formData.leaseEnd || undefined,
          moveIn: formData.moveInDate || formData.leaseStart,
          status: toApiStatus(formData.status),
          AadharNo: formData.aadharNumber ? formData.aadharNumber.replace(/\D/g, '') : undefined,
          emergencyContactName: formData.emergencyContactName || undefined,
          emergencyContactMobile: formData.emergencyContactPhone || undefined,
          notes: formData.notes || undefined,
        };

        const res: any = hasFiles
          ? await (async () => {
              const fd = new FormData();
              Object.entries(payload).forEach(([k, v]) => {
                if (v !== undefined && v !== null) fd.append(k, String(v));
              });
              if (photoInput) fd.append('tenantPhoto', photoInput);
              if (aadharFile) fd.append('aadharPhoto', aadharFile);
              return await apiRequest(`/tenants/${existingTenant.id}`, { method: 'PUT', body: fd });
            })()
          : await api.put(`/tenants/${existingTenant.id}`, payload);

        const updated = res?.data;
        if (updated?._id) {
          const mapped = mapTenant(updated);
          setTenants(prev => prev.map(t => (t.id === existingTenant.id ? mapped : t)));
          setSelectedTenant(mapped);
        }

        setIsAddModalOpen(false);
        setEditTenantId(null);
        resetForm();
        showToast('Tenant details updated successfully', 'success');
      } else {
        const fd = new FormData();
        fd.append('fullName', formData.name);
        fd.append('mobile', cleanedMobile);
        if (formData.email) fd.append('email', formData.email);
        if (formData.address) fd.append('Address', formData.address);
        fd.append('property', formData.propertyId);
        fd.append('roomNumber', formData.roomNumber);
        fd.append('monthlyRent', String(parsedRent));
        fd.append('securityDeposite', String(resolvedDeposit));
        fd.append('leaseStart', formData.leaseStart);
        if (formData.leaseEnd) fd.append('leaseEnd', formData.leaseEnd);
        if (formData.moveInDate) fd.append('moveIn', formData.moveInDate);
        fd.append('status', toApiStatus(formData.status));
        if (formData.aadharNumber) fd.append('AadharNo', formData.aadharNumber.replace(/\D/g, ''));
        if (formData.emergencyContactName) fd.append('emergencyContactName', formData.emergencyContactName);
        if (formData.emergencyContactPhone) fd.append('emergencyContactMobile', formData.emergencyContactPhone);
        if (formData.notes) fd.append('notes', formData.notes);

        const photoInput = tenantPhotoInputRef.current?.files?.[0];
        if (photoInput) fd.append('tenantPhoto', photoInput);
        if (aadharFile) fd.append('aadharPhoto', aadharFile);

        const res: any = await apiRequest('/tenants', { method: 'POST', body: fd });
        const created = res?.data;
        if (created?._id) {
          setTenants(prev => [...prev, mapTenant(created)]);
        }

        setIsAddModalOpen(false);
        setEditTenantId(null);
        resetForm();
        showToast('Tenant added successfully', 'success');
      }
    } catch (e: any) {
      showToast(e.message || 'Failed to save tenant', 'error');
    }
  };

  const resetForm = () => {
    setFormData({
      name: '',
      mobile: '',
      email: '',
      address: '',
      propertyId: properties[0]?.id || '',
      roomNumber: '',
      rentAmount: '',
      deposit: '',
      leaseStart: new Date().toISOString().split('T')[0],
      leaseEnd: '',
      moveInDate: new Date().toISOString().split('T')[0],
      aadharNumber: '',
      emergencyContactName: '',
      emergencyContactPhone: '',
      notes: '',
      status: 'Active',
    });
    setAadharFile(null);
    handleTenantPhotoRemove();
  };

  const closeTenantModal = () => {
    setIsAddModalOpen(false);
    setEditTenantId(null);
    resetForm();
  };

  const [deleteConfirm, setDeleteConfirm] = useState<{ isOpen: boolean; tenantId: string | null }>({
    isOpen: false,
    tenantId: null,
  });

  const handleDelete = (tenantId: string) => {
    setDeleteConfirm({ isOpen: true, tenantId });
  };

  const confirmDelete = () => {
    if (deleteConfirm.tenantId) {
      const id = deleteConfirm.tenantId;
      setTenants(prev => prev.filter(t => t.id !== id));
      api
        .delete(`/tenants/${id}`)
        .then(() => showToast('Tenant deleted successfully', 'success'))
        .catch((e: any) => showToast(e.message || 'Failed to delete tenant', 'error'));
    }
    setDeleteConfirm({ isOpen: false, tenantId: null });
  };

  const handleRefundDeposit = async () => {
    if (!selectedTenant || !refundAmount) return;

    const refund = Number(refundAmount);
    const newDeposit = Math.max(0, selectedTenant.deposit - refund);
    const newStatus: Tenant['depositStatus'] =
      refund >= selectedTenant.deposit ? 'Refunded' : refund > 0 ? 'Partially Refunded' : selectedTenant.depositStatus;

    try {
      await api.put(`/tenants/${selectedTenant.id}`, {
        securityDeposite: newDeposit,
        depositStatus: newStatus,
      });

      setTenants(prev =>
        prev.map(t =>
          t.id === selectedTenant.id
            ? {
                ...t,
                deposit: newDeposit,
                depositStatus: newStatus,
              }
            : t
        )
      );
      showToast('Deposit updated', 'success');
    } catch (e: any) {
      showToast(e.message || 'Failed to update deposit', 'error');
    } finally {
      setIsRefundModalOpen(false);
      setRefundAmount('');
      setSelectedTenant(null);
    }
  };

  const tenantPayments = selectedTenant 
    ? payments.filter(p => p.tenantId === selectedTenant.id)
    : [];

  if (selectedTenant) {
    const property = properties.find(p => p.id === selectedTenant.propertyId);
    return (
      <div className="space-y-6">
        <div className="flex items-center gap-4">
          <button
            onClick={() => setSelectedTenant(null)}
            className="text-slate-600 hover:text-slate-900"
          >
            <ArrowLeft className="h-5 w-5" />
          </button>
          <div>
            <h1 className="text-2xl font-bold text-slate-900">{selectedTenant.name}</h1>
            <p className="text-sm text-slate-500">Tenant Details & Payment History</p>
          </div>
          <div className="ml-auto">
            <button
              onClick={() => openEditTenant(selectedTenant)}
              className="inline-flex items-center px-3 py-2 border border-transparent rounded-md shadow-sm text-sm font-medium text-white bg-primary-600 hover:bg-primary-700 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-primary-500"
            >
              Edit Details
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          {/* Tenant Info Card */}
          <div className="lg:col-span-1">
            <div className="bg-white shadow rounded-lg p-6">
              <div className="flex items-center mb-4">
                  {shouldShowTenantPhoto(selectedTenant.photoUrl) ? (
                    <img
                      className="h-16 w-16 rounded-full object-cover"
                      src={selectedTenant.photoUrl!}
                      alt={selectedTenant.name}
                    />
                  ) : (
                    <div className="h-16 w-16 rounded-full bg-slate-100 flex items-center justify-center">
                      <span className="text-sm font-semibold text-primary-700">
                        {getTenantInitials(selectedTenant.name)}
                      </span>
                    </div>
                  )}
                <div className="ml-4">
                  <h3 className="text-lg font-medium text-slate-900">{selectedTenant.name}</h3>
                  <span className={`px-2 inline-flex text-xs leading-5 font-semibold rounded-full ${
                    selectedTenant.status === 'Active' ? 'bg-green-100 text-green-800' : 
                    'bg-rose-100 text-rose-800'
                  }`}>
                    {selectedTenant.status}
                  </span>
                </div>
              </div>

              <div className="space-y-3 mt-4">
                {selectedTenant.mobile && (
                  <div className="flex items-center text-sm text-slate-600">
                    <Phone className="h-4 w-4 mr-2 text-slate-400" />
                    {selectedTenant.mobile}
                  </div>
                )}
                {selectedTenant.email && (
                  <div className="flex items-center text-sm text-slate-600">
                    <Mail className="h-4 w-4 mr-2 text-slate-400" />
                    {selectedTenant.email}
                  </div>
                )}
                <div className="flex items-center text-sm text-slate-600">
                  <Home className="h-4 w-4 mr-2 text-slate-400" />
                  Room {selectedTenant.roomNumber} • {property?.name}
                </div>
                {selectedTenant.aadharNumber && (
                  <div className="flex items-center text-sm text-slate-600">
                    <FileText className="h-4 w-4 mr-2 text-slate-400" />
                    Aadhar: {selectedTenant.aadharNumber}
                  </div>
                )}

                {selectedTenant.address && (
                  <div className="flex items-start text-sm text-slate-600">
                    <MapPin className="h-4 w-4 mr-2 text-slate-400 mt-0.5" />
                    <p className="whitespace-pre-line">{selectedTenant.address}</p>
                  </div>
                )}

                <div className="flex items-center text-sm text-slate-600">
                  <Calendar className="h-4 w-4 mr-2 text-slate-400" />
                  Lease Start: {formatDate(selectedTenant.leaseStart)}
                </div>

                {selectedTenant.moveInDate && selectedTenant.moveInDate !== selectedTenant.leaseStart && (
                  <div className="flex items-center text-sm text-slate-600">
                    <Calendar className="h-4 w-4 mr-2 text-slate-400" />
                    Move-in Date: {formatDate(selectedTenant.moveInDate)}
                  </div>
                )}

                {selectedTenant.leaseEnd && (
                  <div className="flex items-center text-sm text-slate-600">
                    <Calendar className="h-4 w-4 mr-2 text-slate-400" />
                    Lease End: {formatDate(selectedTenant.leaseEnd)}
                  </div>
                )}

                {(selectedTenant.emergencyContactName || selectedTenant.emergencyContactPhone) && (
                  <div className="flex items-start text-sm text-slate-600">
                    <Phone className="h-4 w-4 mr-2 text-slate-400 mt-0.5" />
                    <div>
                      <div>
                        Emergency: {selectedTenant.emergencyContactName || '—'}
                      </div>
                      {selectedTenant.emergencyContactPhone && (
                        <div className="text-slate-500">
                          {selectedTenant.emergencyContactPhone}
                        </div>
                      )}
                    </div>
                  </div>
                )}

                {selectedTenant.notes && (
                  <div className="flex items-start text-sm text-slate-600">
                    <FileText className="h-4 w-4 mr-2 text-slate-400 mt-0.5" />
                    <p className="whitespace-pre-line">{selectedTenant.notes}</p>
                  </div>
                )}

                {selectedTenant.aadharCard && (
                  <div className="flex items-center text-sm text-slate-600">
                    <FileText className="h-4 w-4 mr-2 text-slate-400" />
                    <a
                      href={selectedTenant.aadharCard}
                      target="_blank"
                      rel="noreferrer"
                      className="text-primary-600 hover:text-primary-700 underline"
                    >
                      View Aadhar Card
                    </a>
                  </div>
                )}
              </div>

              <div className="mt-6 pt-6 border-t border-slate-200">
                <h4 className="text-sm font-medium text-slate-900 mb-3">Financial Details</h4>
                <div className="space-y-2">
                  <div className="flex justify-between text-sm">
                    <span className="text-slate-600">Monthly Rent:</span>
                    <span className="font-medium">{formatCurrency(selectedTenant.rentAmount)}</span>
                  </div>
                  <div className="flex justify-between text-sm">
                    <span className="text-slate-600">Security Deposit:</span>
                    <span className="font-medium">{formatCurrency(selectedTenant.deposit)}</span>
                  </div>
                  <div className="flex justify-between text-sm">
                    <span className="text-slate-600">Deposit Status:</span>
                    <span className={`font-medium ${
                      selectedTenant.depositStatus === 'Refunded' ? 'text-green-600' :
                      selectedTenant.depositStatus === 'Partially Refunded' ? 'text-yellow-600' :
                      'text-slate-600'
                    }`}>
                      {selectedTenant.depositStatus || 'Held'}
                    </span>
                  </div>
                </div>
                {selectedTenant.depositStatus !== 'Refunded' && selectedTenant.deposit > 0 && (
                  <button
                    onClick={() => setIsRefundModalOpen(true)}
                    className="mt-4 w-full px-4 py-2 bg-primary-600 text-white rounded-md hover:bg-primary-700 text-sm font-medium"
                  >
                    Process Refund
                  </button>
                )}
              </div>
            </div>
          </div>

          {/* Payment History */}
          <div className="lg:col-span-2">
            <div className="bg-white shadow rounded-lg p-6">
              <h3 className="text-lg font-medium text-slate-900 mb-4">Payment History</h3>
              {tenantPayments.length > 0 ? (
                <div className="space-y-4">
                  {tenantPayments.map((payment) => (
                    <div key={payment.id} className="border border-slate-200 rounded-lg p-4">
                      <div className="flex justify-between items-start">
                        <div>
                          <div className="flex items-center gap-2">
                            <IndianRupee className="h-4 w-4 text-slate-400" />
                            <span className="font-medium text-slate-900">{payment.type}</span>
                            <span className={`px-2 py-0.5 text-xs rounded-full ${
                              payment.status === 'Paid' ? 'bg-green-100 text-green-800' :
                              payment.status === 'Overdue' ? 'bg-rose-100 text-rose-800' :
                              'bg-yellow-100 text-yellow-800'
                            }`}>
                              {payment.status}
                            </span>
                          </div>
                          <p className="text-sm text-slate-500 mt-1">
                            Due: {formatDate(payment.dueDate)}
                            {payment.paymentDate && ` • Paid: ${formatDate(payment.paymentDate)}`}
                          </p>
                          {payment.overdueDays && payment.overdueDays > 0 && (
                            <p className="text-xs text-rose-600 mt-1">
                              {payment.overdueDays} days overdue
                            </p>
                          )}
                        </div>
                        <div className="text-right">
                          <div className="text-sm font-bold text-slate-900">
                            {formatCurrency(payment.totalAmount)}
                          </div>
                          {payment.penaltyAmount > 0 && (
                            <div className="text-xs text-rose-600">
                              Penalty: {formatCurrency(payment.penaltyAmount)}
                            </div>
                          )}
                          {payment.status === 'Paid' && (
                            <button
                              onClick={() => exportPaymentReceipt(payment, selectedTenant)}
                              className="mt-2 text-xs text-primary-600 hover:text-primary-700 flex items-center gap-1"
                            >
                              <Download className="h-3 w-3" />
                              Receipt
                            </button>
                          )}
                        </div>
                      </div>
                    </div>
                  ))}
                  {tenantPayments.length > 0 && (
                    <div className="mt-4 pt-4 border-t border-slate-200">
                      <button
                        onClick={() => {
                          exportTenantDetails(selectedTenant, tenantPayments, property);
                        }}
                        className="w-full px-4 py-2 bg-primary-600 text-white rounded-md hover:bg-primary-700 text-sm font-medium flex items-center justify-center gap-2"
                      >
                        <Download className="h-4 w-4" />
                        Export Tenant Details PDF
                      </button>
                    </div>
                  )}
                </div>
              ) : (
                <p className="text-sm text-slate-500 text-center py-8">No payment history available.</p>
              )}
            </div>
          </div>
        </div>

        {/* Refund Modal */}
        {isRefundModalOpen && (
          <div className="fixed inset-0 z-50 overflow-y-auto">
            <div className="flex items-end justify-center min-h-screen pt-4 px-4 pb-20 text-center sm:block sm:p-0">
              <div className="fixed inset-0 bg-slate-500 bg-opacity-75 transition-opacity" onClick={() => setIsRefundModalOpen(false)}></div>
              <div className="inline-block align-bottom bg-white rounded-lg text-left overflow-hidden shadow-xl transform transition-all sm:my-8 sm:align-middle sm:max-w-lg sm:w-full">
                <div className="bg-white px-4 pt-5 pb-4 sm:p-6 sm:pb-4">
                  <div className="flex justify-between items-center mb-4">
                    <h3 className="text-lg leading-6 font-medium text-slate-900">Process Deposit Refund</h3>
                    <button onClick={() => setIsRefundModalOpen(false)} className="text-slate-400 hover:text-slate-500">
                      <X className="h-6 w-6" />
                    </button>
                  </div>
                  <div className="space-y-4">
                    <div className="bg-slate-50 p-4 rounded-md">
                      <p className="text-sm text-slate-600">Total Deposit:</p>
                      <p className="text-lg font-bold text-slate-900">{formatCurrency(selectedTenant.deposit)}</p>
                    </div>
                    <div>
                      <label className="block text-sm font-medium text-slate-700">Refund Amount (₹)</label>
                      <input
                        type="number"
                        className="mt-1 block w-full border border-slate-300 rounded-md shadow-sm py-2 px-3 focus:ring-primary-500 focus:border-primary-500 sm:text-sm"
                        value={refundAmount}
                        onChange={(e) => setRefundAmount(e.target.value)}
                        max={selectedTenant.deposit}
                        placeholder={`Max: ${formatCurrency(selectedTenant.deposit)}`}
                      />
                    </div>
                  </div>
                </div>
                <div className="bg-slate-50 px-4 py-3 sm:px-6 sm:flex sm:flex-row-reverse">
                  <button
                    type="button"
                    className="w-full inline-flex justify-center rounded-md border border-transparent shadow-sm px-4 py-2 bg-primary-600 text-base font-medium text-white hover:bg-primary-700 sm:ml-3 sm:w-auto sm:text-sm"
                    onClick={handleRefundDeposit}
                  >
                    Process Refund
                  </button>
                  <button
                    type="button"
                    className="mt-3 w-full inline-flex justify-center rounded-md border border-slate-300 shadow-sm px-4 py-2 bg-white text-base font-medium text-slate-700 hover:bg-slate-50 sm:mt-0 sm:ml-3 sm:w-auto sm:text-sm"
                    onClick={() => setIsRefundModalOpen(false)}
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
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Tenants</h1>
          <p className="text-sm text-slate-500">Manage your tenants and their details</p>
        </div>
        <button 
          onClick={() => setIsAddModalOpen(true)}
          className="inline-flex items-center px-4 py-2 border border-transparent rounded-md shadow-sm text-sm font-medium text-white bg-primary-600 hover:bg-primary-700 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-primary-500"
        >
          <Plus className="-ml-1 mr-2 h-5 w-5" />
          Add New Tenant
        </button>
      </div>

      {/* Search Filter */}
      <div className="relative max-w-md">
        <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none">
          <Search className="h-5 w-5 text-slate-400" />
        </div>
        <input
          type="text"
          className="block w-full pl-10 pr-3 py-2 border border-slate-300 rounded-md leading-5 bg-white placeholder-slate-500 focus:outline-none focus:ring-primary-500 focus:border-primary-500 sm:text-sm"
          placeholder="Search by name, room, or mobile..."
          value={searchTerm}
          onChange={(e) => setSearchTerm(e.target.value)}
        />
      </div>

      {/* Tenants List */}
      <div className="bg-white shadow overflow-hidden sm:rounded-md">
        <ul className="divide-y divide-slate-200">
          {filteredTenants.map((tenant) => {
            const property = properties.find(p => p.id === tenant.propertyId);
            return (
              <li key={tenant.id} className="hover:bg-slate-50 transition-colors">
                <div className="px-4 py-4 sm:px-6">
                  <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between">
                    <div className="flex items-center flex-1">
                      <div className="flex-shrink-0 h-12 w-12">
                        {shouldShowTenantPhoto(tenant.photoUrl) ? (
                          <img
                            className="h-12 w-12 rounded-full object-cover"
                            src={tenant.photoUrl!}
                            alt={tenant.name}
                          />
                        ) : (
                          <div className="h-12 w-12 rounded-full bg-slate-100 flex items-center justify-center">
                            <span className="text-sm font-semibold text-primary-700">
                              {getTenantInitials(tenant.name)}
                            </span>
                          </div>
                        )}
                      </div>
                      <div className="sm:order-none ml-4 flex-1">
                        <div className="flex items-center justify-between">
                          <div>
                            <div className="text-sm font-medium text-primary-600 truncate">{tenant.name}</div>
                            <div className="flex items-center text-sm text-slate-500 mt-1">
                              <Home className="flex-shrink-0 mr-1.5 h-4 w-4 text-slate-400" />
                              <span className="truncate">Room {tenant.roomNumber}</span>
                              {property && (
                                <>
                                  <span className="mx-2">•</span>
                                  <span className="truncate">{property.name}</span>
                                </>
                              )}
                            </div>
                          </div>
                        </div>
                        <div className="mt-2 sm:flex sm:justify-between">
                          <div className="sm:flex flex-wrap gap-4">
                            {tenant.mobile && (
                              <p className="flex items-center text-sm text-slate-500">
                                <Phone className="flex-shrink-0 mr-1.5 h-4 w-4 text-slate-400" />
                                {tenant.mobile}
                              </p>
                            )}
                            {tenant.email && (
                              <p className="flex items-center text-sm text-slate-500">
                                <Mail className="flex-shrink-0 mr-1.5 h-4 w-4 text-slate-400" />
                                {tenant.email}
                              </p>
                            )}
                            {tenant.aadharNumber && (
                              <p className="flex items-center text-sm text-slate-500">
                                <FileText className="flex-shrink-0 mr-1.5 h-4 w-4 text-slate-400" />
                                Aadhar: {tenant.aadharNumber}
                              </p>
                            )}
                          </div>
                          <div className="mt-2 flex items-center text-sm text-slate-500">
                            <Calendar className="flex-shrink-0 mr-1.5 h-4 w-4 text-slate-400" />
                            <p>
                              Lease started <time dateTime={tenant.leaseStart}>{new Date(tenant.leaseStart).toLocaleDateString('en-IN')}</time>
                            </p>
                          </div>
                          <div className="mt-2 flex items-center justify-between">
                            <span className={`px-2 inline-flex text-xs leading-5 font-semibold rounded-full ${
                              tenant.status === 'Active' ? 'bg-green-100 text-green-800' : 
                                'bg-rose-100 text-rose-800'
                              }`}>
                              {tenant.status}
                            </span>

                            <span className="text-sm text-slate-500">
                              Rent: {formatCurrency(tenant.rentAmount)}
                            </span>
                          </div>
                        </div>
                      </div>
                    </div>
                    <div className="sm:order-none mt-2 sm:mt-0 sm:ml-4 flex flex-wrap gap-2">
                      <button
                        onClick={() => setSelectedTenant(tenant)}
                        className="text-primary-600 hover:text-primary-900 text-sm font-medium"
                      >
                        View Details
                      </button>
                      <button
                        onClick={() => handleDelete(tenant.id)}
                        className="text-rose-600 hover:text-rose-900 text-sm font-medium"
                      >
                        Delete
                      </button>
                    </div>
                  </div>
                </div>
              </li>
            );
          })}
          {filteredTenants.length === 0 && (
            <li className="px-4 py-8 text-center text-slate-500">
              No tenants found matching your search.
            </li>
          )}
        </ul>
      </div>
      
      {/* Add Tenant Modal */}
      {isAddModalOpen && (
        <div className="fixed inset-0 z-50 overflow-y-auto" aria-labelledby="modal-title" role="dialog" aria-modal="true">
          <div className="flex items-end justify-center min-h-screen pt-4 px-4 pb-20 text-center sm:block sm:p-0">
            <div className="fixed inset-0 bg-slate-500 bg-opacity-75 transition-opacity" onClick={closeTenantModal}></div>
            <span className="hidden sm:inline-block sm:align-middle sm:h-screen" aria-hidden="true">&#8203;</span>
            <div className="inline-block align-bottom bg-white rounded-lg text-left overflow-hidden shadow-xl transform transition-all sm:my-8 sm:align-middle sm:max-w-2xl sm:w-full max-h-[90vh] overflow-y-auto">
              <div className="bg-white px-4 pt-5 pb-4 sm:p-6 sm:pb-4">
                <div className="sm:flex sm:items-start">
                  <div className="mt-3 text-center sm:mt-0 sm:ml-4 sm:text-left w-full">
                    <div className="flex justify-between items-center mb-4">
                        <h3 className="text-lg leading-6 font-medium text-slate-900" id="modal-title">
                        {editTenantId ? 'Edit Tenant' : 'Add New Tenant'}
                        </h3>
                      <button onClick={closeTenantModal} className="text-slate-400 hover:text-slate-500">
                            <X className="h-6 w-6" />
                        </button>
                    </div>
                    
                    <div className="mt-4 space-y-4">
                      {/* Basic Information */}
                      <div className="grid grid-cols-2 gap-4">
                        <div>
                          <label className="block text-sm font-medium text-slate-700">Full Name *</label>
                          <input 
                            type="text" 
                            placeholder="Enter full name" 
                            className="mt-1 w-full p-2 border border-slate-300 rounded-md focus:ring-primary-500 focus:border-primary-500" 
                            value={formData.name}
                            onChange={(e) => setFormData({...formData, name: e.target.value})}
                            required
                          />
                        </div>
                        <div>
                          <label className="block text-sm font-medium text-slate-700">Mobile Number *</label>
                          <input 
                            type="tel" 
                            placeholder="9876543210" 
                            className="mt-1 w-full p-2 border border-slate-300 rounded-md focus:ring-primary-500 focus:border-primary-500" 
                            value={formData.mobile}
                            onChange={(e) => setFormData({...formData, mobile: e.target.value})}
                            required
                          />
                        </div>
                      </div>

                      <div className="grid grid-cols-2 gap-4">
                        <div>
                          <label className="block text-sm font-medium text-slate-700">Email (Optional)</label>
                          <input 
                            type="email" 
                            placeholder="email@example.com" 
                            className="mt-1 w-full p-2 border border-slate-300 rounded-md focus:ring-primary-500 focus:border-primary-500" 
                            value={formData.email}
                            onChange={(e) => setFormData({...formData, email: e.target.value})}
                          />
                        </div>
                        <div>
                          <label className="block text-sm font-medium text-slate-700">Aadhar Number</label>
                          <input 
                            type="text" 
                            placeholder="XXXX-XXXX-1234" 
                            className="mt-1 w-full p-2 border border-slate-300 rounded-md focus:ring-primary-500 focus:border-primary-500" 
                            value={formData.aadharNumber}
                            onChange={(e) => setFormData({...formData, aadharNumber: e.target.value})}
                            maxLength={12}
                          />
                        </div>
                      </div>

                      <div>
                        <label className="block text-sm font-medium text-slate-700">Permanent Address</label>
                        <textarea
                          placeholder="Full address"
                          className="mt-1 w-full p-2 border border-slate-300 rounded-md focus:ring-primary-500 focus:border-primary-500"
                          rows={2}
                          value={formData.address}
                          onChange={(e) => setFormData({...formData, address: e.target.value})}
                        />
                      </div>
                      
                      {/* Property & Room */}
                      <div className="grid grid-cols-2 gap-4">
                        <div>
                          <label className="block text-sm font-medium text-slate-700">Property *</label>
                          <select 
                            className="mt-1 w-full p-2 border border-slate-300 rounded-md focus:ring-primary-500 focus:border-primary-500"
                            value={formData.propertyId}
                            onChange={(e) => setFormData({...formData, propertyId: e.target.value})}
                            required
                          >
                            <option value="">Select Property</option>
                            {properties
                              .filter((p) => p.listingStatus !== 'Inactive')
                              .map((p) => (
                                <option key={p.id} value={p.id}>
                                  {p.name}
                                </option>
                              ))}
                          </select>
                        </div>
                        <div>
                          <label className="block text-sm font-medium text-slate-700">Room Number *</label>
                          <input 
                            type="text" 
                            placeholder="Room No." 
                            className="mt-1 w-full p-2 border border-slate-300 rounded-md focus:ring-primary-500 focus:border-primary-500" 
                            value={formData.roomNumber}
                            onChange={(e) => setFormData({...formData, roomNumber: e.target.value})}
                            required
                          />
                        </div>
                      </div>
                      
                      {/* Financial Details */}
                      <div className="grid grid-cols-3 gap-4">
                        <div>
                          <label className="block text-sm font-medium text-slate-700">Monthly Rent (₹) *</label>
                          <input 
                            type="number" 
                            placeholder="8500" 
                            className="mt-1 w-full p-2 border border-slate-300 rounded-md focus:ring-primary-500 focus:border-primary-500" 
                            value={formData.rentAmount}
                            onChange={(e) => setFormData({...formData, rentAmount: e.target.value})}
                            required
                          />
                        </div>
                        <div>
                          <label className="block text-sm font-medium text-slate-700">Security Deposit (₹)</label>
                          <input 
                            type="number" 
                            placeholder="Auto: 2x rent" 
                            className="mt-1 w-full p-2 border border-slate-300 rounded-md focus:ring-primary-500 focus:border-primary-500" 
                            value={formData.deposit}
                            onChange={(e) => setFormData({...formData, deposit: e.target.value})}
                          />
                        </div>
                        <div>
                          <label className="block text-sm font-medium text-slate-700">Status</label>
                          <select
                            className="mt-1 w-full p-2 border border-slate-300 rounded-md focus:ring-primary-500 focus:border-primary-500"
                            value={formData.status}
                            onChange={(e) => setFormData({...formData, status: e.target.value as Tenant['status']})}
                          >
                            <option value="Active">Active</option>
                            <option value="Inactive">Inactive</option>
                          </select>
                        </div>
                      </div>

                      {/* Lease Dates */}
                      <div className="grid grid-cols-3 gap-4">
                        <div>
                          <label className="block text-sm font-medium text-slate-700">Lease Start Date *</label>
                          <input 
                            type="date" 
                            className="mt-1 w-full p-2 border border-slate-300 rounded-md focus:ring-primary-500 focus:border-primary-500" 
                            value={formData.leaseStart}
                            onChange={(e) => setFormData({...formData, leaseStart: e.target.value})}
                            required
                          />
                        </div>
                        <div>
                          <label className="block text-sm font-medium text-slate-700">Lease End Date</label>
                          <input 
                            type="date" 
                            className="mt-1 w-full p-2 border border-slate-300 rounded-md focus:ring-primary-500 focus:border-primary-500" 
                            value={formData.leaseEnd}
                            onChange={(e) => setFormData({...formData, leaseEnd: e.target.value})}
                          />
                        </div>
                        <div>
                          <label className="block text-sm font-medium text-slate-700">Move-in Date</label>
                          <input 
                            type="date" 
                            className="mt-1 w-full p-2 border border-slate-300 rounded-md focus:ring-primary-500 focus:border-primary-500" 
                            value={formData.moveInDate}
                            onChange={(e) => setFormData({...formData, moveInDate: e.target.value})}
                          />
                        </div>
                      </div>

                      {/* Emergency Contact */}
                      <div className="grid grid-cols-2 gap-4">
                        <div>
                          <label className="block text-sm font-medium text-slate-700">Emergency Contact Name</label>
                          <input 
                            type="text" 
                            placeholder="Contact name" 
                            className="mt-1 w-full p-2 border border-slate-300 rounded-md focus:ring-primary-500 focus:border-primary-500" 
                            value={formData.emergencyContactName}
                            onChange={(e) => setFormData({...formData, emergencyContactName: e.target.value})}
                          />
                        </div>
                        <div>
                          <label className="block text-sm font-medium text-slate-700">Emergency Contact Phone</label>
                          <input 
                            type="tel" 
                            placeholder="9876543210" 
                            className="mt-1 w-full p-2 border border-slate-300 rounded-md focus:ring-primary-500 focus:border-primary-500" 
                            value={formData.emergencyContactPhone}
                            onChange={(e) => setFormData({...formData, emergencyContactPhone: e.target.value})}
                          />
                        </div>
                      </div>

                      {/* Tenant Photo Upload */}
                      <div className="border-t pt-4">
                        <label className="block text-sm font-medium text-slate-700 mb-2">
                          Tenant Photo (Optional)
                        </label>
                        <div className="flex justify-center px-6 pt-5 pb-6 border-2 border-slate-300 border-dashed rounded-md cursor-pointer hover:bg-slate-50">
                          <div className="space-y-1 text-center w-full">
                            {tenantPhotoPreview ? (
                              <div className="flex flex-col items-center gap-3">
                                <img
                                  className="h-16 w-16 rounded-full object-cover"
                                  src={tenantPhotoPreview}
                                  alt="Tenant photo preview"
                                />
                                <div className="text-sm text-slate-600">
                                  <label
                                    htmlFor="tenant-photo-upload"
                                    className="font-medium text-primary-600 hover:text-primary-500 cursor-pointer"
                                  >
                                    Change photo
                                  </label>
                                  <input
                                    id="tenant-photo-upload"
                                    ref={tenantPhotoInputRef}
                                    type="file"
                                    accept="image/*"
                                    className="hidden"
                                    onChange={handleTenantPhotoChange}
                                  />
                                </div>
                                <button
                                  type="button"
                                  onClick={handleTenantPhotoRemove}
                                  className="text-xs text-rose-600 hover:text-rose-900 font-medium"
                                >
                                  Remove
                                </button>
                              </div>
                            ) : (
                              <div className="space-y-1 text-center">
                                <User className="mx-auto h-12 w-12 text-slate-400" />
                                <div className="text-sm text-slate-600">
                                  <label
                                    htmlFor="tenant-photo-upload"
                                    className="font-medium text-primary-600 hover:text-primary-500 cursor-pointer"
                                  >
                                    Click to upload
                                  </label>
                                  <input
                                    id="tenant-photo-upload"
                                    ref={tenantPhotoInputRef}
                                    type="file"
                                    accept="image/*"
                                    className="hidden"
                                    onChange={handleTenantPhotoChange}
                                  />
                                </div>
                                <p className="text-xs text-slate-500">PNG, JPG up to 5MB</p>
                              </div>
                            )}
                          </div>
                        </div>
                      </div>

                      {/* Aadhar Card Upload */}
                      <div className="border-t pt-4">
                        <label className="block text-sm font-medium text-slate-700 mb-2">Aadhar Card Upload</label>
                        <div className="flex justify-center px-6 pt-5 pb-6 border-2 border-slate-300 border-dashed rounded-md cursor-pointer hover:bg-slate-50">
                          <div className="space-y-1 text-center">
                            <FileText className="mx-auto h-12 w-12 text-slate-400" />
                            <div className="text-sm text-slate-600">
                              <label htmlFor="aadhar-upload" className="font-medium text-primary-600 hover:text-primary-500 cursor-pointer">
                                {aadharFile ? aadharFile.name : 'Click to upload'}
                              </label>
                              <input
                                id="aadhar-upload"
                                type="file"
                                accept="image/*,.pdf"
                                className="hidden"
                                onChange={handleFileChange}
                              />
                            </div>
                            <p className="text-xs text-slate-500">PNG, JPG, PDF up to 5MB</p>
                          </div>
                        </div>
                      </div>

                      {/* Notes */}
                      <div>
                        <label className="block text-sm font-medium text-slate-700">Notes</label>
                        <textarea
                          placeholder="Additional notes about the tenant..."
                          className="mt-1 w-full p-2 border border-slate-300 rounded-md focus:ring-primary-500 focus:border-primary-500"
                          rows={3}
                          value={formData.notes}
                          onChange={(e) => setFormData({...formData, notes: e.target.value})}
                        />
                      </div>
                    </div>
                  </div>
                </div>
              </div>
              <div className="bg-slate-50 px-4 py-3 sm:px-6 sm:flex sm:flex-row-reverse">
                <button 
                  type="button" 
                  className="w-full inline-flex justify-center rounded-md border border-transparent shadow-sm px-4 py-2 bg-primary-600 text-base font-medium text-white hover:bg-primary-700 sm:ml-3 sm:w-auto sm:text-sm"
                  onClick={handleSave}
                >
                  {editTenantId ? 'Save Changes' : 'Save Tenant'}
                </button>
                <button 
                  type="button" 
                  className="mt-3 w-full inline-flex justify-center rounded-md border border-slate-300 shadow-sm px-4 py-2 bg-white text-base font-medium text-slate-700 hover:bg-slate-50 sm:mt-0 sm:ml-3 sm:w-auto sm:text-sm"
                  onClick={closeTenantModal}
                >
                  Cancel
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Delete Confirmation Dialog */}
      <ConfirmDialog
        isOpen={deleteConfirm.isOpen}
        title="Remove tenant"
        message="They will disappear from your portal and stop appearing on payments, fees, and electricity lists. Admins can restore them from Recycle bin within 30 days; after that, data is permanently deleted."
        confirmText="Delete"
        cancelText="Cancel"
        type="danger"
        onConfirm={confirmDelete}
        onCancel={() => setDeleteConfirm({ isOpen: false, tenantId: null })}
      />
    </div>
  );
};

export default Tenants;
