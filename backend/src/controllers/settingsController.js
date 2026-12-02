const Settings = require("../models/Settings");
const getOwnerId = require("../utils/getOwnerId");

exports.getSettings = async (req, res) => {
  try {
    const ownerId = getOwnerId(req);
    let settings = await Settings.findOne({ owner: ownerId });

    if (!settings) {
      // Create default settings
      settings = await Settings.create({
        owner: ownerId,
        penaltyType: "per_day",
        penaltyValue: 10, // ₹10/day
        gracePeriod: 5,
        electricityRate: 8, // ₹8/unit
        notifications: { email: false, sms: false, reminderDaysBefore: 2 }
      });
    }

    res.json({ success: true, data: settings });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

exports.updateSettings = async (req, res) => {
  try {
    const ownerId = getOwnerId(req);
    const settings = await Settings.findOneAndUpdate(
      { owner: ownerId },
      req.body,
      { new: true, upsert: true }
    );

    res.json({ success: true, data: settings });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};