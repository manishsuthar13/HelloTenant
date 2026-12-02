/** The owner whose data a request works on: always the authenticated (or impersonated) user. */
const getOwnerId = (req) => req.user._id;

module.exports = getOwnerId;
