const mongoose = require("mongoose");

const feesSchema = new mongoose.Schema(
  {
    schoolId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "School",
      required: true,
    },

    cycleId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Cycle",
      required: true,
    },

    yearId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Year",
      required: true,
    },


    registerFee: {
      type: Number,
      required: true
    },

    tuitionFee : {
      type: Number,
      required: true
    },

    systemFee: {
      type: Number,
      default: 0,
    },

    registerTotal: {
      type: Number,
      required: true,
    },
    status: {
      type: String,
      enum: ["ONGOING", "ANTERIOR"],
      default: "ONGOING",
    },
  },
  { timestamps: true }
);

module.exports = mongoose.model("Fees", feesSchema);