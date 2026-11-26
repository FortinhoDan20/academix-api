
const Fees = require("../models/fees");
const School = require("../models/school");
const Cycle = require("../models/cycle");
const SchoolYear = require("../models/schoolYear");
const PlatformFeeConfig = require("../models/platformFeeConfig");
const mongoose = require("mongoose");

// ==========================================
// UTILITAIRES
// ==========================================

const createError = (message, status = 400) => {
  const error = new Error(message);
  error.status = status;
  return error;
};

const validateObjectId = (id, fieldName) => {
  if (!mongoose.Types.ObjectId.isValid(id)) {
    throw createError(`${fieldName} invalide.`);
  }
};

const validateAmount = (amount, fieldName) => {
  if (
    amount === undefined ||
    amount === null ||
    typeof amount !== "number" ||
    !Number.isFinite(amount) ||
    amount < 0
  ) {
    throw createError(`${fieldName} doit être un nombre positif ou égal à zéro.`);
  }
};

// ==========================================
// CONFIGURATION CONTRIBUTION SYSTEME
// ==========================================

const getApplicablePlatformFee = async (school, schoolYear) => {
  const billing = school.billing || {};

  // Exonération pour l'année scolaire concernée
  if (
    billing.isExempt &&
    billing.exemptionAcademicYearId &&
    billing.exemptionAcademicYearId.toString() === schoolYear._id.toString()
  ) {
    return 0;
  }

  // Exonération selon la période
  if (
    billing.isExempt &&
    billing.exemptionStartDate &&
    billing.exemptionEndDate
  ) {
    const now = new Date();

    if (
      now >= billing.exemptionStartDate &&
      now <= billing.exemptionEndDate
    ) {
      return 0;
    }
  }

  // Exonération générale
  if (billing.isExempt) {
    return 0;
  }

  const now = new Date();

  const config = await PlatformFeeConfig.findOne({
    type: "REGISTRATION",
    isActive: true,
    effectiveFrom: { $lte: now },
    $or: [
      { effectiveTo: null },
      { effectiveTo: { $gte: now } },
    ],
  }).sort({ effectiveFrom: -1 });

  if (!config) {
    throw createError(
      "Aucune configuration active de contribution système n'est disponible.",
      409
    );
  }

  return config.amount;
};

// ==========================================
// CREATE FEES
// ==========================================

const createFees = async (schoolId, data, userId) => {
  validateObjectId(schoolId, "School ID");
  validateObjectId(data.cycleId, "Cycle ID");
  validateObjectId(data.yearId, "Year ID");

  validateAmount(data.registerFee, "Les frais d'inscription");
  validateAmount(data.tuitionFee, "Les frais scolaires");

  const school = await School.findById(schoolId);

  if (!school) {
    throw createError("Établissement introuvable.", 404);
  }

  if (school.status !== "ACTIVE" || !school.isActive) {
    throw createError(
      "L'établissement doit être actif pour configurer ses frais.",
      403
    );
  }

  const cycle = await Cycle.findOne({
    _id: data.cycleId,
    schoolId,
    isActive: true,
  });

  if (!cycle) {
    throw createError(
      "Cycle introuvable, inactif ou appartenant à un autre établissement.",
      404
    );
  }

  const schoolYear = await SchoolYear.findById(data.yearId);

  if (!schoolYear) {
    throw createError("Année scolaire introuvable.", 404);
  }

  // Vérifier les doublons avant création
  const existingFees = await Fees.findOne({
    schoolId,
    cycleId: data.cycleId,
    yearId: data.yearId,
  });

  if (existingFees) {
    throw createError(
      "Une grille tarifaire existe déjà pour ce cycle et cette année scolaire.",
      409
    );
  }

  const systemFee = await getApplicablePlatformFee(school, schoolYear);

  const fees = await Fees.create({
    schoolId,
    cycleId: data.cycleId,
    yearId: data.yearId,
    registerFee: data.registerFee,
    tuitionFee: data.tuitionFee,
    systemFee,
    registerTotal: data.registerFee + systemFee,
    status: "ONGOING",
    createdBy: userId,
    updatedBy: userId,
  });

  return fees;
};

// ==========================================
// GET ALL FEES
// ==========================================

const getAllFees = async (schoolId, filters = {}) => {
  validateObjectId(schoolId, "School ID");

  const query = { schoolId };

  if (filters.status) {
    if (!["ONGOING", "ANTERIOR"].includes(filters.status)) {
      throw createError("Statut de grille tarifaire invalide.");
    }

    query.status = filters.status;
  }

  if (filters.cycleId) {
    validateObjectId(filters.cycleId, "Cycle ID");
    query.cycleId = filters.cycleId;
  }

  if (filters.yearId) {
    validateObjectId(filters.yearId, "Year ID");
    query.yearId = filters.yearId;
  }

  return Fees.find(query)
    .populate("cycleId", "name type slug")
    .populate("yearId", "year current")
    .sort({ createdAt: -1 });
};

// ==========================================
// GET FEES BY ID
// ==========================================

const getFeesById = async (schoolId, feesId) => {
  validateObjectId(schoolId, "School ID");
  validateObjectId(feesId, "Fees ID");

  const fees = await Fees.findOne({
    _id: feesId,
    schoolId,
  })
    .populate("cycleId", "name type slug")
    .populate("yearId", "year current");

  if (!fees) {
    throw createError("Grille tarifaire introuvable.", 404);
  }

  return fees;
};

// ==========================================
// GET FEES BY CYCLE AND YEAR
// ==========================================

const getFeesByCycle = async (schoolId, cycleId, yearId) => {
  validateObjectId(schoolId, "School ID");
  validateObjectId(cycleId, "Cycle ID");
  validateObjectId(yearId, "Year ID");

  const fees = await Fees.findOne({
    schoolId,
    cycleId,
    yearId,
  })
    .populate("cycleId", "name type slug")
    .populate("yearId", "year current");

  if (!fees) {
    throw createError(
      "Aucune grille tarifaire trouvée pour ce cycle et cette année scolaire.",
      404
    );
  }

  return fees;
};

// ==========================================
// UPDATE FEES
// ==========================================

const updateFees = async (schoolId, feesId, data, userId) => {
  validateObjectId(schoolId, "School ID");
  validateObjectId(feesId, "Fees ID");

  const allowedFields = ["registerFee", "tuitionFee"];
  const updateData = {};

  for (const field of allowedFields) {
    if (data[field] !== undefined) {
      validateAmount(data[field], field);

      updateData[field] = data[field];
    }
  }

  if (Object.keys(updateData).length === 0) {
    throw createError("Aucune donnée valide à modifier.");
  }

  const fees = await Fees.findOne({
    _id: feesId,
    schoolId,
  });

  if (!fees) {
    throw createError("Grille tarifaire introuvable.", 404);
  }

  if (fees.status !== "ONGOING") {
    throw createError(
      "Une ancienne grille tarifaire ne peut pas être modifiée.",
      403
    );
  }

  Object.assign(fees, updateData);

  fees.updatedBy = userId;

  await fees.save();

  return fees;
};

// ==========================================
// ARCHIVE FEES
// ==========================================

const archiveFees = async (schoolId, feesId, userId) => {
  validateObjectId(schoolId, "School ID");
  validateObjectId(feesId, "Fees ID");

  const fees = await Fees.findOne({
    _id: feesId,
    schoolId,
  });

  if (!fees) {
    throw createError("Grille tarifaire introuvable.", 404);
  }

  if (fees.status === "ANTERIOR") {
    throw createError("Cette grille tarifaire est déjà archivée.", 409);
  }

  fees.status = "ANTERIOR";
  fees.updatedBy = userId;

  await fees.save();

  return fees;
};

// ==========================================
// EXPORT
// ==========================================

module.exports = {
  createFees,
  getAllFees,
  getFeesById,
  getFeesByCycle,
  updateFees,
  archiveFees,
};
