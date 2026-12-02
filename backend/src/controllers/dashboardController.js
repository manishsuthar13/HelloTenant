const calculations = require("../utils/calculations");
const getOwnerId = require("../utils/getOwnerId");

exports.getDashboardStats = async (req, res) => {
  try {
    const ownerId = getOwnerId(req);
    
    const stats = await calculations.getDashboardStats(ownerId);
    const vacancyData = await calculations.getPropertyVacancy(ownerId);
    const electricityStats = await calculations.getElectricityStats(ownerId);

    res.json({
      success: true,
      data: {
        ...stats,
        vacancyData,
        electricityStats
      }
    });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

