
const mongoose = require("mongoose");
const Classroom = require("../models/classroom");

// Erreur métier standardisée
const createServiceError = (message, statusCode = 400) => {
  const error = new Error(message);
  error.statusCode = statusCode;
  return error;
};

// Vérifier la validité d'un ObjectId
const validateObjectId = (id, fieldName = "Identifiant") => {
  if (!mongoose.Types.ObjectId.isValid(id)) {
    throw createServiceError(`${fieldName} invalide.`, 400);
  }
};

// Normaliser le nom d'une salle
const normalizeName = (name) => {
  if (typeof name !== "string" || !name.trim()) {
    throw createServiceError("Le nom de la salle est obligatoire.", 400);
  }

  return name.trim().replace(/\s+/g, " ");
};

// Créer une salle
const createClassroom = async ({ schoolId, name, capacity, userId }) => {
  validateObjectId(schoolId, "Identifiant de l'établissement");

  const normalizedName = normalizeName(name);

  if (!Number.isInteger(capacity) || capacity < 1) {
    throw createServiceError(
      "La capacité doit être un nombre entier positif.",
      400
    );
  }

  const existingClassroom = await Classroom.findOne({
    schoolId,
    name: normalizedName,
  });

  if (existingClassroom) {
    throw createServiceError(
      "Une salle portant ce nom existe déjà dans cet établissement.",
      409
    );
  }

  try {
    return await Classroom.create({
      schoolId,
      name: normalizedName,
      capacity,
      createdBy: userId,
    });
  } catch (error) {
    if (error.code === 11000) {
      throw createServiceError(
        "Une salle portant ce nom existe déjà dans cet établissement.",
        409
      );
    }

    throw error;
  }
};

// Lister les salles d'un établissement
const getAllClassrooms = async ({ schoolId, includeInactive = false }) => {
  validateObjectId(schoolId, "Identifiant de l'établissement");

  const filter = { schoolId };

  if (!includeInactive) {
    filter.isActive = true;
  }

  return Classroom.find(filter).sort({ name: 1 });
};

// Consulter une salle par identifiant
const getClassroomById = async ({ classroomId, schoolId }) => {
  validateObjectId(classroomId, "Identifiant de la salle");
  validateObjectId(schoolId, "Identifiant de l'établissement");

  const classroom = await Classroom.findOne({
    _id: classroomId,
    schoolId,
  });

  if (!classroom) {
    throw createServiceError("Salle introuvable.", 404);
  }

  return classroom;
};

// Modifier une salle
const updateClassroom = async ({
  classroomId,
  schoolId,
  name,
  capacity,
  userId,
}) => {
  const classroom = await getClassroomById({ classroomId, schoolId });

  if (!classroom.isActive) {
    throw createServiceError(
      "Impossible de modifier une salle désactivée.",
      400
    );
  }

  const updates = {};

  if (name !== undefined) {
    const normalizedName = normalizeName(name);

    const duplicate = await Classroom.findOne({
      schoolId,
      name: normalizedName,
      _id: { $ne: classroomId },
    });

    if (duplicate) {
      throw createServiceError(
        "Une autre salle porte déjà ce nom.",
        409
      );
    }

    updates.name = normalizedName;
  }

  if (capacity !== undefined) {
    if (!Number.isInteger(capacity) || capacity < 1) {
      throw createServiceError(
        "La capacité doit être un nombre entier positif.",
        400
      );
    }

    // Le contrôle des inscriptions et des groupes sera ajouté
    // lorsque le modèle ClassGroup sera finalisé.
    updates.capacity = capacity;
  }

  if (Object.keys(updates).length === 0) {
    throw createServiceError("Aucune modification fournie.", 400);
  }

  updates.updatedBy = userId;

  Object.assign(classroom, updates);

  return classroom.save();
};

// Désactiver une salle
const disableClassroom = async ({ classroomId, schoolId, userId }) => {
  validateObjectId(classroomId, "Identifiant de la salle");
  validateObjectId(schoolId, "Identifiant de l'établissement");

  const classroom = await Classroom.findOneAndUpdate(
    {
      _id: classroomId,
      schoolId,
      isActive: true,
      isOccupied: false,
    },
    {
      $set: {
        isActive: false,
        updatedBy: userId || null,
      },
    },
    {
      new: true,
      runValidators: true,
    }
  );

  if (classroom) {
    return classroom;
  }

  const existingClassroom = await Classroom.findOne({
    _id: classroomId,
    schoolId,
  });

  if (!existingClassroom) {
    throw createServiceError("Salle introuvable.", 404);
  }

  if (!existingClassroom.isActive) {
    throw createServiceError(
      "Cette salle est déjà désactivée.",
      409
    );
  }

  if (existingClassroom.isOccupied) {
    throw createServiceError(
      "Impossible de désactiver une salle réservée par un groupe pédagogique.",
      409
    );
  }

  throw createServiceError(
    "Impossible de désactiver cette salle.",
    409
  );
};

// Réactiver une salle
const enableClassroom = async ({ classroomId, schoolId, userId }) => {
  const classroom = await getClassroomById({ classroomId, schoolId });

  if (classroom.isActive) {
    throw createServiceError("Cette salle est déjà active.", 400);
  }

  classroom.isActive = true;
  classroom.updatedBy = userId;

  return classroom.save();
};

module.exports = {
  createClassroom,
  getAllClassrooms,
  getClassroomById,
  updateClassroom,
  disableClassroom,
  enableClassroom,
};
