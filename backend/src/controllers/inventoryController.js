const Inventory = require("../models/Inventory");
const getOwnerId = require("../utils/getOwnerId");

exports.addItem = async (req, res) => {
  try {
    const ownerId = getOwnerId(req);
    const item = await Inventory.create({ ...req.body, owner: ownerId });
    res.status(201).json({ success: true, data: item });
  } catch (error) {
    res.status(400).json({ success: false, message: error.message });
  }
};

exports.getInventory = async (req, res) => {
  try {
    const ownerId = getOwnerId(req);
    const items = await Inventory.find({ owner: ownerId }).sort({ createdAt: -1 });
    
    // Add low stock alert
    const itemsWithAlert = items.map(item => ({
      ...item._doc,
      lowStock: item.quantity <= item.minStockAlert
    }));
    
    res.json({ success: true, data: itemsWithAlert });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

exports.updateInventory = async (req, res) => {
  try {
    const ownerId = getOwnerId(req);
    const item = await Inventory.findOneAndUpdate(
      { _id: req.params.id, owner: ownerId },
      req.body,
      { new: true }
    );
    res.json({ success: true, data: item });
  } catch (error) {
    res.status(400).json({ success: false, message: error.message });
  }
};

exports.deleteInventory = async (req, res) => {
  try {
    const ownerId = getOwnerId(req);
    const item = await Inventory.findOneAndDelete({ _id: req.params.id, owner: ownerId });

    if (!item) {
      return res.status(404).json({ success: false, message: "Item not found" });
    }

    res.json({ success: true, message: "Item deleted" });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};