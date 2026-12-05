
const mongoose = require("mongoose");

// =====================================================
// SUBDOCUMENT : PAYMENT HISTORY
// =====================================================

const paymentSchema = new mongoose.Schema(
  {
    paymentId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Payment",
      default: null,
    },

    amount: {
      type: Number,
      required: true,
      min: 0,
    },

    motif: {
      type: String,
      required: true,
      trim: true,
    },

    date: {
      type: Date,
      default: Date.now,
    },
  },
  {
    _id: true,
  }
);

// =====================================================
// SUBDOCUMENT : REGISTER STATUS HISTORY
// =====================================================

const statusHistorySchema = new mongoose.Schema(
  {
    previousStatus: {
      type: String,
      enum: ["ACTIVE", "SUSPENDED", "CANCELLED", "COMPLETED", null],
      default: null,
    },

    newStatus: {
      type: String,
      enum: ["ACTIVE", "SUSPENDED", "CANCELLED", "COMPLETED"],
      required: true,
    },

    reason: {
      type: String,
      trim: true,
      default: "",
    },

    date: {
      type: Date,
      default: Date.now,
    },

    changedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      default: null,
    },
  },
  {
    _id: true,
  }
);

// =====================================================
// SUBDOCUMENT : REGISTRATION FEE SNAPSHOT
// =====================================================

const registrationFeeSnapshotSchema = new mongoose.Schema(
  {
    // Frais d'inscription de base revenant à l'établissement
    baseAmount: {
      type: Number,
      required: true,
      min: 0,
    },

    // Contribution Academix applicable ou non
    contributionApplied: {
      type: Boolean,
      required: true,
      default: false,
    },

    // Configuration de contribution utilisée
    contributionConfigId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "PlatformFeeConfig",
      default: null,
    },

    // Montant total de la contribution
    contributionAmount: {
      type: Number,
      required: true,
      min: 0,
      default: 0,
    },

    // Part revenant à Academix
    platformAmount: {
      type: Number,
      required: true,
      min: 0,
      default: 0,
    },

    // Part de contribution revenant à l'établissement
    schoolAmount: {
      type: Number,
      required: true,
      min: 0,
      default: 0,
    },

    // Total exigible lors de l'inscription
    totalAmount: {
      type: Number,
      required: true,
      min: 0,
    },

    // Devise
    currency: {
      type: String,
      enum: ["USD"],
      default: "USD",
      required: true,
    },
  },
  {
    _id: false,
  }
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

    // Sous-cycle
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

    // =================================================
    // REGISTRATION FEES
    // =================================================

    // Frais d'inscription exigibles
    fraisInscription: {
      type: Number,
      required: true,
      min: 0,
    },

    // Instantané historique des frais d'inscription
    registrationFeeSnapshot: {
      type: registrationFeeSnapshotSchema,
      default: null,
      immutable: true,
    },

    // Paiement intégral des frais d'inscription
    registrationFeePaid: {
      type: Boolean,
      default: false,
    },

    // =================================================
    // TUITION FEES
    // =================================================

    // Frais scolaires annuels exigibles
    tuitionFee: {
      type: Number,
      required: true,
      min: 0,
    },

    // Historique des paiements scolaires
    payments: {
      type: [paymentSchema],
      default: [],
    },

    // Total des paiements scolaires
    montantPaye: {
      type: Number,
      default: 0,
      min: 0,
    },

    // Reste des frais scolaires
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
  }
);

// =====================================================
// VALIDATION : REGISTRATION FEE SNAPSHOT
// =====================================================

registerSchema.pre("validate", function () {
  const snapshot = this.registrationFeeSnapshot;

  if (!snapshot) {
    return;
  }

  const values = [
    snapshot.baseAmount,
    snapshot.contributionAmount,
    snapshot.platformAmount,
    snapshot.schoolAmount,
    snapshot.totalAmount,
  ];

  // Vérifier que tous les montants sont numériques
  if (
    values.some(
      (value) => !Number.isFinite(Number(value))
    )
  ) {
    this.invalidate(
      "registrationFeeSnapshot",
      "Le snapshot contient des montants non numériques."
    );
    return;
  }

  const baseAmount = Number(snapshot.baseAmount);
  const contributionAmount = Number(snapshot.contributionAmount);
  const platformAmount = Number(snapshot.platformAmount);
  const schoolAmount = Number(snapshot.schoolAmount);
  const totalAmount = Number(snapshot.totalAmount);

  const roundMoney = (value) =>
    Math.round((value + Number.EPSILON) * 100) / 100;

  const expectedTotal = roundMoney(
    baseAmount + contributionAmount
  );

  const distributedAmount = roundMoney(
    platformAmount + schoolAmount
  );

  // Vérifier le total exigible
  if (roundMoney(totalAmount) !== expectedTotal) {
    this.invalidate(
      "registrationFeeSnapshot.totalAmount",
      "Le total de l'instantané des frais d'inscription est incorrect."
    );
  }

  // Vérifier la correspondance avec fraisInscription
  if (
    roundMoney(Number(this.fraisInscription)) !==
    roundMoney(totalAmount)
  ) {
    this.invalidate(
      "fraisInscription",
      "Les frais d'inscription ne correspondent pas à leur instantané historique."
    );
  }

  // Vérifier la répartition de la contribution
  if (
    distributedAmount !== roundMoney(contributionAmount)
  ) {
    this.invalidate(
      "registrationFeeSnapshot.contributionAmount",
      "La répartition de la contribution est incorrecte."
    );
  }

  // Vérifier la cohérence du statut de contribution
  if (snapshot.contributionApplied === false) {
    if (
      contributionAmount !== 0 ||
      platformAmount !== 0 ||
      schoolAmount !== 0 ||
      snapshot.contributionConfigId != null
    ) {
      this.invalidate(
        "registrationFeeSnapshot.contributionApplied",
        "Une inscription exonérée ne peut pas contenir de contribution."
      );
    }
  }

  // Une contribution appliquée doit avoir une configuration
  // et un montant strictement positif.
  if (
    snapshot.contributionApplied === true &&
    (
      !snapshot.contributionConfigId ||
      contributionAmount <= 0
    )
  ) {
    this.invalidate(
      "registrationFeeSnapshot.contributionConfigId",
      "Une contribution appliquée doit avoir une configuration et un montant positif."
    );
  }
});

// =====================================================
// AUTOMATIC TUITION CALCULATION
// =====================================================

registerSchema.pre("validate", function () {
  const tuitionFee = Number(this.tuitionFee);

  if (
    !Number.isFinite(tuitionFee) ||
    tuitionFee < 0
  ) {
    return;
  }

  const roundMoney = (value) =>
    Math.round((value + Number.EPSILON) * 100) / 100;

  // Calculer le total des paiements scolaires
  const totalPaid = roundMoney(
    (this.payments || []).reduce(
      (total, payment) =>
        total + Number(payment.amount || 0),
      0
    )
  );

  const normalizedTuitionFee = roundMoney(tuitionFee);

  this.montantPaye = totalPaid;

  this.reste = Math.max(
    0,
    roundMoney(normalizedTuitionFee - totalPaid)
  );

  // Déterminer le statut de paiement
  if (totalPaid === 0) {
    this.paidStatus = "AUCUN_PAIEMENT";
  } else if (totalPaid >= normalizedTuitionFee) {
    this.paidStatus = "SOLDE";
  } else {
    this.paidStatus = "PAIEMENT_ENCOURS";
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
  }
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
  mongoose.models.Register ||
  mongoose.model("Register", registerSchema);

module.exports = Register;
