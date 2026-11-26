const mongoose = require("mongoose");

// ==========================================
// BILLING SUB-SCHEMA
// ==========================================

const billingSchema = new mongoose.Schema(
  {
    isExempt: {
      type: Boolean,
      default: true,
    },

    exemptionAcademicYearId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "AcademicYear",
      default: null,
    },

    exemptionStartDate: {
      type: Date,
      default: null,
    },

    exemptionEndDate: {
      type: Date,
      default: null,
    },

    billingStartDate: {
      type: Date,
      default: null,
    },

    billingStatus: {
      type: String,
      enum: ["EXEMPT", "PENDING", "ACTIVE", "SUSPENDED"],
      default: "EXEMPT",
    },
  },
  {
    _id: false,
  },
);

// ==========================================
// SCHOOL SCHEMA
// ==========================================

const schoolSchema = new mongoose.Schema(
  {
    // ==========================================
    // IDENTITE DE L'ETABLISSEMENT
    // ==========================================

    schoolCode: {
      type: String,
      required: true,
      unique: true,
      immutable: true,
      trim: true,
      uppercase: true,
    },

    schoolName: {
      type: String,
      required: [true, "Le nom de l'établissement est obligatoire."],
      trim: true,
      maxlength: 200,
    },

    slug: {
      type: String,
      trim: true,
      lowercase: true,
    },

    tradeName: {
      type: String,
      trim: true,
      maxlength: 200,
      default: null,
    },

    email: {
      type: String,
      trim: true,
      lowercase: true,
      maxlength: 254,
    },

    phone: {
      type: String,
      trim: true,
      maxlength: 30,
    },

    logo: {
      type: String,
      trim: true,
      maxlength: 500,
    },

    // ==========================================
    // MODELE LINGUISTIQUE
    // ==========================================

    languageModel: {
      type: String,
      enum: ["MONOLINGUAL", "BILINGUAL", "MULTILINGUAL"],
      default: "MONOLINGUAL",
      required: true,
    },

    instructionLanguages: {
      type: [
        {
          type: String,
          trim: true,
          lowercase: true,
        },
      ],
      default: [],
      validate: {
        validator: function (languages) {
          return (
            Array.isArray(languages) &&
            new Set(languages).size === languages.length
          );
        },
        message: "Les langues d'enseignement ne doivent pas être dupliquées.",
      },
    },

    // ==========================================
    // INFORMATIONS ADMINISTRATIVES
    // ==========================================

    legalForm: {
      type: String,
      trim: true,
      maxlength: 100,
      default: null,
    },

    registrationNumber: {
      type: String,
      trim: true,
      maxlength: 100,
      default: null,
    },

    // ==========================================
    // LOCALISATION GEOGRAPHIQUE
    // ==========================================

    country: {
      type: String,
      trim: true,
      maxlength: 100,
    },

    countryCode: {
      type: String,
      trim: true,
      uppercase: true,
      minlength: 2,
      maxlength: 3,
    },

    province: {
      type: String,
      trim: true,
      maxlength: 100,
    },

    city: {
      type: String,
      trim: true,
      maxlength: 100,
    },

    commune: {
      type: String,
      trim: true,
      maxlength: 100,
    },

    neighborhood: {
      type: String,
      trim: true,
      maxlength: 100,
    },

    street: {
      type: String,
      trim: true,
      maxlength: 150,
    },

    streetNumber: {
      type: String,
      trim: true,
      maxlength: 30,
    },

    postalCode: {
      type: String,
      trim: true,
      maxlength: 20,
    },

    address: {
      type: String,
      trim: true,
      maxlength: 500,
    },

    latitude: {
      type: Number,
      min: -90,
      max: 90,
    },

    longitude: {
      type: Number,
      min: -180,
      max: 180,
    },

    // ==========================================
    // RESPONSABLES DE L'ETABLISSEMENT
    // ==========================================

    promoterId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: [true, "Le PROMOTER est obligatoire."],
      index: true,
    },

    adminId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: [true, "L'ADMIN est obligatoire."],
      index: true,
    },

    // ==========================================
    // INITIALISATION
    // ==========================================

    isInitialized: {
      type: Boolean,
      default: false,
    },

    initializedAt: {
      type: Date,
      default: null,
    },

    initializedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      default: null,
    },

    // ==========================================
    // STATUT DE L'ETABLISSEMENT
    // ==========================================

    status: {
      type: String,
      enum: ["DRAFT", "PENDING_ACTIVATION", "ACTIVE", "SUSPENDED", "INACTIVE"],
      default: "DRAFT",
      index: true,
    },

    isActive: {
      type: Boolean,
      default: false,
      index: true,
    },

    // ==========================================
    // DESACTIVATION
    // ==========================================

    disabledAt: {
      type: Date,
      default: null,
    },

    disabledBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      default: null,
    },

    disabledReason: {
      type: String,
      trim: true,
      maxlength: 500,
      default: null,
    },

    // ==========================================
    // SUSPENSION
    // ==========================================

    suspendedAt: {
      type: Date,
      default: null,
    },

    suspendedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      default: null,
    },

    suspensionReason: {
      type: String,
      trim: true,
      maxlength: 500,
      default: null,
    },

    // ==========================================
    // ACTIVATION
    // ==========================================

    activatedAt: {
      type: Date,
      default: null,
    },

    activatedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      default: null,
    },

    // ==========================================
    // FACTURATION ACADEMIX ERP
    // ==========================================

    billing: {
      type: billingSchema,
      default: () => ({}),
    },

    // Compatibilité temporaire avec l'ancien système.

    exempt: {
      type: Boolean,
      default: true,
      select: false,
    },

    // ==========================================
    // AUDIT
    // ==========================================

    createdBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: [true, "Le créateur de l'établissement est obligatoire."],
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
  },
);

// ==========================================
// VALIDATIONS
// ==========================================

schoolSchema.pre("validate", function () {
  // Les deux responsables doivent être différents.

  if (this.promoterId && this.adminId && this.promoterId.equals(this.adminId)) {
    this.invalidate(
      "adminId",
      "Le PROMOTER et l'ADMIN doivent être deux utilisateurs différents.",
    );
  }

  // Cohérence du modèle linguistique.

  const languages = this.instructionLanguages || [];

  if (this.languageModel === "MONOLINGUAL" && languages.length > 1) {
    this.invalidate(
      "instructionLanguages",
      "Un établissement monolingue ne peut déclarer qu'une seule langue.",
    );
  }

  if (this.languageModel === "BILINGUAL" && languages.length !== 2) {
    this.invalidate(
      "instructionLanguages",
      "Un établissement bilingue doit déclarer exactement deux langues.",
    );
  }

  if (this.languageModel === "MULTILINGUAL" && languages.length < 3) {
    this.invalidate(
      "instructionLanguages",
      "Un établissement multilingue doit déclarer au moins trois langues.",
    );
  }

  // Latitude et longitude doivent être renseignées ensemble.

  const hasLatitude = this.latitude !== undefined && this.latitude !== null;

  const hasLongitude = this.longitude !== undefined && this.longitude !== null;

  if (hasLatitude !== hasLongitude) {
    this.invalidate(
      "latitude",
      "La latitude et la longitude doivent être fournies ensemble.",
    );
  }

  // Un établissement actif doit être initialisé.

  if (this.status === "ACTIVE" && !this.isInitialized) {
    this.invalidate(
      "isInitialized",
      "L'établissement doit être initialisé avant son activation.",
    );
  }

  // Synchronisation de l'ancien champ Auth.

  this.isActive = this.status === "ACTIVE";

  // Synchronisation de l'ancien champ d'exonération.

  if (this.billing) {
    this.exempt = this.billing.isExempt;
  }
});

// ==========================================
// INDEXES
// ==========================================

schoolSchema.index(
  { slug: 1 },
  {
    unique: true,
    name: "unique_school_slug",
    partialFilterExpression: {
      slug: { $type: "string" },
    },
  },
);

schoolSchema.index(
  {
    countryCode: 1,
    province: 1,
    city: 1,
    commune: 1,
  },
  {
    name: "school_geographic_search",
  },
);

schoolSchema.index(
  {
    status: 1,
    createdAt: -1,
  },
  {
    name: "school_status_createdAt",
  },
);

schoolSchema.index(
  {
    isActive: 1,
    createdAt: -1,
  },
  {
    name: "school_active_createdAt",
  },
);

// ==========================================
// MODEL EXPORT
// ==========================================

module.exports =
  mongoose.models.School || mongoose.model("School", schoolSchema);
