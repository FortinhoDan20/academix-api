
const express = require("express");
const router = express.Router();

const {
  auth,
  authorize,
  requirePasswordChange,
} = require("../middleware/authMiddleware");

const {
  createSchoolUser,
  getSchoolUsers,
  getSchoolUser,
  updateSchoolUser,
  disableSchoolUser,
  enableSchoolUser,
  resendSchoolUserActivation,
  getSchoolUserHistory,
} = require("../controllers/schoolUsers");

router.use(auth, authorize("ADMIN"), requirePasswordChange);

router.post("/", createSchoolUser);
router.get("/", getSchoolUsers);
router.get("/:id/history", getSchoolUserHistory);
router.get("/:id", getSchoolUser);

router.patch("/:id", updateSchoolUser);
router.patch("/:id/disable", disableSchoolUser);
router.patch("/:id/enable", enableSchoolUser);

router.post("/:id/resend-activation", resendSchoolUserActivation);

module.exports = router;
