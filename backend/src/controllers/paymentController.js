const Payment = require("../models/Payment");
const Tenant = require("../models/Tenant");
const Settings = require("../models/Settings");
const getOwnerId = require("../utils/getOwnerId");
const { paymentVisibleForTenant } = require("../utils/tenantBillingVisibility");

function getMonthBounds(year, month) {
  const start = new Date(year, month - 1, 1);
  const end = new Date(year, month, 0, 23, 59, 59, 999);
  return { start, end };
}

function dayStart(date) {
  const d = new Date(date);
  return new Date(d.getFullYear(), d.getMonth(), d.getDate());
}

function deriveUnpaidStatusFromDueDate(dueDate, now = new Date()) {
  const due = dayStart(dueDate);
  const today = dayStart(now);
  return due < today ? "overdue" : "pending";
}

function computePenaltyForPayment(payment, settings, now = new Date()) {
  const base = Number(payment.amount || 0);
  const due = dayStart(payment.dueDate || now);
  const today = dayStart(now);
  const status = payment.status === "paid" ? "paid" : deriveUnpaidStatusFromDueDate(due, today);

  if (status !== "overdue") {
    return { status, overdueDays: 0, penaltyAmount: 0, totalAmount: base };
  }

  const elapsedDays = Math.max(
    0,
    Math.floor((today.getTime() - due.getTime()) / (1000 * 60 * 60 * 24))
  );
  const grace = Math.max(0, Number(settings?.gracePeriod || 0));
  const overdueDays = Math.max(0, elapsedDays - grace);

  let penaltyAmount = 0;
  const penaltyType = settings?.penaltyType;
  const penaltyValue = Number(settings?.penaltyValue || 0);
  if (overdueDays > 0 && penaltyValue > 0) {
    if (penaltyType === "percentage") {
      // Percentage is applied once after grace period.
      penaltyAmount = (base * penaltyValue) / 100;
    } else {
      // Default behavior: per-day late fee.
      penaltyAmount = penaltyValue * overdueDays;
    }
  }

  const maxPenalty = Number(settings?.maxPenalty || 0);
  if (maxPenalty > 0) {
    penaltyAmount = Math.min(penaltyAmount, maxPenalty);
  }

  return {
    status,
    overdueDays,
    penaltyAmount,
    totalAmount: base + penaltyAmount,
  };
}

exports.generateMonthlyRents = async (req, res) => {
  try {
    const ownerId = getOwnerId(req);
    const { month, year } = req.body; // e.g. { month: 10, year: 2024 }
    const monthNum = Number(month);
    const yearNum = Number(year);
    if (!Number.isInteger(monthNum) || monthNum < 1 || monthNum > 12) {
      return res.status(400).json({ success: false, message: "month must be 1-12" });
    }
    if (!Number.isInteger(yearNum) || yearNum < 1900 || yearNum > 3000) {
      return res.status(400).json({ success: false, message: "year is invalid" });
    }

    const { start: monthStart, end: monthEnd } = getMonthBounds(yearNum, monthNum);
    const settings =
      (await Settings.findOne({ owner: ownerId }).lean()) || {
        penaltyType: "per_day",
        penaltyValue: 10,
        gracePeriod: 5,
      };

    // Eligible tenants:
    // - active + not deleted
    // - lease started on/before requested month end
    // - lease not ended before requested month start
    const tenants = await Tenant.find({
      owner: ownerId,
      status: "active",
      deletedAt: null,
      leaseStart: { $lte: monthEnd },
      $or: [
        { leaseEnd: null },
        { leaseEnd: { $exists: false } },
        { leaseEnd: { $gte: monthStart } },
      ],
    }).populate("property");

    const payments = [];
    const now = new Date();
    for (const tenant of tenants) {
      if (!tenant.property || tenant.property.status === "inactive") continue;
      const leaseStart = tenant.leaseStart ? new Date(tenant.leaseStart) : null;
      const leaseDay = leaseStart ? leaseStart.getDate() : 1;
      const lastDayOfMonth = new Date(yearNum, monthNum, 0).getDate();
      const effectiveDay = Math.min(leaseDay, lastDayOfMonth);
      const dueDate = new Date(yearNum, monthNum - 1, effectiveDay);
      // Check if rent already exists for this month
      const existing = await Payment.findOne({
        owner: ownerId,
        tenant: tenant._id,
        paymentType: "rent",
        dueDate: { 
          $gte: monthStart,
          $lte: monthEnd,
        }
      });

      if (!existing) {
        const draft = {
          owner: ownerId,
          tenant: tenant._id,
          paymentType: "rent",
          amount: Number(tenant.monthlyRent || 0),
          dueDate,
          status: deriveUnpaidStatusFromDueDate(dueDate, now),
        };
        const computed = computePenaltyForPayment(draft, settings, now);
        payments.push({
          ...draft,
          penaltyAmount: computed.penaltyAmount,
          overdueDays: computed.overdueDays,
          totalAmount: computed.totalAmount,
        });
      }
    }

    // Bulk create
    const createdPayments = await Payment.insertMany(payments);
    res.json({ 
      success: true, 
      message: `${createdPayments.length} rents generated`,
      data: createdPayments 
    });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

exports.getPayments = async (req, res) => {
  try {
    const ownerId = getOwnerId(req);
    const settings =
      (await Settings.findOne({ owner: ownerId }).lean()) || {
        penaltyType: "per_day",
        penaltyValue: 10,
        gracePeriod: 5,
      };
    const now = new Date();
    const payments = await Payment.find({ owner: ownerId })
      .populate(
        "tenant",
        "fullName roomNumber monthlyRent status inactiveSince deletedAt"
      )
      .sort({ dueDate: -1 });

    const writes = [];
    const data = payments
      .filter((p) => {
        // Paid rows are owner income; keep them even if tenant is deleted.
        if (p.status === "paid") return true;
        const t = p.tenant && typeof p.tenant === "object" ? p.tenant : null;
        if (!t || t.deletedAt) return false;
        return paymentVisibleForTenant(t, p.dueDate);
      })
      .map((p) => {
      const computed = computePenaltyForPayment(p, settings, now);
      const nextStatus = p.status === "paid" ? "paid" : computed.status;
      const t = p.tenant && typeof p.tenant === "object" ? p.tenant : null;
      const snapshotUpdate =
        nextStatus === "paid" && t
          ? {
              "tenantSnapshot.fullName": String(t.fullName || ""),
              "tenantSnapshot.roomNumber": String(t.roomNumber || ""),
            }
          : null;
      if (
        p.status !== nextStatus ||
        Number(p.penaltyAmount || 0) !== Number(computed.penaltyAmount || 0) ||
        Number(p.overdueDays || 0) !== Number(computed.overdueDays || 0) ||
        Number(p.totalAmount || 0) !== Number(computed.totalAmount || 0) ||
        (snapshotUpdate &&
          (String(p.tenantSnapshot?.fullName || "") !== String(t?.fullName || "") ||
            String(p.tenantSnapshot?.roomNumber || "") !== String(t?.roomNumber || "")))
      ) {
        writes.push({
          updateOne: {
            filter: { _id: p._id, owner: ownerId },
            update: {
              status: nextStatus,
              penaltyAmount: computed.penaltyAmount,
              overdueDays: computed.overdueDays,
              totalAmount: computed.totalAmount,
              ...(snapshotUpdate || {}),
            },
          },
        });
      }

      const row = p.toObject();
      row.status = nextStatus;
      row.penaltyAmount = computed.penaltyAmount;
      row.overdueDays = computed.overdueDays;
      row.totalAmount = computed.totalAmount;
      return row;
    });

    if (writes.length) {
      await Payment.bulkWrite(writes);
    }

    res.json({ success: true, data });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

exports.updatePaymentStatus = async (req, res) => {
  try {
    const ownerId = getOwnerId(req);
    const { status } = req.body;
    const normalized = String(status || "").toLowerCase();
    if (!["paid", "pending", "overdue"].includes(normalized)) {
      return res.status(400).json({ success: false, message: "Invalid status" });
    }

    const existing = await Payment.findOne({ _id: req.params.id, owner: ownerId }).populate(
      "tenant",
      "fullName roomNumber deletedAt"
    );
    if (!existing) {
      return res.status(404).json({ success: false, message: "Payment not found" });
    }

    const settings =
      (await Settings.findOne({ owner: ownerId }).lean()) || {
        penaltyType: "per_day",
        penaltyValue: 10,
        gracePeriod: 5,
      };
    const computed = computePenaltyForPayment(existing, settings, new Date());
    const effectiveStatus =
      normalized === "paid" ? "paid" : deriveUnpaidStatusFromDueDate(existing.dueDate, new Date());

    const t = existing.tenant && typeof existing.tenant === "object" ? existing.tenant : null;
    const snapshotUpdate =
      effectiveStatus === "paid" && t
        ? {
            tenant: existing.tenant?._id || existing.tenant,
            tenantSnapshot: {
              fullName: String(t.fullName || ""),
              roomNumber: String(t.roomNumber || ""),
            },
          }
        : {};

    const payment = await Payment.findOneAndUpdate(
      { _id: req.params.id, owner: ownerId },
      {
        status: effectiveStatus,
        penaltyAmount: effectiveStatus === "paid" ? Number(existing.penaltyAmount || 0) : computed.penaltyAmount,
        overdueDays: effectiveStatus === "paid" ? Number(existing.overdueDays || 0) : computed.overdueDays,
        totalAmount: effectiveStatus === "paid" ? Number(existing.totalAmount || existing.amount || 0) : computed.totalAmount,
        ...snapshotUpdate,
      },
      { new: true }
    ).populate("tenant", "fullName");

    res.json({ success: true, data: payment });
  } catch (error) {
    res.status(400).json({ success: false, message: error.message });
  }
};