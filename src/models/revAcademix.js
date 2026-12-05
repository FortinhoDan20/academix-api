
const mongoose = require("mongoose");

const revAcademixSchema = new mongoose.Schema(
  {
    schoolId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "School",
      required: true,
    },

    paymentId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Payment",
      required: true,
    },

    registerId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Register",
      required: true,
    },

    amount: {
      type: Number,
      required: true,
      min: 0,
    },

    currency: {
      type: String,
      enum: ["USD"],
      default: "USD",
    },

    contributionType: {
      type: String,
      enum: ["REGISTRATION"],
      required: true,
    },
  },
  {
    timestamps: true,
    versionKey: false,
  }
);

revAcademixSchema.index(
  { paymentId: 1 },
  { unique: true, name: "unique_academix_revenue_per_payment" }
);

revAcademixSchema.index({
  schoolId: 1,
  createdAt: -1,
});

const RevAcademix =
  mongoose.models.RevAcademix ||
  mongoose.model("RevAcademix", revAcademixSchema);

module.exports = RevAcademix;
