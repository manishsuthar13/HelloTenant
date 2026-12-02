const jwt = require("jsonwebtoken");
const User = require("../models/User");

const ACTIVE_TOUCH_MS = 60 * 1000;

const isUsable = (u) => u && u.isActive !== false && !u.deletedAt;

// Protect Route
exports.protect = async (req, res, next) => {
  if (!req.headers.authorization?.startsWith("Bearer")) {
    return res.status(401).json({ message: "No token" });
  }

  const token = req.headers.authorization.split(" ")[1];

  try {
    const decoded = jwt.verify(token, process.env.JWT_SECRET);

    const user = await User.findById(decoded.id).select("-password");
    if (!isUsable(user)) {
      return res.status(401).json({ message: "User inactive or not found" });
    }

    // Impersonation token: issued to an admin, acting as `user`.
    if (decoded.imp) {
      const admin = await User.findById(decoded.imp).select("-password");
      if (!isUsable(admin) || admin.role !== "admin") {
        return res.status(401).json({ message: "Impersonation session is no longer valid" });
      }
      req.impersonator = admin;
    } else if (!user.lastActiveAt || Date.now() - user.lastActiveAt.getTime() > ACTIVE_TOUCH_MS) {
      // Track real activity only (not admin impersonation).
      User.updateOne({ _id: user._id }, { lastActiveAt: new Date() }).catch(() => {});
    }

    req.user = user;
    return next();
  } catch (error) {
    return res.status(401).json({ message: "Not authorized" });
  }
};

// Admin Only
exports.adminOnly = (req, res, next) => {
  if (req.user && req.user.role === "admin") {
    next();
  } else {
    res.status(403).json({ message: "Admin access only" });
  }
};

// Actions an admin must perform as themselves, not while impersonating
exports.notImpersonating = (req, res, next) => {
  if (req.impersonator) {
    return res.status(403).json({ message: "Not allowed while impersonating. Return to your admin account first." });
  }
  next();
};
