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
      `${fieldName} ne peut pas dépasser ${maxLength} caractères.`,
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
      "Le sous-cycle doit être ORIENTATION ou HUMANITIES.",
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
        "Le sous-cycle est obligatoire pour le cycle secondaire.",
      );
    }

    return cleanSubCycle;
  }

  // Maternelle et primaire
  if (cycleType === "MATERNELLE" || cycleType === "PRIMAIRE") {
    if (cleanSubCycle) {
      throw createServiceError(
        "Le sous-cycle ne doit pas être renseigné pour la Maternelle ou le Primaire.",
      );
    }

    return null;
  }

  throw createServiceError(
    "Le type du cycle est inconnu. Vérifiez la configuration du cycle dans votre établissement.",
  );
};

// ==========================================
// 3. VÉRIFICATION DU CYCLE
// ==========================================

const findActiveCycle = async (cycleId, schoolId, session = null) => {
  validateObjectId(cycleId, "Identifiant du cycle");

  let query = Cycle.findOne({
    _id: cycleId,
    schoolId,
    isActive: true,
  });

  if (session) {
    query = query.session(session);
  }

  const cycle = await query;

  if (!cycle) {
    throw createServiceError(
      "Cycle introuvable ou désactivé dans votre établissement.",
      404,
    );
  }

  return cycle;
};

// ==========================================
// 4. VÉRIFICATION DE L'ANNÉE SCOLAIRE
// ==========================================

const findSchoolYear = async (yearId, session = null) => {
  validateObjectId(yearId, "Identifiant de l'année scolaire");

  let query = SchoolYear.findById(yearId);

  if (session) {
    query = query.session(session);
  }

  const year = await query;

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
  session = null,
}) => {
  if (optionId && !sectionId) {
    throw createServiceError(
      "Une section doit être sélectionnée pour utiliser une option.",
    );
  }

  if (!sectionId && !optionId) {
    return {
      sectionId: null,
      optionId: null,
    };
  }

  validateObjectId(sectionId, "Identifiant de la section");

  let sectionQuery = Section.findOne({
    _id: sectionId,
    schoolId,
    cycleId,
    isActive: true,
  });

  if (session) {
    sectionQuery = sectionQuery.session(session);
  }

  const section = await sectionQuery;

  if (!section) {
    throw createServiceError(
      "Section introuvable, désactivée ou non rattachée au cycle choisi.",
      404,
    );
  }

  if (!optionId) {
    return {
      sectionId: section._id,
      optionId: null,
    };
  }

  validateObjectId(optionId, "Identifiant de l'option");

  let optionQuery = Option.findOne({
    _id: optionId,
    sectionId: section._id,
    isActive: true,
  });

  if (session) {
    optionQuery = optionQuery.session(session);
  }

  const option = await optionQuery;

  if (!option) {
    throw createServiceError(
      "Option introuvable, désactivée ou non rattachée à cette section.",
      404,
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
  excludeId = null,
  session = null,
}) => {
  validateObjectId(classroomId, "Identifiant de la salle");

  let classroomQuery = Classroom.findOne({
    _id: classroomId,
    schoolId,
    isActive: true,
  });

  if (session) {
    classroomQuery = classroomQuery.session(session);
  }

  const classroom = await classroomQuery;

  if (!classroom) {
    throw createServiceError(
      "Salle introuvable ou désactivée dans votre établissement.",
      404,
    );
  }

  // Vérifier qu'aucun autre groupe actif
  // n'utilise cette salle.
  let conflictingGroupQuery = ClassGroup.findOne({
    schoolId,
    classroomId: classroom._id,
    isActive: true,
    ...(excludeId ? { _id: { $ne: excludeId } } : {}),
  });

  if (session) {
    conflictingGroupQuery = conflictingGroupQuery.session(session);
  }

  const conflictingGroup = await conflictingGroupQuery;

  if (conflictingGroup) {
    throw createServiceError(
      "Cette salle est déjà utilisée par un autre groupe pédagogique actif.",
      409,
    );
  }

  // Si la salle est occupée, elle doit appartenir
  // au groupe que nous sommes en train de modifier
  // ou de réactiver.
  if (classroom.isOccupied) {
    if (!excludeId) {
      throw createServiceError(
        "Cette salle est déjà occupée et ne peut pas être attribuée à un autre groupe pédagogique.",
        409,
      );
    }

    let existingGroupQuery = ClassGroup.findOne({
      _id: excludeId,
      schoolId,
      classroomId: classroom._id,
    });

    if (session) {
      existingGroupQuery = existingGroupQuery.session(session);
    }

    const existingGroup = await existingGroupQuery;

    if (!existingGroup) {
      throw createServiceError(
        "Cette salle est occupée et ne correspond pas au groupe en cours de traitement.",
        409,
      );
    }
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
  session = null,
}) => {
  validateObjectId(schoolId, "Identifiant de l'établissement");

  const cleanLevel = normalizeLevel(level);

  const [year, cycle] = await Promise.all([
    findSchoolYear(yearId, session),
    findActiveCycle(cycleId, schoolId, session),
  ]);

  const cleanSubCycle = validateSubCycleWithCycle(cycle, subCycle);

  const relations = await validateSectionAndOption({
    sectionId,
    optionId,
    cycleId: cycle._id,
    schoolId,
    session,
  });

  const classroom = await findAvailableClassroom({
    classroomId,
    schoolId,
    excludeId,
    session,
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

  const session = await mongoose.startSession();

  try {
    let createdGroup;

    await session.withTransaction(async () => {
      // 1. Validate all group data and related entities
      const validatedData = await validateClassGroupData({
        schoolId,
        yearId,
        cycleId,
        subCycle,
        level,
        sectionId,
        optionId,
        classroomId,
        session,
      });

      // 2. Reserve the physical classroom atomically
      const reservedClassroom = await Classroom.findOneAndUpdate(
        {
          _id: validatedData.classroom._id,
          schoolId,
          isActive: true,
          isOccupied: false,
        },
        {
          $set: {
            isOccupied: true,
          },
        },
        {
          new: true,
          session,
        },
      );

      if (!reservedClassroom) {
        throw createServiceError(
          "Cette salle est déjà occupée ou n'est plus disponible.",
          409,
        );
      }

      // 3. Create the pedagogical group
      const [group] = await ClassGroup.create(
        [
          {
            schoolId,
            yearId: validatedData.year._id,
            cycleId: validatedData.cycle._id,
            subCycle: validatedData.subCycle,
            level: validatedData.level,
            sectionId: validatedData.sectionId,
            optionId: validatedData.optionId,
            classroomId: reservedClassroom._id,
            name: cleanName,
            isActive: true,
            createdBy: userId,
            updatedBy: userId,
          },
        ],
        { session },
      );

      createdGroup = group;
    });

    return createdGroup;
  } catch (error) {
    if (error.code === 11000) {
      throw createServiceError(
        "Un groupe pédagogique avec ces caractéristiques existe déjà.",
        409,
      );
    }

    throw error;
  } finally {
    await session.endSession();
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
  } = {},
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

const getClassGroupById = async ({ classGroupId, schoolId }) => {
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
    throw createServiceError("Groupe pédagogique introuvable.", 404);
  }

  return classGroup;
};

// ==========================================
// 11. MODIFIER UN GROUPE PÉDAGOGIQUE
// ==========================================

const updateClassGroup = async ({ id, schoolId, userId, ...updates }) => {
  validateObjectId(id, "Identifiant du groupe");

  const session = await mongoose.startSession();

  try {
    let updatedGroup;

    await session.withTransaction(async () => {
      // 1. Find the existing group
      const group = await ClassGroup.findOne({
        _id: id,
        schoolId,
      }).session(session);

      if (!group) {
        throw createServiceError("Groupe pédagogique introuvable.", 404);
      }

      // 2. Build the effective values
      const effectiveData = {
        yearId: updates.yearId ?? group.yearId,
        cycleId: updates.cycleId ?? group.cycleId,
        subCycle:
          updates.subCycle !== undefined ? updates.subCycle : group.subCycle,
        level: updates.level ?? group.level,
        sectionId:
          updates.sectionId !== undefined ? updates.sectionId : group.sectionId,
        optionId:
          updates.optionId !== undefined ? updates.optionId : group.optionId,
        classroomId: updates.classroomId ?? group.classroomId,
      };

      // 3. Normalize name if provided
      const cleanName =
        updates.name !== undefined ? normalizeName(updates.name) : group.name;

      // 4. Validate effective data
      const validatedData = await validateClassGroupData({
        schoolId,
        ...effectiveData,
        excludeId: group._id,
        session,
      });

      // 5. Check whether the classroom changes
      const oldClassroomId = group.classroomId.toString();
      const newClassroomId = validatedData.classroom._id.toString();

      const classroomChanged = oldClassroomId !== newClassroomId;

      // 6. Handle classroom reservation
      if (classroomChanged) {
        // Reserve the new classroom first
        const reservedClassroom = await Classroom.findOneAndUpdate(
          {
            _id: validatedData.classroom._id,
            schoolId,
            isActive: true,
            isOccupied: false,
          },
          {
            $set: {
              isOccupied: true,
            },
          },
          {
            new: true,
            session,
          },
        );

        if (!reservedClassroom) {
          throw createServiceError(
            "La nouvelle salle est déjà occupée ou n'est plus disponible.",
            409,
          );
        }

        // Release the previous classroom only after
        // the new classroom has been successfully reserved
        const releasedClassroom = await Classroom.findOneAndUpdate(
          {
            _id: group.classroomId,
            schoolId,
            isActive: true,
            isOccupied: true,
          },
          {
            $set: {
              isOccupied: false,
            },
          },
          {
            new: true,
            session,
          },
        );

        if (!releasedClassroom) {
          throw createServiceError(
            "Impossible de libérer l'ancienne salle. La modification a été annulée.",
            409,
          );
        }
      } else {
        // Ensure the current classroom is still reserved
        const ensuredReservation = await Classroom.findOneAndUpdate(
          {
            _id: group.classroomId,
            schoolId,
            isActive: true,
            isOccupied: false,
          },
          {
            $set: {
              isOccupied: true,
            },
          },
          {
            new: true,
            session,
          },
        );

        // If it was not updated, verify that it is already reserved
        if (!ensuredReservation) {
          const currentReservation = await Classroom.findOne({
            _id: group.classroomId,
            schoolId,
            isActive: true,
            isOccupied: true,
          }).session(session);

          if (!currentReservation) {
            throw createServiceError(
              "Impossible de garantir la réservation physique de la salle.",
              409,
            );
          }
        }
      }

      // 7. Update the group
      group.yearId = validatedData.year._id;
      group.cycleId = validatedData.cycle._id;
      group.subCycle = validatedData.subCycle;
      group.level = validatedData.level;
      group.sectionId = validatedData.sectionId;
      group.optionId = validatedData.optionId;
      group.classroomId = validatedData.classroom._id;
      group.name = cleanName;
      group.updatedBy = userId;

      await group.save({ session });

      updatedGroup = group;
    });

    return updatedGroup;
  } catch (error) {
    if (error.code === 11000) {
      throw createServiceError(
        "Un groupe pédagogique avec ces caractéristiques existe déjà.",
        409,
      );
    }

    throw error;
  } finally {
    await session.endSession();
  }
};

// ==========================================
// 12. DÉSACTIVER UN GROUPE
// ==========================================

const disableClassGroup = async ({ classGroupId, schoolId, userId }) => {
  validateObjectId(classGroupId, "Identifiant du groupe");
  validateObjectId(schoolId, "Identifiant de l'établissement");

  const classGroup = await ClassGroup.findOne({
    _id: classGroupId,
    schoolId,
  });

  if (!classGroup) {
    throw createServiceError("Groupe pédagogique introuvable.", 404);
  }

  if (!classGroup.isActive) {
    throw createServiceError("Ce groupe pédagogique est déjà désactivé.", 409);
  }

  classGroup.isActive = false;
  classGroup.updatedBy = userId || null;

  return classGroup.save();
};
// ==========================================
// 13. RÉACTIVER UN GROUPE
// ==========================================

const enableClassGroup = async ({ id, schoolId, userId }) => {
  validateObjectId(id, "Identifiant du groupe");

  const session = await mongoose.startSession();

  try {
    let enabledGroup;

    await session.withTransaction(async () => {
      // 1. Find the group
      const group = await ClassGroup.findOne({
        _id: id,
        schoolId,
      }).session(session);

      if (!group) {
        throw createServiceError("Groupe pédagogique introuvable.", 404);
      }

      // 2. Verify that the group is currently inactive
      if (group.isActive) {
        throw createServiceError("Ce groupe pédagogique est déjà actif.", 400);
      }

      // 3. Validate all group data and relationships
      const validatedData = await validateClassGroupData({
        schoolId,
        yearId: group.yearId,
        cycleId: group.cycleId,
        subCycle: group.subCycle,
        level: group.level,
        sectionId: group.sectionId,
        optionId: group.optionId,
        classroomId: group.classroomId,
        excludeId: group._id,
        session,
      });

      // 4. Verify that the classroom is physically reserved
      const classroom = await Classroom.findOne({
        _id: validatedData.classroom._id,
        schoolId,
        isActive: true,
        isOccupied: true,
      }).session(session);

      if (!classroom) {
        throw createServiceError(
          "La salle de ce groupe est désactivée ou n'est plus correctement réservée.",
          409,
        );
      }

      // 5. Verify that no other active group uses the classroom
      const conflictingGroup = await ClassGroup.findOne({
        _id: { $ne: group._id },
        schoolId,
        classroomId: classroom._id,
        isActive: true,
      }).session(session);

      if (conflictingGroup) {
        throw createServiceError(
          "Impossible de réactiver ce groupe : la salle est utilisée par un autre groupe actif.",
          409,
        );
      }

      // 6. Reactivate the group
      group.isActive = true;
      group.updatedBy = userId;

      await group.save({ session });

      enabledGroup = group;
    });

    return enabledGroup;
  } catch (error) {
    if (error.code === 11000) {
      throw createServiceError(
        "Impossible de réactiver ce groupe en raison d'un doublon.",
        409,
      );
    }

    throw error;
  } finally {
    await session.endSession();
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
