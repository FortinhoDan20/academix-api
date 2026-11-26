
const mongoose = require("mongoose");

const guardianSchema = new mongoose.Schema(
  {
    schoolId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "School",
      required: true,
      immutable: true,
    },

    nom: {
      type: String,
      required: [true, "Le nom est obligatoire."],
      trim: true,
      uppercase: true,
    },

    postnom: {
      type: String,
      trim: true,
      uppercase: true,
      default: null,
    },

    prenom: {
      type: String,
      required: [true, "Le prénom est obligatoire."],
      trim: true,
      uppercase: true,
    },

    sexe: {
      type: String,
      enum: ["M", "F"],
      required: true,
    },

    telephone: {
      type: String,
      required: [true, "Le téléphone est obligatoire."],
      trim: true,
    },

    telephoneSecondaire: {
      type: String,
      trim: true,
      default: null,
    },

    email: {
      type: String,
      trim: true,
      lowercase: true,
      default: null,
    },

    adresse: {
      type: String,
      trim: true,
      default: null,
    },

    profession: {
      type: String,
      trim: true,
      default: null,
    },

    isActive: {
      type: Boolean,
      default: true,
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

// Index de recherche des responsables.
guardianSchema.index({
  schoolId: 1,
  nom: 1,
  postnom: 1,
  prenom: 1,
});

const Guardian =
  mongoose.models.Guardian ||
  mongoose.model("Guardian", guardianSchema);

module.exports = Guardian;
