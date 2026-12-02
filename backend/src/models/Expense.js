const mongoose = require("mongoose");

const expenseSchema = new mongoose.Schema(
  {
    owner: { type: mongoose.Schema.Types.ObjectId, ref: "User" },

    property: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Property",
    },

    description: String,

    category: {
      type: String,
      enum: ["Maintenance","Utilities","Taxes","Insurance","Repairs","Supply","Electricity", "Other"]
    },

    amount: {
      type: Number,
      required: true
    },

    date: {
      type: Date,
      default: Date.now
    },

    paymentMethod: {
      type: String,
      enum: ["Cash","UPI","Net banking","Cheque"]
    },

    Receipt: {
      url: {
        type: String
      },
      public_id: {
        type: String
      }
    }  },
  { timestamps: true }
);

module.exports = mongoose.model("Expense", expenseSchema);