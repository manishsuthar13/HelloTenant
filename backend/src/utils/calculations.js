const Tenant = require("../models/Tenant");
const Property = require("../models/Property");
const Payment = require("../models/Payment");
const Fee = require("../models/Fee");
const Expense = require("../models/Expense");
const Electricity = require("../models/Electricity");
const Settings = require("../models/Settings");
const {
  paymentVisibleForTenant,
  feeVisibleForTenant,
  electricityVisibleForTenant,
} = require("./tenantBillingVisibility");

function sumVisiblePaymentAmounts(ownerId, matchExtra) {
  return Payment.find({ owner: ownerId, ...matchExtra }).lean().then(async (payments) => {
    if (!payments.length) return 0;
    const tenantIds = [
      ...new Set(
        payments
          .map((p) => p.tenant)
          .filter(Boolean)
          .map((id) => id.toString())
      ),
    ];
    if (!tenantIds.length) return 0;
    const tenants = await Tenant.find({ _id: { $in: tenantIds } }).lean();
    const tmap = Object.fromEntries(tenants.map((t) => [t._id.toString(), t]));
    let total = 0;
    for (const p of payments) {
      if (!p.tenant) {
        total += Number(p.totalAmount ?? p.amount ?? 0);
        continue;
      }
      const t = tmap[p.tenant.toString()];
      if (!t || t.deletedAt) continue;
      if (!paymentVisibleForTenant(t, p.dueDate)) continue;
      total += Number(p.totalAmount ?? p.amount ?? 0);
    }
    return total;
  });
}

function sumVisibleFeeAmounts(ownerId, matchExtra) {
  return Fee.find({ owner: ownerId, ...matchExtra }).lean().then(async (fees) => {
    if (!fees.length) return 0;
    const tenantIds = [
      ...new Set(
        fees
          .map((f) => f.tenant)
          .filter(Boolean)
          .map((id) => id.toString())
      ),
    ];
    const tenants = tenantIds.length
      ? await Tenant.find({ _id: { $in: tenantIds } }).lean()
      : [];
    const tmap = Object.fromEntries(tenants.map((t) => [t._id.toString(), t]));
    let total = 0;
    for (const f of fees) {
      if (!f.tenant) {
        total += Number(f.amount || 0);
        continue;
      }
      const t = tmap[f.tenant.toString()];
      if (!t || t.deletedAt) continue;
      if (!feeVisibleForTenant(t, f.dueDate)) continue;
      total += Number(f.amount || 0);
    }
    return total;
  });
}

function sumVisibleElectricityAmounts(ownerId, matchExtra) {
  return Electricity.find({ owner: ownerId, ...matchExtra }).lean().then(async (readings) => {
    if (!readings.length) return 0;
    const tenantIds = [
      ...new Set(
        readings
          .map((r) => r.tenant)
          .filter(Boolean)
          .map((id) => id.toString())
      ),
    ];
    const tenants = tenantIds.length
      ? await Tenant.find({ _id: { $in: tenantIds } }).lean()
      : [];
    const tmap = Object.fromEntries(tenants.map((t) => [t._id.toString(), t]));
    let total = 0;
    for (const r of readings) {
      if (!r.tenant) {
        total += Number(r.billAmount || 0);
        continue;
      }
      const t = tmap[r.tenant.toString()];
      if (!t || t.deletedAt) continue;
      if (!electricityVisibleForTenant(t, r.createdAt)) continue;
      total += Number(r.billAmount || 0);
    }
    return total;
  });
}

async function getIncomingDueList(ownerId, startOfToday, next7Days) {
  const payments = await Payment.find({
    owner: ownerId,
    status: { $in: ["pending", "overdue"] },
    paymentType: "rent",
    dueDate: { $gte: startOfToday, $lte: next7Days },
  })
    .populate("tenant", "fullName roomNumber status deletedAt")
    .lean();

  if (!payments.length) return [];

  const result = [];
  for (const p of payments) {
    const t = p.tenant && typeof p.tenant === "object" ? p.tenant : null;
    if (!t || t.deletedAt) continue;
    if (!paymentVisibleForTenant(t, p.dueDate)) continue;
    result.push({
      tenantName: String(t.fullName || ""),
      roomNumber: String(t.roomNumber || ""),
      amount: Number(p.totalAmount ?? p.amount ?? 0),
      dueDate: p.dueDate,
    });
  }
  return result;
}

const calculations = {
  getDashboardStats: async (ownerId) => {
    const now = new Date();
    const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    const next7Days = new Date(startOfToday.getTime() + 7 * 24 * 60 * 60 * 1000);
    const activeTenantMatch = {
      owner: ownerId,
      status: "active",
      deletedAt: null,
      $or: [
        { leaseEnd: null },
        { leaseEnd: { $exists: false } },
        { leaseEnd: { $gte: startOfToday } },
      ],
    };

    const activeTenantMonthlyRentMatch = {
      owner: ownerId,
      status: "active",
      deletedAt: null,
    };

    const [
      properties,
      monthlyRentTenants,
      activeTenants,
      paidPaymentsIncome,
      paidFeesIncome,
      paidElectricityIncome,
      expenses,
      overdueRent,
      incomingDueList,
    ] = await Promise.all([
      Property.countDocuments({ owner: ownerId, status: "active" }),
      Tenant.find(activeTenantMonthlyRentMatch).select("monthlyRent").lean(),
      Tenant.countDocuments(activeTenantMatch),
      sumVisiblePaymentAmounts(ownerId, { status: "paid" }),
      sumVisibleFeeAmounts(ownerId, { status: "paid" }),
      sumVisibleElectricityAmounts(ownerId, { status: "paid" }),
      Expense.find({ owner: ownerId }).select("amount").lean(),
      sumVisiblePaymentAmounts(ownerId, {
        status: { $in: ["pending", "overdue"] },
        dueDate: { $lt: startOfToday },
        paymentType: "rent",
      }),
      getIncomingDueList(ownerId, startOfToday, next7Days),
    ]);

    const totalIncome =
      Number(paidPaymentsIncome || 0) +
      Number(paidFeesIncome || 0) +
      Number(paidElectricityIncome || 0);
    const monthlyRental = monthlyRentTenants.reduce(
      (sum, t) => sum + Number(t.monthlyRent || 0),
      0
    );
    const totalExpenses = expenses.reduce(
      (sum, e) => sum + Number(e.amount || 0),
      0
    );

    const incomingDueTotal = incomingDueList.reduce(
      (sum, p) => sum + Number(p.amount || 0),
      0
    );

    return {
      monthlyRental,
      activeTenants,
      totalProperties: properties,
      totalIncome,
      totalExpenses,
      netProfit: totalIncome - totalExpenses,
      overdueRent,
      incomingDueNext7Days: incomingDueList,
      incomingDueNext7DaysTotal: incomingDueTotal,
    };
  },

  getPropertyVacancy: async (ownerId) => {
    // Mirror Properties page logic:
    // - properties: all owner properties (active + inactive)
    // - tenants counted for vacancy: active + not deleted
    const [properties, tenants] = await Promise.all([
      Property.find({ owner: ownerId }).select("_id name totalUnits units").lean(),
      Tenant.find({ owner: ownerId, deletedAt: null, status: "active" })
        .select("property")
        .lean(),
    ]);

    const activeByProperty = new Map();
    for (const tenant of tenants) {
      if (!tenant.property) continue;
      const key = tenant.property.toString();
      activeByProperty.set(key, (activeByProperty.get(key) || 0) + 1);
    }

    return properties.map((property) => {
      const totalUnitsRaw =
        property.totalUnits !== undefined ? property.totalUnits : property.units;
      const totalUnits = Number(totalUnitsRaw || 0);
      const activeCount = activeByProperty.get(property._id.toString()) || 0;

      return {
        _id: property._id,
        name: property.name,
        totalUnits,
        vacancy: Math.max(0, totalUnits - activeCount),
      };
    });
  },

  getElectricityStats: async (ownerId) => {
    const readings = await Electricity.find({ owner: ownerId }).populate(
      "tenant",
      "fullName status inactiveSince deletedAt"
    );

    let totalUnits = 0;
    let pendingBills = 0;
    for (const r of readings) {
      const t = r.tenant;
      if (!t || t.deletedAt) continue;
      if (!electricityVisibleForTenant(t, r.createdAt)) continue;
      totalUnits += Number(r.currentReading || 0) - Number(r.previousReading || 0);
      if (r.status === "unpaid") pendingBills += 1;
    }

    return {
      totalUnits,
      pendingBills,
    };
  },
};

module.exports = calculations;
