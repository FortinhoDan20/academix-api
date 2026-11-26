
const mongoose = require("mongoose");

const ClassGroup = require("../models/classGroup");
const SchoolYear = require("../models/schoolYear");
const Cycle = require("../models/cycle");
const Section = require("../models/section");
const Option = require("../models/options");
const Classroom = require("../models/classroom");

// ==========================================
// 1. CONSTANTES ET OUTILS COMMUNS
// ==========================================

const SUB_CYCLES = ["ORIENTATION", "HUMANITIES"];

const createServiceError = (message, statusCode = 400) => {
  const error = new Error(message);
  error.statusCode = statusCode;
  return error;
};

const validateObjectId = (id, fieldName = "Identifiant") => {
  if (!mongoose.Types.ObjectId.isValid(id)) {
    throw createServiceError(`${fieldName} invalide.`, 400);
  }
};

const normalizeText = (value, fieldName, maxLength) => {
  if (typeof value !== "string" || !value.trim()) {
    throw createServiceError(`${fieldName} est obligatoire.`);
  }

  const cleanValue = value.trim().replace(/\s+/g, " ");

  if (cleanValue.length > maxLength) {
    throw createServiceError(
      `${fieldName} ne peut pas dépasser ${maxLength} caractères.`
    );
  }

  return cleanValue;
};

const normalizeName = (name) =>
  normalizeText(name, "Le nom du groupe pédagogique", 100);

const normalizeLevel = (level) =>
  normalizeText(level, "Le niveau pédagogique", 50);

// ==========================================
// 2. VALIDATION DU SOUS-CYCLE
// ==========================================

const normalizeSubCycle = (subCycle) => {
  if (subCycle === undefined || subCycle === null || subCycle === "") {
    return null;
  }

  if (typeof subCycle !== "string") {
    throw createServiceError("Le sous-cycle fourni est invalide.");
  }

  const cleanSubCycle = subCycle.trim().toUpperCase();

  if (!SUB_CYCLES.includes(cleanSubCycle)) {
    throw createServiceError(
      "Le sous-cycle doit être ORIENTATION ou HUMANITIES."
    );
  }

  return cleanSubCycle;
};


const validateSubCycleWithCycle = (cycle, subCycle) => {
  const cleanSubCycle = normalizeSubCycle(subCycle);

  // Récupération du type du cycle
  const cycleType = cycle.type?.toUpperCase();

  // Cycle secondaire
  if (cycleType === "SECONDAIRE") {
    if (!cleanSubCycle) {
      throw createServiceError(
        "Le sous-cycle est obligatoire pour le cycle secondaire."
      );
    }

    return cleanSubCycle;
  }

  // Maternelle et primaire
  if (
    cycleType === "MATERNELLE" ||
    cycleType === "PRIMAIRE"
  ) {
    if (cleanSubCycle) {
      throw createServiceError(
        "Le sous-cycle ne doit pas être renseigné pour la Maternelle ou le Primaire."
      );
    }

    return null;
  }

  throw createServiceError(
    "Le type du cycle est inconnu. Vérifiez la configuration du cycle dans votre établissement."
  );
};


// ==========================================
// 3. VÉRIFICATION DU CYCLE
// ==========================================

const findActiveCycle = async (cycleId, schoolId) => {
  validateObjectId(cycleId, "Identifiant du cycle");

  const cycle = await Cycle.findOne({
    _id: cycleId,
    schoolId,
    isActive: true,
  });

  console.log("===== DIAGNOSTIC CYCLE =====");
  console.log("Base MongoDB :", Cycle.db.name);
  console.log("Collection :", Cycle.collection.name);
  console.log("Cycle ID :", cycleId);
  console.log("Cycle récupéré :", cycle);
  console.log("Cycle type :", cycle?.type);
  console.log("============================");

  if (!cycle) {
    throw createServiceError(
      "Cycle introuvable ou désactivé dans votre établissement.",
      404
    );
  }

  return cycle;
};

// ==========================================
// 4. VÉRIFICATION DE L'ANNÉE SCOLAIRE
// ==========================================

const findSchoolYear = async (yearId) => {
  validateObjectId(yearId, "Identifiant de l'année scolaire");

  // SchoolYear est global à toute la plateforme.
  const year = await SchoolYear.findById(yearId);

  if (!year) {
    throw createServiceError("Année scolaire introuvable.", 404);
  }

  return year;
};

// ==========================================
// 5. VÉRIFICATION DE LA SECTION ET DE L'OPTION
// ==========================================

const validateSectionAndOption = async ({
  sectionId = null,
  optionId = null,
  cycleId,
  schoolId,
}) => {
  // Une option ne peut pas être utilisée sans section.
  if (optionId && !sectionId) {
    throw createServiceError(
      "Une section doit être sélectionnée pour utiliser une option."
    );
  }

  // Section et option sont facultatives.
  if (!sectionId && !optionId) {
    return {
      sectionId: null,
      optionId: null,
    };
  }

  validateObjectId(sectionId, "Identifiant de la section");

  const section = await Section.findOne({
    _id: sectionId,
    schoolId,
    cycleId,
    isActive: true,
  });

  if (!section) {
    throw createServiceError(
      "Section introuvable, désactivée ou non rattachée au cycle choisi.",
      404
    );
  }

  // Une section sans option est autorisée.
  if (!optionId) {
    return {
      sectionId: section._id,
      optionId: null,
    };
  }

  validateObjectId(optionId, "Identifiant de l'option");

  const option = await Option.findOne({
    _id: optionId,
    sectionId: section._id,
    isActive: true,
  });

  if (!option) {
    throw createServiceError(
      "Option introuvable, désactivée ou non rattachée à cette section.",
      404
    );
  }

  return {
    sectionId: section._id,
    optionId: option._id,
  };
};

// ==========================================
// 6. VÉRIFICATION DE LA SALLE
// ==========================================

const findAvailableClassroom = async ({
  classroomId,
  schoolId,
  yearId,
  excludeId = null,
}) => {
  validateObjectId(classroomId, "Identifiant de la salle");

  const classroom = await Classroom.findOne({
    _id: classroomId,
    schoolId,
    isActive: true,
  });

  if (!classroom) {
    throw createServiceError(
      "Salle introuvable ou désactivée dans votre établissement.",
      404
    );
  }

  const filter = {
    schoolId,
    yearId,
    classroomId,
    isActive: true,
  };

  if (excludeId) {
    filter._id = { $ne: excludeId };
  }

  const existingGroup = await ClassGroup.findOne(filter);

  if (existingGroup) {
    throw createServiceError(
      "Cette salle est déjà affectée à un autre groupe pédagogique pour cette année scolaire.",
      409
    );
  }

  return classroom;
};

// ==========================================
// 7. VALIDATION COMPLÈTE D'UN GROUPE
// ==========================================

const validateClassGroupData = async ({
  schoolId,
  yearId,
  cycleId,
  subCycle = null,
  level,
  sectionId = null,
  optionId = null,
  classroomId,
  excludeId = null,
}) => {
  validateObjectId(schoolId, "Identifiant de l'établissement");

  const cleanLevel = normalizeLevel(level);

  const [year, cycle] = await Promise.all([
    findSchoolYear(yearId),
    findActiveCycle(cycleId, schoolId),
  ]);

  const cleanSubCycle = validateSubCycleWithCycle(cycle, subCycle);

  const relations = await validateSectionAndOption({
    sectionId,
    optionId,
    cycleId: cycle._id,
    schoolId,
  });

  const classroom = await findAvailableClassroom({
    classroomId,
    schoolId,
    yearId: year._id,
    excludeId,
  });

  return {
    year,
    cycle,
    subCycle: cleanSubCycle,
    level: cleanLevel,
    classroom,
    ...relations,
  };
};

// ==========================================
// 8. CRÉER UN GROUPE PÉDAGOGIQUE
// ==========================================

const createClassGroup = async ({
  schoolId,
  yearId,
  cycleId,
  subCycle = null,
  level,
  sectionId = null,
  optionId = null,
  classroomId,
  name,
  userId,
}) => {
  const cleanName = normalizeName(name);

  const validated = await validateClassGroupData({
    schoolId,
    yearId,
    cycleId,
    subCycle,
    level,
    sectionId,
    optionId,
    classroomId,
  });

  try {
    return await ClassGroup.create({
      schoolId,
      yearId: validated.year._id,
      cycleId: validated.cycle._id,
      subCycle: validated.subCycle,
      level: validated.level,
      sectionId: validated.sectionId,
      optionId: validated.optionId,
      classroomId: validated.classroom._id,
      name: cleanName,
      isActive: true,
      createdBy: userId || null,
    });
  } catch (error) {
    if (error.code === 11000) {
      throw createServiceError(
        "Ce groupe existe déjà ou cette salle est déjà affectée à un autre groupe pour cette année scolaire.",
        409
      );
    }

    throw error;
  }
};

// ==========================================
// 9. CONSULTER TOUS LES GROUPES
// ==========================================

const getAllClassGroups = async (
  schoolId,
  {
    yearId = null,
    cycleId = null,
    subCycle = null,
    includeInactive = false,
  } = {}
) => {
  validateObjectId(schoolId, "Identifiant de l'établissement");

  const filter = { schoolId };

  if (yearId) {
    validateObjectId(yearId, "Identifiant de l'année scolaire");
    filter.yearId = yearId;
  }

  if (cycleId) {
    validateObjectId(cycleId, "Identifiant du cycle");
    filter.cycleId = cycleId;
  }

  if (subCycle !== null && subCycle !== undefined && subCycle !== "") {
    filter.subCycle = normalizeSubCycle(subCycle);
  }

  if (!includeInactive) {
    filter.isActive = true;
  }

  return ClassGroup.find(filter)
    .populate("yearId", "year current")
    .populate("cycleId", "name slug")
    .populate("sectionId", "name")
    .populate("optionId", "name")
    .populate("classroomId", "name capacity")
    .sort({
      cycleId: 1,
      subCycle: 1,
      level: 1,
      name: 1,
    });
};

// ==========================================
// 10. CONSULTER UN GROUPE PAR IDENTIFIANT
// ==========================================

const getClassGroupById = async ({
  classGroupId,
  schoolId,
}) => {
  validateObjectId(classGroupId, "Identifiant du groupe");
  validateObjectId(schoolId, "Identifiant de l'établissement");

  const classGroup = await ClassGroup.findOne({
    _id: classGroupId,
    schoolId,
  })
    .populate("yearId", "year current")
    .populate("cycleId", "name slug")
    .populate("sectionId", "name")
    .populate("optionId", "name")
    .populate("classroomId", "name capacity");

  if (!classGroup) {
    throw createServiceError(
      "Groupe pédagogique introuvable.",
      404
    );
  }

  return classGroup;
};


// ==========================================
// 11. MODIFIER UN GROUPE PÉDAGOGIQUE
// ==========================================

const updateClassGroup = async ({
  classGroupId,
  schoolId,
  subCycle,
  level,
  sectionId,
  optionId,
  classroomId,
  name,
  userId,
}) => {
  const classGroup = await getClassGroupById({
    classGroupId,
    schoolId,
  });

  if (!classGroup.isActive) {
    throw createServiceError(
      "Impossible de modifier un groupe pédagogique désactivé."
    );
  }

  // La salle ne peut pas être modifiée pendant l'année scolaire.
  const currentClassroomId =
    classGroup.classroomId?._id?.toString() ||
    classGroup.classroomId?.toString();

  if (
    classroomId !== undefined &&
    classroomId !== null &&
    classroomId.toString() !== currentClassroomId
  ) {
    throw createServiceError(
      "La salle d'un groupe pédagogique ne peut pas être modifiée pendant l'année scolaire."
    );
  }

  const nextSubCycle =
    subCycle === undefined
      ? classGroup.subCycle
      : subCycle;

  const nextLevel = level ?? classGroup.level;

  const currentSectionId =
    classGroup.sectionId?._id?.toString() ||
    classGroup.sectionId?.toString() ||
    null;

  const currentOptionId =
    classGroup.optionId?._id?.toString() ||
    classGroup.optionId?.toString() ||
    null;

  const nextSectionId =
    sectionId === undefined
      ? currentSectionId
      : sectionId || null;

  // Si la section change et qu'aucune nouvelle option
  // n'est fournie, l'ancienne option est retirée.
  const nextOptionId =
    optionId !== undefined
      ? optionId || null
      : nextSectionId !== currentSectionId
        ? null
        : currentOptionId;

  const validated = await validateClassGroupData({
    schoolId,
    yearId: classGroup.yearId._id,
    cycleId: classGroup.cycleId._id,
    subCycle: nextSubCycle,
    level: nextLevel,
    sectionId: nextSectionId,
    optionId: nextOptionId,
    classroomId: currentClassroomId,
    excludeId: classGroup._id,
  });

  if (name !== undefined) {
    classGroup.name = normalizeName(name);
  }

  classGroup.subCycle = validated.subCycle;
  classGroup.level = validated.level;
  classGroup.sectionId = validated.sectionId;
  classGroup.optionId = validated.optionId;
  classGroup.updatedBy = userId || null;

  try {
    return await classGroup.save();
  } catch (error) {
    if (error.code === 11000) {
      throw createServiceError(
        "Ce groupe existe déjà ou cette salle est déjà affectée à un autre groupe.",
        409
      );
    }

    throw error;
  }
};


// ==========================================
// 12. DÉSACTIVER UN GROUPE
// ==========================================

const disableClassGroup = async ({
  classGroupId,
  schoolId,
  userId,
}) => {
  const classGroup = await getClassGroupById({
    classGroupId,
    schoolId,
  });

  if (!classGroup.isActive) {
    throw createServiceError(
      "Ce groupe pédagogique est déjà désactivé.",
      409
    );
  }

  classGroup.isActive = false;
  classGroup.updatedBy = userId || null;

  return classGroup.save();
};

// ==========================================
// 13. RÉACTIVER UN GROUPE
// ==========================================

const enableClassGroup = async ({
  classGroupId,
  schoolId,
  userId,
}) => {
  const classGroup = await getClassGroupById({
    classGroupId,
    schoolId,
  });

  if (classGroup.isActive) {
    throw createServiceError(
      "Ce groupe pédagogique est déjà actif.",
      409
    );
  }

  const validated = await validateClassGroupData({
    schoolId,
    yearId: classGroup.yearId._id,
    cycleId: classGroup.cycleId._id,
    subCycle: classGroup.subCycle,
    level: classGroup.level,
    sectionId: classGroup.sectionId?._id || null,
    optionId: classGroup.optionId?._id || null,
    classroomId: classGroup.classroomId._id,
    excludeId: classGroup._id,
  });

  classGroup.subCycle = validated.subCycle;
  classGroup.isActive = true;
  classGroup.updatedBy = userId || null;

  try {
    return await classGroup.save();
  } catch (error) {
    if (error.code === 11000) {
      throw createServiceError(
        "Impossible de réactiver ce groupe : une contrainte d'unicité est violée.",
        409
      );
    }

    throw error;
  }
};

// ==========================================
// 14. EXPORTATION
// ==========================================

module.exports = {
  createClassGroup,
  getAllClassGroups,
  getClassGroupById,
  updateClassGroup,
  disableClassGroup,
  enableClassGroup,
};
