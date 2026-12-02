const mongoose = require("mongoose");

// =====================================================
// SUBDOCUMENT : PAYMENT HISTORY
// =====================================================

const paymentSchema = new mongoose.Schema(
  {
    // Référence à la transaction du module Payment
    paymentId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Payment",
      default: null,
    },

    // Montant payé
    amount: {
      type: Number,
      required: true,
      min: 0,
    },

    // Motif du paiement
    motif: {
      type: String,
      required: true,
      trim: true,
    },

    // Date du paiement
    date: {
      type: Date,
      default: Date.now,
    },
  },
  {
    _id: true,
  },
);

// =====================================================
// SUBDOCUMENT : REGISTER STATUS HISTORY
// =====================================================

const statusHistorySchema = new mongoose.Schema(
  {
    // Ancien statut
    previousStatus: {
      type: String,
      enum: ["ACTIVE", "SUSPENDED", "CANCELLED", "COMPLETED", null],
      default: null,
    },

    // Nouveau statut
    newStatus: {
      type: String,
      enum: ["ACTIVE", "SUSPENDED", "CANCELLED", "COMPLETED"],
      required: true,
    },

    // Motif du changement
    reason: {
      type: String,
      trim: true,
      default: "",
    },

    // Date du changement
    date: {
      type: Date,
      default: Date.now,
    },

    // Utilisateur ayant effectué le changement
    changedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      default: null,
    },
  },
  {
    _id: true,
  },
);

// =====================================================
// REGISTER SCHEMA
// =====================================================

const registerSchema = new mongoose.Schema(
  {
    // Établissement propriétaire
    schoolId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "School",
      required: true,
      immutable: true,
    },

    // Élève inscrit
    studentId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Student",
      required: true,
      immutable: true,
    },

    // Année scolaire
    yearId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "SchoolYear",
      required: true,
      immutable: true,
    },

    // =====================================================
    // SOUS-CYCLE
    // =====================================================

    subCycle: {
      type: String,
      enum: ["ORIENTATION", "HUMANITE", null],
      default: null,
    },

    // Groupe pédagogique
    classGroupId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "ClassGroup",
      required: true,
    },

    // Date d'inscription
    registerDate: {
      type: Date,
      default: Date.now,
    },

    // Statut de l'inscription
    registerStatus: {
      type: String,
      enum: ["ACTIVE", "SUSPENDED", "COMPLETED", "CANCELLED"],
      default: "ACTIVE",
    },

    // Statut de l'année scolaire
    yearStatus: {
      type: String,
      enum: ["ONGOING", "FINISHED"],
      default: "ONGOING",
    },

    // Historique des changements de statut
    statusHistory: {
      type: [statusHistorySchema],
      default: [],
    },

    // Frais d'inscription exigibles
    fraisInscription: {
      type: Number,
      required: true,
      min: 0,
    },

    // Paiement intégral des frais d'inscription
    registrationFeePaid: {
      type: Boolean,
      default: false,
    },

    // Frais scolaires annuels exigibles
    tuitionFee: {
      type: Number,
      required: true,
      min: 0,
    },

    // Historique des paiements scolaires
    // Alimenté par le module Payment
    payments: {
      type: [paymentSchema],
      default: [],
    },

    // Total des paiements scolaires
    // Calculé automatiquement
    montantPaye: {
      type: Number,
      default: 0,
      min: 0,
    },

    // Reste des frais scolaires
    // Calculé automatiquement
    reste: {
      type: Number,
      default: 0,
      min: 0,
    },

    // Statut des frais scolaires
    paidStatus: {
      type: String,
      enum: ["AUCUN_PAIEMENT", "PAIEMENT_ENCOURS", "SOLDE"],
      default: "AUCUN_PAIEMENT",
    },
  },
  {
    timestamps: true,
    versionKey: false,
  },
);

// =====================================================
// AUTOMATIC TUITION CALCULATION
// =====================================================

registerSchema.pre("validate", function () {
  if (Number.isFinite(this.tuitionFee) && this.tuitionFee >= 0) {
    const totalPaid = this.payments.reduce(
      (total, payment) => total + payment.amount,
      0,
    );

    this.montantPaye = totalPaid;

    this.reste = Math.max(0, this.tuitionFee - totalPaid);

    if (totalPaid === 0) {
      this.paidStatus = "AUCUN_PAIEMENT";
    } else if (totalPaid >= this.tuitionFee) {
      this.paidStatus = "SOLDE";
    } else {
      this.paidStatus = "PAIEMENT_ENCOURS";
    }
  }
});

// =====================================================
// INDEXES
// =====================================================

// Un élève : une inscription par établissement et année
registerSchema.index(
  {
    schoolId: 1,
    studentId: 1,
    yearId: 1,
  },
  {
    unique: true,
    name: "unique_student_registration_per_year",
  },
);

// Recherche par établissement, année et statut
registerSchema.index({
  schoolId: 1,
  yearId: 1,
  registerStatus: 1,
});

// Recherche des inscriptions d'un groupe
registerSchema.index({
  schoolId: 1,
  classGroupId: 1,
  registerStatus: 1,
});

// Recherche par élève
registerSchema.index({
  studentId: 1,
});

// =====================================================
// MODEL
// =====================================================

const Register =
  mongoose.models.Register || mongoose.model("Register", registerSchema);

module.exports = Register;
