
const mongoose = require("mongoose");

const userSessionSchema = new mongoose.Schema(
  {
    // ==========================================
    // UTILISATEUR ET ETABLISSEMENT
    // ==========================================

userId: {
  type: mongoose.Schema.Types.ObjectId,
  ref: "User",
  required: true,
},

schoolId: {
  type: mongoose.Schema.Types.ObjectId,
  ref: "School",
  default: null,
},

    // ==========================================
    // REFRESH TOKEN
    // ==========================================

    refreshTokenHash: {
      type: String,
      required: true,
      select: false,
    },

    // ==========================================
    // INFORMATIONS DU TERMINAL
    // ==========================================

    deviceInfo: {
      type: String,
      default: null,
    },

    ip: {
      type: String,
      default: null,
    },

    userAgent: {
      type: String,
      default: null,
    },

    // ==========================================
    // VALIDITE DE LA SESSION
    // ==========================================

    expiresAt: {
      type: Date,
      required: true,
    },

    revokedAt: {
      type: Date,
      default: null,
    },

    lastUsedAt: {
      type: Date,
      default: Date.now,
    },

    // ==========================================
    // ROTATION DES SESSIONS
    // ==========================================

    replacedBySessionId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "UserSession",
      default: null,
    },
  },
  {
    timestamps: true,
    versionKey: false,
  }
);

// ==========================================
// INDEXES
// ==========================================

// 1. Unicité du hash de chaque Refresh Token.
userSessionSchema.index(
  { refreshTokenHash: 1 },
  {
    unique: true,
    name: "unique_refresh_token_hash",
  }
);

// 2. Suppression automatique des sessions expirées.
userSessionSchema.index(
  { expiresAt: 1 },
  {
    expireAfterSeconds: 0,
    name: "session_expiration_ttl",
  }
);

// 3. Recherche des sessions d'un utilisateur.
// Permet notamment de retrouver ses sessions non révoquées
// et de vérifier leur date d'expiration.
userSessionSchema.index(
  {
    userId: 1,
    revokedAt: 1,
    expiresAt: 1,
  },
  {
    name: "user_valid_sessions",
  }
);

// 4. Recherche des sessions d'un établissement.
// Utile pour révoquer toutes les sessions d'une école.
userSessionSchema.index(
  {
    schoolId: 1,
    revokedAt: 1,
  },
  {
    name: "school_active_sessions",
  }
);

// ==========================================
// EXPORT
// ==========================================

module.exports =
  mongoose.models.UserSession ||
  mongoose.model("UserSession", userSessionSchema);
