const Property = require("../models/Property");
const getOwnerId = require("../utils/getOwnerId");

exports.createProperty = async (req, res) => {
  try {
    const ownerId = getOwnerId(req);
    const property = await Property.create({ ...req.body, owner: ownerId });
    res.status(201).json({ success: true, data: property });
  } catch (error) {
    res.status(400).json({ success: false, message: error.message });
  }
};

exports.getProperties = async (req, res) => {
  try {
    const ownerId = getOwnerId(req);
    const properties = await Property.find({ owner: ownerId }).sort({ createdAt: -1 });
    res.json({ success: true, data: properties });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

exports.updateProperty = async (req, res) => {
  try {
    const ownerId = getOwnerId(req);
    const property = await Property.findOneAndUpdate(
      { _id: req.params.id, owner: ownerId },
      req.body,
      { new: true }
    );
    
    if (!property) {
      return res.status(404).json({ success: false, message: "Property not found" });
    }
    res.json({ success: true, data: property });
  } catch (error) {
    res.status(400).json({ success: false, message: error.message });
  }
};

exports.deleteProperty = async (req, res) => {
  try {
    const ownerId = getOwnerId(req);
    const property = await Property.findOneAndDelete({ 
      _id: req.params.id, 
      owner: ownerId 
    });
    
    if (!property) {
      return res.status(404).json({ success: false, message: "Property not found" });
    }
    res.json({ success: true, message: "Property deleted" });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};