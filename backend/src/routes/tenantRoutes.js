const express = require("express");
const router = express.Router();
const { enforceLimit } = require("../utils/subscription");
const { protect } = require("../middleware/authMiddleware");
const  ownerAccess = require("../middleware/ownerAccess");
const { upload, uploadToCloudinary } = require("../middleware/uploadMiddleware");
const {
  createTenant,
  getTenants,
  updateTenant,
  deleteTenant
} = require("../controllers/tenantController");

// File upload for tenant photos
router.post("/", 
  protect, 
  ownerAccess, 
  enforceLimit("tenants"),
  upload.fields([
    { name: 'tenantPhoto', maxCount: 1 },
    { name: 'aadharPhoto', maxCount: 1 }
  ]),
  uploadToCloudinary,
  createTenant
);

router.route("/")
  .get(protect, ownerAccess, getTenants);

router.route("/:id")
  .put(
    protect,
    ownerAccess,
    upload.fields([
      { name: "tenantPhoto", maxCount: 1 },
      { name: "aadharPhoto", maxCount: 1 },
    ]),
    uploadToCloudinary,
    updateTenant
  )
  .delete(protect, ownerAccess, deleteTenant);

module.exports = router;