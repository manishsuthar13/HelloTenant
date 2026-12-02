const express = require("express");
const router = express.Router();
const { protect } = require("../middleware/authMiddleware");
const  ownerAccess = require("../middleware/ownerAccess");
const { addReading, getReadings, updateReading } = require("../controllers/electricityController");

router.route("/")
  .post(protect, ownerAccess, addReading)
  .get(protect, ownerAccess, getReadings);

router.put("/:id", protect, ownerAccess, updateReading);

module.exports = router;