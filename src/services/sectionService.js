
const mongoose = require("mongoose");

const Section = require("../models/section");
const Cycle = require("../models/cycle");
const Option = require("../models/options");

// Gestion centralisée des erreurs
const createServiceError = (message, statusCode = 400) => {
  const error = new Error(message);
  error.statusCode = statusCode;
  return error;
};

// Validation des identifiants MongoDB
const validateObjectId = (id, fieldName = "Identifiant") => {
  if (!mongoose.Types.ObjectId.isValid(id)) {
    throw createServiceError(`${fieldName} invalide.`, 400);
  }
};

// Normalisation du nom
const normalizeName = (name) => {
  if (typeof name !== "string" || !name.trim()) {
    throw createServiceError("Le nom de la section est obligatoire.");
  }

  const cleanName = name.trim().replace(/\s+/g, " ");

  if (cleanName.length > 100) {
    throw createServiceError(
      "Le nom de la section ne peut pas dépasser 100 caractères."
    );
  }

  return cleanName;
};

// Normalisation pour comparaison
const generateNormalizedName = (name) =>
  name
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase();

// Vérifier qu'un cycle appartient à l'établissement
const findActiveCycle = async (cycleId, schoolId) => {
  validateObjectId(cycleId, "Identifiant du cycle");

  const cycle = await Cycle.findOne({
    _id: cycleId,
    schoolId,
    isActive: true,
  });

  if (!cycle) {
    throw createServiceError(
      "Cycle introuvable ou désactivé dans votre établissement.",
      404
    );
  }

  return cycle;
};

// Retrouver une section dans l'établissement connecté
const findSection = async (sectionId, schoolId) => {
  validateObjectId(sectionId, "Identifiant de la section");

  const section = await Section.findOne({
    _id: sectionId,
    schoolId,
  });

  if (!section) {
    throw createServiceError(
      "Section introuvable dans votre établissement.",
      404
    );
  }

  return section;
};

// Vérifier l'unicité d'une section dans son cycle
const checkDuplicateSection = async ({
  schoolId,
  cycleId,
  name,
  excludeId = null,
}) => {
  const filter = {
    schoolId,
    cycleId,
    normalizedName: generateNormalizedName(name),
  };

  if (excludeId) {
    filter._id = { $ne: excludeId };
  }

  const existingSection = await Section.findOne(filter);

  if (existingSection) {
    throw createServiceError(
      "Une section portant ce nom existe déjà dans ce cycle.",
      409
    );
  }
};

// 1. CRÉER UNE SECTION
const createSection = async ({
  name,
  cycleId,
  schoolId,
  userId,
}) => {
  if (!schoolId) {
    throw createServiceError("Établissement non identifié.", 400);
  }

  const cleanName = normalizeName(name);

  await findActiveCycle(cycleId, schoolId);

  await checkDuplicateSection({
    schoolId,
    cycleId,
    name: cleanName,
  });

  return Section.create({
    schoolId,
    cycleId,
    name: cleanName,
    isActive: true,
    createdBy: userId || null,
  });
};

// 2. CONSULTER LES SECTIONS
const getAllSections = async (
  schoolId,
  { cycleId = null, includeInactive = false } = {}
) => {
  if (!schoolId) {
    throw createServiceError("Établissement non identifié.", 400);
  }

  const filter = { schoolId };

  if (cycleId) {
    validateObjectId(cycleId, "Identifiant du cycle");
    filter.cycleId = cycleId;
  }

  if (!includeInactive) {
    filter.isActive = true;
  }

  return Section.find(filter)
    .populate("cycleId", "name")
    .sort({ name: 1 });
};

// 3. CONSULTER UNE SECTION
const getSectionById = async (sectionId, schoolId) => {
  const section = await findSection(sectionId, schoolId);

  return section.populate("cycleId", "name");
};

// 4. MODIFIER UNE SECTION
const updateSection = async ({
  sectionId,
  schoolId,
  name,
  userId,
}) => {
  const section = await findSection(sectionId, schoolId);

  if (!section.isActive) {
    throw createServiceError(
      "Impossible de modifier une section désactivée.",
      400
    );
  }

  const cleanName = normalizeName(name);

  await checkDuplicateSection({
    schoolId,
    cycleId: section.cycleId,
    name: cleanName,
    excludeId: section._id,
  });

  section.name = cleanName;
  section.updatedBy = userId || null;

  await section.save();

  return section;
};

// 5. DÉSACTIVER UNE SECTION
const disableSection = async ({
  sectionId,
  schoolId,
  userId,
}) => {
  const section = await findSection(sectionId, schoolId);

  if (!section.isActive) {
    throw createServiceError(
      "Cette section est déjà désactivée.",
      409
    );
  }

  section.isActive = false;
  section.updatedBy = userId || null;

  await section.save();

  return section;
};

// 6. RÉACTIVER UNE SECTION
const enableSection = async ({
  sectionId,
  schoolId,
  userId,
}) => {
  const section = await findSection(sectionId, schoolId);

  if (section.isActive) {
    throw createServiceError(
      "Cette section est déjà active.",
      409
    );
  }

  await findActiveCycle(section.cycleId, schoolId);

  section.isActive = true;
  section.updatedBy = userId || null;

  await section.save();

  return section;
};

// 7. SUPPRIMER UNE SECTION
const deleteSection = async ({
  sectionId,
  schoolId,
}) => {
  const section = await findSection(sectionId, schoolId);

  // Vérifier si des options utilisent cette section
  const optionsCount = await Option.countDocuments({
    sectionId: section._id,
  });

  if (optionsCount > 0) {
    throw createServiceError(
      "Impossible de supprimer cette section : elle est utilisée par une ou plusieurs options. Désactivez-la plutôt.",
      409
    );
  }

  await Section.deleteOne({
    _id: section._id,
    schoolId,
  });

  return {
    deleted: true,
    sectionId: section._id,
  };
};

module.exports = {
  createSection,
  getAllSections,
  getSectionById,
  updateSection,
  disableSection,
  enableSection,
  deleteSection,
};
