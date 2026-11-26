
const asyncHandler = require("express-async-handler");

const cycleService = require("../services/cycleService");

// Gestion centralisée des erreurs
const handleError = (res, error) => {
  return res.status(error.statusCode || 500).json({
    error: true,
    message: error.message || "Une erreur interne est survenue.",
  });
};

// ==========================================
// CREATION D'UN CYCLE
// ==========================================

const addCycle = asyncHandler(async (req, res) => {
  try {
    const cycle = await cycleService.createCycle({
      name: req.body.name,
      type: req.body.type,
      schoolId: req.user.schoolId,
      userId: req.user.id,
    });

    return res.status(201).json({
      error: false,
      message: "Cycle créé avec succès.",
      data: cycle,
    });
  } catch (error) {
    return handleError(res, error);
  }
});

// ==========================================
// LISTE DES CYCLES
// ==========================================

const getAllCycle = asyncHandler(async (req, res) => {
  try {
    const includeInactive = req.query.includeInactive === "true";
    const type = req.query.type || null;

    const cycles = await cycleService.getAllCycles(
      req.user.schoolId,
      { includeInactive, type }
    );

    return res.status(200).json({
      error: false,
      count: cycles.length,
      data: cycles,
    });
  } catch (error) {
    return handleError(res, error);
  }
});

// ==========================================
// CONSULTATION D'UN CYCLE
// ==========================================

const getCycle = asyncHandler(async (req, res) => {
  try {
    const cycle = await cycleService.getCycleById(
      req.params.id,
      req.user.schoolId
    );

    return res.status(200).json({
      error: false,
      data: cycle,
    });
  } catch (error) {
    return handleError(res, error);
  }
});

// ==========================================
// MODIFICATION D'UN CYCLE
// ==========================================

const updateCycle = asyncHandler(async (req, res) => {
  try {
    const cycle = await cycleService.updateCycle({
      cycleId: req.params.id,
      schoolId: req.user.schoolId,
      name: req.body.name,
      userId: req.user.id,
    });

    return res.status(200).json({
      error: false,
      message: "Cycle modifié avec succès.",
      data: cycle,
    });
  } catch (error) {
    return handleError(res, error);
  }
});

// ==========================================
// DESACTIVATION D'UN CYCLE
// ==========================================

const disableCycle = asyncHandler(async (req, res) => {
  try {
    const cycle = await cycleService.disableCycle({
      cycleId: req.params.id,
      schoolId: req.user.schoolId,
      userId: req.user.id,
    });

    return res.status(200).json({
      error: false,
      message: "Cycle désactivé avec succès.",
      data: cycle,
    });
  } catch (error) {
    return handleError(res, error);
  }
});

// ==========================================
// REACTIVATION D'UN CYCLE
// ==========================================

const enableCycle = asyncHandler(async (req, res) => {
  try {
    const cycle = await cycleService.enableCycle({
      cycleId: req.params.id,
      schoolId: req.user.schoolId,
      userId: req.user.id,
    });

    return res.status(200).json({
      error: false,
      message: "Cycle réactivé avec succès.",
      data: cycle,
    });
  } catch (error) {
    return handleError(res, error);
  }
});

// ==========================================
// SUPPRESSION D'UN CYCLE
// ==========================================

const deleteCycle = asyncHandler(async (req, res) => {
  try {
    await cycleService.deleteCycle({
      cycleId: req.params.id,
      schoolId: req.user.schoolId,
    });

    return res.status(200).json({
      error: false,
      message: "Cycle supprimé avec succès.",
    });
  } catch (error) {
    return handleError(res, error);
  }
});

// ==========================================
// EXPORTS
// ==========================================

module.exports = {
  addCycle,
  getAllCycle,
  getCycle,
  updateCycle,
  disableCycle,
  enableCycle,
  deleteCycle,
};
