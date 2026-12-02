const mongoose = require("mongoose");

/** A subscription plan owners can be on. Prices are in INR. `null` limits mean unlimited. */
const planSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true },
    description: { type: String, default: "" },
    monthlyPrice: { type: Number, default: 0, min: 0 },
    yearlyPrice: { type: Number, default: 0, min: 0 },
    maxProperties: { type: Number, default: null },
    maxTenants: { type: Number, default: null },
    features: [{ type: String }],
    /** The free plan owners fall back to when a paid plan lapses. Exactly one plan has this. */
    isDefault: { type: Boolean, default: false },
    /** Archived plans keep existing subscribers but can't be chosen for new ones. */
    isActive: { type: Boolean, default: true },
    sortOrder: { type: Number, default: 0 },
  },
  { timestamps: true }
);

module.exports = mongoose.model("Plan", planSchema);
