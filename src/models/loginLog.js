
const mongoose = require("mongoose");

const loginLogSchema = new mongoose.Schema(
  {
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      default: null,
    },

    schoolId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "School",
      default: null,
    },

    usernameAttempted: {
      type: String,
      trim: true,
      maxlength: 100,
      default: null,
    },

    sessionId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "UserSession",
      default: null,
    },

    ip: {
      type: String,
      maxlength: 64,
      default: null,
    },

    userAgent: {
      type: String,
      maxlength: 500,
      default: null,
    },

    status: {
      type: String,
      enum: ["SUCCESS", "FAILED"],
      required: true,
    },

    reasonCode: {
      type: String,
      enum: [
        "LOGIN_SUCCESS",
        "INVALID_CREDENTIALS",
        "ACCOUNT_DISABLED",
        "ACCOUNT_LOCKED",
        "SCHOOL_DISABLED",
        "ROLE_INVALID",
        "PASSWORD_CHANGE_REQUIRED",
        "SYSTEM_ERROR",
      ],
      default: null,
    },

    message: {
      type: String,
      maxlength: 500,
      default: null,
    },
  },
  {
    timestamps: true,
    versionKey: false,
  }
);

// Index pour les historiques par utilisateur.
loginLogSchema.index({ userId: 1, createdAt: -1 });

// Index pour les historiques par établissement.
loginLogSchema.index({ schoolId: 1, createdAt: -1 });

// Index pour les statistiques de connexion.
loginLogSchema.index({ status: 1, createdAt: -1 });

// Index pour les recherches par identifiant tenté.
loginLogSchema.index({
  usernameAttempted: 1,
  createdAt: -1,
});

module.exports =
  mongoose.models.LoginLog ||
  mongoose.model("LoginLog", loginLogSchema);
