const Electricity = require("../models/Electricity");
const Tenant = require("../models/Tenant");
const Property = require("../models/Property");
const Settings = require("../models/Settings");
const getOwnerId = require("../utils/getOwnerId");
const { electricityVisibleForTenant } = require("../utils/tenantBillingVisibility");

exports.addReading = async (req, res) => {
  try {
    const ownerId = getOwnerId(req);

    const tenant = await Tenant.findOne({
      _id: req.body.tenant,
      owner: ownerId,
      deletedAt: null,
    });
    if (!tenant || tenant.status !== "active") {
      return res.status(400).json({
        success: false,
        message: "Electricity readings require an active tenant",
      });
    }
    const prop = await Property.findOne({ _id: tenant.property, owner: ownerId });
    if (!prop || prop.status === "inactive") {
      return res.status(400).json({
        success: false,
        message: "Property must be active to add electricity",
      });
    }

    const settings = await Settings.findOne({ owner: ownerId }).lean();
    const defaultRate =
      settings && settings.electricityRate !== undefined && settings.electricityRate !== null
        ? Number(settings.electricityRate)
        : 0;
    const ratePerUnit =
      req.body.ratePerUnit !== undefined && req.body.ratePerUnit !== null && req.body.ratePerUnit !== ""
        ? Number(req.body.ratePerUnit)
        : defaultRate;

    const electricity = await Electricity.create({
      ...req.body,
      ratePerUnit,
      owner: ownerId
    });

    // Calculate consumption & bill
    const consumption = electricity.currentReading - electricity.previousReading;
    const billAmount = consumption * electricity.ratePerUnit;

    const updated = await Electricity.findByIdAndUpdate(
      electricity._id,
      {
        consumption,
        billAmount,
        status: billAmount > 0 ? "unpaid" : "paid"
      },
      { new: true }
    ).populate("tenant", "fullName roomNumber");

    res.status(201).json({ success: true, data: updated });
  } catch (error) {
    res.status(400).json({ success: false, message: error.message });
  }
};

exports.getReadings = async (req, res) => {
  try {
    const ownerId = getOwnerId(req);
    const readings = await Electricity.find({ owner: ownerId })
      .populate(
        "tenant",
        "fullName roomNumber status inactiveSince deletedAt"
      )
      .sort({ createdAt: -1 });
    const data = readings.filter((r) => {
      const t = r.tenant;
      if (!t || t.deletedAt) return false;
      return electricityVisibleForTenant(t, r.createdAt);
    });
    res.json({ success: true, data });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

exports.updateReading = async (req, res) => {
  try {
    const ownerId = getOwnerId(req);
    const { status } = req.body;

    const update = {};
    if (status) update.status = status;

    const reading = await Electricity.findOneAndUpdate(
      { _id: req.params.id, owner: ownerId },
      update,
      { new: true }
    ).populate("tenant", "fullName roomNumber");

    if (!reading) {
      return res.status(404).json({ success: false, message: "Reading not found" });
    }

    res.json({ success: true, data: reading });
  } catch (error) {
    res.status(400).json({ success: false, message: error.message });
  }
};