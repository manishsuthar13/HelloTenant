const mongoose = require("mongoose");

const userSchema = new mongoose.Schema({
  name: {
    type: String,
    required: true
  },

  email: {
    type: String,
    required: true,
    unique: true
  },

  password: {
    type: String,
    required: true
  },
  
  isActive: {
    type: Boolean,
    default: true
  },
  createdBy: {
    type: mongoose.Schema.Types.ObjectId,
    ref: "User", // admin who created owner
  },

  role: {
    type: String,
    enum: ["admin", "owner"],
    default: "owner"
  },

  /** Owners only: the plan they're on and the period it's paid until. */
  subscription: {
    plan: { type: mongoose.Schema.Types.ObjectId, ref: "Plan", default: null },
    cycle: { type: String, enum: ["monthly", "yearly"], default: "monthly" },
    status: { type: String, enum: ["active", "trial", "cancelled"], default: "active" },
    /** Price agreed for one cycle (snapshot, so later plan price changes don't affect it). */
    price: { type: Number, default: 0 },
    startedAt: { type: Date, default: null },
    /** End of the paid/trial period. null for free plans (never expires). */
    currentPeriodEnd: { type: Date, default: null },
    cancelledAt: { type: Date, default: null },
  },

  lastLoginAt: { type: Date, default: null },
  /** Last authenticated request made by this user themselves (throttled to once a minute). */
  lastActiveAt: { type: Date, default: null },
  loginCount: { type: Number, default: 0 },

  /** Soft-delete: set when moved to admin recycle bin; purged after TRASH_RETENTION_DAYS */
  deletedAt: {
    type: Date,
    default: null,
    index: true,
  },

}, { timestamps: true });

module.exports = mongoose.model("User", userSchema);