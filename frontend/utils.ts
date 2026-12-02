export const formatCurrency = (amount: number): string => {
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    maximumFractionDigits: 0,
  }).format(amount);
};

export const formatDate = (dateString: string): string => {
  return new Date(dateString).toLocaleDateString('en-IN', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });
};

export const formatDateDDMMYYYY = (dateString: string): string => {
  const date = new Date(dateString);
  const day = String(date.getDate()).padStart(2, '0');
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const year = date.getFullYear();
  return `${day}/${month}/${year}`;
};

export const calculateDaysOverdue = (dueDate: string): number => {
  const due = new Date(dueDate);
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  due.setHours(0, 0, 0, 0);
  const diffTime = today.getTime() - due.getTime();
  const diffDays = Math.ceil(diffTime / (1000 * 60 * 60 * 24)); 
  return diffDays > 0 ? diffDays : 0;
};

// Automatic Late Payment Penalty Calculation
export interface PenaltySettings {
  enabled: boolean;
  calculationMethod: 'Fixed Amount' | 'Percentage';
  penaltyRate: number; // Amount per day or percentage per day
  gracePeriod: number; // Days before penalty starts
  penaltyCap?: number; // Maximum penalty amount (optional)
}

export const calculatePenalty = (
  dueDate: string,
  originalAmount: number,
  settings: PenaltySettings,
  lastCalculationDate?: string
): { penaltyAmount: number; overdueDays: number } => {
  if (!settings.enabled) {
    return { penaltyAmount: 0, overdueDays: 0 };
  }

  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const due = new Date(dueDate);
  due.setHours(0, 0, 0, 0);

  let overdueDays = Math.ceil((today.getTime() - due.getTime()) / (1000 * 60 * 60 * 24));
  overdueDays = Math.max(0, overdueDays - settings.gracePeriod);

  if (overdueDays <= 0) {
    return { penaltyAmount: 0, overdueDays: 0 };
  }

  let penaltyAmount = 0;

  if (settings.calculationMethod === 'Fixed Amount') {
    penaltyAmount = overdueDays * settings.penaltyRate;
  } else {
    // Percentage method: percentage of original amount per day
    penaltyAmount = (originalAmount * settings.penaltyRate * overdueDays) / 100;
  }

  // Apply penalty cap if set
  if (settings.penaltyCap && penaltyAmount > settings.penaltyCap) {
    penaltyAmount = settings.penaltyCap;
  }

  return { penaltyAmount: Math.round(penaltyAmount), overdueDays };
};

// Get default penalty settings
export const getDefaultPenaltySettings = (): PenaltySettings => ({
  enabled: true,
  calculationMethod: 'Fixed Amount',
  penaltyRate: 50, // ₹50 per day
  gracePeriod: 3, // 3 days grace period
  penaltyCap: undefined, // No cap
});

// Data Persistence Utilities
const STORAGE_KEYS = {
  PROPERTIES: 'hellotenant_properties',
  TENANTS: 'hellotenant_tenants',
  PAYMENTS: 'hellotenant_payments',
  EXPENSES: 'hellotenant_expenses',
  FEES: 'hellotenant_fees',
  READINGS: 'hellotenant_readings',
  INVENTORY: 'hellotenant_inventory',
  SETTINGS: 'hellotenant_settings',
};

export const loadFromStorage = <T>(key: string, defaultValue: T): T => {
  try {
    const item = localStorage.getItem(key);
    return item ? JSON.parse(item) : defaultValue;
  } catch (error) {
    console.error(`Error loading ${key} from storage:`, error);
    return defaultValue;
  }
};

export const saveToStorage = <T>(key: string, data: T): void => {
  try {
    localStorage.setItem(key, JSON.stringify(data));
  } catch (error) {
    console.error(`Error saving ${key} to storage:`, error);
  }
};

export const storage = {
  properties: {
    load: () => loadFromStorage(STORAGE_KEYS.PROPERTIES, []),
    save: (data: any) => saveToStorage(STORAGE_KEYS.PROPERTIES, data),
  },
  tenants: {
    load: () => loadFromStorage(STORAGE_KEYS.TENANTS, []),
    save: (data: any) => saveToStorage(STORAGE_KEYS.TENANTS, data),
  },
  payments: {
    load: () => loadFromStorage(STORAGE_KEYS.PAYMENTS, []),
    save: (data: any) => saveToStorage(STORAGE_KEYS.PAYMENTS, data),
  },
  expenses: {
    load: () => loadFromStorage(STORAGE_KEYS.EXPENSES, []),
    save: (data: any) => saveToStorage(STORAGE_KEYS.EXPENSES, data),
  },
  fees: {
    load: () => loadFromStorage(STORAGE_KEYS.FEES, []),
    save: (data: any) => saveToStorage(STORAGE_KEYS.FEES, data),
  },
  readings: {
    load: () => loadFromStorage(STORAGE_KEYS.READINGS, []),
    save: (data: any) => saveToStorage(STORAGE_KEYS.READINGS, data),
  },
  inventory: {
    load: () => loadFromStorage(STORAGE_KEYS.INVENTORY, []),
    save: (data: any) => saveToStorage(STORAGE_KEYS.INVENTORY, data),
  },
  settings: {
    load: () => loadFromStorage(STORAGE_KEYS.SETTINGS, {
      latePaymentPenalty: getDefaultPenaltySettings(),
      reminderSettings: {
        daysBeforeDue: 3,
        overdueReminderFrequency: 'Daily',
        enableEmailNotifications: false,
        enableSMSNotifications: false,
      },
      subMeterSettings: {
        defaultPerUnitRate: 9,
      },
    }),
    save: (data: any) => saveToStorage(STORAGE_KEYS.SETTINGS, data),
  },
};

// Generate monthly rent payments for active tenants
export const generateMonthlyRentPayments = (
  tenants: any[],
  payments: any[],
  penaltySettings: PenaltySettings,
  month?: string // YYYY-MM format, defaults to current month
): any[] => {
  const activeTenants = tenants.filter(t => t.status === 'Active');
  const targetMonth = month || new Date().toISOString().slice(0, 7);
  const newPayments: any[] = [];

  activeTenants.forEach(tenant => {
    // Check if rent payment already exists for this tenant and month
    const existingPayment = payments.find(
      p => p.tenantId === tenant.id &&
      p.type === 'Rent' &&
      p.dueDate.startsWith(targetMonth)
    );

    if (!existingPayment) {
      // Calculate due date (typically 5th of the month)
      const dueDate = `${targetMonth}-05`;
      
      const { penaltyAmount, overdueDays } = calculatePenalty(
        dueDate,
        tenant.rentAmount,
        penaltySettings
      );

      const newPayment: any = {
        id: `p${Date.now()}-${tenant.id}`,
        tenantId: tenant.id,
        tenantName: tenant.name,
        type: 'Rent',
        originalAmount: tenant.rentAmount,
        penaltyAmount,
        totalAmount: tenant.rentAmount + penaltyAmount,
        dueDate,
        status: overdueDays > 0 ? 'Overdue' : 'Pending',
        isOverdue: overdueDays > 0,
        overdueDays,
        penaltyRate: penaltySettings.penaltyRate,
        penaltyCalculationDate: new Date().toISOString().split('T')[0],
        createdAt: new Date().toISOString(),
      };

      newPayments.push(newPayment);
    }
  });

  return newPayments;
};

// Validation utilities
export const validateEmail = (email: string): boolean => {
  const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
  return emailRegex.test(email);
};

export const validatePhone = (phone: string): boolean => {
  const phoneRegex = /^[6-9]\d{9}$/;
  return phoneRegex.test(phone.replace(/\D/g, ''));
};

export const validateAadhar = (aadhar: string): boolean => {
  const aadharRegex = /^\d{12}$/;
  return aadharRegex.test(aadhar.replace(/\D/g, ''));
};

export const formatPhoneNumber = (phone: string): string => {
  const cleaned = phone.replace(/\D/g, '');
  if (cleaned.length === 10) {
    return cleaned.replace(/(\d{5})(\d{5})/, '$1 $2');
  }
  return phone;
};

export const formatAadharNumber = (aadhar: string): string => {
  const cleaned = aadhar.replace(/\D/g, '');
  if (cleaned.length === 12) {
    return cleaned.replace(/(\d{4})(\d{4})(\d{4})/, '$1-$2-$3');
  }
  return aadhar;
};