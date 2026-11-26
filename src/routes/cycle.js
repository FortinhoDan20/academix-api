
const express = require("express");

const {
  auth,
  authorize,
} = require("../middleware/authMiddleware");

const {
  getAllCycle,
  getCycle,
  addCycle,
  updateCycle,
  disableCycle,
  enableCycle,
  deleteCycle,
} = require("../controllers/cycle");

const router = express.Router();

// Création : ADMIN uniquement
router.post("/add", auth, authorize("ADMIN"), addCycle);

// Consultation : utilisateurs authentifiés
router.get("/all", auth, getAllCycle);
router.get("/:id", auth, getCycle);

// Modification : ADMIN uniquement
router.patch("/:id", auth, authorize("ADMIN"), updateCycle);

// Désactivation et réactivation : ADMIN uniquement
router.patch("/:id/disable", auth, authorize("ADMIN"), disableCycle);
router.patch("/:id/enable", auth, authorize("ADMIN"), enableCycle);

// Suppression : ADMIN uniquement
router.delete("/:id", auth, authorize("ADMIN"), deleteCycle);

module.exports = router;
