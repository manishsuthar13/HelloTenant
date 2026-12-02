const express = require("express");
const router = express.Router();
const {
  loginUser,
  changePassword,
  getMe,
  updateMe,
  listTrash,
  restoreOwnerFromTrash,
  restoreTenantFromTrash,
  stopImpersonation,
  getMyPlan,
} = require("../controllers/authController");

const { protect, adminOnly } = require("../middleware/authMiddleware");

// Login
router.post("/login", loginUser);

// Recycle bin (admin)
router.get("/bin", protect, adminOnly, listTrash);
router.post("/bin/restore-owner/:id", protect, adminOnly, restoreOwnerFromTrash);
router.post("/bin/restore-tenant/:id", protect, adminOnly, restoreTenantFromTrash);

// User changes own password
router.post("/change-password", protect, changePassword);

// Profile
router.get("/me", protect, getMe);
router.put("/me", protect, updateMe);
router.get("/plan", protect, getMyPlan);

// End impersonation (called with the impersonation token)
router.post("/impersonation/stop", protect, stopImpersonation);

module.exports = router;
