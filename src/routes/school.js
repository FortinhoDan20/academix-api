
const express = require("express");

const {
  auth,
  authorizePermission,
} = require("../middleware/authMiddleware");

const {
  createSchool,
  getAllSchools,
  getSchool,
  updateSchool,
  activateSchool,
  disableSchool,
} = require("../controllers/school");

const router = express.Router();

// ==========================================
// PLATFORM - SCHOOL MANAGEMENT
// ==========================================

// Création d'un établissement
router.post(
  "/add-school",
  auth,
  authorizePermission("platform.schools.create"),
  createSchool
);

// Consultation de tous les établissements
router.get(
  "/all",
  auth,
  authorizePermission("platform.schools.read"),
  getAllSchools
);

// Consultation d'un établissement
router.get(
  "/:id",
  auth,
  authorizePermission("platform.schools.read"),
  getSchool
);

// Modification d'un établissement
router.put(
  "/:id",
  auth,
  authorizePermission("platform.schools.update"),
  updateSchool
);

// Activation d'un établissement
router.patch(
  "/:id/activate",
  auth,
  authorizePermission("platform.schools.activate"),
  activateSchool
);

// Désactivation d'un établissement
router.patch(
  "/:id/disable",
  auth,
  authorizePermission("platform.schools.disable"),
  disableSchool
);

module.exports = router;
