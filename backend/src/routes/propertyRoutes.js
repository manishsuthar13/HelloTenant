const express = require("express");
const router = express.Router();
const { enforceLimit } = require("../utils/subscription");
const { protect } = require("../middleware/authMiddleware");
const ownerAccess = require("../middleware/ownerAccess");
const {
  createProperty,
  getProperties,
  updateProperty,
  deleteProperty
} = require("../controllers/propertyController");

router.route("/")
  .post(protect, ownerAccess, enforceLimit("properties"), createProperty)
  .get(protect, ownerAccess, getProperties);

router.route("/:id")
  .put(protect, ownerAccess, updateProperty)
  .delete(protect, ownerAccess, deleteProperty);

module.exports = router;