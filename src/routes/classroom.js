
const express = require("express");

const {
  auth,
  authorize,
} = require("../middleware/authMiddleware");

const {
  addClassroom,
  getAllClassrooms,
  getClassroom,
  updateClassroom,
  disableClassroom,
  enableClassroom,
} = require("../controllers/classroom");

const router = express.Router();

router.use(auth);

// Consultations
router.get("/all", getAllClassrooms);
router.get("/:id", getClassroom);

// Gestion réservée à ADMIN
router.post("/add", authorize("ADMIN"), addClassroom);
router.patch("/:id", authorize("ADMIN"), updateClassroom);
router.patch("/:id/disable", authorize("ADMIN"), disableClassroom);
router.patch("/:id/enable", authorize("ADMIN"), enableClassroom);

module.exports = router;
