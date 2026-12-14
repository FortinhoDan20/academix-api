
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
  getMyProfile,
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

// Consultation de tous les utilisateurs de la plateforme
// SUPER_ADMIN
router.get(
  "/all-users",
  auth,
  authorizePermission("platform.users.read"),
  getAllUsers
);

// Consultation des utilisateurs de l'établissement
// ADMIN
router.get(
  "/school-users",
  auth,
  authorizePermission("users.read"),
  getUsers
);

// ==========================================
// PROFIL DE L'UTILISATEUR CONNECTÉ
// Tous les utilisateurs authentifiés
// ==========================================

router.get(
  "/me",
  auth,
  getMyProfile
);

// ==========================================
// CONSULTATION D'UN UTILISATEUR PAR SON ID
// ==========================================

router.get(
  "/:id",
  auth,
  getUserById
);

// ==========================================
// MODIFICATION DES UTILISATEURS
// ADMIN autorisé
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
