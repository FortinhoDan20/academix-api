
const mongoose = require("mongoose");

const studentGuardianSchema = new mongoose.Schema(
  {
    schoolId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "School",
      required: true,
      immutable: true,
    },

    studentId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Student",
      required: true,
      immutable: true,
    },

    guardianId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Guardian",
      required: true,
      immutable: true,
    },

    relationship: {
      type: String,
      enum: [
        "FATHER",
        "MOTHER",
        "TUTOR",
        "GRANDPARENT",
        "UNCLE",
        "AUNT",
        "OTHER",
      ],
      required: true,
    },

    isLegalGuardian: {
      type: Boolean,
      default: false,
    },

    isPrimaryContact: {
      type: Boolean,
      default: false,
    },

    canPickupStudent: {
      type: Boolean,
      default: false,
    },

    isActive: {
      type: Boolean,
      default: true,
    },

    createdBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      default: null,
    },

    updatedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      default: null,
    },
  },
  {
    timestamps: true,
    versionKey: false,
  }
);

// Éviter de créer deux fois la même relation
// entre un élève et un responsable.
studentGuardianSchema.index(
  { studentId: 1, guardianId: 1 },
  {
    unique: true,
    name: "unique_student_guardian",
  }
);

// Recherche des responsables d'un élève.
studentGuardianSchema.index({
  schoolId: 1,
  studentId: 1,
  isActive: 1,
});

// Recherche des élèves d'un responsable.
studentGuardianSchema.index({
  schoolId: 1,
  guardianId: 1,
  isActive: 1,
});

const StudentGuardian =
  mongoose.models.StudentGuardian ||
  mongoose.model("StudentGuardian", studentGuardianSchema);

module.exports = StudentGuardian;
