const mongoose = require("mongoose")

const paymentSchema = new mongoose.Schema(
    {
      owner: {
        type: mongoose.Schema.Types.ObjectId,
        ref: "User",
        required: true,
        index: true,
      },
  
      tenant: {
        type: mongoose.Schema.Types.ObjectId,
        ref: "Tenant",
      },

      /**
       * Snapshot for owner income retention.
       * Paid rows must remain readable even if tenant is later deleted.
       */
      tenantSnapshot: {
        fullName: { type: String, default: "" },
        roomNumber: { type: String, default: "" },
      },
  
      paymentType: {
        type: String,
        enum: ["rent", "deposite", "maintenance", "electricity", "otherfee"]
      },

      amount: {
        type: Number,
        required: true
      },

      penaltyAmount: {
        type: Number,
        default: 0,
      },

      totalAmount: {
        type: Number,
        default: 0,
      },

      overdueDays: {
        type: Number,
        default: 0,
      },

      dueDate: Date,
  
      status: {
        type: String,
        enum: ["pending", "paid", "overdue"],
        default: "pending",
      },

      paymentMethod: {
        type: String,
        enum: ["cash", "upi", "netBanking", "cheque"]
      }
    },
    { timestamps: true }
  );

paymentSchema.pre("save", function applyTotals(next) {
  const base = Number(this.amount || 0);
  const penalty = Number(this.penaltyAmount || 0);
  this.totalAmount = base + penalty;
  next();
});

  module.exports = mongoose.model("Payment", paymentSchema)