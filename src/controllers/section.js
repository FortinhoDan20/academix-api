
const asyncHandler = require("express-async-handler");
const sectionService = require("../services/sectionService");

// Gestion centralisée des erreurs
const handleError = (res, error) => {
  return res.status(error.statusCode || 500).json({
    error: true,
    message:
      error.statusCode
        ? error.message
        : "Une erreur interne est survenue.",
  });
};

// 1. CRÉER UNE SECTION
const createSection = asyncHandler(async (req, res) => {
  try {
    const section = await sectionService.createSection({
      name: req.body.name,
      cycleId: req.body.cycleId,
      schoolId: req.user.schoolId,
      userId: req.user.id,
    });

    return res.status(201).json({
      error: false,
      message: "Section créée avec succès.",
      data: section,
    });
  } catch (error) {
    return handleError(res, error);
  }
});

// 2. CONSULTER TOUTES LES SECTIONS
const getAllSection = asyncHandler(async (req, res) => {
  try {
    const includeInactive = req.query.includeInactive === "true";

    const sections = await sectionService.getAllSections(
      req.user.schoolId,
      {
        includeInactive,
        cycleId: req.query.cycleId || null,
      }
    );

    return res.status(200).json({
      error: false,
      count: sections.length,
      data: sections,
    });
  } catch (error) {
    return handleError(res, error);
  }
});

// 3. CONSULTER LES SECTIONS D'UN CYCLE
const getAllSectionCyle = asyncHandler(async (req, res) => {
  try {
    const sections = await sectionService.getAllSections(
      req.user.schoolId,
      {
        cycleId: req.params.id,
      }
    );

    return res.status(200).json({
      error: false,
      count: sections.length,
      data: sections,
    });
  } catch (error) {
    return handleError(res, error);
  }
});

// 4. CONSULTER UNE SECTION
const getSection = asyncHandler(async (req, res) => {
  try {
    const section = await sectionService.getSectionById(
      req.params.id,
      req.user.schoolId
    );

    return res.status(200).json({
      error: false,
      data: section,
    });
  } catch (error) {
    return handleError(res, error);
  }
});

// 5. MODIFIER UNE SECTION
const updateSection = asyncHandler(async (req, res) => {
  try {
    const section = await sectionService.updateSection({
      sectionId: req.params.id,
      schoolId: req.user.schoolId,
      name: req.body.name,
      userId: req.user.id,
    });

    return res.status(200).json({
      error: false,
      message: "Section modifiée avec succès.",
      data: section,
    });
  } catch (error) {
    return handleError(res, error);
  }
});

// 6. DÉSACTIVER UNE SECTION
const disableSection = asyncHandler(async (req, res) => {
  try {
    const section = await sectionService.disableSection({
      sectionId: req.params.id,
      schoolId: req.user.schoolId,
      userId: req.user.id,
    });

    return res.status(200).json({
      error: false,
      message: "Section désactivée avec succès.",
      data: section,
    });
  } catch (error) {
    return handleError(res, error);
  }
});

// 7. RÉACTIVER UNE SECTION
const enableSection = asyncHandler(async (req, res) => {
  try {
    const section = await sectionService.enableSection({
      sectionId: req.params.id,
      schoolId: req.user.schoolId,
      userId: req.user.id,
    });

    return res.status(200).json({
      error: false,
      message: "Section réactivée avec succès.",
      data: section,
    });
  } catch (error) {
    return handleError(res, error);
  }
});

// 8. SUPPRIMER UNE SECTION
const deleteSection = asyncHandler(async (req, res) => {
  try {
    await sectionService.deleteSection({
      sectionId: req.params.id,
      schoolId: req.user.schoolId,
    });

    return res.status(200).json({
      error: false,
      message: "Section supprimée avec succès.",
    });
  } catch (error) {
    return handleError(res, error);
  }
});

module.exports = {
  createSection,
  getAllSection,
  getAllSectionCyle,
  getSection,
  updateSection,
  disableSection,
  enableSection,
  deleteSection,
};
