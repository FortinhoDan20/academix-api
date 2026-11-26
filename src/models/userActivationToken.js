
const mongoose = require("mongoose");

const userActivationTokenSchema = new mongoose.Schema(
  {
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: [true, "L'utilisateur est obligatoire."],
      index: true,
    },

    tokenHash: {
      type: String,
      required: [true, "Le hash du jeton est obligatoire."],
      unique: true,
      select: false,
    },

    purpose: {
      type: String,
      enum: ["ACCOUNT_ACTIVATION"],
      default: "ACCOUNT_ACTIVATION",
      required: true,
    },

    expiresAt: {
      type: Date,
      required: [true, "La date d'expiration est obligatoire."],
    },

    usedAt: {
      type: Date,
      default: null,
    },

    revokedAt: {
      type: Date,
      default: null,
    },

    createdBy: {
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

// Suppression automatique des jetons expirés.
userActivationTokenSchema.index(
  { expiresAt: 1 },
  { expireAfterSeconds: 0, name: "activation_token_expiration" }
);

// Recherche des jetons d'un utilisateur.
userActivationTokenSchema.index(
  { userId: 1, purpose: 1, revokedAt: 1 },
  { name: "activation_token_user_status" }
);

module.exports =
  mongoose.models.UserActivationToken ||
  mongoose.model("UserActivationToken", userActivationTokenSchema);
