const mongoose = require("mongoose");

const classroomSchema = new mongoose.Schema(
  {
    schoolId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "School",
      required: true,
      immutable: true,
    },

    name: {
      type: String,
      required: [true, "Le nom de la salle est obligatoire."],
      trim: true,
      maxlength: 100,
    },

    capacity: {
      type: Number,
      required: [true, "La capacité de la salle est obligatoire."],
      min: [1, "La capacité doit être au moins égale à 1."],
      validate: {
        validator: Number.isInteger,
        message: "La capacité doit être un nombre entier.",
      },
    },

    // Disponibilité physique de la salle
    isOccupied: {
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

// Éviter les salles portant le même nom dans un établissement.
classroomSchema.index(
  { schoolId: 1, name: 1 },
  { unique: true, name: "unique_classroom_name_per_school" }
);

classroomSchema.index(
  { schoolId: 1, isActive: 1 },
  { name: "school_classrooms_listing" }
);

classroomSchema.index(
  { schoolId: 1, isOccupied: 1 },
  { name: "school_classrooms_occupancy" }
);

const Classroom =
  mongoose.models.Classroom ||
  mongoose.model("Classroom", classroomSchema);

module.exports = Classroom;