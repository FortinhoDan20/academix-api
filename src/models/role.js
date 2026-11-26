
const mongoose = require("mongoose");

// ==========================================
// ROLES AUTORISES ET LEURS PERIMETRES
// ==========================================

const ROLE_SCOPES = {
  SUPER_ADMIN: "PLATFORM",
  PROMOTER: "SCHOOL",
  ADMIN: "SCHOOL",
  MANAGER: "SCHOOL",
  SECRETAIRE: "SCHOOL",
  CAISSIER: "SCHOOL",
};

// ==========================================
// ROLE SCHEMA
// ==========================================

const roleSchema = new mongoose.Schema(
  {
    // ==========================================
    // IDENTITE DU ROLE
    // ==========================================

    name: {
      type: String,
      required: [true, "Le nom du rôle est obligatoire."],
      trim: true,
      maxlength: 100,
    },

    code: {
      type: String,
      required: [true, "Le code du rôle est obligatoire."],
      unique: true,
      uppercase: true,
      trim: true,
      maxlength: 50,
      enum: {
        values: Object.keys(ROLE_SCOPES),
        message: "Ce code de rôle n'est pas autorisé.",
      },
    },

    description: {
      type: String,
      default: "",
      trim: true,
      maxlength: 500,
    },

    // ==========================================
    // PERIMETRE DU ROLE
    // ==========================================

    scope: {
      type: String,
      enum: {
        values: ["PLATFORM", "SCHOOL"],
        message: "Le périmètre du rôle est invalide.",
      },
      required: [true, "Le périmètre du rôle est obligatoire."],
    },

    // ==========================================
    // PERMISSIONS
    // ==========================================

    permissions: {
      type: [
        {
          type: String,
          trim: true,
        },
      ],
      default: [],

      validate: [
        {
          validator: function (permissions) {
            return permissions.every(
              (permission) =>
                typeof permission === "string" &&
                permission.length > 0
            );
          },
          message: "Les permissions ne peuvent pas être vides.",
        },
        {
          validator: function (permissions) {
            return (
              new Set(permissions).size === permissions.length
            );
          },
          message: "Une permission ne peut pas être dupliquée.",
        },
      ],
    },

    // ==========================================
    // CONFIGURATION
    // ==========================================

    isSystem: {
      type: Boolean,
      default: true,
      immutable: true,
    },

    isActive: {
      type: Boolean,
      default: true,
      index: true,
    },
  },
  {
    timestamps: true,
    versionKey: false,
  }
);

// ==========================================
// VALIDATION DU CODE ET DU PERIMETRE
// ==========================================

roleSchema.pre("validate", function () {
  if (!this.code || !this.scope) {
    return;
  }

  const expectedScope = ROLE_SCOPES[this.code];

  if (!expectedScope) {
    this.invalidate(
      "code",
      "Ce rôle ne fait pas partie des rôles prédéfinis d'Academix ERP."
    );

    return;
  }

  if (this.scope !== expectedScope) {
    this.invalidate(
      "scope",
      `Le rôle ${this.code} doit obligatoirement avoir le périmètre ${expectedScope}.`
    );
  }

  // Tous les rôles de la plateforme sont prédéfinis.

  if (this.isSystem !== true) {
    this.invalidate(
      "isSystem",
      "Les rôles d'Academix ERP doivent être des rôles système."
    );
  }
});

// ==========================================
// INDEXES
// ==========================================

// Recherche des rôles par périmètre et état.

roleSchema.index(
  {
    scope: 1,
    isActive: 1,
  },
  {
    name: "role_scope_status",
  }
);

// ==========================================
// EXPORT
// ==========================================

module.exports =
  mongoose.models.Role ||
  mongoose.model("Role", roleSchema);
