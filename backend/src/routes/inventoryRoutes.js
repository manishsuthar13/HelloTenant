const express = require("express");
const router = express.Router();
const { protect } = require("../middleware/authMiddleware");
const  ownerAccess = require("../middleware/ownerAccess");
const {
  addItem,
  getInventory,
  updateInventory,
  deleteInventory
} = require("../controllers/inventoryController");

router.route("/")
  .post(protect, ownerAccess, addItem)
  .get(protect, ownerAccess, getInventory);

router.put("/:id", protect, ownerAccess, updateInventory);
router.delete("/:id", protect, ownerAccess, deleteInventory);

module.exports = router;