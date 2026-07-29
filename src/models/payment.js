const mongoose = require("mongoose");

const paymentSchema = new mongoose.Schema({
  paymentNumber: {
    type: String,
    unique: true,
  },
  schoolId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: "School",
    required: true
  },
  registerId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: "Register",
    required: true
  },
  yearId: {
      type: String,
      ref: "Year",
      required: true,
    },
  cashierId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: "User",
    required: true
  },
  amountPaid: { type: Number, required: true },

  month: {
    type: Number,
    default: null

  },

  paymentMode: {
    type: String,
    default: null
  },

  tranche : {
    type: String,
    default: null
  },

  typeFee: String,

  date: {
    type: Date,
    default: Date.now
  }
}, { timestamps: true });

module.exports = mongoose.model("Payment", paymentSchema);