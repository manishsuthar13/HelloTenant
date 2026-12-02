const express = require("express");
const router = express.Router();
const { protect } = require("../middleware/authMiddleware");
const  ownerAccess = require("../middleware/ownerAccess");
const { upload, uploadToCloudinary } = require("../middleware/uploadMiddleware");
const { addExpense, getExpenses, updateExpense, deleteExpense } = require("../controllers/expenseController");

router.post("/", 
  protect, 
  ownerAccess, 
  upload.single("receipt"),
  uploadToCloudinary,
  addExpense
);

router.get("/", protect, ownerAccess, getExpenses);

router.put("/:id",
  protect,
  ownerAccess,
  upload.single("receipt"),
  uploadToCloudinary,
  updateExpense
);

router.delete("/:id", protect, ownerAccess, deleteExpense);

module.exports = router;