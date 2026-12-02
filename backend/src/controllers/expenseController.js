const Expense = require("../models/Expense");
const Property = require("../models/Property");
const getOwnerId = require("../utils/getOwnerId");

exports.addExpense = async (req, res) => {
  try {
    const ownerId = getOwnerId(req);
    
    // Verify property
    if (req.body.property) {
      const property = await Property.findOne({ 
        _id: req.body.property, 
        owner: ownerId 
      });
      if (!property) {
        return res.status(400).json({ success: false, message: "Invalid property" });
      }
    }

    const expense = await Expense.create({
      ...req.body,
      owner: ownerId,
      ...(req.fileUrl ? { Receipt: req.fileUrl } : {}),
    });
    res.status(201).json({ success: true, data: expense });
  } catch (error) {
    res.status(400).json({ success: false, message: error.message });
  }
};

exports.getExpenses = async (req, res) => {
  try {
    const ownerId = getOwnerId(req);
    const { category } = req.query;
    
    const query = { owner: ownerId };
    if (category) query.category = category;
    
    const expenses = await Expense.find(query)
      .populate("property", "name")
      .sort({ date: -1 });
      
    res.json({ success: true, data: expenses });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

exports.updateExpense = async (req, res) => {
  try {
    const ownerId = getOwnerId(req);

    if (req.body.property) {
      const property = await Property.findOne({
        _id: req.body.property,
        owner: ownerId
      });
      if (!property) {
        return res.status(400).json({ success: false, message: "Invalid property" });
      }
    }

    const update = {
      ...req.body,
      ...(req.fileUrl ? { Receipt: req.fileUrl } : {}),
    };

    const expense = await Expense.findOneAndUpdate(
      { _id: req.params.id, owner: ownerId },
      update,
      { new: true }
    ).populate("property", "name");

    if (!expense) {
      return res.status(404).json({ success: false, message: "Expense not found" });
    }

    res.json({ success: true, data: expense });
  } catch (error) {
    res.status(400).json({ success: false, message: error.message });
  }
};

exports.deleteExpense = async (req, res) => {
  try {
    const ownerId = getOwnerId(req);
    const expense = await Expense.findOneAndDelete({ _id: req.params.id, owner: ownerId });

    if (!expense) {
      return res.status(404).json({ success: false, message: "Expense not found" });
    }

    res.json({ success: true, message: "Expense deleted" });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};