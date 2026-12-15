const mongoose = require("mongoose");

const Payment = require("../models/payment");
const Register = require("../models/register");
const School = require("../models/school");
const SchoolYear = require("../models/schoolYear");
const ClassGroup = require("../models/classGroup");
const RevAcademix = require("../models/revAcademix");
const RevSchool = require("../models/revSchool");
const PlatformFeeConfig = require("../models/platformFeeConfig");

const generatePaymentNumber = require("../utils/generatePaymentNumber");

// =====================================================
// HELPERS
// =====================================================

const createError = (message, statusCode = 400) => {
  const error = new Error(message);
  error.statusCode = statusCode;
  return error;
};

const roundMoney = (value) =>
  Math.round((Number(value) + Number.EPSILON) * 100) / 100;

const sameMoney = (a, b) =>
  Math.round(Number(a) * 100) === Math.round(Number(b) * 100);

const validateObjectId = (id, field) => {
  if (!mongoose.Types.ObjectId.isValid(id)) {
    throw createError(`${field} invalide.`);
  }
};

const populatePayment = (query) =>
  query
    .populate("cashierId", "username name")
    .populate("schoolId", "schoolName schoolCode")
    .populate({
      path: "registerId",
      populate: [
        {
          path: "studentId",
          select: "matricule nom postnom prenom sexe",
        },
        {
          path: "yearId",
          select: "year",
        },
        {
          path: "classGroupId",
          populate: [
            { path: "cycleId", select: "name" },
            { path: "sectionId", select: "name" },
            { path: "optionId", select: "name" },
            { path: "classroomId", select: "name" },
          ],
        },
      ],
    })
    .populate("yearId", "year");

// =====================================================
// REGISTRATION CONTRIBUTION
// =====================================================

const getRegistrationContribution = async ({
  school,
  fees,
  register,
  session,
}) => {
  if (!school) {
    throw createError("Établissement introuvable.", 404);
  }

  const baseRegistrationFee = roundMoney(fees.registerFee);
  const contributionAmount = roundMoney(fees.systemFee || 0);

  const billing = school.billing;

  if (!billing) {
    throw createError(
      "La configuration de facturation de cet établissement est absente.",
      409
    );
  }

  // L'exonération doit être décidée manuellement.
  if (billing.isExempt === true) {
    if (billing.billingStatus !== "EXEMPT") {
      throw createError(
        "Le statut d'exonération de l'établissement est incohérent.",
        409
      );
    }

    if (contributionAmount !== 0) {
      throw createError(
        "Cet établissement est exonéré, mais la grille tarifaire contient une contribution système.",
        409
      );
    }

    return {
      applied: false,
      configId: null,
      currency: "USD",
      baseRegistrationFee,
      totalContribution: 0,
      platformAmount: 0,
      schoolAmount: 0,
    };
  }

  // Seul le statut ACTIVE autorise la perception de la contribution.
  if (billing.billingStatus !== "ACTIVE") {
    throw createError(
      "La facturation de la contribution Academix n'est pas activée pour cet établissement.",
      409
    );
  }

  if (contributionAmount <= 0) {
    throw createError(
      "La contribution système est absente de la grille tarifaire.",
      409
    );
  }

  const registrationDate = register.registerDate || new Date();

  const config = await PlatformFeeConfig.findOne({
    type: "REGISTRATION",
    isActive: true,
    effectiveFrom: { $lte: registrationDate },
    $or: [
      { effectiveTo: null },
      { effectiveTo: { $gte: registrationDate } },
    ],
  })
    .sort({ effectiveFrom: -1 })
    .session(session);

  if (!config) {
    throw createError(
      "Aucune configuration de contribution système applicable à cette inscription.",
      409
    );
  }

  if (!sameMoney(config.amount, contributionAmount)) {
    throw createError(
      "Le montant système de la grille tarifaire ne correspond pas à la configuration applicable.",
      409
    );
  }

  const platformAmount = roundMoney(config.distribution.platform);
  const schoolAmount = roundMoney(config.distribution.school);

  if (!sameMoney(platformAmount + schoolAmount, contributionAmount)) {
    throw createError(
      "La répartition de la contribution système est incorrecte.",
      409
    );
  }

  return {
    applied: true,
    configId: config._id,
    currency: config.currency,
    baseRegistrationFee,
    totalContribution: contributionAmount,
    platformAmount,
    schoolAmount,
  };
};
// =====================================================
// CREATE REGISTRATION PAYMENT
// =====================================================

const createRegistrationPayment = async ({
  register,
  schoolId,
  cashierId,
  amountPaid,
  paymentMode,
  session,
}) => {
  // 1. Vérifier si les frais d'inscription sont déjà payés.
  if (register.registrationFeePaid) {
    throw createError(
      "Les frais d'inscription de cet élève sont déjà payés.",
      409
    );
  }

  // 2. Les frais d'inscription doivent être payés intégralement.
  if (paymentMode !== "CASH") {
    throw createError(
      "Les frais d'inscription doivent être payés intégralement au comptant."
    );
  }

  // 3. Vérifier le groupe pédagogique.
  const classGroup = await ClassGroup.findOne({
    _id: register.classGroupId,
    schoolId,
    yearId: register.yearId,
  }).session(session);

  if (!classGroup) {
    throw createError(
      "Groupe pédagogique introuvable ou non rattaché à cet établissement.",
      404
    );
  }

  // 4. Déterminer le montant exigible et le snapshot.
  const rawExpectedAmount = Number(register.fraisInscription);

  if (
    !Number.isFinite(rawExpectedAmount) ||
    rawExpectedAmount <= 0
  ) {
    throw createError(
      "Le montant des frais d'inscription enregistré est invalide.",
      409
    );
  }

  const expectedAmount = roundMoney(rawExpectedAmount);

  const registrationSnapshot = register.registrationFeeSnapshot;

  let contributionSnapshot;

  const hasRegistrationSnapshot =
    registrationSnapshot &&
    registrationSnapshot.totalAmount !== undefined &&
    registrationSnapshot.totalAmount !== null;

  if (hasRegistrationSnapshot) {
    // NOUVELLES INSCRIPTIONS : utiliser exclusivement le snapshot enregistré.
    const snapshotTotal = roundMoney(registrationSnapshot.totalAmount);
    const baseAmount = roundMoney(registrationSnapshot.baseAmount);
    const contributionAmount = roundMoney(
      registrationSnapshot.contributionAmount
    );
    const platformAmount = roundMoney(
      registrationSnapshot.platformAmount
    );
    const schoolAmount = roundMoney(
      registrationSnapshot.schoolAmount
    );

    if (!sameMoney(snapshotTotal, expectedAmount)) {
      throw createError(
        "Le snapshot tarifaire ne correspond pas au montant enregistré dans l'inscription.",
        409
      );
    }

    if (!sameMoney(baseAmount + contributionAmount, snapshotTotal)) {
      throw createError(
        "Le calcul du snapshot tarifaire est incohérent.",
        409
      );
    }

    if (!sameMoney(platformAmount + schoolAmount, contributionAmount)) {
      throw createError(
        "La répartition de la contribution enregistrée est incorrecte.",
        409
      );
    }

    if (
      registrationSnapshot.contributionApplied &&
      (!registrationSnapshot.contributionConfigId ||
        contributionAmount <= 0)
    ) {
      throw createError(
        "Le snapshot de contribution est incomplet.",
        409
      );
    }

    if (
      !registrationSnapshot.contributionApplied &&
      (
        contributionAmount !== 0 ||
        platformAmount !== 0 ||
        schoolAmount !== 0
      )
    ) {
      throw createError(
        "Le snapshot d'une inscription exonérée contient une contribution.",
        409
      );
    }

    contributionSnapshot = {
      applied: registrationSnapshot.contributionApplied,
      breakdownKnown: true,
      configId: registrationSnapshot.contributionConfigId || null,
      currency: registrationSnapshot.currency || "USD",
      baseRegistrationFee: baseAmount,
      totalContribution: contributionAmount,
      platformAmount,
      schoolAmount,
    };
  } else {
    // ANCIENNES INSCRIPTIONS :
    // conserver le montant historique sans inventer sa répartition.
    contributionSnapshot = {
      applied: false,
      breakdownKnown: false,
      configId: null,
      currency: "USD",
      baseRegistrationFee: 0,
      totalContribution: 0,
      platformAmount: 0,
      schoolAmount: 0,
    };
  }

  // 5. Vérifier que le paiement est intégral.
  if (!sameMoney(amountPaid, expectedAmount)) {
    throw createError(
      `Le paiement doit être intégral. Montant exigible : ${expectedAmount.toFixed(2)} USD.`
    );
  }

  // 6. Générer le numéro de paiement dans la transaction.
  const paymentNumber = await generatePaymentNumber(
    schoolId,
    session
  );

  // 7. Créer le paiement.
  const [payment] = await Payment.create(
    [
      {
        paymentNumber,
        schoolId,
        registerId: register._id,
        yearId: register.yearId,
        cashierId,
        amountPaid: expectedAmount,
        feeType: "REGISTRATION",
        paymentMode: "CASH",
        month: null,
        tranche: null,
        contributionSnapshot,
      },
    ],
    { session }
  );

  // 8. Enregistrer la part destinée à Academix.
  if (
    contributionSnapshot.breakdownKnown &&
    contributionSnapshot.applied &&
    contributionSnapshot.platformAmount > 0
  ) {
    await RevAcademix.create(
      [
        {
          schoolId,
          paymentId: payment._id,
          registerId: register._id,
          amount: contributionSnapshot.platformAmount,
          currency: contributionSnapshot.currency,
          contributionType: "REGISTRATION",
        },
      ],
      { session }
    );
  }

  // 9. Enregistrer la part destinée à l'établissement.
  if (
    contributionSnapshot.breakdownKnown &&
    contributionSnapshot.applied &&
    contributionSnapshot.schoolAmount > 0
  ) {
    await RevSchool.create(
      [
        {
          schoolId,
          paymentId: payment._id,
          registerId: register._id,
          amount: contributionSnapshot.schoolAmount,
          currency: contributionSnapshot.currency,
          contributionType: "REGISTRATION",
        },
      ],
      { session }
    );
  }

  // 10. Marquer les frais d'inscription comme payés.
  const updatedRegister = await Register.findOneAndUpdate(
    {
      _id: register._id,
      schoolId,
      registrationFeePaid: false,
    },
    {
      $set: {
        registrationFeePaid: true,
      },
    },
    {
      new: true,
      session,
      runValidators: true,
    }
  );

  if (!updatedRegister) {
    throw createError(
      "Les frais d'inscription ont déjà été réglés par une autre opération.",
      409
    );
  }

  return payment;
};
// =====================================================
// CREATE TUITION PAYMENT
// =====================================================


const createTuitionPayment = async ({
  register,
  schoolId,
  cashierId,
  amountPaid,
  paymentMode,
  month,
  tranche,
  session,
}) => {
  // 1. Vérifier que l'inscription est active.
  if (register.registerStatus !== "ACTIVE") {
    throw createError(
      "Paiement refusé : seuls les élèves ayant une inscription active peuvent effectuer un paiement.",
      403
    );
  }

  // 2. Vérifier l'existence du groupe pédagogique.
  const classGroup = await ClassGroup.findOne({
    _id: register.classGroupId,
    schoolId,
    yearId: register.yearId,
  }).session(session);

  if (!classGroup) {
    throw createError("Groupe pédagogique introuvable.", 404);
  }

  // 3. Vérifier la validité des frais scolaires.
  if (
    !Number.isFinite(register.tuitionFee) ||
    register.tuitionFee < 0
  ) {
    throw createError(
      "Les frais scolaires de cette inscription sont invalides.",
      409
    );
  }

  // 4. Calculer le montant déjà payé.
  const alreadyPaid = roundMoney(
    (register.payments || []).reduce(
      (total, item) => total + Number(item.amount || 0),
      0
    )
  );

  // 5. Calculer le solde restant.
  const remaining = roundMoney(
    register.tuitionFee - alreadyPaid
  );

  if (remaining <= 0) {
    throw createError(
      "Les frais scolaires de cet élève sont déjà soldés.",
      409
    );
  }

  // 6. Vérifier que le paiement ne dépasse pas le solde.
  if (
    amountPaid > remaining &&
    !sameMoney(amountPaid, remaining)
  ) {
    throw createError(
      `Le montant dépasse le solde restant de ${remaining.toFixed(2)} USD.`,
      409
    );
  }

  // 7. Générer le numéro de paiement.
  const paymentNumber = await generatePaymentNumber(
    schoolId,
    session
  );

  // 8. Créer le paiement.
  const [payment] = await Payment.create(
    [
      {
        paymentNumber,
        schoolId,
        registerId: register._id,
        yearId: register.yearId,
        cashierId,
        amountPaid: roundMoney(amountPaid),
        feeType: "TUITION",
        paymentMode: paymentMode || null,
        month: month || null,
        tranche: tranche || null,

        contributionSnapshot: {
          applied: false,
          breakdownKnown: true,
          configId: null,
          currency: "USD",
          baseRegistrationFee: 0,
          totalContribution: 0,
          platformAmount: 0,
          schoolAmount: 0,
        },
      },
    ],
    { session }
  );

  // 9. Enregistrer le versement dans l'historique de Register.
  register.payments.push({
    paymentId: payment._id,
    amount: roundMoney(amountPaid),
    motif: "Frais scolaires",
    date: payment.date,
  });

  // 10. Sauvegarder l'inscription.
  // Le hook pre-validate de Register recalcule :
  // montantPaye, reste et paidStatus.
  await register.save({ session });

  // 11. Retourner le paiement créé.
  return payment;
};

// =====================================================
// CREATE PAYMENT - ENTRY POINT
// =====================================================

const createPayment = async ({
  schoolId,
  cashierId,
  registerId,
  amountPaid,
  feeType,
  paymentMode = null,
  month = null,
  tranche = null,
}) => {
  validateObjectId(schoolId, "schoolId");
  validateObjectId(cashierId, "cashierId");
  validateObjectId(registerId, "registerId");

  if (!["REGISTRATION", "TUITION"].includes(feeType)) {
    throw createError("Type de frais invalide.");
  }

  const amount = Number(amountPaid);

  if (!Number.isFinite(amount) || amount <= 0) {
    throw createError("Le montant payé doit être supérieur à zéro.");
  }

  if (
    paymentMode !== null &&
    !["CASH", "MONTHLY", "INSTALLMENT"].includes(paymentMode)
  ) {
    throw createError("Mode de paiement invalide.");
  }

  if (month !== null && (!Number.isInteger(Number(month)) ||
      Number(month) < 1 || Number(month) > 12)) {
    throw createError("Le mois doit être compris entre 1 et 12.");
  }

  if (feeType === "REGISTRATION" && paymentMode !== "CASH") {
    throw createError("Les frais d'inscription doivent être payés au comptant.");
  }

  const session = await mongoose.startSession();
  let createdPayment;

  try {
    await session.withTransaction(async () => {
      const school = await School.findById(schoolId).session(session);

      if (!school) {
        throw createError("Établissement introuvable.", 404);
      }

      const register = await Register.findOne({
        _id: registerId,
        schoolId,
      }).session(session);

      if (!register) {
        throw createError(
          "Inscription introuvable dans cet établissement.",
          404
        );
      }

      const year = await SchoolYear.findById(register.yearId).session(session);

      if (!year) {
        throw createError("Année scolaire introuvable.", 404);
      }

      if (register.yearStatus !== "ONGOING") {
        throw createError(
          "Impossible d'enregistrer un paiement sur une inscription d'une année scolaire terminée.",
          409
        );
      }

      if (register.registerStatus !== "ACTIVE") {
        throw createError(
          "L'inscription de cet élève n'est pas active.",
          409
        );
      }

      if (feeType === "REGISTRATION") {
        createdPayment = await createRegistrationPayment({
          register,
          schoolId,
          cashierId,
          amountPaid: amount,
          paymentMode,
          session,
        });
      } else {
        createdPayment = await createTuitionPayment({
          register,
          schoolId,
          cashierId,
          amountPaid: amount,
          paymentMode,
          month,
          tranche,
          session,
        });
      }
    });

    return await populatePayment(
      Payment.findOne({
        _id: createdPayment._id,
        schoolId,
      })
    );
  } finally {
    await session.endSession();
  }
};

// =====================================================
// GET ALL PAYMENTS
// =====================================================

const getAllPayments = async ({ schoolId, filters = {} }) => {
  validateObjectId(schoolId, "schoolId");

  const query = { schoolId };

  if (filters.feeType) {
    query.feeType = filters.feeType;
  }

  if (filters.registerId) {
    validateObjectId(filters.registerId, "registerId");
    query.registerId = filters.registerId;
  }

  if (filters.yearId) {
    validateObjectId(filters.yearId, "yearId");
    query.yearId = filters.yearId;
  }

  return populatePayment(
    Payment.find(query).sort({ date: -1 })
  );
};

// =====================================================
// GET CURRENT YEAR PAYMENTS
// =====================================================

const getCurrentPayments = async ({ schoolId }) => {
  validateObjectId(schoolId, "schoolId");

  const currentYear = await SchoolYear.findOne({ current: true });

  if (!currentYear) {
    throw createError("Aucune année scolaire courante.", 404);
  }

  return populatePayment(
    Payment.find({
      schoolId,
      yearId: currentYear._id,
    }).sort({ date: -1 })
  );
};
// =====================================================
// GET PAYMENT STATISTICS BY SCHOOL YEAR
// =====================================================

const getPaymentStatsByYear = async ({
  schoolId,
  fromYear,
  toYear,
} = {}) => {
  validateObjectId(schoolId, "schoolId");

  const yearFilter = {};
  if (fromYear) yearFilter.$gte = fromYear;
  if (toYear) yearFilter.$lte = toYear;

  // SchoolYear est global à la plateforme : on ne filtre donc pas par schoolId.
  const years = await SchoolYear.find(
    Object.keys(yearFilter).length > 0 ? { year: yearFilter } : {}
  ).sort({ year: 1 });

  const schoolObjectId = new mongoose.Types.ObjectId(schoolId);

  const results = await Promise.all(
    years.map(async (year) => {
      const [paymentStats, tuitionStats] = await Promise.all([
        Payment.aggregate([
          {
            $match: {
              schoolId: schoolObjectId,
              yearId: year._id,
            },
          },
          {
            $group: {
              _id: "$feeType",
              totalAmount: { $sum: "$amountPaid" },
              count: { $sum: 1 },
            },
          },
        ]),
        Register.aggregate([
          {
            $match: {
              schoolId: schoolObjectId,
              yearId: year._id,
            },
          },
          {
            $group: {
              _id: null,
              totalAmount: { $sum: "$tuitionFee" },
              collected: { $sum: "$montantPaye" },
              remaining: { $sum: "$reste" },
              registrations: { $sum: 1 },
            },
          },
        ]),
      ]);

      const registrationPayment =
        paymentStats.find((item) => item._id === "REGISTRATION") || {
          totalAmount: 0,
          count: 0,
        };

      const tuitionPayment =
        paymentStats.find((item) => item._id === "TUITION") || {
          totalAmount: 0,
          count: 0,
        };

      const tuition = tuitionStats[0] || {
        totalAmount: 0,
        collected: 0,
        remaining: 0,
        registrations: 0,
      };

      const registrationAmount = roundMoney(registrationPayment.totalAmount);
      const tuitionPaymentAmount = roundMoney(tuitionPayment.totalAmount);

      return {
        yearId: year._id,
        year: year.year,
        registrationPayments: {
          count: registrationPayment.count,
          amount: registrationAmount,
        },
        tuitionPayments: {
          count: tuitionPayment.count,
          amount: tuitionPaymentAmount,
        },
        totalPayments: {
          count: registrationPayment.count + tuitionPayment.count,
          amount: roundMoney(registrationAmount + tuitionPaymentAmount),
        },
        tuition: {
          registrations: tuition.registrations,
          totalAmount: roundMoney(tuition.totalAmount),
          collected: roundMoney(tuition.collected),
          remaining: roundMoney(tuition.remaining),
        },
      };
    })
  );

  return results;
};

// =====================================================
// GET PAYMENT BY ID
// =====================================================

const getPaymentById = async ({ paymentId, schoolId }) => {
  validateObjectId(paymentId, "paymentId");
  validateObjectId(schoolId, "schoolId");

  const payment = await populatePayment(
    Payment.findOne({
      _id: paymentId,
      schoolId,
    })
  );

  if (!payment) {
    throw createError("Paiement introuvable.", 404);
  }

  return payment;
};

// =====================================================
// GET VERIFY PAYMENT BY ID
// =====================================================

const verifyPayment = async ({ paymentId }) => {
  validateObjectId(paymentId, "paymentId");

  const payment = await Payment.findById(paymentId)
    .populate("schoolId", "schoolName schoolCode")
    .populate({
      path: "registerId",
      populate: [
        {
          path: "studentId",
          select: "nom postnom prenom matricule",
        },
        {
          path: "classGroupId",
          populate: [
            { path: "cycleId", select: "name" },
            { path: "sectionId", select: "name" },
            { path: "optionId", select: "name" },
            { path: "classroomId", select: "name" },
          ],
        },
      ],
    });

  if (!payment) {
    throw createError("Reçu introuvable.", 404);
  }

  return {
    paymentNumber: payment.paymentNumber,
    feeType: payment.feeType,
    paymentMode: payment.paymentMode,
    month: payment.month,
    tranche: payment.tranche,
    amountPaid: payment.amountPaid,
    date: payment.date,
    createdAt: payment.createdAt,

    schoolId: payment.schoolId,
    registerId: payment.registerId,
  };
};

// =====================================================
// GET STUDENT PAYMENT HISTORY
// =====================================================

const getStudentPaymentHistory = async ({
  registerId,
  schoolId,
}) => {
  validateObjectId(registerId, "registerId");
  validateObjectId(schoolId, "schoolId");

  const register = await Register.findOne({
    _id: registerId,
    schoolId,
  });

  if (!register) {
    throw createError("Inscription introuvable.", 404);
  }

  const payments = await populatePayment(
    Payment.find({
      registerId,
      schoolId,
    }).sort({ date: -1 })
  );

  return {
    payments,
    tuition: {
      total: roundMoney(register.tuitionFee),
      paid: roundMoney(register.montantPaye),
      remaining: roundMoney(register.reste),
      status: register.paidStatus,
    },
    registration: {
      total: roundMoney(register.fraisInscription),
      paid: register.registrationFeePaid,
    },
  };
};

// =====================================================
// EXPORTS
// =====================================================

module.exports = {
  createPayment,
  getAllPayments,
  getCurrentPayments,
  getPaymentStatsByYear,
  getPaymentById,
  getStudentPaymentHistory,
  verifyPayment
};