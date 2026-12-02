
  const asyncHandler = require("express-async-handler");

  const {
    createClassGroup,
    getAllClassGroups: getAllClassGroupsService,
    getClassGroupById,
    updateClassGroup: updateClassGroupService,
    disableClassGroup: disableClassGroupService,
    enableClassGroup: enableClassGroupService,
  } = require("../services/classGroupService");

  // ==========================================
  // GESTION CENTRALISÉE DES ERREURS
  // ==========================================

  const handleError = (res, error) => {
    return res.status(error.statusCode || 500).json({
      error: true,
      message: error.message || "Une erreur interne est survenue.",
    });
  };

  // ==========================================
  // 1. CRÉER UN GROUPE PÉDAGOGIQUE
  // ==========================================

  const addClassGroup = asyncHandler(async (req, res) => {
    try {
      const classGroup = await createClassGroup({
        schoolId: req.user.schoolId,
        yearId: req.body.yearId,
        cycleId: req.body.cycleId,
        subCycle: req.body.subCycle ?? null,
        level: req.body.level,
        sectionId: req.body.sectionId || null,
        optionId: req.body.optionId || null,
        classroomId: req.body.classroomId,
        name: req.body.name,
        userId: req.user.id,
      });

      return res.status(201).json({
        error: false,
        message: "Groupe pédagogique créé avec succès.",
        data: classGroup,
      });
    } catch (error) {
      return handleError(res, error);
    }
  });

  // ==========================================
  // 2. CONSULTER TOUS LES GROUPES
  // ==========================================

  const getAllClassGroups = asyncHandler(async (req, res) => {
    try {
      const classGroups = await getAllClassGroupsService(
        req.user.schoolId,
        {
          yearId: req.query.yearId || null,
          cycleId: req.query.cycleId || null,
          subCycle: req.query.subCycle || null,
          includeInactive:
            req.query.includeInactive === "true" &&
            req.user.roleCode === "ADMIN",
        }
      );

      return res.status(200).json({
        error: false,
        count: classGroups.length,
        data: classGroups,
      });
    } catch (error) {
      return handleError(res, error);
    }
  });

  // ==========================================
  // 3. CONSULTER UN GROUPE PAR IDENTIFIANT
  // ==========================================

  const getClassGroup = asyncHandler(async (req, res) => {
    try {
      const classGroup = await getClassGroupById({
        classGroupId: req.params.id,
        schoolId: req.user.schoolId,
      });

      return res.status(200).json({
        error: false,
        data: classGroup,
      });
    } catch (error) {
      return handleError(res, error);
    }
  });

  // ==========================================
  // 4. MODIFIER UN GROUPE
  // ==========================================

  const updateClassGroup = asyncHandler(async (req, res) => {
    try {
      const classGroup = await updateClassGroupService({
        classGroupId: req.params.id,
        schoolId: req.user.schoolId,
        subCycle: req.body.subCycle,
        level: req.body.level,
        sectionId: req.body.sectionId,
        optionId: req.body.optionId,
        classroomId: req.body.classroomId,
        name: req.body.name,
        userId: req.user.id,
      });

      return res.status(200).json({
        error: false,
        message: "Groupe pédagogique modifié avec succès.",
        data: classGroup,
      });
    } catch (error) {
      return handleError(res, error);
    }
  });

  // ==========================================
  // 5. DÉSACTIVER UN GROUPE
  // ==========================================

  const disableClassGroup = asyncHandler(async (req, res) => {
    try {
      const classGroup = await disableClassGroupService({
        classGroupId: req.params.id,
        schoolId: req.user.schoolId,
        userId: req.user.id,
      });

      return res.status(200).json({
        error: false,
        message: "Groupe pédagogique désactivé avec succès.",
        data: classGroup,
      });
    } catch (error) {
      return handleError(res, error);
    }
  });

  // ==========================================
  // 6. RÉACTIVER UN GROUPE
  // ==========================================

  const enableClassGroup = asyncHandler(async (req, res) => {
    try {
      const classGroup = await enableClassGroupService({
        classGroupId: req.params.id,
        schoolId: req.user.schoolId,
        userId: req.user.id,
      });

      return res.status(200).json({
        error: false,
        message: "Groupe pédagogique réactivé avec succès.",
        data: classGroup,
      });
    } catch (error) {
      return handleError(res, error);
    }
  });

  // ==========================================
  // EXPORTATION
  // ==========================================

  module.exports = {
    addClassGroup,
    getAllClassGroups,
    getClassGroup,
    updateClassGroup,
    disableClassGroup,
    enableClassGroup,
  };
