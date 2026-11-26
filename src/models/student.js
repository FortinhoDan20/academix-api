
const mongoose = require("mongoose");

const studentSchema = new mongoose.Schema(
  {
    // ==========================================
    // ÉTABLISSEMENT PROPRIÉTAIRE DU DOSSIER
    // ==========================================

    schoolId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "School",
      required: true,
      immutable: true,
    },

    // ==========================================
    // MATRICULE
    // ==========================================

    matricule: {
      type: String,
      required: [true, "Le matricule est obligatoire."],
      trim: true,
      uppercase: true,
      maxlength: 50,
      immutable: true,
    },

    // ==========================================
    // IDENTITÉ PERSONNELLE
    // ==========================================

    nom: {
      type: String,
      required: [true, "Le nom est obligatoire."],
      trim: true,
      uppercase: true,
      maxlength: 100,
    },

    postnom: {
      type: String,
      required: [true, "Le postnom est obligatoire."],
      trim: true,
      uppercase: true,
      maxlength: 100,
    },

    prenom: {
      type: String,
      required: [true, "Le prénom est obligatoire."],
      trim: true,
      uppercase: true,
      maxlength: 100,
    },

    sexe: {
      type: String,
      enum: ["M", "F"],
      required: [true, "Le sexe est obligatoire."],
    },

    nationalite: {
      type: String,
      required: [true, "La nationalité est obligatoire."],
      trim: true,
      uppercase: true,
      maxlength: 100,
    },

    adresse: {
      type: String,
      required: [true, "L'adresse est obligatoire."],
      trim: true,
      maxlength: 255,
    },

    dateNaissance: {
      type: Date,
      required: [true, "La date de naissance est obligatoire."],
      validate: {
        validator: (value) =>
          value instanceof Date &&
          !Number.isNaN(value.getTime()) &&
          value < new Date(),

        message: "La date de naissance doit être une date passée valide.",
      },
    },

    lieuNaissance: {
      type: String,
      trim: true,
      uppercase: true,
      maxlength: 150,
      default: null,
    },

    // ==========================================
    // INFORMATIONS DES PARENTS
    // ==========================================

    nomPere: {
      type: String,
      required: [true, "Le nom du père est obligatoire."],
      trim: true,
      uppercase: true,
      maxlength: 100,
    },

    nomMere: {
      type: String,
      required: [true, "Le nom de la mère est obligatoire."],
      trim: true,
      uppercase: true,
      maxlength: 100,
    },

    telephonePere: {
      type: String,
      trim: true,
      maxlength: 30,
      default: null,
    },

    telephoneMere: {
      type: String,
      trim: true,
      maxlength: 30,
      default: null,
    },

    // ==========================================
    // IDENTIFICATION NUMÉRIQUE
    // ==========================================

    qrCode: {
      type: String,
      trim: true,
      default: null,
    },

    // ==========================================
    // STATUT DU DOSSIER
    // ==========================================

    status: {
      type: String,
      enum: [
        "ACTIVE",
        "TRANSFERRED",
        "GRADUATED",
        "WITHDRAWN",
      ],
      default: "ACTIVE",
      index: true,
    },

    // ==========================================
    // TRAÇABILITÉ
    // ==========================================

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
// INDEX : MATRICULE UNIQUE PAR ÉTABLISSEMENT
// ==========================================

studentSchema.index(
  {
    schoolId: 1,
    matricule: 1,
  },
  {
    unique: true,
    name: "unique_student_matricule_per_school",
  }
);

// ==========================================
// INDEX : QR CODE UNIQUE
// ==========================================

studentSchema.index(
  {
    qrCode: 1,
  },
  {
    unique: true,
    partialFilterExpression: {
      qrCode: { $type: "string" },
    },
    name: "unique_student_qrcode",
  }
);

// ==========================================
// INDEX : RECHERCHE DES ÉLÈVES
// ==========================================

studentSchema.index({
  schoolId: 1,
  status: 1,
  nom: 1,
  postnom: 1,
  prenom: 1,
});

// ==========================================
// INDEX : DATE DE NAISSANCE
// ==========================================

studentSchema.index({
  schoolId: 1,
  dateNaissance: 1,
});

// ==========================================
// MODEL
// ==========================================

const Student =
  mongoose.models.Student ||
  mongoose.model("Student", studentSchema);

module.exports = Student;
