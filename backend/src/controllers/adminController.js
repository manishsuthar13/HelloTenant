const mongoose = require("mongoose");
const bcrypt = require("bcryptjs");
const jwt = require("jsonwebtoken");

const User = require("../models/User");
const Plan = require("../models/Plan");
const SubscriptionPayment = require("../models/SubscriptionPayment");
const Tenant = require("../models/Tenant");
const Property = require("../models/Property");
const Payment = require("../models/Payment");
const Fee = require("../models/Fee");
const Expense = require("../models/Expense");
const Electricity = require("../models/Electricity");
const Inventory = require("../models/Inventory");
const ActivityLog = require("../models/ActivityLog");
const calculations = require("../utils/calculations");
const { logActivity } = require("../utils/activity");
const {
  isPaidPlan,
  priceFor,
  addCycle,
  effectiveStatus,
  monthlyValue,
  daysLeft,
  getDefaultPlan,
} = require("../utils/subscription");

const DAY = 24 * 60 * 60 * 1000;
const IMPERSONATION_TTL = "2h";
const TRIAL_DAYS = 14;
const TZ = Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC";

const fail = (res, error) => res.status(500).json({ success: false, message: error.message });
const bad = (res, message, status = 400) => res.status(status).json({ success: false, message });
const daysAgo = (n) => new Date(Date.now() - n * DAY);
const round = (n, d = 1) => Math.round(Number(n || 0) * 10 ** d) / 10 ** d;
const pct = (part, whole) => (whole ? round((part / whole) * 100) : 0);
const safeUser = (u) => {
  const o = u.toObject ? u.toObject() : { ...u };
  delete o.password;
  return o;
};
const userPopulate = [
  { path: "user", select: "name email" },
  { path: "target", select: "name email" },
  { path: "impersonatedBy", select: "name email" },
];

function lastNMonths(n) {
  const now = new Date();
  return Array.from({ length: n }, (_, i) => {
    const d = new Date(now.getFullYear(), now.getMonth() - (n - 1 - i), 1);
    return {
      key: `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`,
      label: d.toLocaleString("en-IN", { month: "short", year: "2-digit" }),
      start: d,
    };
  });
}
const monthKeyOf = (date) => {
  const d = new Date(date);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
};
const monthExpr = (field) => ({ $dateToString: { format: "%Y-%m", date: `$${field}`, timezone: TZ } });

async function monthlySum(Model, match, dateField, amountField, since) {
  const rows = await Model.aggregate([
    { $match: { ...match, [dateField]: { $gte: since } } },
    { $group: { _id: monthExpr(dateField), total: { $sum: { $ifNull: [`$${amountField}`, 0] } } } },
  ]);
  return Object.fromEntries(rows.map((r) => [r._id, r.total]));
}

async function sumField(Model, match, field) {
  const [r] = await Model.aggregate([{ $match: match }, { $group: { _id: null, t: { $sum: { $ifNull: [`$${field}`, 0] } } } }]);
  return r?.t || 0;
}

async function countByOwner(Model, match = {}) {
  const rows = await Model.aggregate([{ $match: match }, { $group: { _id: "$owner", n: { $sum: 1 } } }]);
  return Object.fromEntries(rows.map((r) => [String(r._id), r.n]));
}

async function planMap() {
  const plans = await Plan.find().lean();
  return Object.fromEntries(plans.map((p) => [String(p._id), p]));
}

/** Owners (not in bin) with their plan resolved and subscription summarised. */
async function ownersWithSubscriptions(extraMatch = {}) {
  const [owners, plans] = await Promise.all([
    User.find({ role: "owner", deletedAt: null, ...extraMatch }).select("-password").lean(),
    planMap(),
  ]);
  const now = new Date();
  return owners.map((o) => {
    const sub = o.subscription || {};
    const plan = sub.plan ? plans[String(sub.plan)] : null;
    return {
      ...o,
      plan,
      sub: {
        planId: plan?._id || null,
        planName: plan?.name || "—",
        paid: isPaidPlan(plan),
        status: effectiveStatus(sub, plan, now),
        cycle: sub.cycle || "monthly",
        price: sub.price || 0,
        startedAt: sub.startedAt,
        currentPeriodEnd: sub.currentPeriodEnd,
        daysLeft: daysLeft(sub, now),
        mrr: monthlyValue(sub, plan, now),
      },
    };
  });
}

/** A paying owner is on a paid plan that is currently active (not trial/expired/cancelled). */
const isPaying = (o) => o.sub.paid && o.sub.status === "active";

/* ================================================================== */
/* Dashboard                                                           */
/* ================================================================== */

exports.getOverview = async (req, res) => {
  try {
    const now = new Date();
    const monthStart = new Date(now.getFullYear(), now.getMonth(), 1);
    const lastMonthStart = new Date(now.getFullYear(), now.getMonth() - 1, 1);
    const months = lastNMonths(6);

    const [owners, inactiveAccounts, revenueThisMonth, revenueLastMonth, properties, units, activeTenants] = await Promise.all([
      ownersWithSubscriptions(),
      User.countDocuments({ role: "owner", deletedAt: null, isActive: false }),
      sumField(SubscriptionPayment, { paidAt: { $gte: monthStart } }, "amount"),
      sumField(SubscriptionPayment, { paidAt: { $gte: lastMonthStart, $lt: monthStart } }, "amount"),
      Property.countDocuments({ status: "active" }),
      sumField(Property, { status: "active" }, "totalUnits"),
      Tenant.countDocuments({ deletedAt: null, status: "active" }),
    ]);

    const paying = owners.filter(isPaying);
    const mrr = owners.reduce((s, o) => s + o.sub.mrr, 0);
    const count = (st) => owners.filter((o) => o.sub.status === st).length;

    const planMix = {};
    for (const o of owners) {
      const k = o.sub.planName;
      planMix[k] ||= { name: k, owners: 0, paid: o.sub.paid };
      planMix[k].owners++;
    }

    const signups = months.map((m) => {
      const inMonth = owners.filter((o) => monthKeyOf(o.createdAt) === m.key);
      return { month: m.label, paid: inMonth.filter((o) => o.sub.paid).length, free: inMonth.filter((o) => !o.sub.paid).length };
    });

    // Subscriptions an admin should act on, most urgent first.
    const attention = owners
      .filter((o) => o.sub.paid && o.sub.status !== "cancelled")
      .map((o) => {
        const d = o.sub.daysLeft;
        let reason = null;
        if (o.sub.status === "expired") reason = `Expired ${Math.abs(d)} day${Math.abs(d) === 1 ? "" : "s"} ago`;
        else if (o.sub.status === "trial" && d !== null && d <= 14) reason = `Trial ends in ${d} day${d === 1 ? "" : "s"}`;
        else if (d !== null && d <= 14) reason = `Renews in ${d} day${d === 1 ? "" : "s"}`;
        return reason && { _id: o._id, name: o.name, email: o.email, plan: o.sub.planName, status: o.sub.status, daysLeft: d, reason };
      })
      .filter(Boolean)
      .sort((a, b) => a.daysLeft - b.daysLeft)
      .slice(0, 8);

    const active30d = owners.filter((o) => o.lastActiveAt && new Date(o.lastActiveAt) >= daysAgo(30)).length;

    res.json({
      success: true,
      data: {
        owners: {
          total: owners.length,
          newThisMonth: owners.filter((o) => new Date(o.createdAt) >= monthStart).length,
          newLastMonth: owners.filter((o) => new Date(o.createdAt) >= lastMonthStart && new Date(o.createdAt) < monthStart).length,
          active30d,
          notActive30d: owners.length - active30d,
          inactiveAccounts,
        },
        subscriptions: {
          paying: paying.length,
          free: owners.filter((o) => !o.sub.paid).length,
          trial: count("trial"),
          expired: count("expired"),
          cancelled: count("cancelled"),
          payingPct: pct(paying.length, owners.length),
        },
        revenue: { mrr: round(mrr, 0), arr: round(mrr * 12, 0), thisMonth: revenueThisMonth, lastMonth: revenueLastMonth },
        planMix: Object.values(planMix).sort((a, b) => b.owners - a.owners),
        signups,
        attention,
        recentSignups: [...owners]
          .sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt))
          .slice(0, 6)
          .map((o) => ({ _id: o._id, name: o.name, email: o.email, createdAt: o.createdAt, plan: o.sub.planName, status: o.sub.status })),
        portfolio: { properties, units, activeTenants, occupancyPct: pct(activeTenants, units) },
      },
    });
  } catch (error) {
    fail(res, error);
  }
};

/* ================================================================== */
/* Users                                                               */
/* ================================================================== */

exports.listUsers = async (req, res) => {
  try {
    const [users, plans, props, tenants] = await Promise.all([
      User.find({ deletedAt: null }).select("-password").populate("createdBy", "name email").sort({ createdAt: -1 }).lean(),
      planMap(),
      countByOwner(Property),
      countByOwner(Tenant, { deletedAt: null, status: "active" }),
    ]);
    res.json({
      success: true,
      data: users.map((u) => {
        const plan = u.role === "owner" && u.subscription?.plan ? plans[String(u.subscription.plan)] : null;
        return {
          ...u,
          planName: plan?.name || null,
          paidPlan: isPaidPlan(plan),
          subStatus: u.role === "owner" ? effectiveStatus(u.subscription, plan) : null,
          stats: { properties: props[String(u._id)] || 0, activeTenants: tenants[String(u._id)] || 0 },
        };
      }),
    });
  } catch (error) {
    fail(res, error);
  }
};

exports.getUser = async (req, res) => {
  try {
    const user = await User.findById(req.params.id).select("-password").populate("createdBy", "name email").lean();
    if (!user) return bad(res, "User not found", 404);
    const id = user._id;
    const isOwner = user.role === "owner";

    const [activity, payments, business, plan, featureCounts] = await Promise.all([
      ActivityLog.find({ $or: [{ user: id }, { target: id }] }).sort({ createdAt: -1 }).limit(20).populate(userPopulate).lean(),
      isOwner ? SubscriptionPayment.find({ owner: id }).sort({ paidAt: -1 }).limit(20).lean() : [],
      isOwner ? calculations.getDashboardStats(id) : null,
      isOwner && user.subscription?.plan ? Plan.findById(user.subscription.plan).lean() : null,
      isOwner
        ? Promise.all([
            Property.countDocuments({ owner: id }),
            Tenant.countDocuments({ owner: id, deletedAt: null }),
            Payment.countDocuments({ owner: id, status: "paid" }),
            Fee.countDocuments({ owner: id }),
            Electricity.countDocuments({ owner: id }),
            Expense.countDocuments({ owner: id }),
            Inventory.countDocuments({ owner: id }),
          ])
        : null,
    ]);

    const labels = ["Properties", "Tenants", "Rent payments collected", "Fees", "Electricity readings", "Expenses", "Inventory items"];
    res.json({
      success: true,
      data: {
        user,
        subscription: isOwner
          ? {
              plan,
              status: effectiveStatus(user.subscription, plan),
              cycle: user.subscription?.cycle,
              price: user.subscription?.price,
              startedAt: user.subscription?.startedAt,
              currentPeriodEnd: user.subscription?.currentPeriodEnd,
              daysLeft: daysLeft(user.subscription),
              totalPaid: payments.reduce((s, p) => s + p.amount, 0),
            }
          : null,
        payments,
        business,
        features: featureCounts ? labels.map((label, i) => ({ label, count: featureCounts[i] })) : null,
        activity,
      },
    });
  } catch (error) {
    fail(res, error);
  }
};

/** Set an owner's plan. Paid plans start as a trial unless `status: "active"` is given. */
async function applyPlan(user, { planId, cycle = "monthly", status, currentPeriodEnd, price }) {
  const plan = planId ? await Plan.findById(planId) : await getDefaultPlan();
  if (!plan) throw Object.assign(new Error("Plan not found"), { status: 400 });
  const prev = user.subscription?.plan ? await Plan.findById(user.subscription.plan).lean() : null;
  if (!plan.isActive && String(prev?._id) !== String(plan._id)) {
    throw Object.assign(new Error("This plan is archived and can't be assigned"), { status: 400 });
  }
  const now = new Date();
  const c = cycle === "yearly" ? "yearly" : "monthly";
  const samePlan = String(prev?._id) === String(plan._id);

  if (!isPaidPlan(plan)) {
    user.subscription = { plan: plan._id, cycle: c, status: "active", price: 0, startedAt: now, currentPeriodEnd: null, cancelledAt: null };
  } else {
    const st = status === "active" ? "active" : "trial";
    let end = currentPeriodEnd ? new Date(currentPeriodEnd) : null;
    if (!end) {
      const existingEnd = user.subscription?.currentPeriodEnd;
      end =
        st === "trial"
          ? new Date(now.getTime() + TRIAL_DAYS * DAY)
          : existingEnd && new Date(existingEnd) > now
          ? new Date(existingEnd)
          : addCycle(now, c);
    }
    user.subscription = {
      plan: plan._id,
      cycle: c,
      status: st,
      price: price !== undefined && price !== null && price !== "" ? Math.max(0, Number(price)) : priceFor(plan, c),
      startedAt: samePlan && user.subscription?.startedAt ? user.subscription.startedAt : now,
      currentPeriodEnd: end,
      cancelledAt: null,
    };
  }
  return { plan, prev };
}

exports.createUser = async (req, res) => {
  try {
    const { name, email, password, planId, cycle } = req.body;
    const role = req.body.role === "admin" ? "admin" : "owner";
    if (!name?.trim() || !email?.trim() || !password || String(password).length < 8) {
      return bad(res, "Name, email and a password of at least 8 characters are required");
    }
    const lower = email.trim().toLowerCase();
    if (await User.findOne({ email: lower })) return bad(res, "A user with this email already exists");

    const user = new User({
      name: name.trim(),
      email: lower,
      password: await bcrypt.hash(String(password), 10),
      role,
      createdBy: req.user._id,
    });
    let plan;
    if (role === "owner") ({ plan } = await applyPlan(user, { planId, cycle }));
    await user.save();

    logActivity(req, { action: "user_create", target: user._id, meta: { role, plan: plan?.name } });
    if (plan && isPaidPlan(plan)) {
      logActivity(req, { action: "plan_change", target: user._id, meta: { from: null, to: plan.name, fromPaid: false, toPaid: true } });
    }
    res.status(201).json({ success: true, data: safeUser(user) });
  } catch (error) {
    error.status ? bad(res, error.message, error.status) : fail(res, error);
  }
};

exports.updateUser = async (req, res) => {
  try {
    const { name, email, password, isActive, role } = req.body;
    const user = await User.findById(req.params.id);
    if (!user || user.deletedAt) return bad(res, "User not found or in recycle bin", 404);
    const isSelf = String(user._id) === String(req.user._id);
    const changes = [];

    if (typeof name === "string" && name.trim() && name.trim() !== user.name) {
      user.name = name.trim();
      changes.push("name");
    }
    if (typeof email === "string" && email.trim()) {
      const lower = email.trim().toLowerCase();
      if (lower !== user.email) {
        if (await User.findOne({ email: lower, _id: { $ne: user._id } })) return bad(res, "Email already in use");
        user.email = lower;
        changes.push("email");
      }
    }
    if (typeof isActive === "boolean" && isActive !== (user.isActive !== false)) {
      if (isSelf && !isActive) return bad(res, "You can't deactivate your own account");
      user.isActive = isActive;
      changes.push("status");
    }
    if ((role === "admin" || role === "owner") && role !== user.role) {
      if (isSelf) return bad(res, "You can't change your own role");
      user.role = role;
      if (role === "owner" && !user.subscription?.plan) await applyPlan(user, {});
      changes.push("role");
    }
    if (password) {
      if (String(password).length < 8) return bad(res, "Password must be at least 8 characters");
      user.password = await bcrypt.hash(String(password), 10);
      changes.push("password");
    }
    if (!changes.length) return bad(res, "Nothing to update");

    await user.save();
    logActivity(req, { action: "user_update", target: user._id, meta: { changes } });
    res.json({ success: true, data: safeUser(user) });
  } catch (error) {
    fail(res, error);
  }
};

exports.setUserActive = async (req, res) => {
  try {
    const { isActive } = req.body;
    if (typeof isActive !== "boolean") return bad(res, "isActive boolean required");
    const user = await User.findOne({ _id: req.params.id, deletedAt: null });
    if (!user) return bad(res, "User not found or in recycle bin", 404);
    if (String(user._id) === String(req.user._id) && !isActive) return bad(res, "You can't deactivate your own account");
    user.isActive = isActive;
    await user.save();
    logActivity(req, { action: "user_status", target: user._id, meta: { isActive } });
    res.json({ success: true, data: safeUser(user) });
  } catch (error) {
    fail(res, error);
  }
};

exports.trashUser = async (req, res) => {
  try {
    const user = await User.findOne({ _id: req.params.id, deletedAt: null });
    if (!user) return bad(res, "User not found", 404);
    if (user.role !== "owner") return bad(res, "Only owner accounts can be moved to the bin. Deactivate admins instead.");
    user.deletedAt = new Date();
    user.isActive = false;
    await user.save();
    logActivity(req, { action: "user_trash", target: user._id });
    res.json({ success: true, message: "Owner moved to recycle bin" });
  } catch (error) {
    fail(res, error);
  }
};

exports.impersonateUser = async (req, res) => {
  try {
    const target = await User.findById(req.params.id).select("-password");
    if (!target || target.deletedAt) return bad(res, "User not found", 404);
    if (String(target._id) === String(req.user._id)) return bad(res, "You are already signed in as this user");
    if (target.isActive === false) return bad(res, "This account is inactive. Activate it before impersonating.");

    const token = jwt.sign({ id: target._id, role: target.role, imp: req.user._id }, process.env.JWT_SECRET, {
      expiresIn: IMPERSONATION_TTL,
    });
    await logActivity(req, { action: "impersonate_start", target: target._id });
    res.json({
      success: true,
      data: { token, user: { _id: target._id, name: target.name, email: target.email, role: target.role } },
    });
  } catch (error) {
    fail(res, error);
  }
};

/* ================================================================== */
/* Plans                                                               */
/* ================================================================== */

exports.listPlans = async (req, res) => {
  try {
    const [plans, owners, revenue] = await Promise.all([
      Plan.find().sort({ sortOrder: 1, monthlyPrice: 1 }).lean(),
      ownersWithSubscriptions(),
      SubscriptionPayment.aggregate([{ $group: { _id: "$plan", total: { $sum: "$amount" } } }]),
    ]);
    const revMap = Object.fromEntries(revenue.map((r) => [String(r._id), r.total]));
    res.json({
      success: true,
      data: plans.map((p) => {
        const subs = owners.filter((o) => String(o.sub.planId) === String(p._id));
        return {
          ...p,
          paid: isPaidPlan(p),
          subscribers: subs.filter((o) => ["active", "trial"].includes(o.sub.status)).length,
          trials: subs.filter((o) => o.sub.status === "trial").length,
          lapsed: subs.filter((o) => ["expired", "cancelled"].includes(o.sub.status)).length,
          mrr: round(subs.reduce((s, o) => s + o.sub.mrr, 0), 0),
          revenue: revMap[String(p._id)] || 0,
        };
      }),
    });
  } catch (error) {
    fail(res, error);
  }
};

function planFields(body) {
  const lim = (v) => (v === null || v === undefined || v === "" ? null : Math.max(0, parseInt(v, 10)));
  const out = {};
  if (body.name !== undefined) out.name = String(body.name).trim();
  if (body.description !== undefined) out.description = String(body.description);
  if (body.monthlyPrice !== undefined) out.monthlyPrice = Math.max(0, Number(body.monthlyPrice) || 0);
  if (body.yearlyPrice !== undefined) out.yearlyPrice = Math.max(0, Number(body.yearlyPrice) || 0);
  if (body.maxProperties !== undefined) out.maxProperties = lim(body.maxProperties);
  if (body.maxTenants !== undefined) out.maxTenants = lim(body.maxTenants);
  if (Array.isArray(body.features)) out.features = body.features.map((f) => String(f).trim()).filter(Boolean);
  if (typeof body.isActive === "boolean") out.isActive = body.isActive;
  if (body.sortOrder !== undefined) out.sortOrder = Number(body.sortOrder) || 0;
  return out;
}

const escapeRx = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

exports.createPlan = async (req, res) => {
  try {
    const fields = planFields(req.body);
    if (!fields.name) return bad(res, "Plan name is required");
    if (await Plan.findOne({ name: new RegExp(`^${escapeRx(fields.name)}$`, "i") })) {
      return bad(res, "A plan with this name already exists");
    }
    if (fields.sortOrder === undefined) fields.sortOrder = await Plan.countDocuments();
    const plan = await Plan.create(fields);
    logActivity(req, { action: "plan_create", meta: { plan: plan.name } });
    res.status(201).json({ success: true, data: plan });
  } catch (error) {
    fail(res, error);
  }
};

exports.updatePlan = async (req, res) => {
  try {
    const plan = await Plan.findById(req.params.id);
    if (!plan) return bad(res, "Plan not found", 404);
    const fields = planFields(req.body);
    if (fields.name && fields.name.toLowerCase() !== plan.name.toLowerCase()) {
      if (await Plan.findOne({ _id: { $ne: plan._id }, name: new RegExp(`^${escapeRx(fields.name)}$`, "i") })) {
        return bad(res, "A plan with this name already exists");
      }
    }
    if (plan.isDefault) {
      if (fields.isActive === false) return bad(res, "The free plan can't be archived; owners fall back to it");
      if ((fields.monthlyPrice ?? plan.monthlyPrice) > 0 || (fields.yearlyPrice ?? plan.yearlyPrice) > 0) {
        return bad(res, "The free plan must stay free; owners fall back to it");
      }
    }
    Object.assign(plan, fields);
    await plan.save();
    logActivity(req, { action: "plan_update", meta: { plan: plan.name, changes: Object.keys(fields) } });
    res.json({ success: true, data: plan });
  } catch (error) {
    fail(res, error);
  }
};

/* ================================================================== */
/* Subscriptions                                                       */
/* ================================================================== */

exports.listSubscriptions = async (req, res) => {
  try {
    const now = new Date();
    const [owners, paid, monthCollected] = await Promise.all([
      ownersWithSubscriptions(),
      SubscriptionPayment.aggregate([{ $group: { _id: "$owner", total: { $sum: "$amount" }, last: { $max: "$paidAt" } } }]),
      sumField(SubscriptionPayment, { paidAt: { $gte: new Date(now.getFullYear(), now.getMonth(), 1) } }, "amount"),
    ]);
    const payMap = Object.fromEntries(paid.map((p) => [String(p._id), p]));
    const rows = owners
      .map((o) => ({
        _id: o._id,
        name: o.name,
        email: o.email,
        isActive: o.isActive !== false,
        ...o.sub,
        totalPaid: payMap[String(o._id)]?.total || 0,
        lastPaymentAt: payMap[String(o._id)]?.last || null,
      }))
      .sort((a, b) => b.mrr - a.mrr || a.name.localeCompare(b.name));
    const count = (st) => rows.filter((r) => r.status === st).length;
    res.json({
      success: true,
      data: {
        rows,
        summary: {
          paying: rows.filter((r) => r.paid && r.status === "active").length,
          trial: count("trial"),
          expired: count("expired"),
          cancelled: count("cancelled"),
          free: rows.filter((r) => !r.paid).length,
          mrr: round(rows.reduce((s, r) => s + r.mrr, 0), 0),
          collectedThisMonth: monthCollected,
        },
      },
    });
  } catch (error) {
    fail(res, error);
  }
};

async function findOwner(id) {
  if (!mongoose.isValidObjectId(id)) throw Object.assign(new Error("Owner not found"), { status: 404 });
  const user = await User.findOne({ _id: id, role: "owner", deletedAt: null });
  if (!user) throw Object.assign(new Error("Owner not found"), { status: 404 });
  return user;
}

exports.changeSubscription = async (req, res) => {
  try {
    const user = await findOwner(req.params.ownerId);
    const { plan, prev } = await applyPlan(user, req.body);
    await user.save();
    logActivity(req, {
      action: "plan_change",
      target: user._id,
      meta: { from: prev?.name || null, to: plan.name, fromPaid: isPaidPlan(prev), toPaid: isPaidPlan(plan), status: user.subscription.status },
    });
    res.json({ success: true, data: safeUser(user) });
  } catch (error) {
    error.status ? bad(res, error.message, error.status) : fail(res, error);
  }
};

/** Record a payment from an owner: activates the subscription and extends it by one cycle. */
exports.recordPayment = async (req, res) => {
  try {
    const user = await findOwner(req.params.ownerId);
    const plan = user.subscription?.plan ? await Plan.findById(user.subscription.plan) : null;
    if (!isPaidPlan(plan)) return bad(res, "This owner is on a free plan. Change them to a paid plan first.");

    const sub = user.subscription;
    const paidAt = req.body.paidAt ? new Date(req.body.paidAt) : new Date();
    if (isNaN(paidAt)) return bad(res, "Enter a valid payment date");
    const currentEnd = sub.currentPeriodEnd ? new Date(sub.currentPeriodEnd) : null;
    // A trial converts from the payment date; a live paid period is extended from its end.
    const periodStart = sub.status === "active" && currentEnd && currentEnd > paidAt ? currentEnd : paidAt;
    const periodEnd = addCycle(periodStart, sub.cycle);
    const amount = req.body.amount !== undefined && req.body.amount !== "" ? Number(req.body.amount) : sub.price;
    if (!(amount >= 0)) return bad(res, "Enter a valid amount");

    const payment = await SubscriptionPayment.create({
      owner: user._id,
      plan: plan._id,
      planName: plan.name,
      cycle: sub.cycle,
      amount,
      method: req.body.method || "upi",
      reference: req.body.reference,
      note: req.body.note,
      paidAt,
      periodStart,
      periodEnd,
      recordedBy: req.user._id,
    });
    user.subscription.status = "active";
    user.subscription.currentPeriodEnd = periodEnd;
    user.subscription.cancelledAt = null;
    await user.save();
    logActivity(req, { action: "subscription_payment", target: user._id, meta: { amount, plan: plan.name, until: periodEnd } });
    res.status(201).json({ success: true, data: payment });
  } catch (error) {
    error.status ? bad(res, error.message, error.status) : fail(res, error);
  }
};

exports.cancelSubscription = async (req, res) => {
  try {
    const user = await findOwner(req.params.ownerId);
    const plan = user.subscription?.plan ? await Plan.findById(user.subscription.plan) : null;
    if (!isPaidPlan(plan)) return bad(res, "Free plans can't be cancelled");
    if (user.subscription.status === "cancelled") return bad(res, "This subscription is already cancelled");
    user.subscription.status = "cancelled";
    user.subscription.cancelledAt = new Date();
    await user.save();
    logActivity(req, { action: "subscription_cancel", target: user._id, meta: { plan: plan.name } });
    res.json({ success: true, data: safeUser(user) });
  } catch (error) {
    error.status ? bad(res, error.message, error.status) : fail(res, error);
  }
};

exports.listSubscriptionPayments = async (req, res) => {
  try {
    const rows = await SubscriptionPayment.find()
      .sort({ paidAt: -1 })
      .limit(300)
      .populate("owner", "name email")
      .populate("recordedBy", "name")
      .lean();
    res.json({ success: true, data: rows });
  } catch (error) {
    fail(res, error);
  }
};

/* ================================================================== */
/* Directories                                                         */
/* ================================================================== */

exports.listProperties = async (req, res) => {
  try {
    const [properties, tenantAgg] = await Promise.all([
      Property.find().populate("owner", "name email deletedAt").sort({ createdAt: -1 }).lean(),
      Tenant.aggregate([
        { $match: { deletedAt: null, status: "active" } },
        { $group: { _id: "$property", tenants: { $sum: 1 }, rent: { $sum: { $ifNull: ["$monthlyRent", 0] } } } },
      ]),
    ]);
    const tmap = Object.fromEntries(tenantAgg.map((t) => [String(t._id), t]));
    res.json({
      success: true,
      data: properties
        .filter((p) => p.owner && !p.owner.deletedAt)
        .map((p) => {
          const t = tmap[String(p._id)] || { tenants: 0, rent: 0 };
          return {
            _id: p._id,
            name: p.name,
            address: p.address,
            type: p.type || "other",
            status: p.status,
            units: p.totalUnits || 0,
            tenants: t.tenants,
            occupancyPct: pct(t.tenants, p.totalUnits || 0),
            rentRoll: t.rent,
            owner: { _id: p.owner._id, name: p.owner.name, email: p.owner.email },
            createdAt: p.createdAt,
          };
        }),
    });
  } catch (error) {
    fail(res, error);
  }
};

exports.listTenants = async (req, res) => {
  try {
    const tenants = await Tenant.find({ deletedAt: null })
      .select("fullName roomNumber monthlyRent status leaseStart leaseEnd moveIn owner property createdAt")
      .populate("owner", "name email deletedAt")
      .populate("property", "name")
      .sort({ createdAt: -1 })
      .lean();
    const today = new Date();
    res.json({
      success: true,
      data: tenants
        .filter((t) => t.owner && !t.owner.deletedAt)
        .map((t) => ({
          _id: t._id,
          name: t.fullName,
          room: t.roomNumber,
          rent: t.monthlyRent || 0,
          status: t.status,
          leaseEnd: t.leaseEnd || null,
          leaseExpired: !!(t.status === "active" && t.leaseEnd && new Date(t.leaseEnd) < today),
          moveIn: t.moveIn || t.leaseStart,
          property: t.property?.name || "—",
          owner: { _id: t.owner._id, name: t.owner.name },
        })),
    });
  } catch (error) {
    fail(res, error);
  }
};

/* ================================================================== */
/* Activity                                                            */
/* ================================================================== */

const ADMIN_ACTIONS = [
  "user_create",
  "user_update",
  "user_status",
  "user_trash",
  "user_restore",
  "tenant_restore",
  "plan_change",
  "subscription_payment",
  "subscription_cancel",
  "plan_create",
  "plan_update",
];

exports.getActivity = async (req, res) => {
  try {
    const limit = Math.min(parseInt(req.query.limit, 10) || 200, 500);
    const q = {};
    if (req.query.action === "admin") q.action = { $in: ADMIN_ACTIONS };
    else if (req.query.action) q.action = req.query.action;
    if (req.query.user && mongoose.isValidObjectId(req.query.user)) q.$or = [{ user: req.query.user }, { target: req.query.user }];
    const [rows, signIns7d, failed7d, impersonations30d, adminChanges30d] = await Promise.all([
      ActivityLog.find(q).sort({ createdAt: -1 }).limit(limit).populate(userPopulate).lean(),
      ActivityLog.countDocuments({ action: "login", createdAt: { $gte: daysAgo(7) } }),
      ActivityLog.countDocuments({ action: "login_failed", createdAt: { $gte: daysAgo(7) } }),
      ActivityLog.countDocuments({ action: "impersonate_start", createdAt: { $gte: daysAgo(30) } }),
      ActivityLog.countDocuments({ action: { $in: ADMIN_ACTIONS }, createdAt: { $gte: daysAgo(30) } }),
    ]);
    res.json({ success: true, data: rows, summary: { signIns7d, failed7d, impersonations30d, adminChanges30d } });
  } catch (error) {
    fail(res, error);
  }
};

/* ================================================================== */
/* Reports                                                             */
/* ================================================================== */

/** Subscription revenue, upgrades and churn. */
exports.getRevenueReport = async (req, res) => {
  try {
    const months = lastNMonths(12);
    const since = months[0].start;
    const [owners, revenueByMonth, byMethod, lifetime, upgrades, cancels, plans, revByPlanRows] = await Promise.all([
      ownersWithSubscriptions(),
      monthlySum(SubscriptionPayment, {}, "paidAt", "amount", since),
      SubscriptionPayment.aggregate([
        { $match: { paidAt: { $gte: since } } },
        { $group: { _id: "$method", total: { $sum: "$amount" }, n: { $sum: 1 } } },
        { $sort: { total: -1 } },
      ]),
      sumField(SubscriptionPayment, {}, "amount"),
      ActivityLog.aggregate([
        { $match: { action: "plan_change", createdAt: { $gte: since }, "meta.toPaid": true, "meta.fromPaid": { $ne: true } } },
        { $group: { _id: monthExpr("createdAt"), n: { $sum: 1 } } },
      ]),
      ActivityLog.aggregate([
        { $match: { action: "subscription_cancel", createdAt: { $gte: since } } },
        { $group: { _id: monthExpr("createdAt"), n: { $sum: 1 } } },
      ]),
      Plan.find().sort({ sortOrder: 1 }).lean(),
      SubscriptionPayment.aggregate([{ $match: { paidAt: { $gte: since } } }, { $group: { _id: "$plan", total: { $sum: "$amount" } } }]),
    ]);
    const upMap = Object.fromEntries(upgrades.map((r) => [r._id, r.n]));
    const cancelMap = Object.fromEntries(cancels.map((r) => [r._id, r.n]));
    const revByPlan = Object.fromEntries(revByPlanRows.map((r) => [String(r._id), r.total]));
    // Paid subscriptions that ran out without renewal count as churn in the month they ended.
    const expiredByMonth = {};
    for (const o of owners) {
      if (o.sub.paid && o.sub.status === "expired" && o.sub.currentPeriodEnd) {
        const k = monthKeyOf(o.sub.currentPeriodEnd);
        expiredByMonth[k] = (expiredByMonth[k] || 0) + 1;
      }
    }

    const paying = owners.filter(isPaying);
    const mrr = owners.reduce((s, o) => s + o.sub.mrr, 0);

    res.json({
      success: true,
      data: {
        kpis: {
          mrr: round(mrr, 0),
          arr: round(mrr * 12, 0),
          arpu: paying.length ? round(mrr / paying.length, 0) : 0,
          payingOwners: paying.length,
          totalOwners: owners.length,
          conversionPct: pct(paying.length, owners.length),
          revenue12m: Object.values(revenueByMonth).reduce((a, b) => a + b, 0),
          lifetime,
          yearlyShare: pct(paying.filter((o) => o.sub.cycle === "yearly").length, paying.length),
        },
        monthly: months.map((m) => ({
          month: m.label,
          revenue: revenueByMonth[m.key] || 0,
          upgrades: upMap[m.key] || 0,
          churned: (cancelMap[m.key] || 0) + (expiredByMonth[m.key] || 0),
        })),
        byPlan: plans.filter(isPaidPlan).map((p) => {
          const subs = paying.filter((o) => String(o.sub.planId) === String(p._id));
          return {
            plan: p.name,
            payingOwners: subs.length,
            mrr: round(subs.reduce((s, o) => s + o.sub.mrr, 0), 0),
            revenue12m: revByPlan[String(p._id)] || 0,
          };
        }),
        byMethod: byMethod.map((m) => ({ method: m._id, total: m.total, count: m.n })),
      },
    });
  } catch (error) {
    fail(res, error);
  }
};

/** How owners adopt and use the product. */
exports.getEngagementReport = async (req, res) => {
  try {
    const months = lastNMonths(12);
    const owners = await ownersWithSubscriptions();
    const ownerIds = owners.map((o) => o._id);
    const total = owners.length;
    const now = Date.now();

    const distinctOwners = (Model, match = {}) => Model.distinct("owner", { owner: { $in: ownerIds }, ...match });
    const [withProperty, withTenant, withPaidRent, withFees, withElectricity, withExpenses, withInventory, loginRows, plans, defaultPlan, propCounts, tenantCounts] =
      await Promise.all([
        distinctOwners(Property),
        distinctOwners(Tenant, { deletedAt: null }),
        distinctOwners(Payment, { status: "paid" }),
        distinctOwners(Fee),
        distinctOwners(Electricity),
        distinctOwners(Expense),
        distinctOwners(Inventory),
        ActivityLog.aggregate([
          { $match: { action: "login", user: { $in: ownerIds }, createdAt: { $gte: months[0].start } } },
          { $group: { _id: monthExpr("createdAt"), signIns: { $sum: 1 }, owners: { $addToSet: "$user" } } },
        ]),
        planMap(),
        getDefaultPlan(),
        countByOwner(Property),
        countByOwner(Tenant, { deletedAt: null, status: "active" }),
      ]);
    const loginMap = Object.fromEntries(loginRows.map((r) => [r._id, r]));

    const segment = { week: 0, month: 0, quiet: 0, dormant: 0, never: 0 };
    for (const o of owners) {
      if (!o.lastActiveAt) segment.never++;
      else {
        const d = (now - new Date(o.lastActiveAt)) / DAY;
        if (d <= 7) segment.week++;
        else if (d <= 30) segment.month++;
        else if (d <= 90) segment.quiet++;
        else segment.dormant++;
      }
    }

    // Owners close to their plan limits: candidates for an upgrade.
    const nearLimit = [];
    for (const o of owners) {
      const applied = ["active", "trial"].includes(o.sub.status) && o.sub.planId ? plans[String(o.sub.planId)] : defaultPlan;
      if (!applied) continue;
      const p = propCounts[String(o._id)] || 0;
      const t = tenantCounts[String(o._id)] || 0;
      const pu = applied.maxProperties ? p / applied.maxProperties : 0;
      const tu = applied.maxTenants ? t / applied.maxTenants : 0;
      if (pu >= 0.8 || tu >= 0.8) {
        nearLimit.push({
          _id: o._id,
          name: o.name,
          email: o.email,
          plan: applied.name,
          properties: p,
          maxProperties: applied.maxProperties,
          tenants: t,
          maxTenants: applied.maxTenants,
          usagePct: round(Math.max(pu, tu) * 100, 0),
        });
      }
    }
    nearLimit.sort((a, b) => b.usagePct - a.usagePct);

    res.json({
      success: true,
      data: {
        totalOwners: total,
        funnel: [
          { step: "Signed up", owners: total },
          { step: "Added a property", owners: withProperty.length },
          { step: "Added a tenant", owners: withTenant.length },
          { step: "Collected rent in the app", owners: withPaidRent.length },
        ],
        adoption: [
          ["Properties", withProperty],
          ["Tenants", withTenant],
          ["Rent collection", withPaidRent],
          ["Fees", withFees],
          ["Electricity billing", withElectricity],
          ["Expenses", withExpenses],
          ["Inventory", withInventory],
        ].map(([feature, ids]) => ({ feature, owners: ids.length, pct: pct(ids.length, total) })),
        segments: [
          { label: "Active this week", owners: segment.week },
          { label: "Active this month", owners: segment.month },
          { label: "Quiet (31–90 days)", owners: segment.quiet },
          { label: "Dormant (90+ days)", owners: segment.dormant },
          { label: "Never signed in", owners: segment.never },
        ],
        signIns: months.map((m) => ({
          month: m.label,
          signIns: loginMap[m.key]?.signIns || 0,
          owners: loginMap[m.key]?.owners.length || 0,
        })),
        nearLimit: nearLimit.slice(0, 20),
      },
    });
  } catch (error) {
    fail(res, error);
  }
};

/** The rental business running on the platform: rent billed vs collected, occupancy, tenant records. */
exports.getPortfolioReport = async (req, res) => {
  try {
    const months = lastNMonths(12);
    const since = months[0].start;
    const now = new Date();
    const monthStart = new Date(now.getFullYear(), now.getMonth(), 1);
    const nextMonthStart = new Date(now.getFullYear(), now.getMonth() + 1, 1);
    const liveOwnerIds = await User.distinct("_id", { role: "owner", deletedAt: null });
    const own = { owner: { $in: liveOwnerIds } };
    const liveTenants = { ...own, deletedAt: null, status: "active" };

    const [
      collectedPay,
      collectedFee,
      collectedElec,
      billed,
      dueThisMonth,
      paidThisMonth,
      overdue,
      properties,
      tenantsByProperty,
      tenantsLive,
      rentRollRow,
      kycCounts,
      ownerRows,
      overdueByOwner,
      propCounts,
    ] = await Promise.all([
      monthlySum(Payment, { ...own, status: "paid" }, "updatedAt", "totalAmount", since),
      monthlySum(Fee, { ...own, status: "paid" }, "updatedAt", "amount", since),
      monthlySum(Electricity, { ...own, status: "paid" }, "updatedAt", "billAmount", since),
      monthlySum(Payment, { ...own, paymentType: "rent" }, "dueDate", "totalAmount", since),
      sumField(Payment, { ...own, paymentType: "rent", dueDate: { $gte: monthStart, $lt: nextMonthStart } }, "totalAmount"),
      sumField(Payment, { ...own, paymentType: "rent", status: "paid", dueDate: { $gte: monthStart, $lt: nextMonthStart } }, "totalAmount"),
      sumField(Payment, { ...own, status: { $in: ["pending", "overdue"] }, dueDate: { $lt: now } }, "totalAmount"),
      Property.find(own).select("type totalUnits status").lean(),
      Tenant.aggregate([{ $match: liveTenants }, { $group: { _id: "$property", n: { $sum: 1 } } }]),
      Tenant.countDocuments(liveTenants),
      Tenant.aggregate([{ $match: liveTenants }, { $group: { _id: null, t: { $sum: { $ifNull: ["$monthlyRent", 0] } } } }]),
      Promise.all(
        [
          ["Aadhaar number", "AadharNo"],
          ["Aadhaar photo", "aadharPhoto.url"],
          ["Tenant photo", "tenantPhoto.url"],
          ["Emergency contact", "emergencyContact.mobile"],
          ["Email address", "email"],
        ].map(async ([label, field]) => ({
          label,
          complete: await Tenant.countDocuments({ ...liveTenants, [field]: { $exists: true, $nin: [null, ""] } }),
        }))
      ),
      Tenant.aggregate([
        { $match: liveTenants },
        { $group: { _id: "$owner", tenants: { $sum: 1 }, rentRoll: { $sum: { $ifNull: ["$monthlyRent", 0] } } } },
        { $sort: { rentRoll: -1 } },
        { $limit: 10 },
        { $lookup: { from: "users", localField: "_id", foreignField: "_id", as: "o" } },
        { $unwind: "$o" },
        { $project: { tenants: 1, rentRoll: 1, name: "$o.name", email: "$o.email" } },
      ]),
      Payment.aggregate([
        { $match: { ...own, status: { $in: ["pending", "overdue"] }, dueDate: { $lt: now } } },
        { $group: { _id: "$owner", total: { $sum: "$totalAmount" } } },
      ]),
      countByOwner(Property, own),
    ]);

    const tByProp = Object.fromEntries(tenantsByProperty.map((t) => [String(t._id), t.n]));
    const byType = {};
    for (const p of properties) {
      const k = p.type || "other";
      byType[k] ||= { type: k, properties: 0, units: 0, tenants: 0 };
      byType[k].properties++;
      byType[k].units += p.totalUnits || 0;
      byType[k].tenants += tByProp[String(p._id)] || 0;
    }
    const units = properties.filter((p) => p.status !== "inactive").reduce((s, p) => s + (p.totalUnits || 0), 0);
    const overdueMap = Object.fromEntries(overdueByOwner.map((r) => [String(r._id), r.total]));

    res.json({
      success: true,
      data: {
        kpis: {
          rentRoll: rentRollRow[0]?.t || 0,
          activeTenants: tenantsLive,
          units,
          occupancyPct: pct(tenantsLive, units),
          dueThisMonth,
          paidThisMonth,
          collectionRatePct: pct(paidThisMonth, dueThisMonth),
          overdue,
        },
        monthly: months.map((m) => ({
          month: m.label,
          billed: billed[m.key] || 0,
          collected: (collectedPay[m.key] || 0) + (collectedFee[m.key] || 0) + (collectedElec[m.key] || 0),
        })),
        byType: Object.values(byType).map((t) => ({ ...t, occupancyPct: pct(t.tenants, t.units) })),
        topOwners: ownerRows.map((r) => ({
          name: r.name,
          email: r.email,
          properties: propCounts[String(r._id)] || 0,
          tenants: r.tenants,
          rentRoll: r.rentRoll,
          overdue: overdueMap[String(r._id)] || 0,
        })),
        kyc: kycCounts.map((k) => ({ ...k, total: tenantsLive, pct: pct(k.complete, tenantsLive) })),
      },
    });
  } catch (error) {
    fail(res, error);
  }
};
