const mongoose = require("mongoose");

/**
 * Audit trail of security-relevant and admin actions.
 * Kept for 180 days.
 */
const activityLogSchema = new mongoose.Schema(
  {
    /** The account the action happened as (or was attempted on, for failed logins). */
    user: { type: mongoose.Schema.Types.ObjectId, ref: "User", index: true },
    /** Set when an admin performed the action while impersonating `user`. */
    impersonatedBy: { type: mongoose.Schema.Types.ObjectId, ref: "User" },
    /** The account an admin action was performed on (e.g. impersonated or edited user). */
    target: { type: mongoose.Schema.Types.ObjectId, ref: "User" },
    action: {
      type: String,
      required: true,
      index: true,
      enum: [
        "login",
        "login_failed",
        "impersonate_start",
        "impersonate_stop",
        "user_create",
        "user_update",
        "user_status",
        "user_trash",
        "user_restore",
        "tenant_restore",
        "password_change",
        "plan_change",
        "subscription_payment",
        "subscription_cancel",
        "plan_create",
        "plan_update",
      ],
    },
    email: String,
    meta: { type: mongoose.Schema.Types.Mixed },
    ip: String,
    userAgent: String,
    createdAt: { type: Date, default: Date.now, expires: 60 * 60 * 24 * 180 },
  },
  { versionKey: false }
);

activityLogSchema.index({ createdAt: -1 });

module.exports = mongoose.model("ActivityLog", activityLogSchema);
