/**
 * Owner-scoped routes: data always belongs to the logged-in owner.
 * Admins reach an owner's data by impersonating them from the Users page.
 */
module.exports = (req, res, next) => {
  if (req.user?.role !== "owner") {
    return res.status(403).json({
      success: false,
      message: "Only owner accounts have property data. Impersonate an owner from Users to view theirs.",
    });
  }
  req.ownerId = req.user._id;
  next();
};
