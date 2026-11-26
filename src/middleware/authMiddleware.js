
const jwt = require("jsonwebtoken");
const mongoose = require("mongoose");
const asyncHandler = require("express-async-handler");

const User = require("../models/user");
const Role = require("../models/role");
const School = require("../models/school");
const UserSession = require("../models/userSession");

// ==========================================
// CONFIGURATION DES RÔLES AUTORISÉS
// ==========================================

const PLATFORM_ROLES = ["SUPER_ADMIN"];

const SCHOOL_ROLES = [
  "PROMOTER",
  "ADMIN",
  "MANAGER",
  "SECRETAIRE",
  "CAISSIER",
];

// ==========================================
// AUTHENTICATION
// ==========================================

const auth = asyncHandler(async (req, res, next) => {

  // ========================================
  // 1. VÉRIFIER L'EN-TÊTE AUTHORIZATION
  // ========================================

  const authHeader = req.headers.authorization;

  if (!authHeader || !authHeader.startsWith("Bearer ")) {
    return res.status(401).json({
      success: false,
      code: "TOKEN_MISSING",
      message: "Token absent ou format invalide.",
    });
  }

  if (!process.env.JWT_SECRET) {
    throw new Error(
      "JWT_SECRET manquant dans les variables d'environnement."
    );
  }

  const token = authHeader.slice(7).trim();

  if (!token) {
    return res.status(401).json({
      success: false,
      code: "TOKEN_MISSING",
      message: "Token absent.",
    });
  }

  // ========================================
  // 2. VÉRIFIER LE JWT
  // ========================================

  let decoded;

  try {
    decoded = jwt.verify(token, process.env.JWT_SECRET);
  } catch (error) {
    if (error.name === "TokenExpiredError") {
      return res.status(401).json({
        success: false,
        code: "TOKEN_EXPIRED",
        message: "Token expiré, veuillez vous reconnecter.",
      });
    }

    if (error.name === "JsonWebTokenError") {
      return res.status(401).json({
        success: false,
        code: "TOKEN_INVALID",
        message: "Token invalide.",
      });
    }

    throw error;
  }

  // Vérifier la structure du payload JWT.

  if (
    !decoded ||
    typeof decoded !== "object" ||
    !decoded.id ||
    !decoded.sid
  ) {
    return res.status(401).json({
      success: false,
      code: "INVALID_TOKEN_PAYLOAD",
      message: "Identité ou session absente du token.",
    });
  }

  // Vérifier les identifiants MongoDB.

  if (
    !mongoose.isValidObjectId(decoded.id) ||
    !mongoose.isValidObjectId(decoded.sid)
  ) {
    return res.status(401).json({
      success: false,
      code: "INVALID_TOKEN_PAYLOAD",
      message: "Identifiants invalides dans le token.",
    });
  }

  // ========================================
  // 3. CHARGER L'UTILISATEUR
  // ========================================

  const user = await User.findById(decoded.id);

  if (!user) {
    return res.status(401).json({
      success: false,
      code: "USER_NOT_FOUND",
      message: "Utilisateur introuvable.",
    });
  }

  // ========================================
  // 4. VÉRIFIER LE COMPTE
  // ========================================

  if (!user.isActive) {
    return res.status(403).json({
      success: false,
      code: "ACCOUNT_DISABLED",
      message: "Compte désactivé.",
    });
  }

  // ========================================
  // 5. VÉRIFIER LA SESSION
  // ========================================

  const now = new Date();

  const session = await UserSession.findOne({
    _id: decoded.sid,
    userId: user._id,
    schoolId: user.schoolId || null,
    revokedAt: null,
    expiresAt: { $gt: now },
  }).select("_id userId schoolId expiresAt");

  if (!session) {
    return res.status(401).json({
      success: false,
      code: "SESSION_INVALID",
      message:
        "Session expirée ou révoquée. Veuillez vous reconnecter.",
    });
  }

  // ========================================
  // 6. RÉCUPÉRER LES IDENTIFIANTS DES RÔLES
  // ========================================

  let assignedRoleIds = [];

  if (Array.isArray(user.roleIds) && user.roleIds.length > 0) {
    assignedRoleIds = user.roleIds;
  } else if (user.roleId) {
    assignedRoleIds = [user.roleId];
  }

  const uniqueRoleIds = [
    ...new Set(
      assignedRoleIds.map((id) => String(id))
    ),
  ];

  if (uniqueRoleIds.length === 0) {
    return res.status(403).json({
      success: false,
      code: "ROLE_NOT_ASSIGNED",
      message: "Aucun rôle attribué à cet utilisateur.",
    });
  }

  // ========================================
  // 7. VÉRIFIER LA COHÉRENCE DES RÔLES
  // ========================================

  if (
    Array.isArray(user.roleIds) &&
    user.roleIds.length > 0 &&
    (
      !user.roleId ||
      !uniqueRoleIds.includes(String(user.roleId))
    )
  ) {
    return res.status(403).json({
      success: false,
      code: "ROLE_ASSIGNMENT_INCONSISTENT",
      message:
        "Le rôle principal doit appartenir aux rôles attribués.",
    });
  }

  // ========================================
  // 8. CHARGER LES RÔLES ACTIFS
  // ========================================

  const roles = await Role.find({
    _id: { $in: uniqueRoleIds },
    isActive: true,
  }).select("_id name code scope permissions isActive");

  if (roles.length !== uniqueRoleIds.length) {
    return res.status(403).json({
      success: false,
      code: "ROLE_INVALID",
      message:
        "Un ou plusieurs rôles sont introuvables ou désactivés.",
    });
  }

  // ========================================
  // 9. VALIDER LES PORTÉES
  // ========================================

  const scopes = [
    ...new Set(roles.map((role) => role.scope)),
  ];

  if (scopes.length !== 1) {
    return res.status(403).json({
      success: false,
      code: "ROLE_SCOPE_MISMATCH",
      message:
        "Impossible de mélanger les rôles PLATFORM et SCHOOL.",
    });
  }

  const scope = scopes[0];

  const roleCodes = roles.map((role) => role.code);

  // ========================================
  // 10. VALIDATION PLATFORM
  // ========================================

  if (scope === "PLATFORM") {

    const validPlatformRoles = roles.every(
      (role) =>
        PLATFORM_ROLES.includes(role.code) &&
        role.scope === "PLATFORM"
    );

    if (
      !validPlatformRoles ||
      roles.length !== 1 ||
      user.schoolId
    ) {
      return res.status(403).json({
        success: false,
        code: "PLATFORM_ROLE_INVALID",
        message:
          "Configuration du rôle plateforme invalide.",
      });
    }

  }

  // ========================================
  // 11. VALIDATION SCHOOL
  // ========================================

  else if (scope === "SCHOOL") {

    const validSchoolRoles = roles.every(
      (role) =>
        SCHOOL_ROLES.includes(role.code) &&
        role.scope === "SCHOOL"
    );

    if (!validSchoolRoles || !user.schoolId) {
      return res.status(403).json({
        success: false,
        code: "SCHOOL_ROLE_INVALID",
        message:
          "Configuration des rôles de l'établissement invalide.",
      });
    }

    const school = await School.findById(user.schoolId)
      .select("_id isActive")
      .lean();

    if (!school) {
      return res.status(404).json({
        success: false,
        code: "SCHOOL_NOT_FOUND",
        message: "Établissement introuvable.",
      });
    }

    if (!school.isActive) {
      return res.status(403).json({
        success: false,
        code: "SCHOOL_DISABLED",
        message: "Établissement désactivé.",
      });
    }

  } else {

    return res.status(403).json({
      success: false,
      code: "ROLE_SCOPE_INVALID",
      message: "Portée des rôles invalide.",
    });

  }

  // ========================================
  // 12. VALIDATION DES RÈGLES DE CUMUL
  // ========================================

  if (
    roleCodes.includes("SUPER_ADMIN") &&
    roles.length !== 1
  ) {
    return res.status(403).json({
      success: false,
      code: "SUPER_ADMIN_ROLE_CONFLICT",
      message:
        "SUPER_ADMIN ne peut pas être associé à un autre rôle.",
    });
  }

  // ========================================
  // 13. VALIDATION DES PERMISSIONS
  // ========================================

  for (const role of roles) {

    if (
      !Array.isArray(role.permissions) ||
      role.permissions.some(
        (permission) =>
          typeof permission !== "string" ||
          !permission.trim()
      )
    ) {
      return res.status(403).json({
        success: false,
        code: "ROLE_PERMISSIONS_INVALID",
        message:
          `Configuration des permissions invalide pour le rôle ${role.code}.`,
      });
    }

    if (
      new Set(role.permissions).size !==
      role.permissions.length
    ) {
      return res.status(403).json({
        success: false,
        code: "ROLE_PERMISSIONS_DUPLICATED",
        message:
          `Permissions dupliquées pour le rôle ${role.code}.`,
      });
    }

  }

  // ========================================
  // 14. FUSION DES PERMISSIONS
  // ========================================

  const permissions = [
    ...new Set(
      roles.flatMap((role) => role.permissions)
    ),
  ];

  // ========================================
  // 15. IDENTIFIER LE RÔLE PRINCIPAL
  // ========================================

  const primaryRole = roles.find(
    (role) =>
      String(role._id) === String(user.roleId)
  );

  if (!primaryRole) {
    return res.status(403).json({
      success: false,
      code: "PRIMARY_ROLE_INVALID",
      message:
        "Impossible de déterminer le rôle principal.",
    });
  }

  // ========================================
  // 16. CONSTRUIRE LE CONTEXTE UTILISATEUR
  // ========================================

  req.user = {
    id: user._id,
    sessionId: session._id,

    // Rôle principal.
    roleId: primaryRole._id,
    roleCode: primaryRole.code,
    role: primaryRole.code.toLowerCase(),

    // Architecture multi-rôles.
    roleIds: roles.map((role) => role._id),
    roleCodes,
    roles: roles.map((role) => ({
      id: role._id,
      code: role.code,
      name: role.name,
      scope: role.scope,
    })),

    // Permissions cumulées.
    permissions,

    // Contexte d'accès.
    scope,
    schoolId: user.schoolId || null,

    // Sécurité du compte.
    mustChangePassword: user.mustChangePassword,

    // Responsabilités.
    isPrimaryAdmin: user.isPrimaryAdmin,
    isPrimaryPromoter: user.isPrimaryPromoter,
  };

  return next();
});

// ==========================================
// AUTHORIZATION BY PERMISSION
// ==========================================

const authorizePermission = (...permissions) => {

  return (req, res, next) => {

    if (!req.user) {
      return res.status(401).json({
        success: false,
        code: "AUTHENTICATION_REQUIRED",
        message: "Authentification requise.",
      });
    }

    if (
      permissions.length === 0 ||
      !permissions.every(
        (permission) =>
          typeof permission === "string" &&
          permission.trim()
      )
    ) {
      return res.status(500).json({
        success: false,
        code: "INVALID_PERMISSION_CONFIGURATION",
        message:
          "Configuration des permissions de la route invalide.",
      });
    }

    const hasPermission = permissions.every(
      (permission) =>
        req.user.permissions.includes(permission)
    );

    if (!hasPermission) {
      return res.status(403).json({
        success: false,
        code: "INSUFFICIENT_PERMISSIONS",
        message:
          "Vous ne possédez pas les permissions nécessaires.",
      });
    }

    return next();
  };

};

// ==========================================
// PASSWORD CHANGE PROTECTION
// ==========================================

const requirePasswordChange = (req, res, next) => {

  if (!req.user) {
    return res.status(401).json({
      success: false,
      code: "AUTHENTICATION_REQUIRED",
      message: "Authentification requise.",
    });
  }

  if (req.user.mustChangePassword) {
    return res.status(403).json({
      success: false,
      code: "PASSWORD_CHANGE_REQUIRED",
      message:
        "Vous devez modifier votre mot de passe avant de continuer.",
    });
  }

  return next();
};

// ==========================================
// ROLE AUTHORIZATION
// ==========================================

const authorize = (...roles) => {

  const allowedRoles = roles.map(
    (role) => role.toUpperCase()
  );

  return (req, res, next) => {

    if (!req.user || !req.user.roleCodes) {
      return res.status(401).json({
        success: false,
        code: "AUTHENTICATION_REQUIRED",
        message: "Authentification requise.",
      });
    }

    const hasRole = req.user.roleCodes.some(
      (roleCode) =>
        allowedRoles.includes(roleCode)
    );

    if (!hasRole) {
      return res.status(403).json({
        success: false,
        code: "ROLE_ACCESS_DENIED",
        message: "Accès refusé.",
      });
    }

    return next();
  };

};

// ==========================================
// EXPORTS
// ==========================================

module.exports = {
  auth,
  authorize,
  authorizePermission,
  requirePasswordChange,
};
