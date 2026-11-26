
const express = require("express");

const {
  auth,
  authorizePermission,
} = require("../middleware/authMiddleware");

const {
  addPlatformFeeConfig,
  getAllPlatformFeeConfigs,
  getPlatformFeeConfig,
  getApplicablePlatformFeeConfig,
} = require("../controllers/platformFeeConfig");

const router = express.Router();

// ==========================================
// PLATFORM - FINANCIAL CONFIGURATION
// ==========================================

// Création d'une configuration financière
router.post(
  "/",
  auth,
  authorizePermission("platform.fees.create"),
  addPlatformFeeConfig
);

// Consultation de toutes les configurations
router.get(
  "/",
  auth,
  authorizePermission("platform.fees.read"),
  getAllPlatformFeeConfigs
);

// Consultation de la configuration applicable
router.get(
  "/applicable",
  auth,
  authorizePermission("platform.fees.read"),
  getApplicablePlatformFeeConfig
);

// Consultation d'une configuration par ID
router.get(
  "/:id",
  auth,
  authorizePermission("platform.fees.read"),
  getPlatformFeeConfig
);

module.exports = router;
