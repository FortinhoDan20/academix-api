
const mongoose = require("mongoose");

const feesSchema = new mongoose.Schema(
  {
    // Établissement propriétaire
    schoolId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "School",
      required: true,
      immutable: true,
    },

    // Cycle scolaire
    cycleId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Cycle",
      required: true,
      immutable: true,
    },

    // Année scolaire
    yearId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "SchoolYear",
      required: true,
      immutable: true,
    },

    // Frais d'inscription fixés par l'établissement
    registerFee: {
      type: Number,
      required: true,
      min: 0,
    },

    // Frais scolaires annuels par cycle
    tuitionFee: {
      type: Number,
      required: true,
      min: 0,
    },

    // Contribution système
    // Récupérée depuis PlatformFeeConfig
    // Un établissement exonéré doit recevoir 0
    systemFee: {
      type: Number,
      default: 0,
      min: 0,
    },

    // Total des frais d'inscription
    // registerFee + systemFee
    registerTotal: {
      type: Number,
      default: 0,
      min: 0,
    },

    // Statut de la grille tarifaire
    status: {
      type: String,
      enum: ["ONGOING", "ANTERIOR"],
      default: "ONGOING",
    },
  },
  {
    timestamps: true,
    versionKey: false,
  }
);

// Calcul automatique du total des frais d'inscription
feesSchema.pre("validate", function () {
  if (
    Number.isFinite(this.registerFee) &&
    Number.isFinite(this.systemFee)
  ) {
    this.registerTotal = this.registerFee + this.systemFee;
  }
});

// Une grille tarifaire par établissement,
// cycle et année scolaire
feesSchema.index(
  {
    schoolId: 1,
    cycleId: 1,
    yearId: 1,
  },
  {
    unique: true,
    name: "unique_fees_per_school_cycle_year",
  }
);

// Recherche des grilles par établissement et statut
feesSchema.index({
  schoolId: 1,
  status: 1,
});

// Modèle
const Fees =
  mongoose.models.Fees ||
  mongoose.model("Fees", feesSchema);

module.exports = Fees;
