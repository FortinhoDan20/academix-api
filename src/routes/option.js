
const express = require("express");

const {
  auth,
  authorize,
} = require("../middleware/authMiddleware");

const {
  addOption,
  getAllOptions,
  getOptionsBySection,
  getOption,
  updateOption,
  disableOption,
  enableOption,
} = require("../controllers/option");

const router = express.Router();

// Toutes les routes nécessitent une authentification
router.use(auth);

// CONSULTATION : utilisateurs autorisés de l'établissement
router.get("/all", getAllOptions);
router.get("/all/:id", getOptionsBySection);
router.get("/:id", getOption);

// GESTION : ADMIN uniquement
router.post("/add", authorize("ADMIN"), addOption);
router.patch("/:id", authorize("ADMIN"), updateOption);
router.patch("/:id/disable", authorize("ADMIN"), disableOption);
router.patch("/:id/enable", authorize("ADMIN"), enableOption);

module.exports = router;
