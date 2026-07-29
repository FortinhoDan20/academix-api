const mongoose = require("mongoose");

const counterSchema = new mongoose.Schema({
  name: String,
  schoolId: mongoose.Schema.Types.ObjectId,
  year: String,
  seq: { type: Number, default: 0 },
});

counterSchema.index(
  { name: 1, schoolId: 1, year: 1 },
  { unique: true }
);

module.exports = mongoose.model("Counter", counterSchema);