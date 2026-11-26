
const mongoose = require("mongoose");

const userSchema = new mongoose.Schema(
  {
    // ==========================================
    // IDENTITE ET RATTACHEMENT
    // ==========================================

    schoolId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "School",
      default: null,
      index: true,
    },

    name: {
      type: String,
      required: true,
      trim: true,
      uppercase: true,
      maxlength: 150,
    },

    email: {
      type: String,
      required: true,
      unique: true,
      trim: true,
      lowercase: true,
      maxlength: 254,
    },

    nomUtilisateur: {
      type: String,
      required: true,
      unique: true,
      trim: true,
      lowercase: true,
      maxlength: 50,
    },

    // ==========================================
    // PREFERENCE LINGUISTIQUE
    // ==========================================

    preferredLanguage: {
      type: String,
      enum: ["fr", "en"],
      default: "fr",
      lowercase: true,
      trim: true,
    },

    // ==========================================
    // AUTHENTIFICATION
    // ==========================================

    password: {
      type: String,
      required: true,
      select: false,
    },

    mustChangePassword: {
      type: Boolean,
      default: true,
    },

    loginAttempts: {
      type: Number,
      default: 0,
      min: 0,
    },

    lockUntil: {
      type: Date,
      default: null,
    },

    lastLogin: {
      type: Date,
      default: null,
    },

    isAuthenticated: {
      type: Boolean,
      default: false,
    },

    // ==========================================
    // ACTIVATION DU COMPTE
    // ==========================================

    accountStatus: {
      type: String,
      enum: [
        "PENDING_ACTIVATION",
        "ACTIVE",
        "DISABLED",
      ],
      default: "ACTIVE",
      index: true,
    },

    emailVerifiedAt: {
      type: Date,
      default: null,
    },

    // ==========================================
    // IAM / RBAC
    // ==========================================

    roleIds: [
      {
        type: mongoose.Schema.Types.ObjectId,
        ref: "Role",
      },
    ],

    roleId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Role",
      default: null,
    },

    // Ancien champ conservé temporairement.

    role: {
      type: String,
      enum: [
        "super_admin",
        "promoter",
        "manager",
        "admin",
        "caissier",
        "secretaire",
      ],
    },

    // ==========================================
    // RESPONSABILITES PRINCIPALES
    // ==========================================

    isPrimaryAdmin: {
      type: Boolean,
      default: false,
    },

    isPrimaryPromoter: {
      type: Boolean,
      default: false,
    },

    // ==========================================
    // ETAT DU COMPTE
    // ==========================================

    isActive: {
      type: Boolean,
      default: true,
      index: true,
    },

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
      default: null,
      maxlength: 500,
    },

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
    // TRACABILITE
    // ==========================================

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
    versionKey: "__v",
  }
);

// ==========================================
// VALIDATION DES RESPONSABILITES
// ==========================================

userSchema.pre("validate", function () {
  const hasPrimaryResponsibility =
    this.isPrimaryAdmin || this.isPrimaryPromoter;

  // Un responsable principal doit appartenir
  // à un établissement.

  if (hasPrimaryResponsibility && !this.schoolId) {
    this.invalidate(
      "schoolId",
      "Un responsable principal doit être rattaché à un établissement."
    );
  }

  // Un utilisateur ne peut pas exercer
  // les deux responsabilités principales.

  if (this.isPrimaryAdmin && this.isPrimaryPromoter) {
    this.invalidate(
      "isPrimaryPromoter",
      "Un utilisateur ne peut pas être simultanément ADMIN principal et PROMOTER principal."
    );
  }

  // Un compte en attente ou désactivé
  // ne peut pas être actif.

  if (
    this.accountStatus !== "ACTIVE" &&
    this.isActive === true
  ) {
    this.invalidate(
      "isActive",
      "Un compte en attente ou désactivé ne peut pas être actif."
    );
  }
});

// ==========================================
// INDEX DE SECURITE
// ==========================================

// Un seul ADMIN principal actif par établissement.

userSchema.index(
  {
    schoolId: 1,
    isPrimaryAdmin: 1,
  },
  {
    unique: true,
    partialFilterExpression: {
      isPrimaryAdmin: true,
      isActive: true,
      schoolId: { $type: "objectId" },
    },
    name: "unique_active_primary_admin_per_school",
  }
);

// Un seul PROMOTER principal actif par établissement.

userSchema.index(
  {
    schoolId: 1,
    isPrimaryPromoter: 1,
  },
  {
    unique: true,
    partialFilterExpression: {
      isPrimaryPromoter: true,
      isActive: true,
      schoolId: { $type: "objectId" },
    },
    name: "unique_active_primary_promoter_per_school",
  }
);

// Recherche des utilisateurs d'un établissement.

userSchema.index(
  {
    schoolId: 1,
    isActive: 1,
    createdAt: -1,
  },
  {
    name: "school_users_status_createdAt",
  }
);

// ==========================================
// EXPORT
// ==========================================

module.exports =
  mongoose.models.User ||
  mongoose.model("User", userSchema);
