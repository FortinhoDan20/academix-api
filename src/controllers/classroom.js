
const asyncHandler = require("express-async-handler");

const {
  createClassroom,
  getAllClassrooms: getAllClassroomsService,
  getClassroomById,
  updateClassroom: updateClassroomService,
  disableClassroom: disableClassroomService,
  enableClassroom: enableClassroomService,
} = require("../services/classroomService");

// Gestion centralisée des erreurs
const handleError = (res, error) => {
  return res.status(error.statusCode || 500).json({
    error: true,
    message: error.message || "Une erreur interne est survenue.",
  });
};

// Créer une salle
const addClassroom = asyncHandler(async (req, res) => {
  try {
    const classroom = await createClassroom({
      schoolId: req.user.schoolId,
      name: req.body.name,
      capacity: req.body.capacity,
      userId: req.user.id,
    });

    return res.status(201).json({
      error: false,
      message: "Salle créée avec succès.",
      data: classroom,
    });
  } catch (error) {
    return handleError(res, error);
  }
});

// Consulter toutes les salles
const getAllClassrooms = asyncHandler(async (req, res) => {
  try {
    const classrooms = await getAllClassroomsService({
      schoolId: req.user.schoolId,
      includeInactive: req.query.includeInactive === "true" &&
        req.user.roleCode === "ADMIN",
    });

    return res.status(200).json({
      error: false,
      count: classrooms.length,
      data: classrooms,
    });
  } catch (error) {
    return handleError(res, error);
  }
});

// Consulter une salle par son identifiant
const getClassroom = asyncHandler(async (req, res) => {
  try {
    const classroom = await getClassroomById({
      classroomId: req.params.id,
      schoolId: req.user.schoolId,
    });

    return res.status(200).json({
      error: false,
      data: classroom,
    });
  } catch (error) {
    return handleError(res, error);
  }
});

// Modifier une salle
const updateClassroom = asyncHandler(async (req, res) => {
  try {
    const classroom = await updateClassroomService({
      classroomId: req.params.id,
      schoolId: req.user.schoolId,
      name: req.body.name,
      capacity: req.body.capacity,
      userId: req.user.id,
    });

    return res.status(200).json({
      error: false,
      message: "Salle modifiée avec succès.",
      data: classroom,
    });
  } catch (error) {
    return handleError(res, error);
  }
});

// Désactiver une salle
const disableClassroom = asyncHandler(async (req, res) => {
  try {
    const classroom = await disableClassroomService({
      classroomId: req.params.id,
      schoolId: req.user.schoolId,
      userId: req.user.id,
    });

    return res.status(200).json({
      error: false,
      message: "Salle désactivée avec succès.",
      data: classroom,
    });
  } catch (error) {
    return handleError(res, error);
  }
});

// Réactiver une salle
const enableClassroom = asyncHandler(async (req, res) => {
  try {
    const classroom = await enableClassroomService({
      classroomId: req.params.id,
      schoolId: req.user.schoolId,
      userId: req.user.id,
    });

    return res.status(200).json({
      error: false,
      message: "Salle réactivée avec succès.",
      data: classroom,
    });
  } catch (error) {
    return handleError(res, error);
  }
});

module.exports = {
  addClassroom,
  getAllClassrooms,
  getClassroom,
  updateClassroom,
  disableClassroom,
  enableClassroom,
};
