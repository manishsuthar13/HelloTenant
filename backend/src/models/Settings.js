const mongoose = require("mongoose");

const settingsSchema = new mongoose.Schema(
  {
    owner: { type: mongoose.Schema.Types.ObjectId, ref: "User" },

    penaltyType: {
      type: String,
      enum: ["per_day", "percentage"],
    },

    penaltyValue: Number,

    gracePeriod: Number,

    maxPenalty: Number,

    electricityRate: Number,

    notifications: {
      email: Boolean,
      sms: Boolean,
      reminderDaysBefore: Number,
    },
  },
  { timestamps: true }
);

module.exports = mongoose.model("Settings", settingsSchema);