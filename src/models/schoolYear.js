
const mongoose = require("mongoose");

const schoolYearSchema = new mongoose.Schema(
  {
    year: {
      type: String,
      required: [true, "L'année scolaire est obligatoire."],
      trim: true,
      match: [
        /^\d{4}-\d{4}$/,
        "Le format de l'année scolaire doit être YYYY-YYYY.",
      ],
    },

    current: {
      type: Boolean,
      default: false,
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
    partialFilterExpression: { current: true },
    name: "one_current_year_platform",
  }
);

const SchoolYear =
  mongoose.models.SchoolYear ||
  mongoose.model("SchoolYear", schoolYearSchema);

module.exports = SchoolYear;
