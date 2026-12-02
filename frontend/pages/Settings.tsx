import React, { useState, useEffect } from 'react';
import { Save, Bell, Lock, Sliders, Zap, Layers } from 'lucide-react';
import { getDefaultPenaltySettings, PenaltySettings } from '../utils';
import { Settings as SettingsType } from '../types';
import { useToast } from '../components/Toast';
import { api } from '../utils/api';
import { useAuth } from '../context/AuthContext';

type MyPlan = {
  plan: { name: string; features: string[] } | null;
  status: string;
  cycle: string;
  price: number;
  currentPeriodEnd: string | null;
  daysLeft: number | null;
  appliedPlan: { name: string; maxProperties: number | null; maxTenants: number | null } | null;
  fallback: boolean;
  usage: { properties: number; tenants: number };
};

const UsageBar: React.FC<{ label: string; used: number; max: number | null }> = ({ label, used, max }) => {
  const pct = max ? Math.min(100, (used / max) * 100) : 0;
  return (
    <div>
      <div className="flex justify-between text-sm mb-1">
        <span className="text-slate-600">{label}</span>
        <span className="font-medium text-slate-900 tabular-nums">
          {used} {max ? `of ${max}` : <span className="text-slate-400 font-normal">· unlimited</span>}
        </span>
      </div>
      {max ? (
        <div className="h-2 rounded-full bg-slate-100">
          <div className={`h-2 rounded-full ${pct >= 100 ? 'bg-rose-500' : pct >= 80 ? 'bg-amber-500' : 'bg-primary-500'}`} style={{ width: `${pct}%` }} />
        </div>
      ) : null}
    </div>
  );
};

const PlanSection: React.FC = () => {
  const [plan, setPlan] = useState<MyPlan | null>(null);
  useEffect(() => {
    api.get('/auth/plan').then((r: any) => setPlan(r.data)).catch(() => setPlan(null));
  }, []);
  if (!plan || !plan.appliedPlan) return null;
  const end = plan.currentPeriodEnd ? new Date(plan.currentPeriodEnd).toLocaleDateString('en-IN', { day: 'numeric', month: 'long', year: 'numeric' }) : null;
  const statusText =
    plan.status === 'trial'
      ? `Free trial · ends ${end}`
      : plan.status === 'expired'
      ? `Expired on ${end}`
      : plan.status === 'cancelled'
      ? 'Cancelled'
      : plan.price
      ? `₹${plan.price.toLocaleString('en-IN')} per ${plan.cycle === 'yearly' ? 'year' : 'month'} · paid until ${end}`
      : 'Free forever';
  return (
    <div className="bg-white shadow rounded-lg p-6">
      <div className="flex items-start justify-between gap-4">
        <div className="flex items-center">
          <div className="bg-primary-100 rounded-md p-2 mr-3">
            <Layers className="h-5 w-5 text-primary-600" />
          </div>
          <div>
            <h2 className="text-lg font-medium text-slate-900">Your plan: {plan.plan?.name || plan.appliedPlan.name}</h2>
            <p className="text-sm text-slate-500">{statusText}</p>
          </div>
        </div>
      </div>
      {plan.fallback && plan.plan && (
        <p className="mt-4 text-sm text-amber-800 bg-amber-50 rounded-md p-3">
          Your {plan.plan.name} plan is no longer active, so {plan.appliedPlan.name} plan limits apply. Your data is safe. Contact HelloTenant support to renew.
        </p>
      )}
      <div className="mt-5 grid sm:grid-cols-2 gap-5 max-w-2xl">
        <UsageBar label="Properties" used={plan.usage.properties} max={plan.appliedPlan.maxProperties} />
        <UsageBar label="Active tenants" used={plan.usage.tenants} max={plan.appliedPlan.maxTenants} />
      </div>
      {!!plan.plan?.features?.length && (
        <p className="mt-4 text-xs text-slate-500">Includes: {plan.plan.features.join(' · ')}</p>
      )}
      <p className="mt-3 text-xs text-slate-500">Need more room? Contact HelloTenant support to change your plan.</p>
    </div>
  );
};

const Settings: React.FC = () => {
  const { showToast } = useToast();
  const { user, updateUser } = useAuth();
  const isAdmin = user?.role === 'admin';
  const [settings, setSettings] = useState<SettingsType>({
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
  });
  const [isSaving, setIsSaving] = useState(false);


  const [isPasswordModalOpen, setIsPasswordModalOpen] = useState(false);
const [currentPassword, setCurrentPassword] = useState('');
const [newPassword, setNewPassword] = useState('');

  const [accountForm, setAccountForm] = useState({
    name: user?.name || '',
    email: user?.email || '',
  });

  const [isAccountSaving, setIsAccountSaving] = useState(false);
  const [isEditNameOpen, setIsEditNameOpen] = useState(false);
  const [isEditEmailOpen, setIsEditEmailOpen] = useState(false);
  const [newName, setNewName] = useState('');
  const [newEmail, setNewEmail] = useState('');


  useEffect(() => {
    const load = async () => {
      try {
        const res: any = await api.get('/settings');
        const s = res?.data;
        if (!s) return;

        setSettings({
          latePaymentPenalty: {
            enabled: true,
            calculationMethod: s.penaltyType === 'percentage' ? 'Percentage' : 'Fixed Amount',
            penaltyRate: Number(s.penaltyValue || 0),
            gracePeriod: Number(s.gracePeriod || 0),
            penaltyCap: s.maxPenalty === null || s.maxPenalty === undefined ? undefined : Number(s.maxPenalty),
          },
          reminderSettings: {
            daysBeforeDue: Number(s.notifications?.reminderDaysBefore || 0),
            overdueReminderFrequency: 'Daily',
            enableEmailNotifications: Boolean(s.notifications?.email),
            enableSMSNotifications: Boolean(s.notifications?.sms),
          },
          subMeterSettings: {
            defaultPerUnitRate: Number(s.electricityRate || 9),
          },
        });
      } catch {
        // keep defaults
      }
    };
    if (!isAdmin) load();
  }, [isAdmin]);

  useEffect(() => {
    const loadMe = async () => {
      try {
        const res: any = await api.get('/auth/me');
        const me = res?.data;
        if (me?.name && me?.email) {
          setAccountForm({ name: me.name, email: me.email });
        }
      } catch {
        // ignore
      }
    };
    loadMe();
  }, []);

  const handlePenaltyChange = (field: keyof PenaltySettings, value: any) => {
    setSettings({
      ...settings,
      latePaymentPenalty: {
        ...settings.latePaymentPenalty,
        [field]: value,
      },
    });
  };

  const handleReminderChange = (field: string, value: any) => {
    setSettings({
      ...settings,
      reminderSettings: {
        ...settings.reminderSettings,
        [field]: value,
      },
    });
  };

  const handleSubMeterChange = (field: string, value: number) => {
    setSettings({
      ...settings,
      subMeterSettings: {
        ...settings.subMeterSettings,
        [field]: value,
      },
    });
  };

  const handleSave = async () => {
    // Validate penalty settings
    if (settings.latePaymentPenalty.enabled) {
      if (settings.latePaymentPenalty.penaltyRate <= 0) {
        showToast('Penalty rate must be greater than 0', 'error');
        return;
      }
      if (settings.latePaymentPenalty.gracePeriod < 0) {
        showToast('Grace period cannot be negative', 'error');
        return;
      }
      if (settings.latePaymentPenalty.penaltyCap !== undefined && settings.latePaymentPenalty.penaltyCap < 0) {
        showToast('Penalty cap cannot be negative', 'error');
        return;
      }
    }

    // Validate sub-meter settings
    if (settings.subMeterSettings.defaultPerUnitRate <= 0) {
      showToast('Electricity rate per unit must be greater than 0', 'error');
      return;
    }

    setIsSaving(true);
    try {
      const payload = {
        penaltyType: settings.latePaymentPenalty.calculationMethod === 'Percentage' ? 'percentage' : 'per_day',
        penaltyValue: settings.latePaymentPenalty.enabled ? settings.latePaymentPenalty.penaltyRate : 0,
        gracePeriod: settings.latePaymentPenalty.gracePeriod,
        maxPenalty: settings.latePaymentPenalty.penaltyCap ?? null,
        electricityRate: settings.subMeterSettings.defaultPerUnitRate,
        notifications: {
          email: settings.reminderSettings.enableEmailNotifications,
          sms: settings.reminderSettings.enableSMSNotifications,
          reminderDaysBefore: settings.reminderSettings.daysBeforeDue,
        },
      };
      await api.put('/settings', payload);
      showToast('Settings saved successfully!', 'success');
    } catch (e: any) {
      showToast(e.message || 'Failed to save settings', 'error');
    } finally {
      setIsSaving(false);
    }
  };


  const handlePasswordChange = async () => {
    if (!currentPassword || !newPassword) {
      showToast('Please fill all fields', 'error');
      return;
    }
  
    if (newPassword.length < 4) {
      showToast('New password must be at least 4 characters', 'error');
      return;
    }

    try {
      await api.post('/auth/change-password', { currentPassword, newPassword });
      setIsPasswordModalOpen(false);
      setCurrentPassword('');
      setNewPassword('');
      showToast('Password changed successfully', 'success');
    } catch (e: any) {
      showToast(e.message || 'Failed to change password', 'error');
    }
  };

  const handleAccountSave = async (partial: { name?: string; email?: string }) => {
    setIsAccountSaving(true);
    try {
      const res: any = await api.put('/auth/me', {
        ...(partial.name !== undefined ? { name: partial.name.trim() } : {}),
        ...(partial.email !== undefined ? { email: partial.email.trim() } : {}),
      });
      const updated = res?.data;
      if (updated?.name && updated?.email) {
        setAccountForm({ name: updated.name, email: updated.email });
        updateUser({
          id: user?.id || updated._id,
          name: updated.name,
          email: updated.email,
          role: (updated.role || user?.role) as any,
          createdAt: updated.createdAt || user?.createdAt,
        });
      }
      showToast('Account updated', 'success');
    } catch (e: any) {
      showToast(e.message || 'Failed to update account', 'error');
    } finally {
      setIsAccountSaving(false);
    }
  };


  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-900">Settings</h1>
        <p className="text-sm text-slate-500">
          {isAdmin ? 'Manage your admin account' : 'Configure your application preferences'}
        </p>
      </div>

      {!isAdmin && <PlanSection />}

      <div className="bg-white shadow rounded-lg divide-y divide-slate-200">
        
        {!isAdmin && (<>
        {/* Penalty Configuration */}
        <div className="p-6">
          <div className="flex items-center mb-4">
            <div className="bg-rose-100 rounded-md p-2 mr-3">
               <Sliders className="h-5 w-5 text-rose-600" />
            </div>
            <h2 className="text-lg font-medium text-slate-900">Late Payment Penalties</h2>
          </div>
          <div className="space-y-4 max-w-xl">
            <div className="flex items-center justify-between">
              <label htmlFor="penaltyEnabled" className="text-sm font-medium text-slate-700">
                Enable Automatic Late Penalties
              </label>
              <input
                type="checkbox"
                id="penaltyEnabled"
                checked={settings.latePaymentPenalty.enabled}
                onChange={(e) => handlePenaltyChange('enabled', e.target.checked)}
                className="h-4 w-4 text-primary-600 focus:ring-primary-500 border-slate-300 rounded"
              />
            </div>
            
            <div className={`space-y-4 transition-opacity ${settings.latePaymentPenalty.enabled ? 'opacity-100' : 'opacity-50 pointer-events-none'}`}>
                <div>
                    <label htmlFor="calculationMethod" className="block text-sm font-medium text-slate-700">
                        Calculation Method
                    </label>
                    <select
                        id="calculationMethod"
                        value={settings.latePaymentPenalty.calculationMethod}
                        onChange={(e) => handlePenaltyChange('calculationMethod', e.target.value)}
                        className="mt-1 block w-full border border-slate-300 rounded-md shadow-sm py-2 px-3 focus:outline-none focus:ring-primary-500 focus:border-primary-500 sm:text-sm"
                    >
                        <option value="Fixed Amount">Fixed Amount per Day</option>
                        <option value="Percentage">Percentage of Rent per Day</option>
                    </select>
                    <p className="mt-1 text-xs text-slate-500">
                        {settings.latePaymentPenalty.calculationMethod === 'Fixed Amount' 
                          ? 'A fixed amount will be added for each day overdue.'
                          : 'A percentage of the original amount will be added for each day overdue.'}
                    </p>
                </div>

                <div>
                    <label htmlFor="penaltyRate" className="block text-sm font-medium text-slate-700">
                        {settings.latePaymentPenalty.calculationMethod === 'Fixed Amount' 
                          ? 'Penalty Amount per Day (₹)'
                          : 'Penalty Rate per Day (%)'}
                    </label>
                    <input
                        type="number"
                        id="penaltyRate"
                        value={settings.latePaymentPenalty.penaltyRate}
                        onChange={(e) => handlePenaltyChange('penaltyRate', Number(e.target.value))}
                        className="mt-1 block w-full border border-slate-300 rounded-md shadow-sm py-2 px-3 focus:outline-none focus:ring-primary-500 focus:border-primary-500 sm:text-sm"
                        min="0"
                        step={settings.latePaymentPenalty.calculationMethod === 'Fixed Amount' ? '1' : '0.1'}
                    />
                    <p className="mt-1 text-xs text-slate-500">
                        {settings.latePaymentPenalty.calculationMethod === 'Fixed Amount'
                          ? `Example: ₹${settings.latePaymentPenalty.penaltyRate} × 5 days overdue = ₹${settings.latePaymentPenalty.penaltyRate * 5} penalty`
                          : `Example: ${settings.latePaymentPenalty.penaltyRate}% × ₹10,000 rent × 5 days = ₹${Math.round(10000 * settings.latePaymentPenalty.penaltyRate * 5 / 100)} penalty`}
                    </p>
                </div>

                <div>
                    <label htmlFor="gracePeriod" className="block text-sm font-medium text-slate-700">
                        Grace Period (Days)
                    </label>
                    <input
                        type="number"
                        id="gracePeriod"
                        value={settings.latePaymentPenalty.gracePeriod}
                        onChange={(e) => handlePenaltyChange('gracePeriod', Number(e.target.value))}
                        className="mt-1 block w-full border border-slate-300 rounded-md shadow-sm py-2 px-3 focus:outline-none focus:ring-primary-500 focus:border-primary-500 sm:text-sm"
                        min="0"
                    />
                    <p className="mt-1 text-xs text-slate-500">
                        Number of days after due date before penalty starts counting. Example: If grace period is 3 days, penalty starts on day 4.
                    </p>
                </div>

                <div>
                    <label htmlFor="penaltyCap" className="block text-sm font-medium text-slate-700">
                        Maximum Penalty Cap (₹) - Optional
                    </label>
                    <input
                        type="number"
                        id="penaltyCap"
                        value={settings.latePaymentPenalty.penaltyCap || ''}
                        onChange={(e) => handlePenaltyChange('penaltyCap', e.target.value ? Number(e.target.value) : undefined)}
                        className="mt-1 block w-full border border-slate-300 rounded-md shadow-sm py-2 px-3 focus:outline-none focus:ring-primary-500 focus:border-primary-500 sm:text-sm"
                        min="0"
                        placeholder="No limit"
                    />
                    <p className="mt-1 text-xs text-slate-500">
                        Optional: Set a maximum penalty amount. Leave empty for no limit.
                    </p>
                </div>
            </div>
          </div>
        </div>

        {/* Sub-Meter Settings */}
        <div className="p-6">
          <div className="flex items-center mb-4">
            <div className="bg-amber-100 rounded-md p-2 mr-3">
               <Zap className="h-5 w-5 text-amber-600" />
            </div>
            <h2 className="text-lg font-medium text-slate-900">Electricity Sub-Meter Settings</h2>
          </div>
          <div className="space-y-4 max-w-xl">
            <div>
                <label htmlFor="defaultPerUnitRate" className="block text-sm font-medium text-slate-700">
                    Default Rate per Unit (₹)
                </label>
                <input
                    type="number"
                    id="defaultPerUnitRate"
                    value={settings.subMeterSettings.defaultPerUnitRate}
                    onChange={(e) => handleSubMeterChange('defaultPerUnitRate', Number(e.target.value))}
                    className="mt-1 block w-full border border-slate-300 rounded-md shadow-sm py-2 px-3 focus:outline-none focus:ring-primary-500 focus:border-primary-500 sm:text-sm"
                    min="0"
                    step="0.1"
                />
                <p className="mt-1 text-xs text-slate-500">
                    Default electricity rate per unit. This will be used when entering new meter readings.
                </p>
            </div>
          </div>
        </div>

        {/* Notifications */}
        <div className="p-6">
          <div className="flex items-center mb-4">
            <div className="bg-blue-100 rounded-md p-2 mr-3">
               <Bell className="h-5 w-5 text-blue-600" />
            </div>
            <h2 className="text-lg font-medium text-slate-900">Notifications</h2>
          </div>
           <div className="space-y-4 max-w-xl">
            <div className="flex items-center justify-between">
              <label htmlFor="emailNotifications" className="text-sm font-medium text-slate-700">
                Email Alerts (Overdue, New Tenant)
              </label>
              <input
                type="checkbox"
                id="emailNotifications"
                checked={settings.reminderSettings.enableEmailNotifications}
                onChange={(e) => handleReminderChange('enableEmailNotifications', e.target.checked)}
                className="h-4 w-4 text-primary-600 focus:ring-primary-500 border-slate-300 rounded"
              />
            </div>
             <div className="flex items-center justify-between">
              <label htmlFor="smsNotifications" className="text-sm font-medium text-slate-700">
                SMS Alerts (Daily Reminders)
              </label>
              <input
                type="checkbox"
                id="smsNotifications"
                checked={settings.reminderSettings.enableSMSNotifications}
                onChange={(e) => handleReminderChange('enableSMSNotifications', e.target.checked)}
                className="h-4 w-4 text-primary-600 focus:ring-primary-500 border-slate-300 rounded"
              />
            </div>
            <div>
                <label htmlFor="daysBeforeDue" className="block text-sm font-medium text-slate-700">
                    Remind Before Due Date (Days)
                </label>
                <input
                    type="number"
                    id="daysBeforeDue"
                    value={settings.reminderSettings.daysBeforeDue}
                    onChange={(e) => handleReminderChange('daysBeforeDue', Number(e.target.value))}
                    className="mt-1 block w-full border border-slate-300 rounded-md shadow-sm py-2 px-3 focus:outline-none focus:ring-primary-500 focus:border-primary-500 sm:text-sm"
                    min="0"
                />
                <p className="mt-1 text-xs text-slate-500">
                    Send reminders this many days before payment is due.
                </p>
            </div>
            <div>
                <label htmlFor="overdueReminderFrequency" className="block text-sm font-medium text-slate-700">
                    Overdue Reminder Frequency
                </label>
                <select
                    id="overdueReminderFrequency"
                    value={settings.reminderSettings.overdueReminderFrequency}
                    onChange={(e) => handleReminderChange('overdueReminderFrequency', e.target.value)}
                    className="mt-1 block w-full border border-slate-300 rounded-md shadow-sm py-2 px-3 focus:outline-none focus:ring-primary-500 focus:border-primary-500 sm:text-sm"
                >
                    <option value="Daily">Daily</option>
                    <option value="Weekly">Weekly</option>
                </select>
            </div>
          </div>
        </div>
        
        </>)}

        {/* Profile Security */}
        <div className="p-6">
           <div className="flex items-center mb-4">
            <div className="bg-slate-100 rounded-md p-2 mr-3">
               <Lock className="h-5 w-5 text-slate-600" />
            </div>
            <h2 className="text-lg font-medium text-slate-900">Security & Account</h2>
          </div>
          <div className="space-y-3 max-w-xl">
            <div className="flex items-center justify-between border border-slate-200 rounded-md px-4 py-3">
              <div>
                <div className="text-sm font-medium text-slate-900">Name</div>
                <div className="text-sm text-slate-600">{accountForm.name || '—'}</div>
              </div>
              <button
                type="button"
                onClick={() => {
                  setNewName(accountForm.name || '');
                  setIsEditNameOpen(true);
                }}
                className="text-primary-600 hover:text-primary-700 font-medium text-sm"
              >
                Edit name
              </button>
            </div>

            <div className="flex items-center justify-between border border-slate-200 rounded-md px-4 py-3">
              <div>
                <div className="text-sm font-medium text-slate-900">Email</div>
                <div className="text-sm text-slate-600">{accountForm.email || '—'}</div>
              </div>
              <button
                type="button"
                onClick={() => {
                  setNewEmail(accountForm.email || '');
                  setIsEditEmailOpen(true);
                }}
                className="text-primary-600 hover:text-primary-700 font-medium text-sm"
              >
                Edit email
              </button>
            </div>

            <div className="flex items-center justify-between border border-slate-200 rounded-md px-4 py-3">
              <div>
                <div className="text-sm font-medium text-slate-900">Password</div>
                <div className="text-sm text-slate-600">••••••••</div>
              </div>
              <button
                type="button"
                onClick={() => setIsPasswordModalOpen(true)}
                className="text-primary-600 hover:text-primary-700 font-medium text-sm"
              >
                Change password
              </button>
            </div>
          </div>
        </div>

        {/* Footer Actions */}
        {!isAdmin && (
        <div className="px-6 py-4 bg-slate-50 flex justify-end rounded-b-lg">
          <button
            onClick={handleSave}
            disabled={isSaving}
            className="inline-flex items-center px-4 py-2 border border-transparent rounded-md shadow-sm text-sm font-medium text-white bg-primary-600 hover:bg-primary-700 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-primary-500 disabled:opacity-50"
          >
            <Save className={`-ml-1 mr-2 h-5 w-5 ${isSaving ? 'animate-spin' : ''}`} />
            {isSaving ? 'Saving...' : 'Save Settings'}
          </button>
        </div>
        )}

      </div>
      {/* Change Password Modal */}
{isPasswordModalOpen && (
  <div className="fixed inset-0 z-50 overflow-y-auto" role="dialog">
    <div className="flex items-end justify-center min-h-screen px-4 pb-20 text-center sm:block sm:p-0">
      
      {/* Overlay */}
      <div 
        className="fixed inset-0 bg-slate-500 bg-opacity-75 transition-opacity"
        onClick={() => {
          setIsPasswordModalOpen(false);
          setCurrentPassword('');
          setNewPassword('');
        }}
      ></div>

      <span className="hidden sm:inline-block sm:align-middle sm:h-screen">&#8203;</span>

      {/* Modal */}
      <div className="inline-block align-bottom bg-white rounded-lg text-left overflow-hidden shadow-xl transform transition-all sm:my-8 sm:align-middle sm:max-w-md sm:w-full">
        
        <div className="bg-white px-4 pt-5 pb-4 sm:p-6">
          <h3 className="text-lg font-medium text-slate-900 mb-4">
            Change Password
          </h3>

          <div className="space-y-4">
            
            <div>
              <label className="block text-sm font-medium text-slate-700">
                Current Password
              </label>
              <input
                type="password"
                className="mt-1 block w-full border border-slate-300 rounded-md shadow-sm py-2 px-3 focus:ring-primary-500 focus:border-primary-500 sm:text-sm"
                value={currentPassword}
                onChange={(e) => setCurrentPassword(e.target.value)}
              />
            </div>

            <div>
              <label className="block text-sm font-medium text-slate-700">
                New Password
              </label>
              <input
                type="password"
                className="mt-1 block w-full border border-slate-300 rounded-md shadow-sm py-2 px-3 focus:ring-primary-500 focus:border-primary-500 sm:text-sm"
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
              />
            </div>

          </div>
        </div>

        {/* Footer */}
        <div className="bg-slate-50 px-4 py-3 sm:flex sm:flex-row-reverse">
          
          <button
            onClick={handlePasswordChange}
            className="w-full inline-flex justify-center rounded-md border border-transparent px-4 py-2 bg-primary-600 text-white text-sm font-medium hover:bg-primary-700 sm:ml-3 sm:w-auto"
          >
            Save
          </button>

          <button
            onClick={() => {
              setIsPasswordModalOpen(false);
              setCurrentPassword('');
              setNewPassword('');
            }}
            className="mt-3 w-full inline-flex justify-center rounded-md border border-slate-300 px-4 py-2 bg-white text-sm font-medium text-slate-700 hover:bg-slate-50 sm:mt-0 sm:w-auto"
          >
            Cancel
          </button>

        </div>
      </div>
    </div>
  </div>
)}

      {/* Edit Name Modal */}
      {isEditNameOpen && (
        <div className="fixed inset-0 z-50 overflow-y-auto" role="dialog">
          <div className="flex items-end justify-center min-h-screen px-4 pb-20 text-center sm:block sm:p-0">
            <div
              className="fixed inset-0 bg-slate-500 bg-opacity-75 transition-opacity"
              onClick={() => setIsEditNameOpen(false)}
            />
            <span className="hidden sm:inline-block sm:align-middle sm:h-screen">&#8203;</span>

            <div className="inline-block align-bottom bg-white rounded-lg text-left overflow-hidden shadow-xl transform transition-all sm:my-8 sm:align-middle sm:max-w-md sm:w-full">
              <div className="bg-white px-4 pt-5 pb-4 sm:p-6">
                <h3 className="text-lg font-medium text-slate-900 mb-4">Edit name</h3>
                <div>
                  <label className="block text-sm font-medium text-slate-700">Name</label>
                  <input
                    type="text"
                    className="mt-1 block w-full border border-slate-300 rounded-md shadow-sm py-2 px-3 focus:ring-primary-500 focus:border-primary-500 sm:text-sm"
                    value={newName}
                    onChange={(e) => setNewName(e.target.value)}
                  />
                </div>
              </div>
              <div className="bg-slate-50 px-4 py-3 sm:flex sm:flex-row-reverse">
                <button
                  onClick={async () => {
                    if (!newName.trim()) {
                      showToast('Name is required', 'error');
                      return;
                    }
                    await handleAccountSave({ name: newName });
                    setIsEditNameOpen(false);
                  }}
                  disabled={isAccountSaving}
                  className="w-full inline-flex justify-center rounded-md border border-transparent px-4 py-2 bg-primary-600 text-white text-sm font-medium hover:bg-primary-700 sm:ml-3 sm:w-auto disabled:opacity-50"
                >
                  Save
                </button>
                <button
                  onClick={() => setIsEditNameOpen(false)}
                  className="mt-3 w-full inline-flex justify-center rounded-md border border-slate-300 px-4 py-2 bg-white text-sm font-medium text-slate-700 hover:bg-slate-50 sm:mt-0 sm:w-auto"
                >
                  Cancel
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Edit Email Modal */}
      {isEditEmailOpen && (
        <div className="fixed inset-0 z-50 overflow-y-auto" role="dialog">
          <div className="flex items-end justify-center min-h-screen px-4 pb-20 text-center sm:block sm:p-0">
            <div
              className="fixed inset-0 bg-slate-500 bg-opacity-75 transition-opacity"
              onClick={() => setIsEditEmailOpen(false)}
            />
            <span className="hidden sm:inline-block sm:align-middle sm:h-screen">&#8203;</span>

            <div className="inline-block align-bottom bg-white rounded-lg text-left overflow-hidden shadow-xl transform transition-all sm:my-8 sm:align-middle sm:max-w-md sm:w-full">
              <div className="bg-white px-4 pt-5 pb-4 sm:p-6">
                <h3 className="text-lg font-medium text-slate-900 mb-4">Edit email</h3>
                <div>
                  <label className="block text-sm font-medium text-slate-700">Email</label>
                  <input
                    type="email"
                    className="mt-1 block w-full border border-slate-300 rounded-md shadow-sm py-2 px-3 focus:ring-primary-500 focus:border-primary-500 sm:text-sm"
                    value={newEmail}
                    onChange={(e) => setNewEmail(e.target.value)}
                  />
                </div>
              </div>
              <div className="bg-slate-50 px-4 py-3 sm:flex sm:flex-row-reverse">
                <button
                  onClick={async () => {
                    if (!newEmail.trim()) {
                      showToast('Email is required', 'error');
                      return;
                    }
                    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(newEmail.trim())) {
                      showToast('Please enter a valid email address', 'error');
                      return;
                    }
                    await handleAccountSave({ email: newEmail });
                    setIsEditEmailOpen(false);
                  }}
                  disabled={isAccountSaving}
                  className="w-full inline-flex justify-center rounded-md border border-transparent px-4 py-2 bg-primary-600 text-white text-sm font-medium hover:bg-primary-700 sm:ml-3 sm:w-auto disabled:opacity-50"
                >
                  Save
                </button>
                <button
                  onClick={() => setIsEditEmailOpen(false)}
                  className="mt-3 w-full inline-flex justify-center rounded-md border border-slate-300 px-4 py-2 bg-white text-sm font-medium text-slate-700 hover:bg-slate-50 sm:mt-0 sm:w-auto"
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

export default Settings;
