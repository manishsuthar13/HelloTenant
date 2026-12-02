const User = require("../models/User");
const Tenant = require("../models/Tenant");
const bcrypt = require("bcryptjs");
const jwt = require("jsonwebtoken");
const { daysLeftInTrash } = require("../utils/trashConstants");
const { purgeExpiredTrash } = require("../utils/trashPurge");
const { logActivity } = require("../utils/activity");

// Generate Token
const generateToken = (id, role) => {
  return jwt.sign({ id, role }, process.env.JWT_SECRET, {
    expiresIn: "7d",
  });
};

// LOGIN
exports.loginUser = async (req, res) => {
  const { email, password } = req.body;

  try {
    const raw = String(email || "").trim();
    const user = await User.findOne({ email: { $in: [raw, raw.toLowerCase()] } });

    if (!user) {
      logActivity(req, { action: "login_failed", email, meta: { reason: "unknown_email" } });
      return res.status(400).json({ message: "User not found" });
    }

    const isMatch = await bcrypt.compare(password, user.password);

    if (!isMatch) {
      logActivity(req, { action: "login_failed", user: user._id, email, meta: { reason: "bad_password" } });
      return res.status(400).json({ message: "Invalid credentials" });
    }

    if (user.deletedAt) {
      return res.status(403).json({ message: "Account not found." });
    }

    if (user.isActive === false) {
      return res.status(403).json({ message: "Account is deactivated" });
    }

    const now = new Date();
    await User.updateOne(
      { _id: user._id },
      { $set: { lastLoginAt: now, lastActiveAt: now }, $inc: { loginCount: 1 } }
    );
    logActivity(req, { action: "login", user: user._id, email: user.email });

    res.json({
      _id: user._id,
      name: user.name,
      email: user.email,
      role: user.role,
      token: generateToken(user._id, user.role),
      message:"Login successful"
    });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

exports.listTrash = async (req, res) => {
  try {
    await purgeExpiredTrash();

    const owners = await User.find({ role: "owner", deletedAt: { $ne: null } })
      .select("-password")
      .sort({ deletedAt: -1 });

    const tenants = await Tenant.find({ deletedAt: { $ne: null } })
      .populate("owner", "name email")
      .populate("property", "name")
      .sort({ deletedAt: -1 });

    const mapOwner = (o) => ({
      ...o.toObject(),
      itemType: "owner",
      daysLeftInTrash: daysLeftInTrash(o.deletedAt),
    });
    const mapTenant = (t) => ({
      ...t.toObject(),
      itemType: "tenant",
      daysLeftInTrash: daysLeftInTrash(t.deletedAt),
    });

    res.json({
      success: true,
      data: {
        owners: owners.map(mapOwner),
        tenants: tenants.map(mapTenant),
      },
    });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

exports.restoreOwnerFromTrash = async (req, res) => {
  try {
    const owner = await User.findOne({
      _id: req.params.id,
      role: "owner",
      deletedAt: { $ne: null },
    });
    if (!owner) {
      return res.status(404).json({ success: false, message: "Trashed owner not found" });
    }
    owner.deletedAt = null;
    owner.isActive = true;
    await owner.save();
    logActivity(req, { action: "user_restore", target: owner._id });
    const safe = owner.toObject();
    delete safe.password;
    res.json({ success: true, data: safe });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

exports.restoreTenantFromTrash = async (req, res) => {
  try {
    const tenant = await Tenant.findOne({
      _id: req.params.id,
      deletedAt: { $ne: null },
    });
    if (!tenant) {
      return res.status(404).json({ success: false, message: "Trashed tenant not found" });
    }
    tenant.deletedAt = null;
    await tenant.save();
    logActivity(req, { action: "tenant_restore", meta: { tenantId: tenant._id, name: tenant.fullName } });
    res.json({ success: true, data: tenant });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

exports.changePassword = async (req, res) => {
  const { currentPassword, newPassword } = req.body;

  try {
    if (req.impersonator) {
      return res.status(403).json({
        message: "You can't change this user's password while impersonating. Use Users > Edit instead.",
      });
    }
    if (!currentPassword || !newPassword) {
      return res.status(400).json({ message: "Missing password fields" });
    }

    const user = await User.findById(req.user._id);
    if (!user) {
      return res.status(404).json({ message: "User not found" });
    }

    const isMatch = await bcrypt.compare(currentPassword, user.password);
    if (!isMatch) {
      return res.status(400).json({ message: "Invalid current password" });
    }

    const salt = await bcrypt.genSalt(10);
    user.password = await bcrypt.hash(newPassword, salt);
    await user.save();
    logActivity(req, { action: "password_change" });

    res.json({ success: true, message: "Password changed successfully" });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

exports.getMe = async (req, res) => {
  res.json({
    success: true,
    data: req.user,
    impersonatedBy: req.impersonator
      ? { _id: req.impersonator._id, name: req.impersonator.name, email: req.impersonator.email }
      : null,
  });
};

/** Owner's current plan, its limits and how much of them is used. */
exports.getMyPlan = async (req, res) => {
  try {
    if (req.user.role !== "owner") return res.json({ success: true, data: null });
    const { resolveOwnerPlan, usageFor, effectiveStatus, daysLeft } = require("../utils/subscription");
    const Plan = require("../models/Plan");
    const sub = req.user.subscription || {};
    const subscribed = sub.plan ? await Plan.findById(sub.plan).lean() : null;
    const { plan: applied, fallback } = await resolveOwnerPlan(req.user);
    const usage = await usageFor(req.user._id);
    res.json({
      success: true,
      data: {
        plan: subscribed && { _id: subscribed._id, name: subscribed.name, features: subscribed.features },
        status: effectiveStatus(sub, subscribed),
        cycle: sub.cycle,
        price: sub.price,
        currentPeriodEnd: sub.currentPeriodEnd,
        daysLeft: daysLeft(sub),
        appliedPlan: applied && { name: applied.name, maxProperties: applied.maxProperties, maxTenants: applied.maxTenants },
        fallback,
        usage,
      },
    });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

/** End an impersonation session (called with the impersonation token). The client restores the admin token. */
exports.stopImpersonation = async (req, res) => {
  if (!req.impersonator) {
    return res.status(400).json({ success: false, message: "Not impersonating" });
  }
  await logActivity(req, {
    action: "impersonate_stop",
    user: req.impersonator._id,
    target: req.user._id,
  });
  res.json({ success: true });
};

exports.updateMe = async (req, res) => {
  try {
    const { name, email } = req.body;

    const update = {};
    if (typeof name === "string") update.name = name.trim();
    if (typeof email === "string") update.email = email.trim().toLowerCase();

    if (update.email) {
      const exists = await User.findOne({ email: update.email, _id: { $ne: req.user._id } });
      if (exists) {
        return res.status(400).json({ message: "Email already in use" });
      }
    }

    const user = await User.findByIdAndUpdate(req.user._id, update, { new: true }).select("-password");
    res.json({ success: true, data: user });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};