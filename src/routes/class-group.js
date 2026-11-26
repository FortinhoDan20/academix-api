
const express = require("express");

const {
  auth,
  authorize,
} = require("../middleware/authMiddleware");

const {
  addClassGroup,
  getAllClassGroups,
  getClassGroup,
  updateClassGroup,
  disableClassGroup,
  enableClassGroup,
} = require("../controllers/classGroup");

const router = express.Router();

// Authentification obligatoire
router.use(auth);

// ==========================================
// CONSULTATIONS
// ==========================================

router.get("/all", getAllClassGroups);
router.get("/:id", getClassGroup);

// ==========================================
// GESTION RÉSERVÉE À ADMIN
// ==========================================

router.post("/add", authorize("ADMIN"), addClassGroup);

router.patch("/:id", authorize("ADMIN"), updateClassGroup);

router.patch(
  "/:id/disable",
  authorize("ADMIN"),
  disableClassGroup
);

router.patch(
  "/:id/enable",
  authorize("ADMIN"),
  enableClassGroup
);

module.exports = router;
