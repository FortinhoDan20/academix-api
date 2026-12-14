const asyncHandler = require("express-async-handler");

const LoginLog = require("../models/loginLog");
const User = require("../models/user");

const {
  login,
  refreshAccessToken,
  validateUserAccess,
} = require("../services/authService");

const {
  revokeSession,
  revokeAllUserSessions,
} = require("../services/sessionService");

const {
  hashPassword,
  comparePassword,
  validatePassword,
} = require("../services/passwordService");

const { createAuditLog } = require("../services/auditService");

const {
  activateAccount: activateUserAccount,
} = require("../services/userActivationService");

// ==========================================
// CONFIGURATION
// ==========================================

const REFRESH_TOKEN_COOKIE = "academix_refresh_token";

// ==========================================
// REFRESH COOKIE CONFIGURATION
// ==========================================

const getRefreshCookieOptions = (expiresIn) => {
  if (!Number.isInteger(expiresIn) || expiresIn <= 0) {
    throw new Error(
      "Durée de validité du Refresh Token invalide."
    );
  }

  return {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/api/auth",
    maxAge: expiresIn * 1000,
  };
};

const clearRefreshCookie = (res) => {
  res.clearCookie(REFRESH_TOKEN_COOKIE, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/api/auth",
  });
};

// ==========================================
// AUDIT LOG - SAFE EXECUTION
// ==========================================

const writeAuditLogSafely = async (data) => {
  try {
    await createAuditLog(data);
  } catch (error) {
    // Une erreur d'audit ne doit pas transformer
    // une opération déjà réussie en échec apparent.
    console.error(
      "Erreur lors de la création du journal d'audit :",
      error.message,
    );
  }
};
// ==========================================
// LOGIN
// ==========================================

const loginUser = asyncHandler(async (req, res) => {
  try {
    const result = await login({
      nomUtilisateur: req.body?.nomUtilisateur,
      password: req.body?.password,
      req,
    });

    // Le Refresh Token est transmis uniquement
    // dans un cookie HTTP-only.
    res.cookie(
      REFRESH_TOKEN_COOKIE,
      result.refreshToken,
      getRefreshCookieOptions(result.expiresIn)
    );

    return res.status(200).json({
      success: true,
      code: "LOGIN_SUCCESS",
      message: "Connexion réussie.",

      accessToken: result.accessToken,

      // Compatibilité temporaire avec l'ancien frontend.
      token: result.accessToken,

      expiresIn: result.expiresIn,
      mustChangePassword: result.mustChangePassword,
      user: result.user,
    });

  } catch (error) {
    console.error("========== LOGIN ERROR ==========");
    console.error("Message :", error.message);
    console.error("Code :", error.code);
    console.error("=================================");

    const safeAuthCodes = [
      "MISSING_CREDENTIALS",
      "INVALID_CREDENTIALS",
      "ACCOUNT_LOCKED",
      "ACCOUNT_NOT_ACTIVATED",
      "ACCOUNT_DISABLED",
      "ROLE_NOT_ASSIGNED",
    ];

    const isSafeAuthError = safeAuthCodes.includes(error.code);

    return res.status(error.statusCode || 500).json({
      success: false,
      code: error.code || "LOGIN_ERROR",
      message:
        isSafeAuthError || process.env.NODE_ENV !== "production"
          ? error.message
          : "Erreur serveur lors de la connexion.",
    });
  }
});

// ==========================================
// REFRESH TOKEN
// ==========================================

const refreshToken = asyncHandler(async (req, res) => {
  try {
    const currentRefreshToken = req.cookies?.[REFRESH_TOKEN_COOKIE];

    const result = await refreshAccessToken({
      refreshToken: currentRefreshToken,
      req,
    });

    res.cookie(
      REFRESH_TOKEN_COOKIE,
      result.refreshToken,
      getRefreshCookieOptions(result.expiresIn)
    );

    return res.status(200).json({
      success: true,
      code: "TOKEN_REFRESHED",
      message: "Session renouvelée avec succès.",

      accessToken: result.accessToken,
      expiresIn: result.expiresIn,
      mustChangePassword: result.mustChangePassword,
      user: result.user,
    });

  } catch (error) {
    // Ne supprimer le cookie que lorsque le token
    // est effectivement invalide ou inutilisable.
    const statusCode = error.statusCode || 500;

    if (statusCode === 401 || statusCode === 403) {
      clearRefreshCookie(res);
    }

    return res.status(statusCode).json({
      success: false,
      code: error.code || "REFRESH_ERROR",
      message: error.statusCode
        ? error.message
        : "Erreur serveur lors du renouvellement de la session.",
    });
  }
});
// ==========================================
// LOGOUT
// ==========================================

const logoutUser = asyncHandler(async (req, res) => {
  const sessionId = req.user?.sessionId;
  const userId = req.user?.id;

  // Supprimer le cookie même si la révocation échoue.
  clearRefreshCookie(res);

  try {
    if (sessionId && userId) {
      await revokeSession(sessionId, userId);
    }

    if (userId) {
      await writeAuditLogSafely({
        req,
        module: "AUTH",
        action: "LOGOUT",
        description: "Déconnexion de l'utilisateur.",
        resourceType: "User",
        resourceId: userId,
      });
    }

    return res.status(200).json({
      success: true,
      code: "LOGOUT_SUCCESS",
      message: "Déconnexion réussie.",
    });

  } catch (error) {
    return res.status(500).json({
      success: false,
      code: "LOGOUT_ERROR",
      message: "Une erreur est survenue lors de la révocation de la session.",
    });
  }
});

// ==========================================
// CHANGE PASSWORD
// ==========================================

const changePassword = asyncHandler(async (req, res) => {
  const { currentPassword, newPassword } = req.body || {};

  if (
    typeof currentPassword !== "string" ||
    !currentPassword ||
    typeof newPassword !== "string" ||
    !newPassword
  ) {
    return res.status(400).json({
      success: false,
      code: "MISSING_PASSWORD",
      message: "Le mot de passe actuel et le nouveau mot de passe sont requis.",
    });
  }

  // ========================================
  // 1. CHARGER L'UTILISATEUR
  // ========================================

  const user = await User.findById(req.user.id).select("+password");

  if (!user) {
    return res.status(404).json({
      success: false,
      code: "USER_NOT_FOUND",
      message: "Utilisateur introuvable.",
    });
  }

  // ========================================
  // 2. VÉRIFIER L'ANCIEN MOT DE PASSE
  // ========================================

  const isCurrentPasswordValid = await comparePassword(
    currentPassword,
    user.password
  );

  if (!isCurrentPasswordValid) {
    return res.status(400).json({
      success: false,
      code: "INVALID_CURRENT_PASSWORD",
      message: "Le mot de passe actuel est incorrect.",
    });
  }

  // ========================================
  // 3. VALIDER LE NOUVEAU MOT DE PASSE
  // ========================================

  const validation = validatePassword(newPassword);

  if (!validation.valid) {
    return res.status(400).json({
      success: false,
      code: "PASSWORD_VALIDATION_FAILED",
      message: validation.message,
    });
  }

  // ========================================
  // 4. INTERDIRE LA RÉUTILISATION
  // ========================================

  const isSamePassword = await comparePassword(
    newPassword,
    user.password
  );

  if (isSamePassword) {
    return res.status(400).json({
      success: false,
      code: "PASSWORD_UNCHANGED",
      message: "Le nouveau mot de passe doit être différent de l'ancien.",
    });
  }

  // ========================================
  // 5. PRÉPARER LE NOUVEAU MOT DE PASSE
  // ========================================

  const newPasswordHash = await hashPassword(newPassword);

  // ========================================
  // 6. RÉVOQUER LES ANCIENNES SESSIONS
  // ========================================

  await revokeAllUserSessions(user._id);

  // ========================================
  // 7. ENREGISTRER LE NOUVEAU MOT DE PASSE
  // ========================================

  user.password = newPasswordHash;
  user.mustChangePassword = false;
  user.updatedBy = req.user.id;

  await user.save();

  // ========================================
  // 8. JOURNALISER L'OPÉRATION
  // ========================================

  await writeAuditLogSafely({
    req,
    module: "AUTH",
    action: "PASSWORD_CHANGE",
    description: "Mot de passe modifié.",
    resourceType: "User",
    resourceId: user._id,
  });

  // ========================================
  // 9. EFFACER LE REFRESH TOKEN
  // ========================================

  clearRefreshCookie(res);

  return res.status(200).json({
    success: true,
    code: "PASSWORD_CHANGED",
    message: "Mot de passe modifié avec succès. Veuillez vous reconnecter.",
  });
});
// ==========================================
// CURRENT USER
// ==========================================

const getMe = asyncHandler(async (req, res) => {
  const user = await User.findById(req.user.id);

  if (!user) {
    return res.status(404).json({
      success: false,
      code: "USER_NOT_FOUND",
      message: "Utilisateur introuvable.",
    });
  }

  // Revalider les rôles et les permissions.
  const access = await validateUserAccess(user);

  return res.status(200).json({
    success: true,
    code: "USER_PROFILE_RETRIEVED",
    data: {
      id: user._id,
      name: user.name,
      email: user.email,
      nomUtilisateur: user.nomUtilisateur,
      preferredLanguage: user.preferredLanguage || "fr",

      // Rôle principal.
      role: access.primaryRole.code.toLowerCase(),
      roleCode: access.primaryRole.code,
      roleId: access.primaryRole._id,

      // Architecture multi-rôles.
      roles: access.roles.map((role) => ({
        id: role._id,
        name: role.name,
        code: role.code,
        scope: role.scope,
      })),

      roleIds: access.roleIds,
      roleCodes: access.roleCodes,
      permissions: access.permissions,

      // Contexte.
      scope: access.scope,
      schoolId: user.schoolId || null,

      // État du compte.
      isActive: user.isActive,
      mustChangePassword: user.mustChangePassword,

      // Responsabilités.
      isPrimaryAdmin: user.isPrimaryAdmin,
      isPrimaryPromoter: user.isPrimaryPromoter,

      lastLogin: user.lastLogin,
    },
  });
});

// ==========================================
// UPDATE PREFERRED LANGUAGE
// ==========================================

const updatePreferredLanguage = asyncHandler(async (req, res) => {
  const { preferredLanguage } = req.body || {};

  // Vérifier la langue demandée.
  const supportedLanguages = ["fr", "en"];

  if (
    typeof preferredLanguage !== "string" ||
    !supportedLanguages.includes(preferredLanguage.trim().toLowerCase())
  ) {
    return res.status(400).json({
      success: false,
      code: "INVALID_LANGUAGE",
      message: "Langue non prise en charge. Choisissez fr ou en.",
    });
  }

  const user = await User.findById(req.user.id);

  if (!user) {
    return res.status(404).json({
      success: false,
      code: "USER_NOT_FOUND",
      message: "Utilisateur introuvable.",
    });
  }

  user.preferredLanguage = preferredLanguage.trim().toLowerCase();
  user.updatedBy = user._id;

  await user.save();

  await writeAuditLogSafely({
    req,
    module: "AUTH",
    action: "LANGUAGE_CHANGE",
    description: "Langue préférée modifiée.",
    resourceType: "User",
    resourceId: user._id,
  });

  return res.status(200).json({
    success: true,
    code: "LANGUAGE_UPDATED",
    message: "Langue préférée mise à jour.",
    data: {
      preferredLanguage: user.preferredLanguage,
    },
  });
});

// ==========================================
// LOGIN HISTORY
// ==========================================

const getLoginHistory = asyncHandler(async (req, res) => {
  // ========================================
  // 1. VALIDATION DU SCOPE
  // ========================================

  const filter = {};

  if (req.user.scope === "SCHOOL") {
    if (!req.user.schoolId) {
      return res.status(403).json({
        success: false,
        code: "SCHOOL_CONTEXT_MISSING",
        message: "Contexte de l'établissement introuvable.",
      });
    }

    filter.schoolId = req.user.schoolId;
  } else if (req.user.scope === "PLATFORM") {
    // Historique des comptes plateforme uniquement.
    filter.schoolId = null;
  } else {
    return res.status(403).json({
      success: false,
      code: "INVALID_SCOPE",
      message: "Portée utilisateur invalide.",
    });
  }

  // ========================================
  // 2. VALIDATION DE LA PAGINATION
  // ========================================

  const requestedPage = Number(req.query.page);
  const requestedLimit = Number(req.query.limit);

  const page =
    Number.isInteger(requestedPage) && requestedPage > 0
      ? requestedPage
      : 1;

  const limit =
    Number.isInteger(requestedLimit) && requestedLimit > 0
      ? Math.min(requestedLimit, 100)
      : 20;

  const skip = (page - 1) * limit;

  // ========================================
  // 3. RÉCUPÉRER LES CONNEXIONS
  // ========================================

  const [logs, total] = await Promise.all([
    LoginLog.find(filter)
      .populate("userId", "name nomUtilisateur email")
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(limit)
      .lean(),

    LoginLog.countDocuments(filter),
  ]);

  // ========================================
  // 4. RÉPONSE
  // ========================================

  return res.status(200).json({
    success: true,
    code: "LOGIN_HISTORY_RETRIEVED",
    data: logs,

    pagination: {
      total,
      page,
      limit,
      totalPages: Math.ceil(total / limit),
      hasNextPage: page * limit < total,
      hasPreviousPage: page > 1,
    },
  });
});

// ==========================================
// ACTIVATE ACCOUNT
// ==========================================

const activateAccount = asyncHandler(async (req, res) => {
  const { token, password, confirmPassword } = req.body || {};

  try {
    const result = await activateUserAccount({
      token,
      password,
      confirmPassword,
    });

    // Journaliser l'activation sans bloquer
    // une opération déjà réussie.

    await writeAuditLogSafely({
      req,
      actorId: result.userId,
      schoolId: result.schoolId,
      module: "AUTH",
      action: "ACTIVATE",
      description: "Activation du compte utilisateur.",
      resourceType: "USER",
      resourceId: result.userId,
    });

    return res.status(200).json({
      success: true,
      code: "ACCOUNT_ACTIVATED",
      message: result.message,
    });

  } catch (error) {
    // Ces erreurs correspondent aux données fournies
    // par l'utilisateur ou à un lien non utilisable.

    const clientErrorMessages = [
      "Le jeton d'activation est invalide.",
      "Le mot de passe et sa confirmation sont obligatoires.",
      "Les mots de passe ne correspondent pas.",
      "Le lien est invalide, expiré ou déjà utilisé.",
      "Ce compte ne peut pas être activé.",
    ];

    const isClientError =
      clientErrorMessages.includes(error.message) ||
      error.message?.startsWith("Le mot de passe doit");

    if (isClientError) {
      return res.status(400).json({
        success: false,
        code: "ACCOUNT_ACTIVATION_FAILED",
        message: error.message,
      });
    }

    // Ne jamais journaliser le jeton ou le mot de passe.

    console.error(
      "Erreur interne lors de l'activation du compte :",
      error.message,
    );

    return res.status(500).json({
      success: false,
      code: "ACCOUNT_ACTIVATION_ERROR",
      message:
        "Une erreur serveur est survenue lors de l'activation du compte.",
    });
  }
});

// ==========================================
// EXPORTS
// ==========================================

module.exports = {
  loginUser,
  refreshToken,
  logoutUser,
  changePassword,
  getMe,
  getLoginHistory,
  activateAccount,
  updatePreferredLanguage,
};