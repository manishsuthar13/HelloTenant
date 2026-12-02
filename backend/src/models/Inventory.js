const mongoose = require("mongoose");

const inventorySchema = new mongoose.Schema(
  {
    owner: { type: mongoose.Schema.Types.ObjectId, ref: "User" },

    itemName: {
      type: String,
      required: true
    },

    category: {
      type: String,
      enum: ["grocery", "cleaning", "maintenance", "other"],
      default: "grocery"
    },

    unit: {
      type: String,
      enum: ["kg", "litre", "pcs", "packet"],
    },

    quantity: Number,

    minStockAlert: Number,
  },
  { timestamps: true }
);

module.exports = mongoose.model("Inventory", inventorySchema);