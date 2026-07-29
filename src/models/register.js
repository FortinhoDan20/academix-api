const mongoose = require("mongoose");

const registerSchema = new mongoose.Schema(
  {
    schoolId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "School",
      required: true,
    },

    studentId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Student",
      required: true,
    },

    yearId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Year",
      required: true,
    },

    cycleId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Cycle",
      required: true,
    },

    sectionId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Section",
    },

    optionId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Option",
    },

    classroomId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Classroom",
      required: true,
    },

    registerDate: {
      type: Date,
      default: Date.now,
    },

    registrationFeePaid: {
      type: Boolean,
      default: false,
    },

    tuitionStatus: {
      type: String,
      enum: ["Unpaid", "Partial", "Paid"],
      default: "Unpaid",
    },

    registerStatus: {
      type: String,
      enum: ["ACTIVE", "COMPLETED", "CANCELLED"],
      default: "ACTIVE",
    },

    yearStatus: {
      type: String,
      enum: ["ONGOING", "FINISHED"],
      default: "ONGOING",
    },

    // Gestion financière
    fraisInscription: {
      type: Number,
      required: true,
      min: 0,
    },

    tuitionFee: {
      type: Number,
      required: true,
      min: 0,
    },

    montantPaye: {
      type: Number,
      default: 0,
      min: 0,
    },

    reste: {
      type: Number,
      default: 0,
      min: 0,
    },

    paidStatus: {
      type: String,
      enum: ["AUCUN_PAIEMENT", "PAIEMENT_ENCOURS", "SOLDE"],
      default: "AUCUN_PAIEMENT",
    },
  },
  { timestamps: true }
);

// Index utiles
registerSchema.index({ schoolId: 1, yearId: 1 });
registerSchema.index({ classroomId: 1 });
registerSchema.index({ cycleId: 1 });
registerSchema.index({ sectionId: 1 });
registerSchema.index({ optionId: 1 });
registerSchema.index({ studentId: 1 });
registerSchema.index(
  { studentId: 1, yearId: 1 },
  { unique: true }
);

module.exports = mongoose.model("Register", registerSchema);