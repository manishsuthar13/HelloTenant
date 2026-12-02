const express = require("express");
const router = express.Router();
const { protect } = require("../middleware/authMiddleware");
const  ownerAccess = require("../middleware/ownerAccess");
const {
  generateMonthlyRents,
  getPayments,
  updatePaymentStatus
} = require("../controllers/paymentController");

router.post("/generate", protect, ownerAccess, generateMonthlyRents);
router.get("/", protect, ownerAccess, getPayments);
router.put("/:id/status", protect, ownerAccess, updatePaymentStatus);

module.exports = router;