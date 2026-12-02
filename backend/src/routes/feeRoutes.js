const express = require("express");
const router = express.Router();
const { protect } = require("../middleware/authMiddleware");
const  ownerAccess = require("../middleware/ownerAccess");
const { addFee, getFees, updateFeeStatus } = require("../controllers/feeController");

router.route("/")
  .post(protect, ownerAccess, addFee)
  .get(protect, ownerAccess, getFees);

router.put("/:id/status", protect, ownerAccess, updateFeeStatus);

module.exports = router;