const User = require("../models/User");
const Tenant = require("../models/Tenant");
const Property = require("../models/Property");
const Payment = require("../models/Payment");
const Fee = require("../models/Fee");
const Expense = require("../models/Expense");
const Electricity = require("../models/Electricity");
const Inventory = require("../models/Inventory");
const Settings = require("../models/Settings");
const Notification = require("../models/Notification");
const { TRASH_RETENTION_MS } = require("./trashConstants");

/**
 * Permanently remove owner and all linked data (after recycle-bin retention).
 */
async function purgeOwnerById(ownerId) {
  const id = ownerId.toString();
  await Promise.all([
    Payment.deleteMany({ owner: id }),
    Fee.deleteMany({ owner: id }),
    Expense.deleteMany({ owner: id }),
    Electricity.deleteMany({ owner: id }),
    Inventory.deleteMany({ owner: id }),
    Notification.deleteMany({ owner: id }),
    Settings.deleteMany({ owner: id }),
    Tenant.deleteMany({ owner: id }),
    Property.deleteMany({ owner: id }),
  ]);
  await User.deleteOne({ _id: id, role: "owner" });
}

/**
 * Permanently remove tenant and their billing rows.
 */
async function purgeTenantById(tenantId) {
  const id = tenantId.toString();
  await Promise.all([
    Payment.deleteMany({ tenant: id }),
    Fee.deleteMany({ tenant: id }),
    Electricity.deleteMany({ tenant: id }),
  ]);
  await Tenant.deleteOne({ _id: id });
}

/**
 * Delete every owner/tenant whose deletedAt is older than retention window.
 */
async function purgeExpiredTrash() {
  const cutoff = new Date(Date.now() - TRASH_RETENTION_MS);

  const expiredOwners = await User.find({
    role: "owner",
    deletedAt: { $ne: null, $lte: cutoff },
  }).select("_id");

  for (const u of expiredOwners) {
    await purgeOwnerById(u._id);
  }

  const expiredTenants = await Tenant.find({
    deletedAt: { $ne: null, $lte: cutoff },
  }).select("_id");

  for (const t of expiredTenants) {
    await purgeTenantById(t._id);
  }

  return {
    purgedOwners: expiredOwners.length,
    purgedTenants: expiredTenants.length,
  };
}

module.exports = { purgeExpiredTrash, purgeOwnerById, purgeTenantById };
