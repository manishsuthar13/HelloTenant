const mongoose = require("mongoose");
const Plan = require("../models/Plan");
const User = require("../models/User");
const Property = require("../models/Property");
const Tenant = require("../models/Tenant");

const DAY = 24 * 60 * 60 * 1000;

const DEFAULT_PLANS = [
  {
    name: "Free",
    description: "For individual landlords getting started.",
    monthlyPrice: 0,
    yearlyPrice: 0,
    maxProperties: 1,
    maxTenants: 10,
    features: ["Rent, fee & expense tracking", "Tenant records", "Dashboard & reports"],
    isDefault: true,
    sortOrder: 0,
  },
  {
    name: "Basic",
    description: "For growing owners with a few buildings.",
    monthlyPrice: 499,
    yearlyPrice: 4990,
    maxProperties: 3,
    maxTenants: 60,
    features: ["Everything in Free", "Electricity sub-meter billing", "Inventory management", "PDF receipts"],
    sortOrder: 1,
  },
  {
    name: "Pro",
    description: "For PG operators and multi-property businesses.",
    monthlyPrice: 1499,
    yearlyPrice: 14990,
    maxProperties: null,
    maxTenants: null,
    features: ["Everything in Basic", "Best for PGs & multiple buildings", "Priority support"],
    sortOrder: 2,
  },
];

const isPaidPlan = (plan) => !!plan && (plan.monthlyPrice > 0 || plan.yearlyPrice > 0);

const priceFor = (plan, cycle) => (cycle === "yearly" ? plan.yearlyPrice : plan.monthlyPrice) || 0;

/** Add one billing cycle to a date. */
function addCycle(date, cycle) {
  const d = new Date(date);
  if (cycle === "yearly") d.setFullYear(d.getFullYear() + 1);
  else d.setMonth(d.getMonth() + 1);
  return d;
}

/**
 * The status that actually applies right now:
 * active | trial | expired | cancelled | none
 */
function effectiveStatus(sub, plan, now = new Date()) {
  if (!sub?.plan || !plan) return "none";
  if (sub.status === "cancelled") return "cancelled";
  if (!isPaidPlan(plan) && sub.status !== "trial") return "active";
  if (sub.currentPeriodEnd && new Date(sub.currentPeriodEnd) < now) return "expired";
  return sub.status;
}

/** Monthly recurring value of a subscription (0 unless it is a live paid one). */
function monthlyValue(sub, plan, now = new Date()) {
  const st = effectiveStatus(sub, plan, now);
  if (st !== "active" || !isPaidPlan(plan)) return 0;
  const price = Number(sub.price || 0);
  return sub.cycle === "yearly" ? price / 12 : price;
}

const daysLeft = (sub, now = new Date()) =>
  sub?.currentPeriodEnd ? Math.ceil((new Date(sub.currentPeriodEnd) - now) / DAY) : null;

async function getDefaultPlan() {
  return (await Plan.findOne({ isDefault: true })) || (await Plan.findOne().sort({ sortOrder: 1 }));
}

/** The plan whose limits apply to an owner (falls back to the free plan when theirs lapsed). */
async function resolveOwnerPlan(owner) {
  const plan = owner.subscription?.plan ? await Plan.findById(owner.subscription.plan) : null;
  const status = effectiveStatus(owner.subscription, plan);
  if (plan && (status === "active" || status === "trial")) return { plan, status, fallback: false };
  return { plan: await getDefaultPlan(), status, fallback: true, originalPlan: plan };
}

async function usageFor(ownerId) {
  const [properties, tenants] = await Promise.all([
    Property.countDocuments({ owner: ownerId }),
    Tenant.countDocuments({ owner: ownerId, deletedAt: null, status: "active" }),
  ]);
  return { properties, tenants };
}

/** Middleware factory: block creating more properties/tenants than the owner's plan allows. */
const enforceLimit = (kind) => async (req, res, next) => {
  try {
    const { plan } = await resolveOwnerPlan(req.user);
    const limit = kind === "properties" ? plan?.maxProperties : plan?.maxTenants;
    if (limit === null || limit === undefined) return next();
    const usage = await usageFor(req.user._id);
    if (usage[kind] >= limit) {
      const noun = kind === "properties" ? (limit === 1 ? "property" : "properties") : limit === 1 ? "active tenant" : "active tenants";
      return res.status(403).json({
        success: false,
        code: "PLAN_LIMIT",
        message: `Your ${plan.name} plan allows ${limit} ${noun}. Contact HelloTenant support to upgrade your plan.`,
      });
    }
    next();
  } catch (error) {
    next(error);
  }
};

/** Run once at startup: seed plans, give every owner a plan, drop the old request log. */
async function runSubscriptionMigrations() {
  if ((await Plan.countDocuments()) === 0) {
    await Plan.insertMany(DEFAULT_PLANS);
    console.log("Seeded default plans: Free, Basic, Pro");
  }
  const free = await getDefaultPlan();
  const res = await User.updateMany(
    { role: "owner", $or: [{ "subscription.plan": null }, { "subscription.plan": { $exists: false } }] },
    [
      {
        $set: {
          subscription: {
            plan: free._id,
            cycle: "monthly",
            status: "active",
            price: 0,
            startedAt: "$createdAt",
            currentPeriodEnd: null,
            cancelledAt: null,
          },
        },
      },
    ],
    { updatePipeline: true }
  );
  if (res.modifiedCount) console.log(`Assigned the ${free.name} plan to ${res.modifiedCount} owner(s)`);

  // Limits are shown from maxProperties/maxTenants; drop limit lines from the old seeded feature text.
  const limitLine = /^(\d+ propert(y|ies)|up to \d+ (properties|tenants)|unlimited (properties|tenants))$/i;
  for (const p of await Plan.find({ features: { $elemMatch: { $regex: limitLine } } })) {
    p.features = p.features.filter((f) => !limitLine.test(f));
    await p.save();
  }

  // Request logs were removed from the product.
  await mongoose.connection.db.dropCollection("requestlogs").catch(() => {});
}

module.exports = {
  DEFAULT_PLANS,
  isPaidPlan,
  priceFor,
  addCycle,
  effectiveStatus,
  monthlyValue,
  daysLeft,
  getDefaultPlan,
  resolveOwnerPlan,
  usageFor,
  enforceLimit,
  runSubscriptionMigrations,
};
