
const express = require("express");

const {
  auth,
  authorize,
} = require("../middleware/authMiddleware");

const {
  addYear,
  getAllYears,
} = require("../controllers/schoolYear");

const router = express.Router();

router.use(auth);

// Création réservée au SUPER_ADMIN
router.post("/add", authorize("SUPER_ADMIN"), addYear);

// Consultation accessible aux utilisateurs authentifiés
router.get("/all", getAllYears);

module.exports = router;
