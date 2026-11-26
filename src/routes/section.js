
const express = require("express");

const {
  auth,
  authorize,
} = require("../middleware/authMiddleware");

const {
  createSection,
  getSection,
  getAllSectionCyle,
  getAllSection,
  updateSection,
  disableSection,
  enableSection,
  deleteSection,
} = require("../controllers/section");

const router = express.Router();

// Toutes les routes nécessitent une authentification
router.use(auth);

// CONSULTATION : utilisateurs autorisés de l'établissement
router.get("/all", getAllSection);
router.get("/all/:id", getAllSectionCyle);
router.get("/:id", getSection);

// GESTION : ADMIN uniquement
router.post("/add", authorize("ADMIN"), createSection);
router.patch("/:id", authorize("ADMIN"), updateSection);
router.patch("/:id/disable", authorize("ADMIN"), disableSection);
router.patch("/:id/enable", authorize("ADMIN"), enableSection);
router.delete("/:id", authorize("ADMIN"), deleteSection);

module.exports = router;
