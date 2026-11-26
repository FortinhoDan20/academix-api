
const express = require("express");

const {
  auth,
  authorizePermission,
} = require("../middleware/authMiddleware");

const {
  addUser,
  provisionSchoolUser,
  getAllUsers,
  getUsers,
  getUserById,
  updateUser,
  toggleUserStatus,
} = require("../controllers/user");

const router = express.Router();

// ==========================================
// PROVISIONNEMENT DES RESPONSABLES
// SUPER_ADMIN
// ==========================================

router.post(
  "/provision-school-user",
  auth,
  authorizePermission("platform.school_users.provision"),
  provisionSchoolUser
);

// ==========================================
// CRÉATION DES UTILISATEURS SCOLAIRES
// ADMIN
// ==========================================

router.post(
  "/add-user",
  auth,
  authorizePermission("users.create"),
  addUser
);

// ==========================================
// CONSULTATION DES UTILISATEURS
// ==========================================

router.get(
  "/all-users",
  auth,
  authorizePermission("platform.users.read"),
  getAllUsers
);

router.get(
  "/school-users",
  auth,
  authorizePermission("users.read"),
  getUsers
);

router.get(
  "/:id",
  auth,
  getUserById
);

// ==========================================
// MODIFICATION
// ==========================================

router.patch(
  "/user/update/:id",
  auth,
  authorizePermission("users.update"),
  updateUser
);

// ==========================================
// ACTIVATION / DÉSACTIVATION
// ==========================================

router.patch(
  "/toggle/:id",
  auth,
  toggleUserStatus
);

module.exports = router;
