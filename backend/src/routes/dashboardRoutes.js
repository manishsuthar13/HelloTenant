const express = require("express");
const router = express.Router();
const { protect } = require("../middleware/authMiddleware");
const  ownerAccess = require("../middleware/ownerAccess");
const { getDashboardStats } = require("../controllers/dashboardController");

// Dashboard stats
router.get("/stats", protect, ownerAccess, getDashboardStats);


module.exports = router;