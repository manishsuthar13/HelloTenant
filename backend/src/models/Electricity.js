const mongoose = require("mongoose");

const electricitySchema = new mongoose.Schema(
  {
    owner: { type: mongoose.Schema.Types.ObjectId, ref: "User" },

    tenant: { type: mongoose.Schema.Types.ObjectId, ref: "Tenant" },

    previousReading: {
      type: Number,
      default: 0
    },
    currentReading: Number,

    ratePerUnit: Number,

    consumption: {
      type: Number,
      default: 0,
    },

    billAmount: {
      type: Number,
      default: 0,
    },

    status: {
      type: String,
      enum: ["paid", "unpaid"],
      default: "unpaid",
      index: true,
    }
  },
  { timestamps: true }
);

module.exports = mongoose.model("Electricity", electricitySchema);