const express = require("express");
const router = express.Router();
const { protect } = require("../middleware/authMiddleware");
const ownerAccess = require("../middleware/ownerAccess");
const { getSettings, updateSettings } = require("../controllers/settingsController");

router.get("/", protect, ownerAccess, getSettings);
router.put("/", protect, ownerAccess, updateSettings);

module.exports = router;