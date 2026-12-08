
const mongoose = require("mongoose");

const schoolYearSchema = new mongoose.Schema(
  {
    // Année scolaire au format YYYY-YYYY
    year: {
      type: String,
      required: [true, "L'année scolaire est obligatoire."],
      trim: true,
      match: [
        /^\d{4}-\d{4}$/,
        "Le format de l'année scolaire doit être YYYY-YYYY.",
      ],
    },

    // Indique si cette année est l'année courante
    current: {
      type: Boolean,
      default: false,
    },

    // Utilisateur ayant créé l'année scolaire
    createdBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      default: null,
    },

    // Dernier utilisateur ayant modifié l'année scolaire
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

// Une année scolaire ne peut exister qu'une seule fois
// sur toute la plateforme.
schoolYearSchema.index(
  { year: 1 },
  {
    unique: true,
    name: "unique_school_year",
  }
);

// Une seule année scolaire courante sur toute la plateforme.
schoolYearSchema.index(
  { current: 1 },
  {
    unique: true,
    partialFilterExpression: {
      current: true,
    },
    name: "one_current_year_platform",
  }
);

const SchoolYear =
  mongoose.models.SchoolYear ||
  mongoose.model("SchoolYear", schoolYearSchema);

module.exports = SchoolYear;
