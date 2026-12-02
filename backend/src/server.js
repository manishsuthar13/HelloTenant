const express = require("express");
const dotenv = require("dotenv");
const cors = require("cors");
const mongoose = require("mongoose");
const connectDB = require("./config/db");

dotenv.config();
connectDB();
mongoose.connection.once("open", () => {
  require("./utils/subscription")
    .runSubscriptionMigrations()
    .catch((e) => console.error("subscription setup:", e.message));
});

const { purgeExpiredTrash } = require("./utils/trashPurge");
const runPurge = () =>
  purgeExpiredTrash().catch((e) => console.error("trash purge:", e.message));
setTimeout(runPurge, 10_000);
setInterval(runPurge, 6 * 60 * 60 * 1000);

const app = express();

app.use(cors());
app.use(express.json());

app.use("/api/auth", require("./routes/authRoutes"));
app.use("/api/dashboard", require("./routes/dashboardRoutes"));
app.use("/api/settings", require("./routes/settingsRoutes"));
app.use("/api/properties", require("./routes/propertyRoutes"));
app.use("/api/tenants", require("./routes/tenantRoutes"));
app.use("/api/payments", require("./routes/paymentRoutes"));
app.use("/api/fees", require("./routes/feeRoutes"));
app.use("/api/expenses", require("./routes/expensesRoutes"));
app.use("/api/electricity", require("./routes/electricityRoutes"));
app.use("/api/inventory", require("./routes/inventoryRoutes"));
app.use("/api/notifications", require("./routes/notificationRoutes"));
app.use("/api/admin", require("./routes/adminRoutes"));

app.get("/", (req, res) => {
  res.send("HelloTenant API is running");
});

const PORT = process.env.PORT || 5000;

if (require.main === module) {
  app.listen(PORT, () => console.log(`Server running on port ${PORT}`));
}

module.exports = app;