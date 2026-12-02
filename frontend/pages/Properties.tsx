import React, { useState, useEffect } from 'react';
import { Building, MapPin, MoreVertical, Plus, Home, X, Edit, Trash2 } from 'lucide-react';
import { Property, Tenant } from '../types';
import { useToast } from '../components/Toast';
import ConfirmDialog from '../components/ConfirmDialog';
import { api } from '../utils/api';

const Properties: React.FC = () => {
  const { showToast } = useToast();
  const [properties, setProperties] = useState<Property[]>([]);
  const [isAddModalOpen, setIsAddModalOpen] = useState(false);
  const [isEditModalOpen, setIsEditModalOpen] = useState(false);
  const [editingProperty, setEditingProperty] = useState<Property | null>(null);
  const [showMenu, setShowMenu] = useState<string | null>(null);
  const [deleteConfirm, setDeleteConfirm] = useState<{ isOpen: boolean; propertyId: string | null }>({
    isOpen: false,
    propertyId: null,
  });

  useEffect(() => {
    const mapPropertyType = (type?: string): Property['type'] => {
      switch ((type || '').toLowerCase()) {
        case 'pg':
          return 'PG';
        case 'apartment':
        default:
          return 'Apartment';
      }
    };

    const mapTenantStatus = (status?: string): Tenant['status'] => {
      if (status === 'active') return 'Active';
      return 'Inactive';
    };

    const load = async () => {
      try {
        const [pRes, tRes]: any = await Promise.all([api.get('/properties'), api.get('/tenants')]);

        const tenants: Tenant[] = (tRes?.data || []).map((t: any) => ({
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
          status: mapTenantStatus(t.status),
          aadharNumber: t.AadharNo || undefined,
          aadharCard: t.aadharPhoto?.url || undefined,
          emergencyContactName: t.emergencyContact?.name || undefined,
          emergencyContactPhone: t.emergencyContact?.mobile || undefined,
          notes: t.notes || undefined,
          photoUrl: t.tenantPhoto?.url || undefined,
          createdAt: t.createdAt,
        }));

        const activeByProperty = new Map<string, number>();
        for (const tenant of tenants) {
          if (tenant.status !== 'Active') continue;
          activeByProperty.set(tenant.propertyId, (activeByProperty.get(tenant.propertyId) || 0) + 1);
        }

        const mapped: Property[] = (pRes?.data || []).map((p: any) => {
          const units = Number(p.totalUnits || 0);
          const activeCount = activeByProperty.get(p._id) || 0;
          const vacancy = Math.max(0, units - activeCount);
          const listingStatus: Property['listingStatus'] =
            p.status === 'inactive' ? 'Inactive' : 'Active';
          return {
            id: p._id,
            name: p.name,
            address: p.address || '',
            type: mapPropertyType(p.type),
            units,
            vacancy,
            listingStatus,
            createdAt: p.createdAt,
          };
        });

        setProperties(mapped);
      } catch (e: any) {
        showToast(e.message || 'Failed to load properties', 'error');
      }
    };

    load();
  }, []);

  // Close menu when clicking outside
  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      const target = event.target as HTMLElement;
      if (showMenu && !target.closest('.relative')) {
        setShowMenu(null);
      }
    };
    if (showMenu) {
      document.addEventListener('click', handleClickOutside);
      return () => document.removeEventListener('click', handleClickOutside);
    }
  }, [showMenu]);
  
  // Form State
  const [formData, setFormData] = useState({
    name: '',
    address: '',
    type: 'PG' as 'PG' | 'Apartment',
    units: '',
    listingStatus: 'Active' as 'Active' | 'Inactive',
  });

  const handleSave = async () => {
    if (!formData.name || !formData.units) {
      showToast('Please fill in all required fields', 'error');
      return;
    }

    if (Number(formData.units) <= 0) {
      showToast('Number of units must be greater than 0', 'error');
      return;
    }

    if (Number(formData.units) > 1000) {
      showToast('Number of units seems unusually high. Please verify.', 'warning');
    }

    const toApiType = (t: string) => (t === 'PG' ? 'pg' : 'apartment');

    try {
      if (editingProperty) {
        const res: any = await api.put(`/properties/${editingProperty.id}`, {
          name: formData.name,
          address: formData.address,
          type: toApiType(formData.type),
          totalUnits: Number(formData.units),
          status: formData.listingStatus === 'Active' ? 'active' : 'inactive',
        });

        const p = res?.data;
        if (p?._id) {
          setProperties(prev =>
            prev.map(existing =>
              existing.id === editingProperty.id
                ? {
                    ...existing,
                    name: p.name,
                    address: p.address || '',
                    type: p.type === 'pg' ? 'PG' : 'Apartment',
                    units: Number(p.totalUnits || 0),
                    listingStatus: p.status === 'inactive' ? 'Inactive' : 'Active',
                  }
                : existing
            )
          );
        }
        setIsEditModalOpen(false);
        showToast('Property updated successfully', 'success');
      } else {
        const res: any = await api.post('/properties', {
          name: formData.name,
          address: formData.address,
          type: toApiType(formData.type),
          totalUnits: Number(formData.units),
          status: 'active',
        });

        const p = res?.data;
        if (p?._id) {
          const units = Number(p.totalUnits || 0);
          const newProperty: Property = {
            id: p._id,
            name: p.name,
            address: p.address || '',
            type: p.type === 'pg' ? 'PG' : 'Apartment',
            units,
            vacancy: units,
            listingStatus: p.status === 'inactive' ? 'Inactive' : 'Active',
            createdAt: p.createdAt,
          };
          setProperties(prev => [...prev, newProperty]);
        }
        setIsAddModalOpen(false);
        showToast('Property added successfully', 'success');
      }
    } catch (e: any) {
      showToast(e.message || 'Failed to save property', 'error');
    }
    
    setFormData({
      name: '',
      address: '',
      type: 'PG',
      units: '',
      listingStatus: 'Active',
    });
    setEditingProperty(null);
  };

  const handleEdit = (property: Property) => {
    setEditingProperty(property);
    setFormData({
      name: property.name,
      address: property.address,
      type: property.type,
      units: property.units.toString(),
      listingStatus: property.listingStatus || 'Active',
    });
    setIsEditModalOpen(true);
    setShowMenu(null);
  };

  const handleDelete = (propertyId: string) => {
    setDeleteConfirm({ isOpen: true, propertyId });
    setShowMenu(null);
  };

  const confirmDelete = () => {
    if (deleteConfirm.propertyId) {
      const id = deleteConfirm.propertyId;
      setProperties(prev => prev.filter(p => p.id !== id));
      api
        .delete(`/properties/${id}`)
        .then(() => showToast('Property deleted successfully', 'success'))
        .catch((e: any) => showToast(e.message || 'Failed to delete property', 'error'));
    }
    setDeleteConfirm({ isOpen: false, propertyId: null });
  };

  return (
    <div className="space-y-6">
      <div className="flex justify-between items-center">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Properties</h1>
          <p className="text-sm text-slate-500">Manage your Apartments and PG Buildings</p>
        </div>
        <button 
          onClick={() => setIsAddModalOpen(true)}
          className="inline-flex items-center px-4 py-2 border border-transparent rounded-md shadow-sm text-sm font-medium text-white bg-primary-600 hover:bg-primary-700"
        >
          <Plus className="-ml-1 mr-2 h-5 w-5" />
          Add Property
        </button>
      </div>

      <div className="grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-3">
        {properties.map((property) => (
          <div key={property.id} className="bg-white overflow-hidden shadow rounded-lg border border-slate-100 hover:shadow-md transition-shadow">
            <div className="p-5">
              <div className="flex items-center justify-between">
                <div className="flex items-center">
                  <div className="flex-shrink-0 bg-indigo-100 rounded-md p-3">
                    <Building className="h-6 w-6 text-indigo-600" />
                  </div>
                  <div className="ml-4">
                    <h3 className="text-lg font-medium text-slate-900">{property.name}</h3>
                    <p className="text-sm text-slate-500">{property.type}</p>
                  </div>
                </div>
                <div className="relative">
                  <button 
                    onClick={() => setShowMenu(showMenu === property.id ? null : property.id)}
                    className="text-slate-400 hover:text-slate-600"
                  >
                    <MoreVertical className="h-5 w-5" />
                  </button>
                  {showMenu === property.id && (
                    <div className="absolute right-0 mt-2 w-48 bg-white rounded-md shadow-lg z-10 border border-slate-200">
                      <div className="py-1">
                        <button
                          onClick={() => handleEdit(property)}
                          className="flex items-center w-full px-4 py-2 text-sm text-slate-700 hover:bg-slate-50"
                        >
                          <Edit className="h-4 w-4 mr-2" />
                          Edit
                        </button>
                        <button
                          onClick={() => handleDelete(property.id)}
                          className="flex items-center w-full px-4 py-2 text-sm text-rose-600 hover:bg-rose-50"
                        >
                          <Trash2 className="h-4 w-4 mr-2" />
                          Delete
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              </div>
              <div className="mt-4 flex items-center text-sm text-slate-500">
                <MapPin className="flex-shrink-0 mr-1.5 h-4 w-4 text-slate-400" />
                {property.address}
              </div>
            </div>
            <div className="bg-slate-50 px-5 py-3">
              <div className="flex justify-between text-sm">
                <div className="flex flex-col">
                    <span className="text-slate-500">Total Units</span>
                    <span className="font-semibold text-slate-900">{property.units}</span>
                </div>
                <div className="flex flex-col">
                    <span className="text-slate-500">Vacancy</span>
                    <span className={`font-semibold ${property.vacancy > 0 ? 'text-green-600' : 'text-slate-900'}`}>
                        {property.vacancy}
                    </span>
                </div>
                <div className="flex flex-col text-right">
                     <span className="text-slate-500">Status</span>
                     <span className={`font-semibold ${property.listingStatus === 'Inactive' ? 'text-amber-600' : 'text-emerald-600'}`}>
                        {property.listingStatus === 'Inactive' ? 'Inactive' : 'Active'}
                     </span>
                </div>
              </div>
            </div>
          </div>
        ))}
      </div>

      {/* Add/Edit Property Modal */}
      {(isAddModalOpen || isEditModalOpen) && (
        <div className="fixed inset-0 z-50 overflow-y-auto" aria-labelledby="modal-title" role="dialog" aria-modal="true">
          <div className="flex items-end justify-center min-h-screen pt-4 px-4 pb-20 text-center sm:block sm:p-0">
            <div 
              className="fixed inset-0 bg-slate-500 bg-opacity-75 transition-opacity" 
              onClick={() => {
                setIsAddModalOpen(false);
                setIsEditModalOpen(false);
                setEditingProperty(null);
                setFormData({ name: '', address: '', type: 'PG', units: '', listingStatus: 'Active' });
              }}
            ></div>
            <div className="inline-block align-bottom bg-white rounded-lg text-left overflow-hidden shadow-xl transform transition-all sm:my-8 sm:align-middle sm:max-w-lg sm:w-full">
              <div className="bg-white px-4 pt-5 pb-4 sm:p-6 sm:pb-4">
                <div className="flex justify-between items-center mb-4">
                    <h3 className="text-lg leading-6 font-medium text-slate-900">
                      {editingProperty ? 'Edit Property' : 'Add New Property'}
                    </h3>
                    <button 
                      onClick={() => {
                        setIsAddModalOpen(false);
                        setIsEditModalOpen(false);
                        setEditingProperty(null);
                        setFormData({ name: '', address: '', type: 'PG', units: '', listingStatus: 'Active' });
                      }} 
                      className="text-slate-400 hover:text-slate-500"
                    >
                        <X className="h-6 w-6" />
                    </button>
                </div>
                <div className="space-y-4">
                    <div>
                        <label className="block text-sm font-medium text-slate-700">Property Name</label>
                        <input 
                            type="text" 
                            className="mt-1 block w-full border border-slate-300 rounded-md shadow-sm py-2 px-3 focus:ring-primary-500 focus:border-primary-500 sm:text-sm"
                            placeholder="e.g. Sai Residency"
                            value={formData.name}
                            onChange={(e) => setFormData({...formData, name: e.target.value})}
                        />
                    </div>
                    <div>
                        <label className="block text-sm font-medium text-slate-700">Address</label>
                        <input 
                            type="text" 
                            className="mt-1 block w-full border border-slate-300 rounded-md shadow-sm py-2 px-3 focus:ring-primary-500 focus:border-primary-500 sm:text-sm"
                            placeholder="Full address"
                            value={formData.address}
                            onChange={(e) => setFormData({...formData, address: e.target.value})}
                        />
                    </div>
                    <div className="grid grid-cols-2 gap-4">
                        <div>
                            <label className="block text-sm font-medium text-slate-700">Property Type</label>
                            <select 
                                className="mt-1 block w-full border border-slate-300 rounded-md shadow-sm py-2 px-3 focus:ring-primary-500 focus:border-primary-500 sm:text-sm"
                                value={formData.type}
                                onChange={(e) => setFormData({...formData, type: e.target.value})}
                            >
                                <option value="PG">PG</option>
                                <option value="Apartment">Apartment</option>
                            </select>
                        </div>
                        <div>
                            <label className="block text-sm font-medium text-slate-700">Total Units/Rooms</label>
                            <input 
                                type="number" 
                                className="mt-1 block w-full border border-slate-300 rounded-md shadow-sm py-2 px-3 focus:ring-primary-500 focus:border-primary-500 sm:text-sm"
                                placeholder="e.g. 10"
                                value={formData.units}
                                onChange={(e) => setFormData({...formData, units: e.target.value})}
                            />
                        </div>
                    </div>
                    {editingProperty && (
                      <div>
                        <label className="block text-sm font-medium text-slate-700">Operational status</label>
                        <p className="text-xs text-slate-500 mt-0.5 mb-2">
                          Inactive: no new tenants, no rent generation for units here; existing tenant data stays until you move them.
                        </p>
                        <div className="flex rounded-md border border-slate-200 p-1 bg-slate-50 w-fit">
                          {(['Active', 'Inactive'] as const).map((s) => (
                            <button
                              key={s}
                              type="button"
                              onClick={() => setFormData({ ...formData, listingStatus: s })}
                              className={`px-3 py-1.5 text-sm rounded-md transition-colors ${
                                formData.listingStatus === s
                                  ? 'bg-white shadow text-slate-900 font-medium'
                                  : 'text-slate-600 hover:text-slate-900'
                              }`}
                            >
                              {s}
                            </button>
                          ))}
                        </div>
                      </div>
                    )}
                </div>
              </div>
              <div className="bg-slate-50 px-4 py-3 sm:px-6 sm:flex sm:flex-row-reverse">
                <button 
                  type="button" 
                  className="w-full inline-flex justify-center rounded-md border border-transparent shadow-sm px-4 py-2 bg-primary-600 text-base font-medium text-white hover:bg-primary-700 sm:ml-3 sm:w-auto sm:text-sm"
                  onClick={handleSave}
                >
                  {editingProperty ? 'Update Property' : 'Save Property'}
                </button>
                <button 
                  type="button" 
                  className="mt-3 w-full inline-flex justify-center rounded-md border border-slate-300 shadow-sm px-4 py-2 bg-white text-base font-medium text-slate-700 hover:bg-slate-50 sm:mt-0 sm:ml-3 sm:w-auto sm:text-sm"
                  onClick={() => {
                    setIsAddModalOpen(false);
                    setIsEditModalOpen(false);
                    setEditingProperty(null);
                    setFormData({ name: '', address: '', type: 'PG', units: '', listingStatus: 'Active' });
                  }}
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
        title="Delete Property"
        message="Are you sure you want to delete this property? This action cannot be undone and will remove all associated data."
        confirmText="Delete"
        cancelText="Cancel"
        type="danger"
        onConfirm={confirmDelete}
        onCancel={() => setDeleteConfirm({ isOpen: false, propertyId: null })}
      />
    </div>
  );
};

export default Properties;