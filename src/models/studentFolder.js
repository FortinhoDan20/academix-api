
const mongoose = require("mongoose");

// =====================================================
// DOCUMENT SUBSCHEMA
// =====================================================
const documentSchema = new mongoose.Schema(
  {
    url: {
      type: String,
      default: null,
    },

    publicId: {
      type: String,
      default: null,
    },

    fileName: {
      type: String,
      default: null,
    },

    uploadedAt: {
      type: Date,
      default: null,
    },
  },
  {
    _id: false,
  }
);

// =====================================================
// STUDENT FOLDER SCHEMA
// =====================================================
const studentFolderSchema = new mongoose.Schema(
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

    // Attestation de naissance
    attestation: {
      type: documentSchema,
      default: () => ({}),
    },

    // Bulletin scolaire précédent
    bulletin: {
      type: documentSchema,
      default: () => ({}),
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
  }
);

// =====================================================
// UNIQUE STUDENT FOLDER PER STUDENT AND SCHOOL
// =====================================================
studentFolderSchema.index(
  {
    schoolId: 1,
    studentId: 1,
  },
  {
    unique: true,
    name: "unique_student_folder_per_school",
  }
);

// =====================================================
// OTHER INDEXES
// =====================================================
studentFolderSchema.index({ schoolId: 1 });
studentFolderSchema.index({ studentId: 1 });

// =====================================================
// MODEL
// =====================================================
module.exports = mongoose.model("StudentFolder", studentFolderSchema);
