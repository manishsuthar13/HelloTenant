export interface User {
  id: string;
  name: string;
  email: string;
  phone?: string;
  role: 'owner' | 'admin';
  createdAt?: string;
  isActive?: boolean;
}

export interface Property {
  id: string;
  name: string;
  address: string;
  type: 'Apartment' | 'PG';
  units: number;
  vacancy: number;
  /** Mirrors API `status`: active = listed ops, inactive = no new tenants / rent gen */
  listingStatus?: 'Active' | 'Inactive';
  description?: string;
  hasSubMeters?: boolean;
  createdAt?: string;
}

export interface Tenant {
  id: string;
  name: string;
  mobile: string;
  email?: string;
  address?: string;
  propertyId: string;
  roomNumber: string;
  rentAmount: number;
  deposit: number;
  depositStatus?: 'Held' | 'Refunded' | 'Partially Refunded';
  leaseStart: string;
  leaseEnd?: string;
  moveInDate?: string;
  status: 'Active' | 'Inactive';
  aadharNumber?: string;
  aadharCard?: string; // File path/URL
  emergencyContactName?: string;
  emergencyContactPhone?: string;
  subMeterId?: string;
  notes?: string;
  photoUrl?: string;
  createdAt?: string;
}

export interface Payment {
  id: string;
  tenantId: string;
  tenantName: string;
  type: 'Rent' | 'Deposit' | 'Joining Fee' | 'Aana Jaana Fee' | 'Electricity' | 'Maintenance' | 'Other Fee';
  originalAmount: number;
  penaltyAmount: number;
  totalAmount: number;
  dueDate: string;
  paymentDate?: string;
  status: 'Paid' | 'Pending' | 'Overdue';
  method?: 'Cash' | 'Account' | 'Online' | 'Cheque';
  isOverdue?: boolean;
  overdueDays?: number;
  penaltyRate?: number;
  penaltyCalculationDate?: string;
  overdueDocuments?: string[];
  notes?: string;
  createdAt?: string;
}

export interface Fee {
  id: string;
  tenantId: string;
  tenantName: string;
  feeType: 'Joining Fee' | 'Aana Jaana Entry' | 'Aana Jaana Exit' | 'Late Payment Fee' | 'Maintenance Fee' | 'Utility Charge' | 'Custom';
  amount: number;
  dueDate: string;
  paymentDate?: string;
  paymentMethod?: 'Cash' | 'Account' | 'Online' | 'Cheque';
  status: 'Paid' | 'Pending' | 'Overdue';
  description?: string;
  createdAt?: string;
}

export interface Expense {
  id: string;
  category: 'Maintenance' | 'Utilities' | 'Taxes' | 'Insurance' | 'Repairs' | 'Supplies' | 'Electricity' | 'Other';
  amount: number;
  date: string;
  description: string;
  paymentMethod: 'Cash' | 'Account' | 'Online' | 'Cheque';
  propertyId?: string;
  receiptUrl?: string;
}

export interface SubMeterReading {
  id: string;
  tenantId: string;
  tenantName: string;
  roomNumber: string;
  previousReading: number;
  currentReading: number;
  unitsConsumed: number;
  ratePerUnit: number;
  totalAmount: number;
  readingDate: string;
  status: 'Pending' | 'Billed' | 'Paid';
}

export interface InventoryItem {
  id: string;
  name: string;
  category: 'Groceries' | 'Cleaning' | 'Maintenance' | 'Other';
  quantity: number;
  unit: 'kg' | 'ltr' | 'pcs' | 'pkt';
  minStockLevel: number;
  lastPurchased: string;
  status: 'In Stock' | 'Low Stock' | 'Out of Stock';
}

export interface DashboardStats {
  totalProperties: number;
  activeTenants: number;
  monthlyRevenue: number;
  pendingDues: number;
  overdueAmount: number;
  overdueCount: number;
  totalExpenses: number;
  netProfit: number;
}

export interface Settings {
  latePaymentPenalty: {
    enabled: boolean;
    calculationMethod: 'Fixed Amount' | 'Percentage';
    penaltyRate: number;
    gracePeriod: number;
    penaltyCap?: number;
  };
  reminderSettings: {
    daysBeforeDue: number;
    overdueReminderFrequency: 'Daily' | 'Weekly';
    enableEmailNotifications: boolean;
    enableSMSNotifications: boolean;
  };
  subMeterSettings: {
    defaultPerUnitRate: number;
  };
}