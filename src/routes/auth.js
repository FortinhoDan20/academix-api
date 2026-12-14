
const express = require("express");

const {
  auth,
  authorizePermission,
} = require("../middleware/authMiddleware");

const {
  loginUser,
  refreshToken,
  logoutUser,
  changePassword,
  getMe,
  getLoginHistory,
  activateAccount,
  updatePreferredLanguage,
} = require("../controllers/auth");

const router = express.Router();

// ==========================================
// ROUTES PUBLIQUES
// ==========================================

// Connexion
router.post("/login", loginUser);

// Renouvellement du token
router.post("/refresh", refreshToken);

// Activation d'un compte utilisateur
router.post("/activate-account", activateAccount);

// ==========================================
// ROUTES PROTÉGÉES
// ==========================================

// Déconnexion
router.post("/logout", auth, logoutUser);

// Changement du mot de passe
router.post("/change-password", auth, changePassword);

// Profil de l'utilisateur connecté
router.get("/me", auth, getMe);

// Modification de la langue préférée
router.patch(
  "/preferred-language",
  auth,
  updatePreferredLanguage
);

// Historique des connexions
router.get(
  "/login-history",
  auth,
  authorizePermission("auth.login_history.read"),
  getLoginHistory
);

module.exports = router;
