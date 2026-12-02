import jsPDF from 'jspdf';
import { Payment, Tenant, Expense } from './types';
import { formatCurrency, formatDate, formatDateDDMMYYYY } from './utils';

export const exportPaymentReceipt = (payment: Payment, tenant: Tenant) => {
  const doc = new jsPDF();
  
  // Header
  doc.setFontSize(20);
  doc.text('PAYMENT RECEIPT', 105, 20, { align: 'center' });
  
  // Company/Property Info
  doc.setFontSize(12);
  doc.text('HelloTenant', 20, 35);
  doc.setFontSize(10);
  doc.text(`Receipt No: ${payment.id}`, 20, 42);
  doc.text(`Date: ${formatDateDDMMYYYY(payment.paymentDate || payment.dueDate)}`, 20, 48);
  
  // Tenant Info
  doc.setFontSize(12);
  doc.text('Tenant Details:', 20, 60);
  doc.setFontSize(10);
  doc.text(`Name: ${tenant.name}`, 20, 68);
  doc.text(`Mobile: ${tenant.mobile}`, 20, 74);
  doc.text(`Room: ${tenant.roomNumber}`, 20, 80);
  
  // Payment Details
  doc.setFontSize(12);
  doc.text('Payment Details:', 20, 95);
  doc.setFontSize(10);
  doc.text(`Type: ${payment.type}`, 20, 103);
  doc.text(`Original Amount: ${formatCurrency(payment.originalAmount)}`, 20, 109);
  
  if (payment.penaltyAmount > 0) {
    doc.text(`Penalty (${payment.overdueDays} days): ${formatCurrency(payment.penaltyAmount)}`, 20, 115);
  }
  
  doc.setFontSize(12);
  doc.setFont(undefined, 'bold');
  doc.text(`Total Amount: ${formatCurrency(payment.totalAmount)}`, 20, 125);
  doc.setFont(undefined, 'normal');
  
  doc.text(`Payment Method: ${payment.method || 'N/A'}`, 20, 135);
  doc.text(`Status: ${payment.status}`, 20, 141);
  
  // Footer
  doc.setFontSize(8);
  doc.text('This is a computer-generated receipt.', 105, 280, { align: 'center' });
  
  doc.save(`receipt-${payment.id}.pdf`);
};

export const exportPaymentsReport = (payments: Payment[]) => {
  const doc = new jsPDF();
  
  // Header
  doc.setFontSize(18);
  doc.text('PAYMENTS REPORT', 105, 20, { align: 'center' });
  doc.setFontSize(10);
  doc.text(`Generated on: ${formatDateDDMMYYYY(new Date().toISOString())}`, 105, 28, { align: 'center' });
  
  let yPos = 40;
  const pageHeight = doc.internal.pageSize.height;
  const lineHeight = 8;
  
  // Table Header
  doc.setFont(undefined, 'bold');
  doc.setFontSize(9);
  doc.text('Tenant', 20, yPos);
  doc.text('Type', 60, yPos);
  doc.text('Amount', 90, yPos);
  doc.text('Penalty', 120, yPos);
  doc.text('Total', 150, yPos);
  doc.text('Status', 180, yPos);
  
  yPos += 5;
  doc.line(20, yPos, 190, yPos);
  yPos += 5;
  
  // Table Rows
  doc.setFont(undefined, 'normal');
  doc.setFontSize(8);
  
  payments.forEach((payment) => {
    if (yPos > pageHeight - 20) {
      doc.addPage();
      yPos = 20;
    }
    
    doc.text(payment.tenantName.substring(0, 20), 20, yPos);
    doc.text(payment.type.substring(0, 15), 60, yPos);
    doc.text(formatCurrency(payment.originalAmount), 90, yPos);
    doc.text(payment.penaltyAmount > 0 ? formatCurrency(payment.penaltyAmount) : '-', 120, yPos);
    doc.text(formatCurrency(payment.totalAmount), 150, yPos);
    doc.text(payment.status, 180, yPos);
    
    yPos += lineHeight;
  });
  
  // Summary
  yPos += 5;
  doc.line(20, yPos, 190, yPos);
  yPos += 8;
  
  const totalAmount = payments.reduce((sum, p) => sum + p.originalAmount, 0);
  const totalPenalty = payments.reduce((sum, p) => sum + p.penaltyAmount, 0);
  const grandTotal = payments.reduce((sum, p) => sum + p.totalAmount, 0);
  
  doc.setFont(undefined, 'bold');
  doc.text('Total Amount:', 90, yPos);
  doc.text(formatCurrency(totalAmount), 150, yPos);
  yPos += 6;
  doc.text('Total Penalty:', 90, yPos);
  doc.text(formatCurrency(totalPenalty), 150, yPos);
  yPos += 6;
  doc.text('Grand Total:', 90, yPos);
  doc.text(formatCurrency(grandTotal), 150, yPos);
  
  doc.save(`payments-report-${new Date().toISOString().split('T')[0]}.pdf`);
};

export const exportExpensesReport = (expenses: Expense[]) => {
  const doc = new jsPDF();
  
  // Header
  doc.setFontSize(18);
  doc.text('EXPENSES REPORT', 105, 20, { align: 'center' });
  doc.setFontSize(10);
  doc.text(`Generated on: ${formatDateDDMMYYYY(new Date().toISOString())}`, 105, 28, { align: 'center' });
  
  let yPos = 40;
  const pageHeight = doc.internal.pageSize.height;
  const lineHeight = 8;
  
  // Table Header
  doc.setFont(undefined, 'bold');
  doc.setFontSize(9);
  doc.text('Date', 20, yPos);
  doc.text('Description', 50, yPos);
  doc.text('Category', 110, yPos);
  doc.text('Amount', 150, yPos);
  doc.text('Method', 180, yPos);
  
  yPos += 5;
  doc.line(20, yPos, 190, yPos);
  yPos += 5;
  
  // Table Rows
  doc.setFont(undefined, 'normal');
  doc.setFontSize(8);
  
  expenses.forEach((expense) => {
    if (yPos > pageHeight - 20) {
      doc.addPage();
      yPos = 20;
    }
    
    doc.text(formatDateDDMMYYYY(expense.date), 20, yPos);
    doc.text(expense.description.substring(0, 25), 50, yPos);
    doc.text(expense.category.substring(0, 15), 110, yPos);
    doc.text(formatCurrency(expense.amount), 150, yPos);
    doc.text(expense.paymentMethod, 180, yPos);
    
    yPos += lineHeight;
  });
  
  // Summary
  yPos += 5;
  doc.line(20, yPos, 190, yPos);
  yPos += 8;
  
  const totalExpenses = expenses.reduce((sum, e) => sum + e.amount, 0);
  
  doc.setFont(undefined, 'bold');
  doc.text('Total Expenses:', 150, yPos);
  doc.text(formatCurrency(totalExpenses), 180, yPos);
  
  doc.save(`expenses-report-${new Date().toISOString().split('T')[0]}.pdf`);
};

export const exportFinancialReport = (
  totalIncome: number,
  totalExpenses: number,
  netProfit: number,
  payments: Payment[],
  expenses: Expense[]
) => {
  const doc = new jsPDF();
  
  // Header
  doc.setFontSize(20);
  doc.text('FINANCIAL REPORT', 105, 20, { align: 'center' });
  doc.setFontSize(10);
  doc.text(`Generated on: ${formatDateDDMMYYYY(new Date().toISOString())}`, 105, 28, { align: 'center' });
  
  let yPos = 45;
  
  // Summary
  doc.setFontSize(14);
  doc.text('Financial Summary', 20, yPos);
  yPos += 10;
  
  doc.setFontSize(11);
  doc.setFont(undefined, 'bold');
  doc.text('Total Income:', 20, yPos);
  doc.text(formatCurrency(totalIncome), 150, yPos);
  yPos += 8;
  
  doc.text('Total Expenses:', 20, yPos);
  doc.text(formatCurrency(totalExpenses), 150, yPos);
  yPos += 8;
  
  doc.setFontSize(12);
  doc.text('Net Profit/Loss:', 20, yPos);
  doc.setFont(undefined, netProfit >= 0 ? 'bold' : 'bold');
  doc.setTextColor(netProfit >= 0 ? 0 : 255, 0, 0);
  doc.text(formatCurrency(netProfit), 150, yPos);
  doc.setTextColor(0, 0, 0);
  yPos += 15;
  
  // Income Breakdown
  doc.setFontSize(14);
  doc.setFont(undefined, 'normal');
  doc.text('Income Breakdown', 20, yPos);
  yPos += 8;
  
  doc.setFontSize(9);
  doc.setFont(undefined, 'bold');
  doc.text('Payment Type', 20, yPos);
  doc.text('Count', 100, yPos);
  doc.text('Amount', 150, yPos);
  yPos += 5;
  doc.line(20, yPos, 190, yPos);
  yPos += 5;
  
  doc.setFont(undefined, 'normal');
  const incomeByType: Record<string, { count: number; amount: number }> = {};
  payments.filter(p => p.status === 'Paid').forEach(p => {
    if (!incomeByType[p.type]) {
      incomeByType[p.type] = { count: 0, amount: 0 };
    }
    incomeByType[p.type].count++;
    incomeByType[p.type].amount += p.totalAmount;
  });
  
  Object.entries(incomeByType).forEach(([type, data]) => {
    if (yPos > 250) {
      doc.addPage();
      yPos = 20;
    }
    doc.text(type, 20, yPos);
    doc.text(data.count.toString(), 100, yPos);
    doc.text(formatCurrency(data.amount), 150, yPos);
    yPos += 6;
  });
  
  yPos += 5;
  
  // Expense Breakdown
  if (yPos > 200) {
    doc.addPage();
    yPos = 20;
  }
  
  doc.setFontSize(14);
  doc.text('Expense Breakdown', 20, yPos);
  yPos += 8;
  
  doc.setFontSize(9);
  doc.setFont(undefined, 'bold');
  doc.text('Category', 20, yPos);
  doc.text('Amount', 150, yPos);
  yPos += 5;
  doc.line(20, yPos, 190, yPos);
  yPos += 5;
  
  doc.setFont(undefined, 'normal');
  const expenseByCategory: Record<string, number> = {};
  expenses.forEach(e => {
    expenseByCategory[e.category] = (expenseByCategory[e.category] || 0) + e.amount;
  });
  
  Object.entries(expenseByCategory).forEach(([category, amount]) => {
    if (yPos > 250) {
      doc.addPage();
      yPos = 20;
    }
    doc.text(category, 20, yPos);
    doc.text(formatCurrency(amount), 150, yPos);
    yPos += 6;
  });
  
  doc.save(`financial-report-${new Date().toISOString().split('T')[0]}.pdf`);
};

export const exportTenantDetails = (tenant: any, payments: any[], property: any) => {
  const doc = new jsPDF();
  
  // Header
  doc.setFontSize(20);
  doc.text('TENANT DETAILS REPORT', 105, 20, { align: 'center' });
  doc.setFontSize(10);
  doc.text(`Generated on: ${formatDateDDMMYYYY(new Date().toISOString())}`, 105, 28, { align: 'center' });
  
  let yPos = 40;
  
  // Tenant Information
  doc.setFontSize(14);
  doc.setFont(undefined, 'bold');
  doc.text('Tenant Information', 20, yPos);
  yPos += 10;
  
  doc.setFontSize(10);
  doc.setFont(undefined, 'normal');
  doc.text(`Name: ${tenant.name}`, 20, yPos);
  yPos += 6;
  doc.text(`Mobile: ${tenant.mobile}`, 20, yPos);
  yPos += 6;
  if (tenant.email) {
    doc.text(`Email: ${tenant.email}`, 20, yPos);
    yPos += 6;
  }
  if (tenant.address) {
    doc.text(`Address: ${tenant.address.substring(0, 60)}`, 20, yPos);
    yPos += 6;
  }
  doc.text(`Room Number: ${tenant.roomNumber}`, 20, yPos);
  yPos += 6;
  if (property) {
    doc.text(`Property: ${property.name}`, 20, yPos);
    yPos += 6;
  }
  doc.text(`Status: ${tenant.status}`, 20, yPos);
  yPos += 6;
  if (tenant.aadharNumber) {
    doc.text(`Aadhar: ${tenant.aadharNumber}`, 20, yPos);
    yPos += 6;
  }
  
  yPos += 5;
  
  // Financial Information
  doc.setFontSize(14);
  doc.setFont(undefined, 'bold');
  doc.text('Financial Information', 20, yPos);
  yPos += 10;
  
  doc.setFontSize(10);
  doc.setFont(undefined, 'normal');
  doc.text(`Monthly Rent: ${formatCurrency(tenant.rentAmount)}`, 20, yPos);
  yPos += 6;
  doc.text(`Security Deposit: ${formatCurrency(tenant.deposit)}`, 20, yPos);
  yPos += 6;
  doc.text(`Deposit Status: ${tenant.depositStatus || 'Held'}`, 20, yPos);
  yPos += 6;
  doc.text(`Lease Start: ${formatDateDDMMYYYY(tenant.leaseStart)}`, 20, yPos);
  yPos += 6;
  if (tenant.leaseEnd) {
    doc.text(`Lease End: ${formatDateDDMMYYYY(tenant.leaseEnd)}`, 20, yPos);
    yPos += 6;
  }
  
  yPos += 5;
  
  // Payment History
  if (payments.length > 0) {
    if (yPos > 200) {
      doc.addPage();
      yPos = 20;
    }
    
    doc.setFontSize(14);
    doc.setFont(undefined, 'bold');
    doc.text('Payment History', 20, yPos);
    yPos += 10;
    
    doc.setFontSize(9);
    doc.setFont(undefined, 'bold');
    doc.text('Date', 20, yPos);
    doc.text('Type', 60, yPos);
    doc.text('Amount', 100, yPos);
    doc.text('Penalty', 130, yPos);
    doc.text('Total', 160, yPos);
    doc.text('Status', 180, yPos);
    yPos += 5;
    doc.line(20, yPos, 190, yPos);
    yPos += 5;
    
    doc.setFont(undefined, 'normal');
    doc.setFontSize(8);
    
    payments.forEach((payment) => {
      if (yPos > 250) {
        doc.addPage();
        yPos = 20;
      }
      
      doc.text(formatDateDDMMYYYY(payment.paymentDate || payment.dueDate), 20, yPos);
      doc.text(payment.type.substring(0, 15), 60, yPos);
      doc.text(formatCurrency(payment.originalAmount), 100, yPos);
      doc.text(payment.penaltyAmount > 0 ? formatCurrency(payment.penaltyAmount) : '-', 130, yPos);
      doc.text(formatCurrency(payment.totalAmount), 160, yPos);
      doc.text(payment.status, 180, yPos);
      yPos += 6;
    });
    
    // Summary
    yPos += 3;
    doc.line(20, yPos, 190, yPos);
    yPos += 5;
    
    const totalPaid = payments.filter(p => p.status === 'Paid').reduce((sum, p) => sum + p.totalAmount, 0);
    const totalPending = payments.filter(p => p.status !== 'Paid').reduce((sum, p) => sum + p.totalAmount, 0);
    
    doc.setFont(undefined, 'bold');
    doc.text('Total Paid:', 100, yPos);
    doc.text(formatCurrency(totalPaid), 160, yPos);
    yPos += 6;
    doc.text('Total Pending:', 100, yPos);
    doc.text(formatCurrency(totalPending), 160, yPos);
  }
  
  doc.save(`tenant-${tenant.name}-${new Date().toISOString().split('T')[0]}.pdf`);
};

export const exportInventoryReport = (items: any[]) => {
  const doc = new jsPDF();
  
  // Header
  doc.setFontSize(18);
  doc.text('INVENTORY REPORT', 105, 20, { align: 'center' });
  doc.setFontSize(10);
  doc.text(`Generated on: ${formatDateDDMMYYYY(new Date().toISOString())}`, 105, 28, { align: 'center' });
  
  let yPos = 40;
  const pageHeight = doc.internal.pageSize.height;
  const lineHeight = 8;
  
  // Table Header
  doc.setFont(undefined, 'bold');
  doc.setFontSize(9);
  doc.text('Item Name', 20, yPos);
  doc.text('Category', 70, yPos);
  doc.text('Quantity', 120, yPos);
  doc.text('Unit', 150, yPos);
  doc.text('Status', 170, yPos);
  
  yPos += 5;
  doc.line(20, yPos, 190, yPos);
  yPos += 5;
  
  // Table Rows
  doc.setFont(undefined, 'normal');
  doc.setFontSize(8);
  
  items.forEach((item) => {
    if (yPos > pageHeight - 20) {
      doc.addPage();
      yPos = 20;
    }
    
    doc.text(item.name.substring(0, 25), 20, yPos);
    doc.text(item.category, 70, yPos);
    doc.text(item.quantity.toString(), 120, yPos);
    doc.text(item.unit, 150, yPos);
    doc.text(item.status, 170, yPos);
    
    yPos += lineHeight;
  });
  
  // Summary
  yPos += 5;
  doc.line(20, yPos, 190, yPos);
  yPos += 8;
  
  const lowStockCount = items.filter(i => i.status === 'Low Stock' || i.status === 'Out of Stock').length;
  const totalItems = items.length;
  
  doc.setFont(undefined, 'bold');
  doc.text('Total Items:', 120, yPos);
  doc.text(totalItems.toString(), 150, yPos);
  yPos += 6;
  doc.text('Low Stock Items:', 120, yPos);
  doc.text(lowStockCount.toString(), 150, yPos);
  
  doc.save(`inventory-report-${new Date().toISOString().split('T')[0]}.pdf`);
};

export const exportElectricityReport = (readings: any[]) => {
  const doc = new jsPDF();
  
  // Header
  doc.setFontSize(18);
  doc.text('ELECTRICITY CONSUMPTION REPORT', 105, 20, { align: 'center' });
  doc.setFontSize(10);
  doc.text(`Generated on: ${formatDateDDMMYYYY(new Date().toISOString())}`, 105, 28, { align: 'center' });
  
  let yPos = 40;
  const pageHeight = doc.internal.pageSize.height;
  const lineHeight = 8;
  
  // Table Header
  doc.setFont(undefined, 'bold');
  doc.setFontSize(9);
  doc.text('Date', 20, yPos);
  doc.text('Tenant/Room', 50, yPos);
  doc.text('Units', 100, yPos);
  doc.text('Rate', 120, yPos);
  doc.text('Amount', 150, yPos);
  doc.text('Status', 180, yPos);
  
  yPos += 5;
  doc.line(20, yPos, 190, yPos);
  yPos += 5;
  
  // Table Rows
  doc.setFont(undefined, 'normal');
  doc.setFontSize(8);
  
  readings.forEach((reading) => {
    if (yPos > pageHeight - 20) {
      doc.addPage();
      yPos = 20;
    }
    
    doc.text(formatDateDDMMYYYY(reading.readingDate), 20, yPos);
    doc.text(`${reading.tenantName.substring(0, 15)} (R${reading.roomNumber})`, 50, yPos);
    doc.text(reading.unitsConsumed.toString(), 100, yPos);
    doc.text(`₹${reading.ratePerUnit}`, 120, yPos);
    doc.text(formatCurrency(reading.totalAmount), 150, yPos);
    doc.text(reading.status, 180, yPos);
    
    yPos += lineHeight;
  });
  
  // Summary
  yPos += 5;
  doc.line(20, yPos, 190, yPos);
  yPos += 8;
  
  const totalUnits = readings.reduce((sum, r) => sum + r.unitsConsumed, 0);
  const totalAmount = readings.reduce((sum, r) => sum + r.totalAmount, 0);
  const pendingAmount = readings.filter(r => r.status === 'Billed').reduce((sum, r) => sum + r.totalAmount, 0);
  
  doc.setFont(undefined, 'bold');
  doc.text('Total Units Consumed:', 100, yPos);
  doc.text(totalUnits.toString(), 150, yPos);
  yPos += 6;
  doc.text('Total Amount:', 100, yPos);
  doc.text(formatCurrency(totalAmount), 150, yPos);
  yPos += 6;
  doc.text('Pending Amount:', 100, yPos);
  doc.text(formatCurrency(pendingAmount), 150, yPos);
  
  doc.save(`electricity-report-${new Date().toISOString().split('T')[0]}.pdf`);
};

