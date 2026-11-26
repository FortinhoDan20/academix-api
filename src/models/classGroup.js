
const mongoose = require("mongoose");

const SUB_CYCLES = ["ORIENTATION", "HUMANITIES"];

const normalizeText = (value) => {
  if (typeof value !== "string") return value;
  return value.trim().replace(/\s+/g, " ");
};

const classGroupSchema = new mongoose.Schema(
  {
    // Établissement propriétaire du groupe pédagogique
    schoolId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "School",
      required: true,
      immutable: true,
    },

    // Année scolaire concernée
    yearId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "SchoolYear",
      required: true,
      immutable: true,
    },

    // Cycle principal : Maternelle, Primaire ou Secondaire
    cycleId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Cycle",
      required: true,
      immutable: true,
    },

    // Sous-cycle : uniquement pour le cycle secondaire
    subCycle: {
      type: String,
      enum: {
        values: SUB_CYCLES,
        message: "Le sous-cycle doit être ORIENTATION ou HUMANITIES.",
      },
      default: null,
      uppercase: true,
      trim: true,
    },

    // Niveau pédagogique : M1, 7e année, 1re année, etc.
    level: {
      type: String,
      required: [true, "Le niveau pédagogique est obligatoire."],
      trim: true,
      maxlength: 50,
    },

    // Section facultative
    sectionId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Section",
      default: null,
    },

    // Option facultative
    optionId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Option",
      default: null,
    },

    // Salle physique affectée au groupe
    classroomId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Classroom",
      required: true,
    },

    // Nom du groupe : M1 A, 7e A, 1re Commerciale, etc.
    name: {
      type: String,
      required: [true, "Le nom du groupe pédagogique est obligatoire."],
      trim: true,
      maxlength: 100,
    },

    // Statut du groupe
    isActive: {
      type: Boolean,
      default: true,
    },

    // Traçabilité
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

// Normalisation des champs textuels
classGroupSchema.pre("validate", function () {
  this.level = normalizeText(this.level);
  this.name = normalizeText(this.name);
});

// Un groupe pédagogique ne peut pas être dupliqué
// dans un même établissement, une même année,
// un même cycle, un même niveau et une même classification.
classGroupSchema.index(
  {
    schoolId: 1,
    yearId: 1,
    cycleId: 1,
    subCycle: 1,
    level: 1,
    sectionId: 1,
    optionId: 1,
    name: 1,
  },
  {
    unique: true,
    name: "unique_class_group_per_school_year",
  }
);

// Une salle ne peut être affectée qu'à un seul groupe actif
// dans un même établissement et une même année scolaire.
classGroupSchema.index(
  {
    schoolId: 1,
    yearId: 1,
    classroomId: 1,
  },
  {
    unique: true,
    partialFilterExpression: {
      isActive: true,
    },
    name: "unique_active_classroom_per_school_year",
  }
);

// Consultation des groupes par établissement et année scolaire.
classGroupSchema.index({
  schoolId: 1,
  yearId: 1,
  isActive: 1,
});

// Recherche des groupes par cycle et année scolaire.
classGroupSchema.index({
  schoolId: 1,
  cycleId: 1,
  yearId: 1,
  isActive: 1,
});

const ClassGroup =
  mongoose.models.ClassGroup ||
  mongoose.model("ClassGroup", classGroupSchema);

module.exports = ClassGroup;
