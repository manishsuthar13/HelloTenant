const mongoose = require("mongoose");

const feeSchema = new mongoose.Schema(
  {
    owner: { type: mongoose.Schema.Types.ObjectId, ref: "User" },

    tenant: { type: mongoose.Schema.Types.ObjectId, ref: "Tenant" },

    feeType: {
      type: String,
      // Keep backwards-compatible values while matching UI labels
      enum: [
        "Joining Fee",
        "Aana Jaana Entry",
        "Aana Jaana Exit",
        "Late Payment Fee",
        "Maintenance Fee",
        "Utility Charge",
        "Custom",

        // legacy values
        "Joning Fee",
        "joning fee",
        "aana jaana entry",
        "aana jaana exit",
        "late payment fee",
        "maintenance",
        "utility",
        "other",
      ]
    },

    amount: {
      type: Number,
      required: true
    },

    dueDate: {
      type: Date,
      default: Date.now
    },

    status: { 
      type: String,
      enum: ["pending", "paid", "overdue"],
      default: "pending"
    },

    paymentMethod: {
      type: String,
      enum: ["cash", "upi", "netBanking", "cheque"]
    },

    description: {
      type: String
    }
  },
  { timestamps: true }
);

module.exports = mongoose.model("Fee", feeSchema);