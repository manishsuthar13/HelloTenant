const express = require("express");
const router = express.Router();
const { protect } = require("../middleware/authMiddleware");
const  ownerAccess = require("../middleware/ownerAccess");
const {
  getNotifications,
  markAsRead
} = require("../controllers/notificationController");

router.route("/")
  .get(protect, ownerAccess, getNotifications);

router.put("/read", protect, ownerAccess, markAsRead);

module.exports = router;