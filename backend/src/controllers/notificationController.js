const Notification = require("../models/Notification");
const getOwnerId = require("../utils/getOwnerId");

exports.getNotifications = async (req, res) => {
  try {
    const ownerId = getOwnerId(req);
    const notifications = await Notification.find({ owner: ownerId })
      .sort({ createdAt: -1 })
      .limit(50);
    res.json({ success: true, data: notifications });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

exports.markAsRead = async (req, res) => {
  try {
    const ownerId = getOwnerId(req);
    await Notification.updateMany(
      { _id: { $in: req.body.ids }, owner: ownerId },
      { isRead: true }
    );
    res.json({ success: true, message: "Marked as read" });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};