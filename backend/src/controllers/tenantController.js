const Tenant = require("../models/Tenant");
const Property = require("../models/Property");
const Payment = require("../models/Payment");
const getOwnerId = require("../utils/getOwnerId");

exports.createTenant = async (req, res) => {
  try {
    const ownerId = getOwnerId(req);
    
    // Verify property exists
    const property = await Property.findOne({ 
      _id: req.body.property, 
      owner: ownerId 
    });
    if (!property) {
      return res.status(400).json({ success: false, message: "Invalid property" });
    }
    if (property.status === "inactive") {
      return res.status(400).json({ success: false, message: "Cannot add tenants to an inactive property" });
    }

    const uploadFields = req.fileUrls || {};
    const tenantData = {
      owner: ownerId,
      property: req.body.property,
      fullName: req.body.fullName,
      mobile: req.body.mobile,
      email: req.body.email,
      Address: req.body.Address,
      roomNumber: req.body.roomNumber,
      monthlyRent: req.body.monthlyRent ? Number(req.body.monthlyRent) : undefined,
      securityDeposite: req.body.securityDeposite ? Number(req.body.securityDeposite) : undefined,
      depositStatus: req.body.depositStatus,
      status: req.body.status,
      leaseStart: req.body.leaseStart,
      leaseEnd: req.body.leaseEnd,
      moveIn: req.body.moveIn,
      AadharNo: req.body.AadharNo,
      emergencyContact: (req.body.emergencyContactName || req.body.emergencyContactMobile)
        ? { name: req.body.emergencyContactName, mobile: req.body.emergencyContactMobile }
        : undefined,
      notes: req.body.notes,
      ...(uploadFields.tenantPhoto ? { tenantPhoto: uploadFields.tenantPhoto } : {}),
      ...(uploadFields.aadharPhoto ? { aadharPhoto: uploadFields.aadharPhoto } : {}),
    };

    const tenant = await Tenant.create(tenantData);
    res.status(201).json({ success: true, data: tenant });
  } catch (error) {
    res.status(400).json({ success: false, message: error.message });
  }
};

exports.getTenants = async (req, res) => {
  try {
    const ownerId = getOwnerId(req);
    const tenants = await Tenant.find({ owner: ownerId, deletedAt: null })
      .populate("property", "name address status")
      .sort({ createdAt: -1 });
    res.json({ success: true, data: tenants });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

exports.updateTenant = async (req, res) => {
  try {
    const ownerId = getOwnerId(req);
    const prev = await Tenant.findOne({ _id: req.params.id, owner: ownerId, deletedAt: null });
    if (!prev) {
      return res.status(404).json({ success: false, message: "Tenant not found" });
    }

    const uploadFields = req.fileUrls || {};
    const update = {
      ...req.body,
      ...(req.body.monthlyRent ? { monthlyRent: Number(req.body.monthlyRent) } : {}),
      ...(req.body.securityDeposite ? { securityDeposite: Number(req.body.securityDeposite) } : {}),
      ...(uploadFields.tenantPhoto ? { tenantPhoto: uploadFields.tenantPhoto } : {}),
      ...(uploadFields.aadharPhoto ? { aadharPhoto: uploadFields.aadharPhoto } : {}),
    };

    if (req.body.emergencyContactName || req.body.emergencyContactMobile) {
      update.emergencyContact = { name: req.body.emergencyContactName, mobile: req.body.emergencyContactMobile };
      delete update.emergencyContactName;
      delete update.emergencyContactMobile;
    }

    delete update.inactiveSince;
    delete update.deletedAt;

    let nextStatus =
      update.status !== undefined ? String(update.status).toLowerCase() : prev.status;
    if (nextStatus === "active" && prev.status === "inactive") {
      update.inactiveSince = null;
    } else if (nextStatus === "inactive" && prev.status !== "inactive") {
      update.inactiveSince = new Date();
    }

    if (update.property) {
      const prop = await Property.findOne({ _id: update.property, owner: ownerId });
      if (!prop) {
        return res.status(400).json({ success: false, message: "Invalid property" });
      }
      if (prop.status === "inactive") {
        return res.status(400).json({ success: false, message: "Cannot assign tenant to inactive property" });
      }
    }

    const tenant = await Tenant.findOneAndUpdate(
      { _id: req.params.id, owner: ownerId, deletedAt: null },
      update,
      { new: true }
    ).populate("property", "name address");
    
    if (!tenant) {
      return res.status(404).json({ success: false, message: "Tenant not found" });
    }
    res.json({ success: true, data: tenant });
  } catch (error) {
    res.status(400).json({ success: false, message: error.message });
  }
};

exports.deleteTenant = async (req, res) => {
  try {
    const ownerId = getOwnerId(req);
    const existing = await Tenant.findOne({ _id: req.params.id, owner: ownerId, deletedAt: null }).lean();
    if (!existing) {
      return res.status(404).json({ success: false, message: "Tenant not found" });
    }

    // Preserve owner income: snapshot paid payments, and detach tenant reference
    // so future reads never depend on tenant existence.
    await Payment.updateMany(
      { owner: ownerId, tenant: existing._id, status: "paid" },
      {
        $set: {
          tenantSnapshot: {
            fullName: String(existing.fullName || ""),
            roomNumber: String(existing.roomNumber || ""),
          },
        },
        $unset: { tenant: "" },
      }
    );

    const tenant = await Tenant.findOneAndUpdate(
      { _id: req.params.id, owner: ownerId, deletedAt: null },
      { deletedAt: new Date() },
      { new: true }
    );

    if (!tenant) {
      return res.status(404).json({ success: false, message: "Tenant not found" });
    }
    res.json({ success: true, message: "Tenant moved to recycle bin (admin can restore within 30 days)" });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};