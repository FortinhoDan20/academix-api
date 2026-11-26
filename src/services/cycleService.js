
const mongoose = require("mongoose");

const Cycle = require("../models/cycle");
const Section = require("../models/section");
const Options = require("../models/options");
const Classroom = require("../models/classroom");
const Register = require("../models/register");
const Fees = require("../models/fees");

// ==========================================
// 1. CONSTANTES
// ==========================================

const CYCLE_TYPES = [
  "MATERNELLE",
  "PRIMAIRE",
  "SECONDAIRE",
];

// ==========================================
// 2. ERREUR MÉTIER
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
    throw createServiceError(`${fieldName} invalide.`, 400);
  }
};

// ==========================================
// 4. NORMALISATION DU NOM
// ==========================================

const normalizeName = (name) => {
  if (typeof name !== "string" || !name.trim()) {
    throw createServiceError("Le nom du cycle est obligatoire.");
  }

  const cleanName = name.trim().replace(/\s+/g, " ");

  if (cleanName.length > 100) {
    throw createServiceError(
      "Le nom du cycle ne peut pas dépasser 100 caractères."
    );
  }

  return cleanName
    .toLowerCase()
    .split(" ")
    .map(
      (word) => word.charAt(0).toUpperCase() + word.slice(1)
    )
    .join(" ");
};

// ==========================================
// 5. VALIDATION DU TYPE
// ==========================================

const normalizeCycleType = (type) => {
  if (typeof type !== "string" || !type.trim()) {
    throw createServiceError(
      "Le type du cycle est obligatoire."
    );
  }

  const cleanType = type.trim().toUpperCase();

  if (!CYCLE_TYPES.includes(cleanType)) {
    throw createServiceError(
      "Type de cycle invalide. Les types autorisés sont MATERNELLE, PRIMAIRE et SECONDAIRE."
    );
  }

  return cleanType;
};

// ==========================================
// 6. GÉNÉRATION DU SLUG
// ==========================================

const generateSlug = (name) => {
  return name
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");
};

// ==========================================
// 7. VÉRIFICATION DU CYCLE
// ==========================================

const findCycle = async (cycleId, schoolId) => {
  validateObjectId(cycleId, "Identifiant du cycle");
  validateObjectId(schoolId, "Identifiant de l'établissement");

  const cycle = await Cycle.findOne({
    _id: cycleId,
    schoolId,
  });

  if (!cycle) {
    throw createServiceError("Cycle introuvable.", 404);
  }

  return cycle;
};

// ==========================================
// 8. CRÉATION D'UN CYCLE
// ==========================================

const createCycle = async ({
  name,
  type,
  schoolId,
  userId,
}) => {
  validateObjectId(schoolId, "Identifiant de l'établissement");

  const cleanName = normalizeName(name);
  const cleanType = normalizeCycleType(type);
  const slug = generateSlug(cleanName);

  // Vérification du nom / slug
  const existingSlug = await Cycle.findOne({
    schoolId,
    slug,
  });

  if (existingSlug) {
    throw createServiceError(
      "Un cycle portant ce nom existe déjà dans votre établissement.",
      409
    );
  }

  // Un établissement ne peut avoir qu'un cycle de chaque type.
  const existingType = await Cycle.findOne({
    schoolId,
    type: cleanType,
  });

  if (existingType) {
    throw createServiceError(
      `Votre établissement possède déjà un cycle de type ${cleanType}.`,
      409
    );
  }

  try {
    return await Cycle.create({
      schoolId,
      name: cleanName,
      slug,
      type: cleanType,
      isActive: true,
      createdBy: userId || null,
    });
  } catch (error) {
    if (error.code === 11000) {
      throw createServiceError(
        "Un cycle portant ce nom ou ce type existe déjà dans votre établissement.",
        409
      );
    }

    throw error;
  }
};

// ==========================================
// 9. LISTE DES CYCLES
// ==========================================

const getAllCycles = async (
  schoolId,
  { includeInactive = false, type = null } = {}
) => {
  validateObjectId(schoolId, "Identifiant de l'établissement");

  const filter = { schoolId };

  if (!includeInactive) {
    filter.isActive = true;
  }

  if (type) {
    filter.type = normalizeCycleType(type);
  }

  return Cycle.find(filter).sort({
    type: 1,
    name: 1,
  });
};

// ==========================================
// 10. CONSULTATION D'UN CYCLE
// ==========================================

const getCycleById = async (cycleId, schoolId) => {
  return findCycle(cycleId, schoolId);
};

// ==========================================
// 11. MODIFICATION D'UN CYCLE
// ==========================================

const updateCycle = async ({
  cycleId,
  schoolId,
  name,
  userId,
}) => {
  const cycle = await findCycle(cycleId, schoolId);

  if (!cycle.isActive) {
    throw createServiceError(
      "Impossible de modifier un cycle désactivé.",
      400
    );
  }

  const cleanName = normalizeName(name);
  const slug = generateSlug(cleanName);

  const duplicate = await Cycle.findOne({
    schoolId,
    slug,
    _id: { $ne: cycleId },
  });

  if (duplicate) {
    throw createServiceError(
      "Un autre cycle porte déjà ce nom dans votre établissement.",
      409
    );
  }

  // Le type du cycle reste inchangé.
  cycle.name = cleanName;
  cycle.slug = slug;
  cycle.updatedBy = userId || null;

  try {
    await cycle.save();
    return cycle;
  } catch (error) {
    if (error.code === 11000) {
      throw createServiceError(
        "Un autre cycle porte déjà ce nom dans votre établissement.",
        409
      );
    }

    throw error;
  }
};

// ==========================================
// 12. DÉSACTIVATION
// ==========================================

const disableCycle = async ({
  cycleId,
  schoolId,
  userId,
}) => {
  const cycle = await findCycle(cycleId, schoolId);

  if (!cycle.isActive) {
    throw createServiceError(
      "Ce cycle est déjà désactivé.",
      409
    );
  }

  cycle.isActive = false;
  cycle.updatedBy = userId || null;

  await cycle.save();

  return cycle;
};

// ==========================================
// 13. RÉACTIVATION
// ==========================================

const enableCycle = async ({
  cycleId,
  schoolId,
  userId,
}) => {
  const cycle = await findCycle(cycleId, schoolId);

  if (cycle.isActive) {
    throw createServiceError(
      "Ce cycle est déjà actif.",
      409
    );
  }

  cycle.isActive = true;
  cycle.updatedBy = userId || null;

  await cycle.save();

  return cycle;
};

// ==========================================
// 14. VÉRIFICATION DES DÉPENDANCES
// ==========================================

const getCycleDependencies = async (cycleId, schoolId) => {
  const [
    sections,
    options,
    classrooms,
    registrations,
    fees,
  ] = await Promise.all([
    Section.countDocuments({ cycleId, schoolId }),
    Options.countDocuments({ cycleId, schoolId }),
    Classroom.countDocuments({ cycleId, schoolId }),
    Register.countDocuments({ cycleId, schoolId }),
    Fees.countDocuments({ cycleId, schoolId }),
  ]);

  return {
    sections,
    options,
    classrooms,
    registrations,
    fees,
    total: sections + options + classrooms + registrations + fees,
  };
};

// ==========================================
// 15. SUPPRESSION PHYSIQUE PROTÉGÉE
// ==========================================

const deleteCycle = async ({ cycleId, schoolId }) => {
  const cycle = await findCycle(cycleId, schoolId);

  const dependencies = await getCycleDependencies(
    cycle._id,
    schoolId
  );

  if (dependencies.total > 0) {
    throw createServiceError(
      "Impossible de supprimer ce cycle : il est utilisé par des données scolaires.",
      409
    );
  }

  await Cycle.deleteOne({
    _id: cycle._id,
    schoolId,
  });

  return {
    deleted: true,
    cycleId: cycle._id,
  };
};

// ==========================================
// 16. EXPORTS
// ==========================================

module.exports = {
  createCycle,
  getAllCycles,
  getCycleById,
  updateCycle,
  disableCycle,
  enableCycle,
  deleteCycle,
  getCycleDependencies,
};
