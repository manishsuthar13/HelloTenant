const express = require("express");
const router = express.Router();
const { protect, adminOnly, notImpersonating } = require("../middleware/authMiddleware");
const c = require("../controllers/adminController");

router.use(protect, adminOnly);

router.get("/overview", c.getOverview);

// Users
router.get("/users", c.listUsers);
router.post("/users", c.createUser);
router.get("/users/:id", c.getUser);
router.put("/users/:id", c.updateUser);
router.patch("/users/:id/active", c.setUserActive);
router.delete("/users/:id", c.trashUser);
router.post("/users/:id/impersonate", notImpersonating, c.impersonateUser);

// Plans
router.get("/plans", c.listPlans);
router.post("/plans", c.createPlan);
router.put("/plans/:id", c.updatePlan);

// Subscriptions
router.get("/subscriptions", c.listSubscriptions);
router.get("/subscriptions/payments", c.listSubscriptionPayments);
router.put("/subscriptions/:ownerId", c.changeSubscription);
router.post("/subscriptions/:ownerId/payments", c.recordPayment);
router.post("/subscriptions/:ownerId/cancel", c.cancelSubscription);

// Platform directories
router.get("/properties", c.listProperties);
router.get("/tenants", c.listTenants);

// Activity & reports
router.get("/activity", c.getActivity);
router.get("/reports/revenue", c.getRevenueReport);
router.get("/reports/engagement", c.getEngagementReport);
router.get("/reports/portfolio", c.getPortfolioReport);

module.exports = router;
