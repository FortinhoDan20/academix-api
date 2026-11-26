
const mongoose = require("mongoose");

const PlatformFeeConfig = require("../models/platformFeeConfig");

// ==========================================
// 1. CONSTANTES
// ==========================================

const CONTRIBUTION_TYPES = ["REGISTRATION"];

const PLATFORM_SHARE = 0.70;

// ==========================================
// 2. ERREURS METIER
// ==========================================

const createServiceError = (message, statusCode = 400) => {
  const error = new Error(message);
  error.statusCode = statusCode;
  return error;
};

// ==========================================
// 3. VALIDATION DES IDENTIFIANTS
// ==========================================

const validateObjectId = (id, fieldName = "Identifiant") => {
  if (!mongoose.Types.ObjectId.isValid(id)) {
    throw createServiceError(`${fieldName} invalide.`);
  }
};

// ==========================================
// 4. NORMALISATION
// ==========================================

const normalizeName = (name) => {
  if (typeof name !== "string" || !name.trim()) {
    throw createServiceError(
      "Le nom de la configuration est obligatoire."
    );
  }

  const cleanName = name.trim().replace(/\s+/g, " ");

  if (cleanName.length > 100) {
    throw createServiceError(
      "Le nom ne peut pas dépasser 100 caractères."
    );
  }

  return cleanName;
};

const normalizeType = (type) => {
  if (typeof type !== "string") {
    throw createServiceError(
      "Le type de contribution est obligatoire."
    );
  }

  const cleanType = type.trim().toUpperCase();

  if (!CONTRIBUTION_TYPES.includes(cleanType)) {
    throw createServiceError(
      "Type de contribution invalide."
    );
  }

  return cleanType;
};

// ==========================================
// 5. VALIDATION DES MONTANTS
// ==========================================

const validateAmount = (value, fieldName) => {
  if (
    typeof value !== "number" ||
    !Number.isFinite(value) ||
    value <= 0
  ) {
    throw createServiceError(
      `${fieldName} doit être un nombre supérieur à zéro.`
    );
  }

  if (Math.round(value * 100) !== value * 100) {
    throw createServiceError(
      `${fieldName} ne peut pas avoir plus de deux décimales.`
    );
  }

  return Math.round(value * 100) / 100;
};

// ==========================================
// 6. CALCUL AUTOMATIQUE DE LA REPARTITION
// ==========================================

const calculateDistribution = (amount) => {
  const platformAmount = Math.round(
    amount * PLATFORM_SHARE * 100
  ) / 100;

  // Le solde revient à l'établissement.
  const schoolAmount = Math.round(
    (amount - platformAmount) * 100
  ) / 100;

  return {
    platform: platformAmount,
    school: schoolAmount,
  };
};

// ==========================================
// 7. VALIDATION DES DATES
// ==========================================

const normalizeDate = (value, fieldName) => {
  const date = new Date(value);

  if (!value || Number.isNaN(date.getTime())) {
    throw createServiceError(
      `${fieldName} est invalide.`
    );
  }

  return date;
};

// ==========================================
// 8. CREATION D'UNE NOUVELLE CONFIGURATION
// ==========================================

const createPlatformFeeConfig = async ({
  type,
  name,
  amount,
  currency = "USD",
  effectiveFrom,
  effectiveTo = null,
  userId,
}) => {
  const cleanType = normalizeType(type);
  const cleanName = normalizeName(name);

  const cleanAmount = validateAmount(
    amount,
    "Le montant total"
  );

  // ------------------------------------------
  // Validation de la devise
  // ------------------------------------------

  const cleanCurrency =
    typeof currency === "string"
      ? currency.trim().toUpperCase()
      : "";

  if (cleanCurrency !== "USD") {
    throw createServiceError(
      "La devise autorisée actuellement est USD."
    );
  }

  // ------------------------------------------
  // Calcul automatique 70/30
  // ------------------------------------------

  const distribution = calculateDistribution(cleanAmount);

  // ------------------------------------------
  // Validation des dates
  // ------------------------------------------

  const startDate = normalizeDate(
    effectiveFrom,
    "La date de début"
  );

  const endDate = effectiveTo
    ? normalizeDate(effectiveTo, "La date de fin")
    : null;

  if (endDate && endDate <= startDate) {
    throw createServiceError(
      "La date de fin doit être postérieure à la date de début."
    );
  }

  // ------------------------------------------
  // Vérification de l'identifiant utilisateur
  // ------------------------------------------

  if (userId) {
    validateObjectId(userId, "Identifiant utilisateur");
  }

  // ------------------------------------------
  // Transaction MongoDB
  // ------------------------------------------

  const session = await mongoose.startSession();

  let createdConfig;

  try {
    await session.withTransaction(async () => {
      const maximumDate = new Date(
        "9999-12-31T23:59:59.999Z"
      );

      // Recherche des configurations actives
      // dont les périodes chevauchent la nouvelle période.

      const overlappingConfigs =
        await PlatformFeeConfig.find({
          type: cleanType,
          isActive: true,

          effectiveFrom: {
            $lte: endDate || maximumDate,
          },

          $or: [
            { effectiveTo: null },
            { effectiveTo: { $gte: startDate } },
          ],
        }).session(session);

      // ----------------------------------------
      // Vérification des configurations futures
      // ----------------------------------------

      const futureConfigs = overlappingConfigs.filter(
        (config) =>
          config.effectiveFrom.getTime() >=
          startDate.getTime()
      );

      if (futureConfigs.length > 0) {
        throw createServiceError(
          "Une configuration existe déjà à cette date ou dans cette période future.",
          409
        );
      }

      // ----------------------------------------
      // Identification de l'ancienne configuration
      // ----------------------------------------

      const previousConfigs = overlappingConfigs.filter(
        (config) =>
          config.effectiveFrom.getTime() <
          startDate.getTime()
      );

      if (previousConfigs.length > 1) {
        throw createServiceError(
          "Plusieurs anciennes configurations se chevauchent. Une vérification manuelle est nécessaire.",
          409
        );
      }

      // ----------------------------------------
      // Clôture automatique de l'ancienne version
      // ----------------------------------------

      if (previousConfigs.length === 1) {
        const previousConfig = previousConfigs[0];

        const closingDate = new Date(
          startDate.getTime() - 1
        );

        await PlatformFeeConfig.findByIdAndUpdate(
          previousConfig._id,
          {
            $set: {
              effectiveTo: closingDate,
              updatedBy: userId || null,
            },
          },
          {
            new: true,
            runValidators: true,
            session,
          }
        );
      }

      // ----------------------------------------
      // Création de la nouvelle version
      // ----------------------------------------

      const newConfig = new PlatformFeeConfig({
        type: cleanType,
        name: cleanName,
        amount: cleanAmount,
        currency: cleanCurrency,

        distribution,

        effectiveFrom: startDate,
        effectiveTo: endDate,

        isActive: true,

        createdBy: userId || null,
        updatedBy: userId || null,
      });

      await newConfig.save({ session });

      createdConfig = newConfig;
    });

    return createdConfig;
  } catch (error) {
    if (error.code === 11000) {
      throw createServiceError(
        "Cette configuration existe déjà.",
        409
      );
    }

    throw error;
  } finally {
    await session.endSession();
  }
};

// ==========================================
// 9. LISTE DES CONFIGURATIONS
// ==========================================

const getAllPlatformFeeConfigs = async ({
  type = null,
  includeInactive = false,
} = {}) => {
  const filter = {};

  if (type) {
    filter.type = normalizeType(type);
  }

  if (!includeInactive) {
    filter.isActive = true;
  }

  return PlatformFeeConfig.find(filter).sort({
    type: 1,
    effectiveFrom: -1,
    createdAt: -1,
  });
};

// ==========================================
// 10. CONSULTATION PAR IDENTIFIANT
// ==========================================

const getPlatformFeeConfigById = async (configId) => {
  validateObjectId(
    configId,
    "Identifiant de configuration"
  );

  const config = await PlatformFeeConfig.findById(configId);

  if (!config) {
    throw createServiceError(
      "Configuration financière introuvable.",
      404
    );
  }

  return config;
};

// ==========================================
// 11. CONFIGURATION APPLICABLE A UNE DATE
// ==========================================

const getApplicablePlatformFeeConfig = async ({
  type,
  date = new Date(),
}) => {
  const cleanType = normalizeType(type);

  const referenceDate = normalizeDate(
    date,
    "La date de référence"
  );

  return PlatformFeeConfig.findOne({
    type: cleanType,
    isActive: true,

    effectiveFrom: {
      $lte: referenceDate,
    },

    $or: [
      { effectiveTo: null },
      { effectiveTo: { $gte: referenceDate } },
    ],
  }).sort({
    effectiveFrom: -1,
  });
};

// ==========================================
// 12. EXPORTS
// ==========================================

module.exports = {
  createPlatformFeeConfig,
  getAllPlatformFeeConfigs,
  getPlatformFeeConfigById,
  getApplicablePlatformFeeConfig,
};
