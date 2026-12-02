const ActivityLog = require("../models/ActivityLog");

/** Record an audit event. Never throws — logging must not break the request. */
function logActivity(req, { action, user, target, email, meta }) {
  return ActivityLog.create({
    action,
    user: user ?? req.user?._id,
    impersonatedBy: req.impersonator?._id,
    target,
    email,
    meta,
    ip: req.ip,
    userAgent: req.get?.("user-agent"),
  }).catch((e) => console.error("activity log:", e.message));
}

module.exports = { logActivity };
