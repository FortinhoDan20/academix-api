
const mongoose = require("mongoose");

const contributionSnapshotSchema = new mongoose.Schema(
  {
    applied: {
      type: Boolean,
      default: false,
    },

    breakdownKnown: {
      type: Boolean,
      default: false,
    },

    configId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "PlatformFeeConfig",
      default: null,
    },

    currency: {
      type: String,
      enum: ["USD"],
      default: "USD",
    },

    baseRegistrationFee: {
      type: Number,
      default: 0,
      min: 0,
    },

    totalContribution: {
      type: Number,
      default: 0,
      min: 0,
    },

    platformAmount: {
      type: Number,
      default: 0,
      min: 0,
    },

    schoolAmount: {
      type: Number,
      default: 0,
      min: 0,
    },
  },
  { _id: false }
);

const paymentSchema = new mongoose.Schema(
  {
    paymentNumber: {
      type: String,
      required: true,
      trim: true,
    },

    schoolId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "School",
      required: true,
      immutable: true,
    },

    registerId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Register",
      required: true,
      immutable: true,
    },

    yearId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "SchoolYear",
      required: true,
      immutable: true,
    },

    cashierId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
    },

    amountPaid: {
      type: Number,
      required: true,
      min: 0.01,
    },

    feeType: {
      type: String,
      enum: ["REGISTRATION", "TUITION"],
      required: true,
    },

    paymentMode: {
      type: String,
      enum: ["CASH", "MONTHLY", "INSTALLMENT", null],
      default: null,
    },

    month: {
      type: Number,
      min: 1,
      max: 12,
      default: null,
    },

    tranche: {
      type: String,
      trim: true,
      default: null,
    },

    contributionSnapshot: {
      type: contributionSnapshotSchema,
      default: () => ({}),
    },

    date: {
      type: Date,
      default: Date.now,
    },
  },
  {
    timestamps: true,
    versionKey: false,
  }
);

paymentSchema.index(
  { schoolId: 1, paymentNumber: 1 },
  { unique: true, name: "unique_payment_number_per_school" }
);

paymentSchema.index({
  schoolId: 1,
  yearId: 1,
  date: -1,
});

paymentSchema.index({
  schoolId: 1,
  registerId: 1,
  feeType: 1,
  date: -1,
});

const Payment =
  mongoose.models.Payment ||
  mongoose.model("Payment", paymentSchema);

module.exports = Payment;
