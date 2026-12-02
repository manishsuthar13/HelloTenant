import React, { useState, useEffect } from 'react';
import { Plus, Filter, Download, FileText, TrendingDown, X, Upload, Edit, Trash2 } from 'lucide-react';
import { formatCurrency, formatDate } from '../utils';
import { Expense, Property } from '../types';
import { useToast } from '../components/Toast';
import ConfirmDialog from '../components/ConfirmDialog';
import { api, apiRequest } from '../utils/api';
import { exportExpensesReport } from '../pdfUtils';

const Expenses: React.FC = () => {
  const { showToast } = useToast();
  const [expenses, setExpenses] = useState<Expense[]>([]);
  const [properties, setProperties] = useState<Property[]>([]);
  const [receiptFile, setReceiptFile] = useState<File | null>(null);

  useEffect(() => {
    const mapProperty = (p: any): Property => ({
      id: p._id,
      name: p.name,
      address: p.address,
      type: (p.type || 'Apartment') as any,
      units: p.totalUnits ?? p.units ?? 0,
      vacancy: p.vacancy ?? 0,
      description: p.description,
      hasSubMeters: p.hasSubMeters,
      createdAt: p.createdAt,
    });

    const mapExpense = (e: any): Expense => {
      const category = e.category === 'Supply' ? 'Supplies' : e.category;
      const pm = (e.paymentMethod || '').toLowerCase();
      const paymentMethod: Expense['paymentMethod'] =
        pm === 'cash' ? 'Cash' : pm === 'cheque' ? 'Cheque' : pm === 'net banking' ? 'Account' : 'Online';

      return {
        id: e._id,
        description: e.description || '',
        amount: Number(e.amount || 0),
        category,
        date: (e.date || e.createdAt || new Date().toISOString()).split('T')[0],
        paymentMethod,
        propertyId: e.property?._id || e.property || undefined,
        receiptUrl: e.Receipt?.url || undefined,
      };
    };

    const load = async () => {
      try {
        const [propsRes, expRes]: any = await Promise.all([api.get('/properties'), api.get('/expenses')]);
        const props = (propsRes?.data || []).map(mapProperty);
        const exps = (expRes?.data || []).map(mapExpense);
        setProperties(props);
        setExpenses(exps);
      } catch (e: any) {
        showToast(e.message || 'Failed to load expenses', 'error');
      }
    };

    load();
  }, []);
  const [filterCategory, setFilterCategory] = useState<string>('All');
  const [isAddModalOpen, setIsAddModalOpen] = useState(false);
  const [isEditModalOpen, setIsEditModalOpen] = useState(false);
  const [editingExpense, setEditingExpense] = useState<Expense | null>(null);

  // Form State
  const [formData, setFormData] = useState({
    description: '',
    amount: '',
    category: 'Maintenance',
    date: new Date().toISOString().split('T')[0],
    paymentMethod: 'Cash' as Expense['paymentMethod'],
    propertyId: ''
  });

  const filteredExpenses = filterCategory === 'All' 
    ? expenses 
    : expenses.filter(e => e.category === filterCategory);

  const totalExpenses = filteredExpenses.reduce((acc, curr) => acc + curr.amount, 0);

  const categories = ['All', 'Maintenance', 'Utilities', 'Taxes', 'Insurance', 'Repairs', 'Supplies', 'Electricity', 'Other'];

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
      setReceiptFile(file);
    }
  };

  const handleSave = async () => {
    if (!formData.description || !formData.amount) {
      showToast('Please fill in all required fields', 'error');
      return;
    }

    if (Number(formData.amount) <= 0) {
      showToast('Amount must be greater than 0', 'error');
      return;
    }

    const toApiPaymentMethod = (m: Expense['paymentMethod']) => {
      if (m === 'Cash') return 'Cash';
      if (m === 'Cheque') return 'Cheque';
      if (m === 'Account') return 'Net banking';
      return 'UPI';
    };

    try {
      const fd = new FormData();
      fd.append('description', formData.description);
      fd.append('amount', String(Number(formData.amount)));
      fd.append('category', formData.category);
      fd.append('date', formData.date);
      fd.append('paymentMethod', toApiPaymentMethod(formData.paymentMethod));
      if (formData.propertyId) fd.append('property', formData.propertyId);
      if (receiptFile) fd.append('receipt', receiptFile);

      const res: any = await apiRequest('/expenses', { method: 'POST', body: fd });
      const e = res?.data;
      if (e?._id) {
        const mapped: Expense = {
          id: e._id,
          description: e.description || '',
          amount: Number(e.amount || 0),
          category: e.category === 'Supply' ? 'Supplies' : e.category,
          date: (e.date || e.createdAt || new Date().toISOString()).split('T')[0],
          paymentMethod: formData.paymentMethod,
          propertyId: e.property?._id || e.property || undefined,
          receiptUrl: e.Receipt?.url || undefined,
        };
        setExpenses(prev => [mapped, ...prev]);
      }

      setIsAddModalOpen(false);
      setReceiptFile(null);
      setFormData({
        description: '',
        amount: '',
        category: 'Maintenance',
        date: new Date().toISOString().split('T')[0],
        paymentMethod: 'Cash',
        propertyId: '',
      });
      showToast('Expense added successfully', 'success');
    } catch (e: any) {
      showToast(e.message || 'Failed to add expense', 'error');
    }
  };

  const handleEdit = (expense: Expense) => {
    setEditingExpense(expense);
    setFormData({
      description: expense.description,
      amount: expense.amount.toString(),
      category: expense.category,
      date: expense.date,
      paymentMethod: expense.paymentMethod,
      propertyId: expense.propertyId || ''
    });
    setIsEditModalOpen(true);
  };

  const handleUpdate = async () => {
    if (!formData.description || !formData.amount || !editingExpense) {
      showToast('Please fill in all required fields', 'error');
      return;
    }

    if (Number(formData.amount) <= 0) {
      showToast('Amount must be greater than 0', 'error');
      return;
    }

    try {
      const payload: any = {
        description: formData.description,
        amount: Number(formData.amount),
        category: formData.category,
        date: formData.date,
        paymentMethod: formData.paymentMethod === 'Cheque' ? 'Cheque' : formData.paymentMethod === 'Cash' ? 'Cash' : formData.paymentMethod === 'Account' ? 'Net banking' : 'UPI',
        property: formData.propertyId || undefined,
      };

      // Backend update+receipt support will be added in endpoint-gaps todo.
      const res: any = receiptFile
        ? await apiRequest(`/expenses/${editingExpense.id}`, (() => {
            const fd = new FormData();
            Object.entries(payload).forEach(([k, v]) => {
              if (v !== undefined && v !== null) fd.append(k, String(v));
            });
            fd.append('receipt', receiptFile);
            return { method: 'PUT', body: fd };
          })())
        : await api.put(`/expenses/${editingExpense.id}`, payload);

      const updated = res?.data;
      if (updated?._id) {
        setExpenses(prev =>
          prev.map(e =>
            e.id === editingExpense.id
              ? {
                  ...e,
                  description: updated.description ?? e.description,
                  amount: Number(updated.amount ?? e.amount),
                  category: (updated.category === 'Supply' ? 'Supplies' : updated.category) ?? e.category,
                  date: (updated.date || updated.createdAt || e.date).split('T')[0],
                  paymentMethod: formData.paymentMethod,
                  propertyId: updated.property?._id || updated.property || undefined,
                  receiptUrl: updated.Receipt?.url || e.receiptUrl,
                }
              : e
          )
        );
      }

      setIsEditModalOpen(false);
      setEditingExpense(null);
      setReceiptFile(null);
      setFormData({
        description: '',
        amount: '',
        category: 'Maintenance',
        date: new Date().toISOString().split('T')[0],
        paymentMethod: 'Cash',
        propertyId: '',
      });
      showToast('Expense updated successfully', 'success');
    } catch (e: any) {
      showToast(e.message || 'Failed to update expense', 'error');
    }
  };

  const [deleteConfirm, setDeleteConfirm] = useState<{ isOpen: boolean; expenseId: string | null }>({
    isOpen: false,
    expenseId: null,
  });

  const handleDelete = (expenseId: string) => {
    setDeleteConfirm({ isOpen: true, expenseId });
  };

  const confirmDelete = () => {
    if (deleteConfirm.expenseId) {
      const id = deleteConfirm.expenseId;
      setExpenses(prev => prev.filter(e => e.id !== id));
      api
        .delete(`/expenses/${id}`)
        .then(() => showToast('Expense deleted successfully', 'success'))
        .catch((e: any) => showToast(e.message || 'Failed to delete expense', 'error'));
    }
    setDeleteConfirm({ isOpen: false, expenseId: null });
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Expenses</h1>
          <p className="text-sm text-slate-500">Track maintenance and operating costs</p>
        </div>
        <div className="flex gap-2 print:hidden">
          <button 
            onClick={() => {
              if (filteredExpenses.length === 0) {
                showToast('No expenses to export for the current filter', 'warning');
                return;
              }
              exportExpensesReport(filteredExpenses);
            }}
            className="inline-flex items-center px-3 py-2 border border-slate-300 shadow-sm text-sm leading-4 font-medium rounded-md text-slate-700 bg-white hover:bg-slate-50"
          >
            <Download className="mr-2 h-4 w-4" />
            Export Report
          </button>
          <button 
            onClick={() => setIsAddModalOpen(true)}
            className="inline-flex items-center px-4 py-2 border border-transparent rounded-md shadow-sm text-sm font-medium text-white bg-rose-600 hover:bg-rose-700"
          >
            <Plus className="-ml-1 mr-2 h-5 w-5" />
            Add Expense
          </button>
        </div>
      </div>

      {/* Summary Card */}
      <div className="bg-white overflow-hidden shadow rounded-lg max-w-md">
        <div className="p-5">
          <div className="flex items-center">
            <div className="flex-shrink-0">
              <TrendingDown className="h-6 w-6 text-rose-600" />
            </div>
            <div className="ml-5 w-0 flex-1">
              <dl>
                <dt className="text-sm font-medium text-slate-500 truncate">Total Expenses</dt>
                <dd>
                  <div className="text-lg font-bold text-slate-900">{formatCurrency(totalExpenses)}</div>
                </dd>
              </dl>
            </div>
          </div>
        </div>
      </div>

      {/* Filters */}
      <div className="flex items-center space-x-2 overflow-x-auto pb-2 print:hidden">
        <Filter className="h-5 w-5 text-slate-400 mr-2" />
        {categories.map((category) => (
          <button
            key={category}
            onClick={() => setFilterCategory(category)}
            className={`px-3 py-1 rounded-full text-sm font-medium whitespace-nowrap ${
              filterCategory === category
                ? 'bg-rose-100 text-rose-800'
                : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
            }`}
          >
            {category}
          </button>
        ))}
      </div>

      {/* Expenses List */}
      <div className="bg-white shadow overflow-hidden sm:rounded-md">
        <ul className="divide-y divide-slate-200">
          {filteredExpenses.map((expense) => (
            <li key={expense.id} className="hover:bg-slate-50 transition-colors">
              <div className="px-4 py-4 sm:px-6 min-h-[72px]">
                <div className="grid grid-cols-[1fr_auto] items-start gap-4">
                  <div className="flex items-center">
                    <div className="flex-shrink-0 h-10 w-10 bg-rose-100 rounded-full flex items-center justify-center">
                      <FileText className="h-6 w-6 text-rose-600" />
                    </div>
                    <div className="ml-4">
                      <div className="text-sm font-medium text-slate-900">{expense.description}</div>
                      <div className="text-sm text-slate-500">
                        {expense.category} • {expense.paymentMethod}
                        {expense.propertyId && properties.find(p => p.id === expense.propertyId) && (
                          <span> • {properties.find(p => p.id === expense.propertyId)?.name}</span>
                        )}
                      </div>
                    </div>
                  </div>
                  <div className="flex flex-col items-end justify-start min-w-[100px]">
                    <div className="text-sm font-bold text-rose-600">
                      {formatCurrency(expense.amount)}
                    </div>
                    <div className="text-sm text-slate-500 mt-1">
                      {formatDate(expense.date)}
                    </div>
                    <div className="mt-1 min-h-[16px]">
                    {expense.receiptUrl &&(
                      <a 
                        href={expense.receiptUrl} 
                        target="_blank" 
                        rel="noopener noreferrer"
                        className="text-xs text-primary-600 hover:text-primary-700"
                      >
                        View Receipt
                      </a>
                    )}
                  </div>
                  </div>
                  <div className="ml-2 flex-shrink-0 flex gap-2 print:hidden">
                    <button
                      onClick={() => handleEdit(expense)}
                      className="text-primary-600 hover:text-primary-900"
                      title="Edit Expense"
                    >
                      <Edit className="w-4 h-4" />
                    </button>
                    <button
                      onClick={() => handleDelete(expense.id)}
                      className="text-rose-600 hover:text-rose-900"
                      title="Delete Expense"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              </div>
            </li>
          ))}
          {filteredExpenses.length === 0 && (
            <li className="px-4 py-8 text-center text-slate-500">
              No expenses found for this category.
            </li>
          )}
        </ul>
      </div>

      {/* Add/Edit Expense Modal */}
      {(isAddModalOpen || isEditModalOpen) && (
        <div className="fixed inset-0 z-50 overflow-y-auto" aria-labelledby="modal-title" role="dialog" aria-modal="true">
          <div className="flex items-end justify-center min-h-screen pt-4 px-4 pb-20 text-center sm:block sm:p-0">
            <div className="fixed inset-0 bg-slate-500 bg-opacity-75 transition-opacity" onClick={() => {
              setIsAddModalOpen(false);
              setIsEditModalOpen(false);
              setEditingExpense(null);
            }}></div>
            <div className="inline-block align-bottom bg-white rounded-lg text-left overflow-hidden shadow-xl transform transition-all sm:my-8 sm:align-middle sm:max-w-lg sm:w-full">
              <div className="bg-white px-4 pt-5 pb-4 sm:p-6 sm:pb-4">
                <div className="flex justify-between items-center mb-4">
                    <h3 className="text-lg leading-6 font-medium text-slate-900">
                      {editingExpense ? 'Edit Expense' : 'Add Expense'}
                    </h3>
                    <button onClick={() => {
                      setIsAddModalOpen(false);
                      setIsEditModalOpen(false);
                      setEditingExpense(null);
                      setReceiptFile(null);
                      setFormData({
                        description: '',
                        amount: '',
                        category: 'Maintenance',
                        date: new Date().toISOString().split('T')[0],
                        paymentMethod: 'Cash',
                        propertyId: ''
                      });
                    }} className="text-slate-400 hover:text-slate-500">
                        <X className="h-6 w-6" />
                    </button>
                </div>
                <div className="space-y-4">
                    <div>
                        <label className="block text-sm font-medium text-slate-700">Description</label>
                        <input
                            type="text"
                            className="mt-1 block w-full border border-slate-300 rounded-md shadow-sm py-2 px-3 focus:ring-primary-500 focus:border-primary-500 sm:text-sm"
                            placeholder="e.g. Plumbing Repair"
                            value={formData.description}
                            onChange={(e) => setFormData({ ...formData, description: e.target.value })}
                        />
                    </div>
                    
                    <div>
                        <label className="block text-sm font-medium text-slate-700">Property (Optional)</label>
                        <select
                            className="mt-1 block w-full border border-slate-300 rounded-md shadow-sm py-2 px-3 focus:ring-primary-500 focus:border-primary-500 sm:text-sm"
                            value={formData.propertyId}
                            onChange={(e) => setFormData({ ...formData, propertyId: e.target.value })}
                        >
                            <option value="">All Properties / General</option>
                            {properties.map(p => (
                                <option key={p.id} value={p.id}>{p.name}</option>
                            ))}
                        </select>
                    </div>

                    <div className="grid grid-cols-2 gap-4">
                        <div>
                            <label className="block text-sm font-medium text-slate-700">Category</label>
                            <select
                                className="mt-1 block w-full border border-slate-300 rounded-md shadow-sm py-2 px-3 focus:ring-primary-500 focus:border-primary-500 sm:text-sm"
                                value={formData.category}
                                onChange={(e) => setFormData({ ...formData, category: e.target.value })}
                            >
                                {categories.filter(c => c !== 'All').map(c => (
                                    <option key={c} value={c}>{c}</option>
                                ))}
                            </select>
                        </div>
                        <div>
                            <label className="block text-sm font-medium text-slate-700">Amount (₹)</label>
                            <input
                                type="number"
                                className="mt-1 block w-full border border-slate-300 rounded-md shadow-sm py-2 px-3 focus:ring-primary-500 focus:border-primary-500 sm:text-sm"
                                value={formData.amount}
                                onChange={(e) => setFormData({ ...formData, amount: e.target.value })}
                            />
                        </div>
                    </div>

                    <div className="grid grid-cols-2 gap-4">
                        <div>
                            <label className="block text-sm font-medium text-slate-700">Date</label>
                            <input
                                type="date"
                                className="mt-1 block w-full border border-slate-300 rounded-md shadow-sm py-2 px-3 focus:ring-primary-500 focus:border-primary-500 sm:text-sm"
                                value={formData.date}
                                onChange={(e) => setFormData({ ...formData, date: e.target.value })}
                            />
                        </div>
                        <div>
                             <label className="block text-sm font-medium text-slate-700">Payment Method</label>
                             <select
                                 className="mt-1 block w-full border border-slate-300 rounded-md shadow-sm py-2 px-3 focus:ring-primary-500 focus:border-primary-500 sm:text-sm"
                                 value={formData.paymentMethod}
                                 onChange={(e) => setFormData({ ...formData, paymentMethod: e.target.value as Expense['paymentMethod'] })}
                             >
                                 <option value="Cash">Cash</option>
                                 <option value="Account">Account/UPI</option>
                                 <option value="Online">Online</option>
                                 <option value="Cheque">Cheque</option>
                             </select>
                        </div>
                    </div>

                    <div>
                        <label className="block text-sm font-medium text-slate-700 mb-2">Receipt/Invoice (Optional)</label>
                        <div className="flex justify-center px-6 pt-5 pb-6 border-2 border-slate-300 border-dashed rounded-md cursor-pointer hover:bg-slate-50">
                            <div className="space-y-1 text-center">
                                <Upload className="mx-auto h-12 w-12 text-slate-400" />
                                <div className="text-sm text-slate-600">
                                    <label htmlFor="receipt-upload" className="font-medium text-primary-600 hover:text-primary-500 cursor-pointer">
                                        {receiptFile ? receiptFile.name : 'Click to upload receipt'}
                                    </label>
                                    <input
                                        id="receipt-upload"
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
                </div>
              </div>
              <div className="bg-slate-50 px-4 py-3 sm:px-6 sm:flex sm:flex-row-reverse">
                <button
                  type="button"
                  className="w-full inline-flex justify-center rounded-md border border-transparent shadow-sm px-4 py-2 bg-rose-600 text-base font-medium text-white hover:bg-rose-700 sm:ml-3 sm:w-auto sm:text-sm"
                  onClick={editingExpense ? handleUpdate : handleSave}
                >
                  {editingExpense ? 'Update Expense' : 'Save Expense'}
                </button>
                <button
                  type="button"
                  className="mt-3 w-full inline-flex justify-center rounded-md border border-slate-300 shadow-sm px-4 py-2 bg-white text-base font-medium text-slate-700 hover:bg-slate-50 sm:mt-0 sm:ml-3 sm:w-auto sm:text-sm"
                  onClick={() => {
                    setIsAddModalOpen(false);
                    setIsEditModalOpen(false);
                    setEditingExpense(null);
                    setReceiptFile(null);
                    setFormData({
                      description: '',
                      amount: '',
                      category: 'Maintenance',
                      date: new Date().toISOString().split('T')[0],
                      paymentMethod: 'Cash',
                      propertyId: ''
                    });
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
        title="Delete Expense"
        message="Are you sure you want to delete this expense? This action cannot be undone."
        confirmText="Delete"
        cancelText="Cancel"
        type="danger"
        onConfirm={confirmDelete}
        onCancel={() => setDeleteConfirm({ isOpen: false, expenseId: null })}
      />
    </div>
  );
};

export default Expenses;