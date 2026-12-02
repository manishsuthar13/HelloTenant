import React, { useState, useEffect } from 'react';
import { Plus, Package, AlertTriangle, Search, Filter, CheckCircle, X, Download } from 'lucide-react';
import { InventoryItem } from '../types';
import { formatDate } from '../utils';
import { useToast } from '../components/Toast';
import { exportInventoryReport } from '../pdfUtils';
import ConfirmDialog from '../components/ConfirmDialog';
import { api } from '../utils/api';

const Inventory: React.FC = () => {
  const { showToast } = useToast();
  const [items, setItems] = useState<InventoryItem[]>([]);

  useEffect(() => {
    const mapCategory = (category?: string): InventoryItem['category'] => {
      switch ((category || '').toLowerCase()) {
        case 'grocery':
          return 'Groceries';
        case 'cleaning':
          return 'Cleaning';
        case 'maintenance':
          return 'Maintenance';
        default:
          return 'Other';
      }
    };

    const mapUnit = (unit?: string): InventoryItem['unit'] => {
      switch ((unit || '').toLowerCase()) {
        case 'litre':
          return 'ltr';
        case 'packet':
          return 'pkt';
        case 'pcs':
          return 'pcs';
        default:
          return 'kg';
      }
    };

    const computeStatus = (quantity: number, minStockLevel: number): InventoryItem['status'] => {
      if (quantity === 0) return 'Out of Stock';
      if (quantity <= minStockLevel) return 'Low Stock';
      return 'In Stock';
    };

    const fetchInventory = async () => {
      try {
        const res: any = await api.get('/inventory');
        const data = res?.data || [];
        const mapped: InventoryItem[] = data.map((it: any) => {
          const qty = Number(it.quantity || 0);
          const min = Number(it.minStockAlert || 0);
          return {
            id: it._id,
            name: it.itemName,
            category: mapCategory(it.category),
            quantity: qty,
            unit: mapUnit(it.unit),
            minStockLevel: min,
            lastPurchased: (it.updatedAt || it.createdAt || new Date().toISOString()).split('T')[0],
            status: computeStatus(qty, min),
          };
        });
        setItems(mapped);
      } catch (e: any) {
        showToast(e.message || 'Failed to load inventory', 'error');
      }
    };

    fetchInventory();
  }, []);
  const [searchTerm, setSearchTerm] = useState('');
  const [filterCategory, setFilterCategory] = useState('All');
  const [isAddModalOpen, setIsAddModalOpen] = useState(false);
  const [isConsumeModalOpen, setIsConsumeModalOpen] = useState(false);
  const [isRestockModalOpen, setIsRestockModalOpen] = useState(false);
  const [selectedItem, setSelectedItem] = useState<InventoryItem | null>(null);
  const [quantityInput, setQuantityInput] = useState('');

  // Form State
  const [formData, setFormData] = useState({
    name: '',
    category: 'Groceries',
    quantity: '',
    unit: 'kg',
    minStockLevel: ''
  });


  const [deleteConfirm, setDeleteConfirm] = useState<{ isOpen: boolean; itemId: string | null }>({
    isOpen: false,
    itemId: null,
  });


  const categories = ['All', 'Groceries', 'Cleaning', 'Maintenance', 'Other'];

  const filteredItems = items.filter(item => {
    const matchesSearch = item.name.toLowerCase().includes(searchTerm.toLowerCase());
    const matchesCategory = filterCategory === 'All' || item.category === filterCategory;
    return matchesSearch && matchesCategory;
  });

  const lowStockItems = items.filter(item => item.quantity <= item.minStockLevel);

  const handleDelete = (itemId: string) => {
    setDeleteConfirm({ isOpen: true, itemId });
  };
  
  const confirmDelete = () => {
    if (deleteConfirm.itemId) {
      const itemId = deleteConfirm.itemId;
      setItems(prev => prev.filter(i => i.id !== itemId));
      api
        .delete(`/inventory/${itemId}`)
        .then(() => showToast('Item deleted successfully', 'success'))
        .catch((e: any) => showToast(e.message || 'Failed to delete item', 'error'));
    }
    setDeleteConfirm({ isOpen: false, itemId: null });
  };


  const handleSave = async () => {
    if (!formData.name || !formData.quantity) {
      showToast('Please fill in all required fields', 'error');
      return;
    }

    if (Number(formData.quantity) < 0) {
      showToast('Quantity cannot be negative', 'error');
      return;
    }

    const toApiCategory = (category: string) => {
      switch (category) {
        case 'Groceries':
          return 'grocery';
        case 'Cleaning':
          return 'cleaning';
        case 'Maintenance':
          return 'maintenance';
        default:
          return 'other';
      }
    };

    const toApiUnit = (unit: string) => {
      switch (unit) {
        case 'ltr':
          return 'litre';
        case 'pkt':
          return 'packet';
        default:
          return unit;
      }
    };

    try {
      const payload = {
        itemName: formData.name,
        category: toApiCategory(formData.category),
        quantity: Number(formData.quantity),
        unit: toApiUnit(formData.unit),
        minStockAlert: Number(formData.minStockLevel) || 0,
      };
      const res: any = await api.post('/inventory', payload);
      const it = res?.data;
      if (it?._id) {
        const qty = Number(it.quantity || 0);
        const min = Number(it.minStockAlert || 0);
        const newItem: InventoryItem = {
          id: it._id,
          name: it.itemName,
          category: formData.category as any,
          quantity: qty,
          unit: formData.unit as any,
          minStockLevel: min,
          lastPurchased: (it.updatedAt || it.createdAt || new Date().toISOString()).split('T')[0],
          status: qty === 0 ? 'Out of Stock' : qty <= min ? 'Low Stock' : 'In Stock',
        };
        setItems(prev => [newItem, ...prev]);
      }
      setIsAddModalOpen(false);
      setFormData({
        name: '',
        category: 'Groceries',
        quantity: '',
        unit: 'kg',
        minStockLevel: '',
      });
      showToast('Inventory item added successfully', 'success');
    } catch (e: any) {
      showToast(e.message || 'Failed to add inventory item', 'error');
    }
  };

  const handleConsume = (item: InventoryItem) => {
    setSelectedItem(item);
    setQuantityInput('');
    setIsConsumeModalOpen(true);
  };

  const handleRestock = (item: InventoryItem) => {
    setSelectedItem(item);
    setQuantityInput('');
    setIsRestockModalOpen(true);
  };

  const handleConsumeSave = async () => {
    if (!selectedItem || !quantityInput || Number(quantityInput) <= 0) {
      showToast('Please enter a valid quantity', 'error');
      return;
    }

    const consumeQty = Number(quantityInput);
    if (consumeQty > selectedItem.quantity) {
      showToast('Cannot consume more than available quantity', 'error');
      return;
    }

    try {
      const newQuantity = selectedItem.quantity - consumeQty;
      await api.put(`/inventory/${selectedItem.id}`, { quantity: newQuantity });
      setItems(prev =>
        prev.map(item => {
          if (item.id !== selectedItem.id) return item;
          const status =
            newQuantity === 0 ? 'Out of Stock' : newQuantity <= item.minStockLevel ? 'Low Stock' : 'In Stock';
          return { ...item, quantity: newQuantity, status };
        })
      );
      setIsConsumeModalOpen(false);
      setSelectedItem(null);
      setQuantityInput('');
      showToast(`Consumed ${consumeQty} ${selectedItem.unit} of ${selectedItem.name}`, 'success');
    } catch (e: any) {
      showToast(e.message || 'Failed to update inventory', 'error');
    }
  };

  const handleRestockSave = async () => {
    if (!selectedItem || !quantityInput || Number(quantityInput) <= 0) {
      showToast('Please enter a valid quantity', 'error');
      return;
    }

    const restockQty = Number(quantityInput);
    try {
      const newQuantity = selectedItem.quantity + restockQty;
      await api.put(`/inventory/${selectedItem.id}`, { quantity: newQuantity });
      setItems(prev =>
        prev.map(item => {
          if (item.id !== selectedItem.id) return item;
          const status = newQuantity <= item.minStockLevel ? 'Low Stock' : 'In Stock';
          return {
            ...item,
            quantity: newQuantity,
            lastPurchased: new Date().toISOString().split('T')[0],
            status,
          };
        })
      );
      setIsRestockModalOpen(false);
      setSelectedItem(null);
      setQuantityInput('');
      showToast(`Restocked ${restockQty} ${selectedItem.unit} of ${selectedItem.name}`, 'success');
    } catch (e: any) {
      showToast(e.message || 'Failed to update inventory', 'error');
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Inventory (Kiraana)</h1>
          <p className="text-sm text-slate-500">Manage groceries, cleaning supplies, and maintenance items</p>
        </div>
        <div className="flex gap-2 print:hidden">
          <button 
            onClick={() => exportInventoryReport(items)}
            className="inline-flex items-center px-3 py-2 border border-slate-300 shadow-sm text-sm leading-4 font-medium rounded-md text-slate-700 bg-white hover:bg-slate-50"
          >
            <Download className="mr-2 h-4 w-4" />
            Export PDF
          </button>
          <button 
            onClick={() => setIsAddModalOpen(true)}
            className="inline-flex items-center px-4 py-2 border border-transparent rounded-md shadow-sm text-sm font-medium text-white bg-primary-600 hover:bg-primary-700"
          >
            <Plus className="-ml-1 mr-2 h-5 w-5" />
            Add Item
          </button>
        </div>
      </div>

      {/* Low Stock Alert */}
      {lowStockItems.length > 0 && (
        <div className="bg-amber-50 border-l-4 border-amber-400 p-4 rounded-md">
          <div className="flex">
            <div className="flex-shrink-0">
              <AlertTriangle className="h-5 w-5 text-amber-400" />
            </div>
            <div className="ml-3">
              <p className="text-sm text-amber-700">
                <span className="font-bold">Low Stock Alert: </span>
                {lowStockItems.map(i => i.name).join(', ')} require restocking.
              </p>
            </div>
          </div>
        </div>
      )}

      {/* Search and Filters */}
      <div className="flex flex-col sm:flex-row gap-4 print:hidden">
        <div className="relative flex-1">
          <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none">
            <Search className="h-5 w-5 text-slate-400" />
          </div>
          <input
            type="text"
            className="block w-full pl-10 pr-3 py-2 border border-slate-300 rounded-md leading-5 bg-white placeholder-slate-500 focus:outline-none focus:ring-primary-500 focus:border-primary-500 sm:text-sm"
            placeholder="Search inventory..."
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
          />
        </div>
        <div className="flex items-center space-x-2 overflow-x-auto">
            {categories.map(cat => (
                <button
                    key={cat}
                    onClick={() => setFilterCategory(cat)}
                    className={`px-3 py-2 rounded-md text-sm font-medium whitespace-nowrap ${
                        filterCategory === cat 
                        ? 'bg-slate-800 text-white' 
                        : 'bg-white border border-slate-300 text-slate-700 hover:bg-slate-50'
                    }`}
                >
                    {cat}
                </button>
            ))}
        </div>
      </div>

      {/* Inventory Grid */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
        {filteredItems.map((item) => (
          <div key={item.id} className={`bg-white overflow-hidden shadow rounded-lg border ${item.quantity <= item.minStockLevel ? 'border-amber-200' : 'border-slate-100'}`}>
            <div className="p-5">
              <div className="flex items-center justify-between mb-4">
                <div className="flex items-center">
                  <div className={`flex-shrink-0 rounded-md p-3 ${item.quantity <= item.minStockLevel ? 'bg-amber-100' : 'bg-primary-100'}`}>
                    <Package className={`h-6 w-6 ${item.quantity <= item.minStockLevel ? 'text-amber-600' : 'text-primary-600'}`} />
                  </div>
                  <div className="ml-4">
                    <h3 className="text-lg font-medium text-slate-900">{item.name}</h3>
                    <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium bg-slate-100 text-slate-800">
                      {item.category}
                    </span>
                  </div>
                </div>
              </div>
              
              <div className="space-y-3">
                <div className="flex justify-between items-center">
                  <span className="text-sm text-slate-500">Available Quantity</span>
                  <span className={`text-lg font-bold ${item.quantity <= item.minStockLevel ? 'text-amber-600' : 'text-slate-900'}`}>
                    {item.quantity} <span className="text-sm font-normal text-slate-500">{item.unit}</span>
                  </span>
                </div>
                
                <div className="w-full bg-slate-200 rounded-full h-2.5">
                  <div 
                    className={`h-2.5 rounded-full ${item.quantity <= item.minStockLevel ? 'bg-amber-500' : 'bg-green-500'}`} 
                    style={{ width: `${Math.min(100, (item.quantity / (item.minStockLevel * 3)) * 100)}%` }}
                  ></div>
                </div>
                
                <div className="flex justify-between items-center text-xs text-slate-500 pt-2 border-t border-slate-100">
                  <span>Min Level: {item.minStockLevel} {item.unit}</span>
                  <span>Purchased: {formatDate(item.lastPurchased)}</span>
                </div>
              </div>
            </div>
            
            <div className="bg-slate-50 px-5 py-3 border-t border-slate-100 print:hidden">
                <div className="flex space-x-2">
                    <button 
                      onClick={() => handleConsume(item)}
                      className="flex-1 bg-white border border-slate-300 text-slate-700 py-1 px-2 rounded text-sm hover:bg-slate-50"
                    >
                        Consume
                    </button>
                    <button 
                      onClick={() => handleRestock(item)}
                      className="flex-1 bg-primary-50 border border-primary-200 text-primary-700 py-1 px-2 rounded text-sm hover:bg-primary-100"
                    >
                        Restock
                    </button>
                    <button 
  onClick={() => handleDelete(item.id)}
  className="flex-1 bg-rose-50 border border-rose-200 text-rose-700 py-1 px-2 rounded text-sm hover:bg-rose-100"
>
  Delete
</button>
                </div>
            </div>
          </div>
        ))}
      </div>
      
      {/* Add Item Modal */}
      {isAddModalOpen && (
        <div className="fixed inset-0 z-50 overflow-y-auto" aria-labelledby="modal-title" role="dialog" aria-modal="true">
            <div className="flex items-end justify-center min-h-screen pt-4 px-4 pb-20 text-center sm:block sm:p-0">
            <div className="fixed inset-0 bg-slate-500 bg-opacity-75 transition-opacity" onClick={() => setIsAddModalOpen(false)}></div>
            <div className="inline-block align-bottom bg-white rounded-lg text-left overflow-hidden shadow-xl transform transition-all sm:my-8 sm:align-middle sm:max-w-lg sm:w-full">
                <div className="bg-white px-4 pt-5 pb-4 sm:p-6 sm:pb-4">
                    <div className="flex justify-between items-center mb-4">
                        <h3 className="text-lg leading-6 font-medium text-slate-900">Add Inventory Item</h3>
                         <button onClick={() => setIsAddModalOpen(false)} className="text-slate-400 hover:text-slate-500">
                            <X className="h-6 w-6" />
                        </button>
                    </div>
                    <div className="space-y-4">
                        <div>
                            <label className="block text-sm font-medium text-slate-700">Item Name</label>
                            <input 
                                type="text" 
                                className="mt-1 block w-full border border-slate-300 rounded-md shadow-sm py-2 px-3 focus:ring-primary-500 focus:border-primary-500 sm:text-sm"
                                value={formData.name}
                                onChange={(e) => setFormData({...formData, name: e.target.value})}
                            />
                        </div>
                        <div className="grid grid-cols-2 gap-4">
                            <div>
                                <label className="block text-sm font-medium text-slate-700">Category</label>
                                <select 
                                    className="mt-1 block w-full border border-slate-300 rounded-md shadow-sm py-2 px-3 focus:ring-primary-500 focus:border-primary-500 sm:text-sm"
                                    value={formData.category}
                                    onChange={(e) => setFormData({...formData, category: e.target.value})}
                                >
                                    {categories.filter(c => c !== 'All').map(c => <option key={c} value={c}>{c}</option>)}
                                </select>
                            </div>
                            <div>
                                <label className="block text-sm font-medium text-slate-700">Unit</label>
                                <select 
                                    className="mt-1 block w-full border border-slate-300 rounded-md shadow-sm py-2 px-3 focus:ring-primary-500 focus:border-primary-500 sm:text-sm"
                                    value={formData.unit}
                                    onChange={(e) => setFormData({...formData, unit: e.target.value})}
                                >
                                    <option value="kg">kg</option>
                                    <option value="ltr">ltr</option>
                                    <option value="pcs">pcs</option>
                                    <option value="pkt">pkt</option>
                                </select>
                            </div>
                        </div>
                        <div className="grid grid-cols-2 gap-4">
                             <div>
                                <label className="block text-sm font-medium text-slate-700">Quantity</label>
                                <input 
                                    type="number" 
                                    className="mt-1 block w-full border border-slate-300 rounded-md shadow-sm py-2 px-3 focus:ring-primary-500 focus:border-primary-500 sm:text-sm"
                                    value={formData.quantity}
                                    onChange={(e) => setFormData({...formData, quantity: e.target.value})}
                                />
                            </div>
                            <div>
                                <label className="block text-sm font-medium text-slate-700">Min Stock Alert</label>
                                <input 
                                    type="number" 
                                    className="mt-1 block w-full border border-slate-300 rounded-md shadow-sm py-2 px-3 focus:ring-primary-500 focus:border-primary-500 sm:text-sm"
                                    value={formData.minStockLevel}
                                    onChange={(e) => setFormData({...formData, minStockLevel: e.target.value})}
                                />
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
                    Save Item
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

      {/* Consume Modal */}
      {isConsumeModalOpen && selectedItem && (
        <div className="fixed inset-0 z-50 overflow-y-auto" aria-labelledby="modal-title" role="dialog" aria-modal="true">
          <div className="flex items-end justify-center min-h-screen pt-4 px-4 pb-20 text-center sm:block sm:p-0">
            <div className="fixed inset-0 bg-slate-500 bg-opacity-75 transition-opacity" onClick={() => setIsConsumeModalOpen(false)}></div>
            <div className="inline-block align-bottom bg-white rounded-lg text-left overflow-hidden shadow-xl transform transition-all sm:my-8 sm:align-middle sm:max-w-lg sm:w-full">
              <div className="bg-white px-4 pt-5 pb-4 sm:p-6 sm:pb-4">
                <div className="flex justify-between items-center mb-4">
                  <h3 className="text-lg leading-6 font-medium text-slate-900">Consume Inventory</h3>
                  <button onClick={() => setIsConsumeModalOpen(false)} className="text-slate-400 hover:text-slate-500">
                    <X className="h-6 w-6" />
                  </button>
                </div>
                <div className="space-y-4">
                  <div className="bg-slate-50 p-4 rounded-md">
                    <p className="text-sm font-medium text-slate-700">Item: {selectedItem.name}</p>
                    <p className="text-sm text-slate-500">Available: {selectedItem.quantity} {selectedItem.unit}</p>
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-slate-700">Quantity to Consume ({selectedItem.unit})</label>
                    <input
                      type="number"
                      className="mt-1 block w-full border border-slate-300 rounded-md shadow-sm py-2 px-3 focus:ring-primary-500 focus:border-primary-500 sm:text-sm"
                      value={quantityInput}
                      onChange={(e) => setQuantityInput(e.target.value)}
                      max={selectedItem.quantity}
                      min="1"
                    />
                  </div>
                </div>
              </div>
              <div className="bg-slate-50 px-4 py-3 sm:px-6 sm:flex sm:flex-row-reverse">
                <button
                  type="button"
                  className="w-full inline-flex justify-center rounded-md border border-transparent shadow-sm px-4 py-2 bg-rose-600 text-base font-medium text-white hover:bg-rose-700 sm:ml-3 sm:w-auto sm:text-sm"
                  onClick={handleConsumeSave}
                >
                  Consume
                </button>
                <button
                  type="button"
                  className="mt-3 w-full inline-flex justify-center rounded-md border border-slate-300 shadow-sm px-4 py-2 bg-white text-base font-medium text-slate-700 hover:bg-slate-50 sm:mt-0 sm:ml-3 sm:w-auto sm:text-sm"
                  onClick={() => setIsConsumeModalOpen(false)}
                >
                  Cancel
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Restock Modal */}
      {isRestockModalOpen && selectedItem && (
        <div className="fixed inset-0 z-50 overflow-y-auto" aria-labelledby="modal-title" role="dialog" aria-modal="true">
          <div className="flex items-end justify-center min-h-screen pt-4 px-4 pb-20 text-center sm:block sm:p-0">
            <div className="fixed inset-0 bg-slate-500 bg-opacity-75 transition-opacity" onClick={() => setIsRestockModalOpen(false)}></div>
            <div className="inline-block align-bottom bg-white rounded-lg text-left overflow-hidden shadow-xl transform transition-all sm:my-8 sm:align-middle sm:max-w-lg sm:w-full">
              <div className="bg-white px-4 pt-5 pb-4 sm:p-6 sm:pb-4">
                <div className="flex justify-between items-center mb-4">
                  <h3 className="text-lg leading-6 font-medium text-slate-900">Restock Inventory</h3>
                  <button onClick={() => setIsRestockModalOpen(false)} className="text-slate-400 hover:text-slate-500">
                    <X className="h-6 w-6" />
                  </button>
                </div>
                <div className="space-y-4">
                  <div className="bg-primary-50 p-4 rounded-md">
                    <p className="text-sm font-medium text-slate-700">Item: {selectedItem.name}</p>
                    <p className="text-sm text-slate-500">Current Stock: {selectedItem.quantity} {selectedItem.unit}</p>
                    <p className="text-sm text-slate-500">Min Level: {selectedItem.minStockLevel} {selectedItem.unit}</p>
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-slate-700">Quantity to Add ({selectedItem.unit})</label>
                    <input
                      type="number"
                      className="mt-1 block w-full border border-slate-300 rounded-md shadow-sm py-2 px-3 focus:ring-primary-500 focus:border-primary-500 sm:text-sm"
                      value={quantityInput}
                      onChange={(e) => setQuantityInput(e.target.value)}
                      min="1"
                    />
                  </div>
                </div>
              </div>
              <div className="bg-slate-50 px-4 py-3 sm:px-6 sm:flex sm:flex-row-reverse">
                <button
                  type="button"
                  className="w-full inline-flex justify-center rounded-md border border-transparent shadow-sm px-4 py-2 bg-primary-600 text-base font-medium text-white hover:bg-primary-700 sm:ml-3 sm:w-auto sm:text-sm"
                  onClick={handleRestockSave}
                >
                  Restock
                </button>
                <button
                  type="button"
                  className="mt-3 w-full inline-flex justify-center rounded-md border border-slate-300 shadow-sm px-4 py-2 bg-white text-base font-medium text-slate-700 hover:bg-slate-50 sm:mt-0 sm:ml-3 sm:w-auto sm:text-sm"
                  onClick={() => setIsRestockModalOpen(false)}
                >
                  Cancel
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
      <ConfirmDialog
  isOpen={deleteConfirm.isOpen}
  title="Delete Item"
  message="Are you sure you want to delete this inventory item? This action cannot be undone."
  confirmText="Delete"
  cancelText="Cancel"
  type="danger"
  onConfirm={confirmDelete}
  onCancel={() => setDeleteConfirm({ isOpen: false, itemId: null })}
/>
    </div>
  );
};

export default Inventory;