const mongoose = require("mongoose");

/** A payment an owner made to the platform for their subscription (recorded by an admin). */
const subscriptionPaymentSchema = new mongoose.Schema(
  {
    owner: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true, index: true },
    plan: { type: mongoose.Schema.Types.ObjectId, ref: "Plan" },
    planName: String,
    cycle: { type: String, enum: ["monthly", "yearly"] },
    amount: { type: Number, required: true, min: 0 },
    method: { type: String, enum: ["upi", "bank_transfer", "cash", "card", "cheque", "other"], default: "upi" },
    reference: String,
    note: String,
    paidAt: { type: Date, default: Date.now, index: true },
    periodStart: Date,
    periodEnd: Date,
    recordedBy: { type: mongoose.Schema.Types.ObjectId, ref: "User" },
  },
  { timestamps: true }
);

module.exports = mongoose.model("SubscriptionPayment", subscriptionPaymentSchema);
