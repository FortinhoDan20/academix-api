
const mongoose = require("mongoose");

// ==========================================
// CONSTANTES
// ==========================================

const CYCLE_TYPES = [
  "MATERNELLE",
  "PRIMAIRE",
  "SECONDAIRE",
];

// ==========================================
// UTILITAIRE : GENERATION DU SLUG
// ==========================================

const generateSlug = (value) => {
  return value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
};

// ==========================================
// SCHEMA CYCLE
// ==========================================

const cycleSchema = new mongoose.Schema(
  {
    // Établissement propriétaire
    schoolId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "School",
      required: true,
      immutable: true,
    },

    // Nom affiché et personnalisable
    name: {
      type: String,
      required: [true, "Le nom du cycle est obligatoire."],
      trim: true,
      minlength: [2, "Le nom du cycle doit contenir au moins 2 caractères."],
      maxlength: [100, "Le nom du cycle ne peut dépasser 100 caractères."],
    },

    // Type pédagogique standardisé
    type: {
      type: String,
      required: [true, "Le type du cycle est obligatoire."],
      enum: {
        values: CYCLE_TYPES,
        message: "Le type du cycle est invalide.",
      },
      uppercase: true,
      trim: true,
      immutable: true,
    },

    // Identifiant technique
    slug: {
      type: String,
      required: [true, "Le slug du cycle est obligatoire."],
      trim: true,
      lowercase: true,
      minlength: [1, "Le slug ne peut pas être vide."],
      maxlength: [120, "Le slug ne peut dépasser 120 caractères."],
    },

    // Statut du cycle
    isActive: {
      type: Boolean,
      default: true,
      index: true,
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

cycleSchema.pre("validate", function () {
  // Normalisation du nom
  if (this.name) {
    this.name = this.name
      .trim()
      .replace(/\s+/g, " ");
  }

  // Normalisation du type
  if (this.type) {
    this.type = this.type.trim().toUpperCase();
  }

  // Génération du slug à partir du nom
  // lorsqu'il est absent ou que le nom change
  // sans qu'un nouveau slug soit fourni.
  if (
    this.name &&
    (
      !this.slug ||
      (this.isModified("name") && !this.isModified("slug"))
    )
  ) {
    this.slug = generateSlug(this.name);
  } else if (this.slug) {
    this.slug = generateSlug(this.slug);
  }
});

// ==========================================
// INDEX
// ==========================================

// Un établissement ne peut avoir qu'un seul
// cycle de chaque type, même s'il est désactivé.
cycleSchema.index(
  { schoolId: 1, type: 1 },
  {
    unique: true,
    name: "unique_cycle_type_per_school",
  }
);

// Un slug ne peut pas être dupliqué
// dans un même établissement.
cycleSchema.index(
  { schoolId: 1, slug: 1 },
  {
    unique: true,
    name: "unique_cycle_slug_per_school",
  }
);

// Optimisation de la liste des cycles.
cycleSchema.index(
  { schoolId: 1, isActive: 1, name: 1 },
  {
    name: "school_cycles_listing",
  }
);

// ==========================================
// MODELE
// ==========================================

const Cycle =
  mongoose.models.Cycle ||
  mongoose.model("Cycle", cycleSchema);

module.exports = Cycle;
