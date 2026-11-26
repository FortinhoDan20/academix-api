
const asyncHandler = require("express-async-handler");

const platformFeeConfigService = require(
  "../services/platformFeeConfigService"
);

// ==========================================
// GESTION CENTRALISEE DES ERREURS
// ==========================================

const handleError = (res, error) => {
  return res.status(error.statusCode || 500).json({
    error: true,
    message: error.message || "Une erreur interne est survenue.",
  });
};

// ==========================================
// CREATION D'UNE CONFIGURATION
// ==========================================

const addPlatformFeeConfig = asyncHandler(async (req, res) => {
  try {
    const config =
      await platformFeeConfigService.createPlatformFeeConfig({
        type: req.body.type,
        name: req.body.name,
        amount: req.body.amount,
        currency: req.body.currency,
        distribution: req.body.distribution,
        effectiveFrom: req.body.effectiveFrom,
        effectiveTo: req.body.effectiveTo,
        userId: req.user.id,
      });

    return res.status(201).json({
      error: false,
      message: "Configuration financière créée avec succès.",
      data: config,
    });
  } catch (error) {
    return handleError(res, error);
  }
});

// ==========================================
// LISTE DES CONFIGURATIONS
// ==========================================

const getAllPlatformFeeConfigs = asyncHandler(async (req, res) => {
  try {
    const includeInactive = req.query.includeInactive === "true";
    const type = req.query.type || null;

    const configs =
      await platformFeeConfigService.getAllPlatformFeeConfigs({
        type,
        includeInactive,
      });

    return res.status(200).json({
      error: false,
      count: configs.length,
      data: configs,
    });
  } catch (error) {
    return handleError(res, error);
  }
});

// ==========================================
// CONSULTATION D'UNE CONFIGURATION
// ==========================================

const getPlatformFeeConfig = asyncHandler(async (req, res) => {
  try {
    const config =
      await platformFeeConfigService.getPlatformFeeConfigById(
        req.params.id
      );

    return res.status(200).json({
      error: false,
      data: config,
    });
  } catch (error) {
    return handleError(res, error);
  }
});

// ==========================================
// CONSULTATION DE LA CONFIGURATION APPLICABLE
// ==========================================

const getApplicablePlatformFeeConfig = asyncHandler(
  async (req, res) => {
    try {
      const config =
        await platformFeeConfigService.getApplicablePlatformFeeConfig({
          type: req.query.type,
          date: req.query.date || new Date(),
        });

      return res.status(200).json({
        error: false,
        data: config,
      });
    } catch (error) {
      return handleError(res, error);
    }
  }
);

// ==========================================
// EXPORTS
// ==========================================

module.exports = {
  addPlatformFeeConfig,
  getAllPlatformFeeConfigs,
  getPlatformFeeConfig,
  getApplicablePlatformFeeConfig,
};
