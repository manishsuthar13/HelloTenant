const Fee = require("../models/Fee");
const Tenant = require("../models/Tenant");
const getOwnerId = require("../utils/getOwnerId");
const { feeVisibleForTenant } = require("../utils/tenantBillingVisibility");

function dayStart(date) {
  const d = new Date(date);
  return new Date(d.getFullYear(), d.getMonth(), d.getDate());
}

function deriveUnpaidStatusFromDueDate(dueDate, now = new Date()) {
  return dayStart(dueDate) < dayStart(now) ? "overdue" : "pending";
}

exports.addFee = async (req, res) => {
  try {
    const ownerId = getOwnerId(req);
    
    // Verify tenant exists
    const tenant = await Tenant.findOne({ 
      _id: req.body.tenant, 
      owner: ownerId 
    });
    if (!tenant) {
      return res.status(400).json({ success: false, message: "Tenant not found" });
    }

    const normalizeFeeType = (feeType) => {
      if (!feeType) return feeType;
      if (feeType === "joning fee") return "Joining Fee";
      if (feeType === "Joning Fee") return "Joining Fee";
      if (feeType === "aana jaana entry") return "Aana Jaana Entry";
      if (feeType === "aana jaana exit") return "Aana Jaana Exit";
      if (feeType === "late payment fee") return "Late Payment Fee";
      if (feeType === "maintenance") return "Maintenance Fee";
      if (feeType === "utility") return "Utility Charge";
      if (feeType === "other") return "Custom";
      return feeType;
    };

    const fee = await Fee.create({
      ...req.body,
      feeType: normalizeFeeType(req.body.feeType),
      owner: ownerId
    });
    res.status(201).json({ success: true, data: fee });
  } catch (error) {
    res.status(400).json({ success: false, message: error.message });
  }
};

exports.getFees = async (req, res) => {
  try {
    const ownerId = getOwnerId(req);
    const now = new Date();
    const fees = await Fee.find({ owner: ownerId })
      .populate(
        "tenant",
        "fullName roomNumber status inactiveSince deletedAt"
      )
      .sort({ dueDate: -1 });

    const writes = [];
    const data = fees
      .filter((f) => {
        if (f.status === "paid") return true;
        const t = f.tenant;
        if (!t || t.deletedAt) return false;
        return feeVisibleForTenant(t, f.dueDate);
      })
      .map((f) => {
        const nextStatus = f.status === "paid" ? "paid" : deriveUnpaidStatusFromDueDate(f.dueDate, now);
        if (nextStatus !== f.status) {
          writes.push({
            updateOne: {
              filter: { _id: f._id, owner: ownerId },
              update: { status: nextStatus },
            },
          });
        }
        const row = f.toObject();
        row.status = nextStatus;
        return row;
      });

    if (writes.length) {
      await Fee.bulkWrite(writes);
    }

    res.json({ success: true, data });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

exports.updateFeeStatus = async (req, res) => {
  try {
    const ownerId = getOwnerId(req);
    const { status } = req.body;
    const normalized = String(status || "").toLowerCase();
    if (!["paid", "pending", "overdue"].includes(normalized)) {
      return res.status(400).json({ success: false, message: "Invalid status" });
    }

    const existing = await Fee.findOne({ _id: req.params.id, owner: ownerId });
    if (!existing) {
      return res.status(404).json({ success: false, message: "Fee not found" });
    }

    const effectiveStatus =
      normalized === "paid"
        ? "paid"
        : deriveUnpaidStatusFromDueDate(existing.dueDate, new Date());

    const fee = await Fee.findOneAndUpdate(
      { _id: req.params.id, owner: ownerId },
      { status: effectiveStatus },
      { new: true }
    ).populate("tenant", "fullName roomNumber");

    res.json({ success: true, data: fee });
  } catch (error) {
    res.status(400).json({ success: false, message: error.message });
  }
};