const jwt = require("jsonwebtoken");
const mongoose = require("mongoose");

const User = require("../models/user");
const Role = require("../models/role");
const School = require("../models/school");
const LoginLog = require("../models/loginLog");

const { comparePassword } = require("./passwordService");

const {
  createSession,
  rotateSession,
  revokeSession,
} = require("./sessionService");

// ==========================================
// CONFIGURATION
// ==========================================

const MAX_LOGIN_ATTEMPTS = Number(
  process.env.MAX_LOGIN_ATTEMPTS || 5
);

const LOCK_TIME = Number(
  process.env.LOCK_TIME || 15 * 60 * 1000
);

if (
  !Number.isInteger(MAX_LOGIN_ATTEMPTS) ||
  MAX_LOGIN_ATTEMPTS < 1
) {
  throw new Error("MAX_LOGIN_ATTEMPTS doit être un entier positif.");
}

if (!Number.isFinite(LOCK_TIME) || LOCK_TIME <= 0) {
  throw new Error("LOCK_TIME doit être un nombre positif.");
}

// ==========================================
// APPLICATION ERRORS
// ==========================================

const createError = (message, statusCode = 401, code = null) => {
  const error = new Error(message);
  error.statusCode = statusCode;
  error.code = code;
  return error;
};

// ==========================================
// SESSION REMAINING TIME
// ==========================================

const getSessionRemainingSeconds = (session) => {
  const expiresAt = new Date(session?.expiresAt).getTime();

  if (!Number.isFinite(expiresAt)) {
    throw new Error(
      "Date d'expiration de session invalide."
    );
  }

  const remainingSeconds = Math.floor(
    (expiresAt - Date.now()) / 1000
  );

  if (remainingSeconds <= 0) {
    throw createError(
      "Votre session a expiré. Veuillez vous reconnecter.",
      401,
      "SESSION_EXPIRED"
    );
  }

  return remainingSeconds;
};

// ==========================================
// REQUEST INFORMATION
// ==========================================

const getRequestInfo = (req) => ({
  ip: req.ip || req.socket?.remoteAddress || null,
  userAgent: req.headers["user-agent"] || null,
});

// ==========================================
// LOGIN LOG
// ==========================================

const logLogin = async ({
  req,
  user = null,
  usernameAttempted = null,
  sessionId = null,
  status,
  message,
}) => {
  const { ip, userAgent } = getRequestInfo(req);

  await LoginLog.create({
    userId: user?._id || null,
    schoolId: user?.schoolId || null,
    usernameAttempted,
    sessionId: sessionId || null,
    ip,
    userAgent,
    status,
    message,
  });
};

// ==========================================
// GET USER ROLE IDS
// ==========================================

const getUserRoleIds = (user) => {
  if (!user) {
    return [];
  }

  const roleIds =
    Array.isArray(user.roleIds) && user.roleIds.length > 0
      ? [...new Set(user.roleIds.map(String))]
      : user.roleId
        ? [String(user.roleId)]
        : [];

  if (
    !user.roleId ||
    !roleIds.includes(String(user.roleId))
  ) {
    return [];
  }

  if (!roleIds.every((id) => mongoose.isValidObjectId(id))) {
    return [];
  }

  return roleIds;
};
// ==========================================
// VALIDATE USER ROLES AND SCHOOL
// ==========================================

const validateUserAccess = async (user) => {
  if (!user || !user.isActive) {
    throw createError(
      "Compte utilisateur introuvable ou désactivé.",
      403,
      "ACCOUNT_DISABLED"
    );
  }

  const roleIds = getUserRoleIds(user);

  if (roleIds.length === 0) {
    throw createError(
      "Aucun rôle attribué à cet utilisateur.",
      403,
      "ROLE_NOT_ASSIGNED"
    );
  }

  // Vérifier la cohérence entre roleId et roleIds.

  if (
    Array.isArray(user.roleIds) &&
    user.roleIds.length > 0 &&
    (
      !user.roleId ||
      !roleIds.includes(String(user.roleId))
    )
  ) {
    throw createError(
      "Le rôle principal ne correspond pas aux rôles attribués.",
      403,
      "PRIMARY_ROLE_MISMATCH"
    );
  }

  // Charger tous les rôles actifs.

  const roles = await Role.find({
    _id: { $in: roleIds },
    isActive: true,
  });

  if (roles.length !== roleIds.length) {
    throw createError(
      "Un ou plusieurs rôles sont introuvables ou désactivés.",
      403,
      "ROLE_INVALID"
    );
  }

  // Vérifier les portées.

  const scopes = [...new Set(roles.map((role) => role.scope))];

  if (scopes.length !== 1) {
    throw createError(
      "Un utilisateur ne peut pas combiner plusieurs portées.",
      403,
      "ROLE_SCOPE_MISMATCH"
    );
  }

  const scope = scopes[0];

  // Vérifier la configuration des permissions.

  for (const role of roles) {
    if (
      !Array.isArray(role.permissions) ||
      role.permissions.some(
        (permission) =>
          typeof permission !== "string" || !permission.trim()
      )
    ) {
      throw createError(
        `Configuration des permissions invalide pour le rôle ${role.code}.`,
        403,
        "ROLE_PERMISSIONS_INVALID"
      );
    }

    if (
      new Set(role.permissions).size !== role.permissions.length
    ) {
      throw createError(
        `Permissions dupliquées pour le rôle ${role.code}.`,
        403,
        "ROLE_PERMISSIONS_DUPLICATED"
      );
    }
  }

  // ========================================
  // PLATFORM VALIDATION
  // ========================================

  if (scope === "PLATFORM") {
    if (
      roles.length !== 1 ||
      roles[0].code !== "SUPER_ADMIN" ||
      roles[0].scope !== "PLATFORM" ||
      (
        user.schoolId !== null &&
        user.schoolId !== undefined
      )
    ) {
      throw createError(
        "Configuration du rôle plateforme invalide.",
        403,
        "PLATFORM_ROLE_INVALID"
      );
    }
  }

  // ========================================
  // SCHOOL VALIDATION
  // ========================================

  else if (scope === "SCHOOL") {
    const allowedSchoolRoles = [
      "PROMOTER",
      "ADMIN",
      "MANAGER",
      "SECRETAIRE",
      "CAISSIER",
    ];

    if (
      !user.schoolId ||
      roles.some(
        (role) =>
          role.scope !== "SCHOOL" ||
          !allowedSchoolRoles.includes(role.code)
      )
    ) {
      throw createError(
        "Configuration des rôles de l'établissement invalide.",
        403,
        "SCHOOL_ROLE_INVALID"
      );
    }

    const school = await School.findById(user.schoolId).select(
      "_id isActive"
    );

    if (!school || !school.isActive) {
      throw createError(
        "Établissement introuvable ou désactivé.",
        403,
        "SCHOOL_DISABLED"
      );
    }
  }

  else {
    throw createError(
      "Portée des rôles invalide.",
      403,
      "ROLE_SCOPE_INVALID"
    );
  }

  // ========================================
  // PRIMARY ROLE
  // ========================================

  const primaryRole = roles.find(
    (role) => String(role._id) === String(user.roleId)
  );

  if (!primaryRole) {
    throw createError(
      "Impossible de déterminer le rôle principal.",
      403,
      "PRIMARY_ROLE_INVALID"
    );
  }

  // ========================================
  // MERGE PERMISSIONS
  // ========================================

  const permissions = [
    ...new Set(
      roles.flatMap((role) => role.permissions)
    ),
  ];

  return {
    roles,
    primaryRole,
    roleIds: roles.map((role) => role._id),
    roleCodes: roles.map((role) => role.code),
    permissions,
    scope,
  };
};
// ==========================================
// GENERATE ACCESS TOKEN
// ==========================================

const generateAccessToken = ({
  user,
  primaryRole,
  session,
  expiresIn,
}) => {
  if (!process.env.JWT_SECRET) {
    throw new Error(
      "JWT_SECRET manquant dans les variables d'environnement."
    );
  }

  if (!Number.isInteger(expiresIn) || expiresIn <= 0) {
    throw createError(
      "Durée de validité du token invalide.",
      401,
      "INVALID_TOKEN_EXPIRATION"
    );
  }

  return jwt.sign(
    {
      id: user._id.toString(),
      roleId: primaryRole._id.toString(),
      schoolId: user.schoolId?.toString() || null,
      sid: session._id.toString(),
    },
    process.env.JWT_SECRET,
    {
      expiresIn,
    }
  );
};

// ==========================================
// BUILD AUTHENTICATED USER RESPONSE
// ==========================================

const buildUserResponse = (user, access) => ({
  id: user._id,
  name: user.name,
  email: user.email,
  nomUtilisateur: user.nomUtilisateur,
  preferredLanguage: user.preferredLanguage || "fr",

  role: access.primaryRole.code.toLowerCase(),
  roleCode: access.primaryRole.code,
  roleId: access.primaryRole._id,

  roles: access.roles.map((role) => ({
    id: role._id,
    name: role.name,
    code: role.code,
    scope: role.scope,
  })),

  roleIds: access.roleIds,
  roleCodes: access.roleCodes,
  permissions: access.permissions,

  scope: access.scope,
  schoolId: user.schoolId || null,
  mustChangePassword: user.mustChangePassword,
});
// ==========================================
// LOGIN
// ==========================================

const login = async ({ nomUtilisateur, password, req }) => {
  // ========================================
  // 1. VALIDATION DES IDENTIFIANTS
  // ========================================

  if (
    typeof nomUtilisateur !== "string" ||
    !nomUtilisateur.trim() ||
    typeof password !== "string" ||
    !password
  ) {
    throw createError(
      "Nom d'utilisateur et mot de passe obligatoires.",
      400,
      "MISSING_CREDENTIALS"
    );
  }

  if (!process.env.JWT_SECRET) {
    throw new Error(
      "JWT_SECRET manquant dans les variables d'environnement."
    );
  }

  const normalizedUsername = nomUtilisateur.trim().toLowerCase();

  // Journalisation non bloquante.

  const safeLogLogin = async (data) => {
    try {
      await logLogin(data);
    } catch (error) {
      console.error(
        "Erreur lors de la journalisation de connexion :",
        error.message
      );
    }
  };

  // ========================================
  // 2. RECHERCHE DE L'UTILISATEUR
  // ========================================

  const user = await User.findOne({
    nomUtilisateur: normalizedUsername,
  }).select("+password");

  if (!user) {
    await safeLogLogin({
      req,
      usernameAttempted: normalizedUsername,
      status: "FAILED",
      message: "Identifiants incorrects.",
    });

    throw createError(
      "Nom d'utilisateur ou mot de passe incorrect.",
      401,
      "INVALID_CREDENTIALS"
    );
  }

  const now = new Date();

  // ========================================
  // 3. VÉRIFICATION DU VERROUILLAGE
  // ========================================

  if (user.lockUntil && user.lockUntil > now) {
    await safeLogLogin({
      req,
      user,
      usernameAttempted: normalizedUsername,
      status: "FAILED",
      message: "Compte temporairement verrouillé.",
    });

    throw createError(
      "Compte temporairement verrouillé. Réessayez plus tard.",
      423,
      "ACCOUNT_LOCKED"
    );
  }

  // Réinitialiser un verrouillage expiré.

  if (user.lockUntil && user.lockUntil <= now) {
    user.loginAttempts = 0;
    user.lockUntil = null;
  }

  // ========================================
  // 4. VÉRIFICATION DU MOT DE PASSE
  // ========================================

  const passwordIsValid = await comparePassword(
    password,
    user.password
  );

  if (!passwordIsValid) {
    user.loginAttempts = (user.loginAttempts || 0) + 1;

    if (user.loginAttempts >= MAX_LOGIN_ATTEMPTS) {
      user.lockUntil = new Date(Date.now() + LOCK_TIME);
    }

    await user.save();

    await safeLogLogin({
      req,
      user,
      usernameAttempted: normalizedUsername,
      status: "FAILED",
      message: "Mot de passe incorrect.",
    });

    throw createError(
      "Nom d'utilisateur ou mot de passe incorrect.",
      401,
      "INVALID_CREDENTIALS"
    );
  }

  // ========================================
  // 5. VÉRIFICATION DU STATUT DU COMPTE
  // ========================================

  if (user.accountStatus !== "ACTIVE") {
    const isPending =
      user.accountStatus === "PENDING_ACTIVATION";

    await safeLogLogin({
      req,
      user,
      usernameAttempted: normalizedUsername,
      status: "FAILED",
      message: isPending
        ? "Compte en attente d'activation."
        : "Compte désactivé ou statut invalide.",
    });

    throw createError(
      isPending
        ? "Veuillez activer votre compte avant de vous connecter."
        : "Ce compte est désactivé.",
      403,
      isPending
        ? "ACCOUNT_NOT_ACTIVATED"
        : "ACCOUNT_DISABLED"
    );
  }

  // Un compte ACTIVE doit également être actif.

  if (!user.isActive) {
    await safeLogLogin({
      req,
      user,
      usernameAttempted: normalizedUsername,
      status: "FAILED",
      message: "Compte désactivé.",
    });

    throw createError(
      "Ce compte est désactivé.",
      403,
      "ACCOUNT_DISABLED"
    );
  }

  // ========================================
  // 6. VALIDATION RBAC
  // ========================================

  const access = await validateUserAccess(user);

  // ========================================
  // 7. RÉINITIALISATION DES TENTATIVES
  // ========================================

  user.loginAttempts = 0;
  user.lockUntil = null;
  user.lastLogin = new Date();
  user.isAuthenticated = true;

  await user.save();

  // ========================================
  // 8. CRÉATION DE SESSION
  // ========================================

  const { session, refreshToken } = await createSession({
    user,
    req,
  });

  // ========================================
  // 9. GÉNÉRATION DU JWT
  // ========================================

  let accessToken;
  let expiresIn;

  try {
    expiresIn = getSessionRemainingSeconds(session);

    accessToken = generateAccessToken({
      user,
      primaryRole: access.primaryRole,
      session,
      expiresIn,
    });
  } catch (error) {
    // Si le JWT ne peut pas être généré,
    // la session créée ne doit pas rester active.

    await revokeSession(session._id, user._id);

    throw error;
  }

  // ========================================
  // 10. JOURNALISATION DE LA CONNEXION
  // ========================================

  await safeLogLogin({
    req,
    user,
    usernameAttempted: normalizedUsername,
    sessionId: session._id,
    status: "SUCCESS",
    message: "Connexion réussie.",
  });

  // ========================================
  // 11. RÉPONSE
  // ========================================

  return {
    accessToken,
    refreshToken,
    expiresIn,
    mustChangePassword: user.mustChangePassword,
    user: buildUserResponse(user, access),
  };
};
// ==========================================
// REFRESH ACCESS TOKEN
// ==========================================

const refreshAccessToken = async ({ refreshToken, req }) => {
  if (
    typeof refreshToken !== "string" ||
    !refreshToken.trim()
  ) {
    throw createError(
      "Refresh Token absent.",
      401,
      "REFRESH_TOKEN_MISSING"
    );
  }

  const result = await rotateSession(refreshToken, req);

  if (!result) {
    throw createError(
      "Refresh Token invalide, expiré ou révoqué.",
      401,
      "INVALID_REFRESH_TOKEN"
    );
  }

  const {
    user,
    session,
    refreshToken: newRefreshToken,
  } = result;

  try {
    if (!user || !user.isActive) {
      throw createError(
        "Ce compte est désactivé ou introuvable.",
        403,
        "ACCOUNT_DISABLED"
      );
    }

    // Revalider les rôles et l'établissement à chaque renouvellement.

    const access = await validateUserAccess(user);

    // Calculer la durée restante de la session.

    const expiresIn = getSessionRemainingSeconds(session);

    // Générer le nouveau JWT.

    const accessToken = generateAccessToken({
      user,
      primaryRole: access.primaryRole,
      session,
      expiresIn,
    });

    await logLogin({
      req,
      user,
      usernameAttempted: user.nomUtilisateur,
      sessionId: session._id,
      status: "SUCCESS",
      message: "Session renouvelée.",
    });

    return {
      accessToken,
      refreshToken: newRefreshToken,
      expiresIn,
      mustChangePassword: user.mustChangePassword,
      user: buildUserResponse(user, access),
    };

  } catch (error) {
    // Révoquer la nouvelle session si la validation échoue.

    if (session?._id && user?._id) {
      await revokeSession(session._id, user._id);
    }

    throw error;
  }
};

// ==========================================
// EXPORTS
// ==========================================

module.exports = {
  login,
  refreshAccessToken,
  validateUserAccess,
};