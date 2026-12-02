/**
 * Payments, fees, electricity rows tied to an inactive tenant are hidden
 * if their due / created time is strictly after inactiveSince.
 */

function paymentVisibleForTenant(tenant, dueDate) {
  if (!tenant || tenant.deletedAt) return false;
  if (tenant.status !== "inactive" || !tenant.inactiveSince) return true;
  const cutoff = new Date(tenant.inactiveSince);
  return new Date(dueDate) <= cutoff;
}

function feeVisibleForTenant(tenant, dueDate) {
  return paymentVisibleForTenant(tenant, dueDate);
}

function electricityVisibleForTenant(tenant, createdAt) {
  if (!tenant || tenant.deletedAt) return false;
  if (tenant.status !== "inactive" || !tenant.inactiveSince) return true;
  const cutoff = new Date(tenant.inactiveSince);
  return new Date(createdAt) <= cutoff;
}

module.exports = {
  paymentVisibleForTenant,
  feeVisibleForTenant,
  electricityVisibleForTenant,
};
