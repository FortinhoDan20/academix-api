
const mongoose = require("mongoose");

// ==========================================
// CONSTANTES
// ==========================================

const CONTRIBUTION_TYPES = [
  "REGISTRATION",
];

const CURRENCIES = [
  "USD",
];

const platformFeeConfigSchema = new mongoose.Schema(
  {
    // Type de contribution
    type: {
      type: String,
      required: true,
      enum: CONTRIBUTION_TYPES,
      immutable: true,
    },

    // Nom descriptif de la configuration
    name: {
      type: String,
      required: true,
      trim: true,
      maxlength: 100,
    },

    // Montant total de la contribution
    amount: {
      type: Number,
      required: true,
      min: 0,
    },

    // Devise
    currency: {
      type: String,
      required: true,
      enum: CURRENCIES,
      default: "USD",
    },

    // Répartition des revenus
    distribution: {
      platform: {
        type: Number,
        required: true,
        min: 0,
      },

      school: {
        type: Number,
        required: true,
        min: 0,
      },
    },

    // Période d'application
    effectiveFrom: {
      type: Date,
      required: true,
    },

    effectiveTo: {
      type: Date,
      default: null,
    },

    // Statut
    isActive: {
      type: Boolean,
      default: true,
    },

    // Traçabilité
    createdBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      default: null,
      immutable: true,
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

// ==========================================
// NORMALISATION ET VALIDATION
// ==========================================

platformFeeConfigSchema.pre("validate", function () {
  if (this.name) {
    this.name = this.name.trim().replace(/\s+/g, " ");
  }

  if (
    Number.isFinite(this.amount) &&
    Number.isFinite(this.distribution?.platform) &&
    Number.isFinite(this.distribution?.school)
  ) {
    const distributedTotal =
      this.distribution.platform + this.distribution.school;

    if (Math.round(distributedTotal * 100) !== Math.round(this.amount * 100)) {
      this.invalidate(
        "distribution",
        "La somme des parts doit être égale au montant total."
      );
    }
  }

  if (
    this.effectiveTo &&
    this.effectiveTo <= this.effectiveFrom
  ) {
    this.invalidate(
      "effectiveTo",
      "La date de fin doit être postérieure à la date de début."
    );
  }
});

// ==========================================
// INDEX
// ==========================================

// Recherche des configurations par type et période.
platformFeeConfigSchema.index({
  type: 1,
  isActive: 1,
  effectiveFrom: -1,
});

// Modèle
const PlatformFeeConfig =
  mongoose.models.PlatformFeeConfig ||
  mongoose.model("PlatformFeeConfig", platformFeeConfigSchema);

module.exports = PlatformFeeConfig;
