
const asyncHandler = require("express-async-handler");
const optionService = require("../services/optionService");

// Gestion centralisée des erreurs
const handleError = (res, error) => {
  if (error.code === 11000) {
    return res.status(409).json({
      error: true,
      message: "Cette option existe déjà dans cette section.",
    });
  }

  return res.status(error.statusCode || 500).json({
    error: true,
    message:
      error.statusCode
        ? error.message
        : "Une erreur interne est survenue.",
  });
};

// 1. CRÉER UNE OPTION
const addOption = asyncHandler(async (req, res) => {
  try {
    const option = await optionService.createOption({
      name: req.body.name,
      sectionId: req.body.sectionId,
      schoolId: req.user.schoolId,
      userId: req.user.id,
    });

    return res.status(201).json({
      error: false,
      message: "Option créée avec succès.",
      data: option,
    });
  } catch (error) {
    return handleError(res, error);
  }
});

// 2. CONSULTER TOUTES LES OPTIONS
const getAllOptions = asyncHandler(async (req, res) => {
  try {
    const includeInactive = req.query.includeInactive === "true";

    const options = await optionService.getAllOptions(
      req.user.schoolId,
      {
        sectionId: req.query.sectionId || null,
        includeInactive,
      }
    );

    return res.status(200).json({
      error: false,
      count: options.length,
      data: options,
    });
  } catch (error) {
    return handleError(res, error);
  }
});

// 3. CONSULTER LES OPTIONS D'UNE SECTION
const getOptionsBySection = asyncHandler(async (req, res) => {
  try {
    const options = await optionService.getAllOptions(
      req.user.schoolId,
      {
        sectionId: req.params.id,
      }
    );

    return res.status(200).json({
      error: false,
      count: options.length,
      data: options,
    });
  } catch (error) {
    return handleError(res, error);
  }
});

// 4. CONSULTER UNE OPTION
const getOption = asyncHandler(async (req, res) => {
  try {
    const option = await optionService.getOptionById(
      req.params.id,
      req.user.schoolId
    );

    return res.status(200).json({
      error: false,
      data: option,
    });
  } catch (error) {
    return handleError(res, error);
  }
});

// 5. MODIFIER UNE OPTION
const updateOption = asyncHandler(async (req, res) => {
  try {
    const option = await optionService.updateOption({
      optionId: req.params.id,
      schoolId: req.user.schoolId,
      name: req.body.name,
      userId: req.user.id,
    });

    return res.status(200).json({
      error: false,
      message: "Option modifiée avec succès.",
      data: option,
    });
  } catch (error) {
    return handleError(res, error);
  }
});

// 6. DÉSACTIVER UNE OPTION
const disableOption = asyncHandler(async (req, res) => {
  try {
    const option = await optionService.disableOption({
      optionId: req.params.id,
      schoolId: req.user.schoolId,
      userId: req.user.id,
    });

    return res.status(200).json({
      error: false,
      message: "Option désactivée avec succès.",
      data: option,
    });
  } catch (error) {
    return handleError(res, error);
  }
});

// 7. RÉACTIVER UNE OPTION
const enableOption = asyncHandler(async (req, res) => {
  try {
    const option = await optionService.enableOption({
      optionId: req.params.id,
      schoolId: req.user.schoolId,
      userId: req.user.id,
    });

    return res.status(200).json({
      error: false,
      message: "Option réactivée avec succès.",
      data: option,
    });
  } catch (error) {
    return handleError(res, error);
  }
});



module.exports = {
  addOption,
  getAllOptions,
  getOptionsBySection,
  getOption,
  updateOption,
  disableOption,
  enableOption,
};
