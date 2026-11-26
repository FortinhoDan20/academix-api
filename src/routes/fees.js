
const express = require("express");
const { auth, authorizePermission } = require("../middleware/authMiddleware");

const {
  createFees,
  getAllFees,
  getFeesById,
  getFeesByCycle,
  updateFees,
  archiveFees,
} = require("../controllers/fees");

const router = express.Router();

// ==========================================
// FEES ROUTES - RBAC
// ==========================================

// Création d'une grille tarifaire
router.post(
  "/",
  auth,
  authorizePermission("fees.create"),
  createFees
);

// Liste des grilles tarifaires
router.get(
  "/",
  auth,
  authorizePermission("fees.read"),
  getAllFees
);

// Consultation des frais par cycle et année scolaire
router.get(
  "/cycle/:cycleId/year/:yearId",
  auth,
  authorizePermission("fees.read"),
  getFeesByCycle
);

// Consultation d'une grille tarifaire par ID
router.get(
  "/:id",
  auth,
  authorizePermission("fees.read"),
  getFeesById
);

// Modification d'une grille tarifaire
router.put(
  "/:id",
  auth,
  authorizePermission("fees.update"),
  updateFees
);

// Archivage d'une grille tarifaire
router.patch(
  "/:id/archive",
  auth,
  authorizePermission("fees.update"),
  archiveFees
);

module.exports = router;
