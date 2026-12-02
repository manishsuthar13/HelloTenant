import React, { useState, useEffect } from 'react';
import { BarChart3, Download, TrendingUp, TrendingDown, IndianRupee, PieChart, Calendar } from 'lucide-react';
import { formatCurrency, formatDate } from '../utils';
import { Payment, Expense } from '../types';
import { exportFinancialReport, exportExpensesReport, exportPaymentsReport } from '../pdfUtils';
import { api } from '../utils/api';

const Reports: React.FC = () => {
  const [payments, setPayments] = useState<Payment[]>([]);
  const [expenses, setExpenses] = useState<Expense[]>([]);
  const [dateFilter, setDateFilter] = useState<'all' | 'month' | 'year' | 'custom'>('all');
  const [customStartDate, setCustomStartDate] = useState('');
  const [customEndDate, setCustomEndDate] = useState('');

  useEffect(() => {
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
      };
    };

    const mapExpense = (e: any): Expense => {
      const category = e.category === 'Supply' ? 'Supplies' : e.category;
      const pm = (e.paymentMethod || '').toLowerCase();
      const paymentMethod: Expense['paymentMethod'] =
        pm === 'cash' ? 'Cash' : pm === 'cheque' ? 'Cheque' : pm === 'net banking' ? 'Account' : 'Online';

      return {
        id: e._id,
        category,
        amount: Number(e.amount || 0),
        date: (e.date || e.createdAt || new Date().toISOString()).split('T')[0],
        description: e.description || '',
        paymentMethod,
        propertyId: e.property?._id || e.property || undefined,
        receiptUrl: e.Receipt?.url || undefined,
      };
    };

    const load = async () => {
      try {
        const [pRes, eRes]: any = await Promise.all([api.get('/payments'), api.get('/expenses')]);
        setPayments((pRes?.data || []).map(mapPayment));
        setExpenses((eRes?.data || []).map(mapExpense));
      } catch {
        // keep empty
      }
    };
    load();
  }, []);

  // Date filtering
  const getFilteredPayments = () => {
    let filtered = payments.filter(p => p.status === 'Paid');
    
    if (dateFilter === 'month') {
      const now = new Date();
      const firstDay = new Date(now.getFullYear(), now.getMonth(), 1).toISOString().split('T')[0];
      filtered = filtered.filter(p => p.paymentDate && p.paymentDate >= firstDay);
    } else if (dateFilter === 'year') {
      const now = new Date();
      const firstDay = new Date(now.getFullYear(), 0, 1).toISOString().split('T')[0];
      filtered = filtered.filter(p => p.paymentDate && p.paymentDate >= firstDay);
    } else if (dateFilter === 'custom' && customStartDate && customEndDate) {
      filtered = filtered.filter(p => p.paymentDate && p.paymentDate >= customStartDate && p.paymentDate <= customEndDate);
    }
    
    return filtered;
  };

  const getFilteredExpenses = () => {
    let filtered = expenses;
    
    if (dateFilter === 'month') {
      const now = new Date();
      const firstDay = new Date(now.getFullYear(), now.getMonth(), 1).toISOString().split('T')[0];
      filtered = filtered.filter(e => e.date >= firstDay);
    } else if (dateFilter === 'year') {
      const now = new Date();
      const firstDay = new Date(now.getFullYear(), 0, 1).toISOString().split('T')[0];
      filtered = filtered.filter(e => e.date >= firstDay);
    } else if (dateFilter === 'custom' && customStartDate && customEndDate) {
      filtered = filtered.filter(e => e.date >= customStartDate && e.date <= customEndDate);
    }
    
    return filtered;
  };

  const filteredPayments = getFilteredPayments();
  const filteredExpenses = getFilteredExpenses();

  // Financial Calculations
  const totalIncome = filteredPayments.reduce((acc, curr) => acc + curr.totalAmount, 0);
  const totalExpenses = filteredExpenses.reduce((acc, curr) => acc + curr.amount, 0);
  const netProfit = totalIncome - totalExpenses;
  const profitMargin = totalIncome > 0 ? Math.round((netProfit / totalIncome) * 100) : 0;

  // Category Analysis
  const expenseByCategory: Record<string, number> = {};
  filteredExpenses.forEach(exp => {
    expenseByCategory[exp.category] = (expenseByCategory[exp.category] || 0) + exp.amount;
  });

  // Payment type analysis
  const incomeByType: Record<string, { count: number; amount: number }> = {};
  filteredPayments.forEach(p => {
    if (!incomeByType[p.type]) {
      incomeByType[p.type] = { count: 0, amount: 0 };
    }
    incomeByType[p.type].count++;
    incomeByType[p.type].amount += p.totalAmount;
  });

  const handleExportFinancial = () => {
    exportFinancialReport(totalIncome, totalExpenses, netProfit, filteredPayments, filteredExpenses);
  };

  const handleExportExpenses = () => {
    exportExpensesReport(filteredExpenses);
  };

  const handleExportPayments = () => {
    exportPaymentsReport(filteredPayments);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Reports & Analytics</h1>
          <p className="text-sm text-slate-500">Financial health and performance metrics</p>
        </div>
        <div className="flex gap-2 print:hidden">
          <button 
            onClick={handleExportFinancial}
            className="inline-flex items-center px-4 py-2 border border-slate-300 rounded-md shadow-sm text-sm font-medium text-slate-700 bg-white hover:bg-slate-50"
          >
            <Download className="-ml-1 mr-2 h-5 w-5 text-slate-500" />
            Financial Report
          </button>
        </div>
      </div>

      {/* Date Filter */}
      <div className="bg-white shadow rounded-lg p-4 print:hidden">
        <div className="flex flex-col sm:flex-row items-start sm:items-center gap-4">
          <div className="flex items-center gap-2">
            <Calendar className="h-5 w-5 text-slate-400" />
            <span className="text-sm font-medium text-slate-700">Filter by:</span>
          </div>
          <div className="flex flex-wrap gap-2">
            {['all', 'month', 'year'].map((filter) => (
              <button
                key={filter}
                onClick={() => {
                  setDateFilter(filter as any);
                  setCustomStartDate('');
                  setCustomEndDate('');
                }}
                className={`px-3 py-1 rounded-full text-sm font-medium ${
                  dateFilter === filter
                    ? 'bg-primary-100 text-primary-800'
                    : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                }`}
              >
                {filter === 'all' ? 'All Time' : filter === 'month' ? 'This Month' : 'This Year'}
              </button>
            ))}
            <button
              onClick={() => {
                setDateFilter('custom');
                if (!customStartDate || !customEndDate) {
                  const now = new Date();
                  const firstDay = new Date(now.getFullYear(), now.getMonth(), 1).toISOString().split('T')[0];
                  setCustomStartDate(firstDay);
                  setCustomEndDate(now.toISOString().split('T')[0]);
                }
              }}
              className={`px-3 py-1 rounded-full text-sm font-medium ${
                dateFilter === 'custom'
                  ? 'bg-primary-100 text-primary-800'
                  : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
              }`}
            >
              Custom Range
            </button>
          </div>
          {dateFilter === 'custom' && (
            <div className="flex gap-2 items-center">
              <input
                type="date"
                value={customStartDate}
                onChange={(e) => setCustomStartDate(e.target.value)}
                className="border border-slate-300 rounded-md px-3 py-1 text-sm"
                placeholder="Start Date"
              />
              <span className="text-slate-500">to</span>
              <input
                type="date"
                value={customEndDate}
                onChange={(e) => setCustomEndDate(e.target.value)}
                className="border border-slate-300 rounded-md px-3 py-1 text-sm"
                placeholder="End Date"
              />
            </div>
          )}
        </div>
      </div>

      {/* Financial Summary Cards */}
      <div className="grid grid-cols-1 gap-5 sm:grid-cols-3">
        <div className="bg-white overflow-hidden shadow rounded-lg border-t-4 border-emerald-500">
          <div className="p-5">
            <div className="flex items-center">
              <div className="flex-shrink-0">
                <TrendingUp className="h-6 w-6 text-emerald-600" />
              </div>
              <div className="ml-5 w-0 flex-1">
                <dl>
                  <dt className="text-sm font-medium text-slate-500 truncate">Total Income Collected</dt>
                  <dd>
                    <div className="text-lg font-bold text-slate-900">{formatCurrency(totalIncome)}</div>
                  </dd>
                </dl>
              </div>
            </div>
          </div>
        </div>

        <div className="bg-white overflow-hidden shadow rounded-lg border-t-4 border-rose-500">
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

        <div className="bg-white overflow-hidden shadow rounded-lg border-t-4 border-indigo-500">
          <div className="p-5">
            <div className="flex items-center">
              <div className="flex-shrink-0">
                <IndianRupee className="h-6 w-6 text-indigo-600" />
              </div>
              <div className="ml-5 w-0 flex-1">
                <dl>
                  <dt className="text-sm font-medium text-slate-500 truncate">Net Profit</dt>
                  <dd>
                    <div className="text-lg font-bold text-slate-900">{formatCurrency(netProfit)}</div>
                    <div className={`text-xs font-medium ${profitMargin >= 0 ? 'text-green-600' : 'text-red-600'}`}>
                        {profitMargin >= 0 ? '+' : ''}{profitMargin}% Margin
                    </div>
                  </dd>
                </dl>
              </div>
            </div>
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Expense Breakdown */}
        <div className="bg-white shadow rounded-lg p-6">
          <div className="flex items-center justify-between mb-4">
            <h3 className="text-lg font-medium text-slate-900">Expense Breakdown</h3>
            <div className="flex items-center gap-2">
              <PieChart className="h-5 w-5 text-slate-400" />
              <button
                onClick={handleExportExpenses}
                className="text-xs text-primary-600 hover:text-primary-700"
              >
                Export
              </button>
            </div>
          </div>
          <div className="space-y-4">
            {Object.entries(expenseByCategory).length > 0 ? (
              Object.entries(expenseByCategory).map(([category, amount]) => {
                const percentage = totalExpenses > 0 ? Math.round((amount / totalExpenses) * 100) : 0;
                return (
                  <div key={category}>
                    <div className="flex justify-between text-sm font-medium text-slate-600 mb-1">
                      <span>{category}</span>
                      <span>{formatCurrency(amount)} ({percentage}%)</span>
                    </div>
                    <div className="w-full bg-slate-200 rounded-full h-2">
                      <div 
                          className="bg-rose-500 h-2 rounded-full" 
                          style={{ width: `${percentage}%` }}
                      ></div>
                    </div>
                  </div>
                );
              })
            ) : (
              <p className="text-sm text-slate-500 text-center py-4">No expenses recorded yet.</p>
            )}
          </div>
        </div>

        {/* Income by Type */}
        <div className="bg-white shadow rounded-lg p-6">
          <div className="flex items-center justify-between mb-4">
            <h3 className="text-lg font-medium text-slate-900">Income by Type</h3>
            <div className="flex items-center gap-2">
              <BarChart3 className="h-5 w-5 text-slate-400" />
              <button
                onClick={handleExportPayments}
                className="text-xs text-primary-600 hover:text-primary-700"
              >
                Export
              </button>
            </div>
          </div>
          <div className="space-y-4">
            {Object.entries(incomeByType).length > 0 ? (
              Object.entries(incomeByType).map(([type, data]) => {
                const percentage = totalIncome > 0 ? Math.round((data.amount / totalIncome) * 100) : 0;
                return (
                  <div key={type}>
                    <div className="flex justify-between text-sm font-medium text-slate-600 mb-1">
                      <span>{type}</span>
                      <span>{formatCurrency(data.amount)} ({data.count} payments, {percentage}%)</span>
                    </div>
                    <div className="w-full bg-slate-200 rounded-full h-2">
                      <div 
                          className="bg-emerald-500 h-2 rounded-full" 
                          style={{ width: `${percentage}%` }}
                      ></div>
                    </div>
                  </div>
                );
              })
            ) : (
              <p className="text-sm text-slate-500 text-center py-4">No income recorded yet.</p>
            )}
          </div>
        </div>
      </div>

      {/* Quick Export Section */}
      <div className="bg-white shadow rounded-lg p-6">
        <h3 className="text-lg font-medium text-slate-900 mb-4">Quick Export</h3>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <button
            onClick={handleExportFinancial}
            className="flex flex-col items-center p-4 border-2 border-slate-200 rounded-lg hover:border-primary-500 hover:bg-primary-50 transition-colors"
          >
            <Download className="h-8 w-8 text-primary-600 mb-2" />
            <span className="text-sm font-medium text-slate-700">Financial Report</span>
            <span className="text-xs text-slate-500 mt-1">Complete overview</span>
          </button>
          <button
            onClick={handleExportPayments}
            className="flex flex-col items-center p-4 border-2 border-slate-200 rounded-lg hover:border-emerald-500 hover:bg-emerald-50 transition-colors"
          >
            <Download className="h-8 w-8 text-emerald-600 mb-2" />
            <span className="text-sm font-medium text-slate-700">Payments Report</span>
            <span className="text-xs text-slate-500 mt-1">All payments</span>
          </button>
          <button
            onClick={handleExportExpenses}
            className="flex flex-col items-center p-4 border-2 border-slate-200 rounded-lg hover:border-rose-500 hover:bg-rose-50 transition-colors"
          >
            <Download className="h-8 w-8 text-rose-600 mb-2" />
            <span className="text-sm font-medium text-slate-700">Expenses Report</span>
            <span className="text-xs text-slate-500 mt-1">All expenses</span>
          </button>
        </div>
      </div>
    </div>
  );
};

export default Reports;
