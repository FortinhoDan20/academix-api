
const mongoose = require("mongoose");

const sectionSchema = new mongoose.Schema(
  {
    schoolId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "School",
      required: true,
      index: true,
    },

    cycleId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Cycle",
      required: true,
      index: true,
    },

    name: {
      type: String,
      required: [true, "Le nom de la section est obligatoire."],
      trim: true,
      maxlength: 100,
    },

    normalizedName: {
      type: String,
      required: true,
      select: false,
    },

    isActive: {
      type: Boolean,
      default: true,
      index: true,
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

// Normalisation du nom avant validation.
sectionSchema.pre("validate", function () {
  if (this.name) {
    this.name = this.name.trim().replace(/\s+/g, " ");

    this.normalizedName = this.name
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .toLowerCase();
  }
});

// Unicité d'une section dans un cycle et un établissement.
sectionSchema.index(
  {
    schoolId: 1,
    cycleId: 1,
    normalizedName: 1,
  },
  {
    unique: true,
    name: "unique_section_per_cycle",
    partialFilterExpression: {
      normalizedName: { $type: "string" },
    },
  }
);

sectionSchema.index({
  schoolId: 1,
  cycleId: 1,
  isActive: 1,
});

const Section =
  mongoose.models.Section ||
  mongoose.model("Section", sectionSchema);

module.exports = Section;
