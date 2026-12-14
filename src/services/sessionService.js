
const crypto = require("crypto");
const mongoose = require("mongoose");

const UserSession = require("../models/userSession");
const User = require("../models/user");
const School = require("../models/school");
const Role = require("../models/role");

// ==========================================
// CONFIGURATION
// ==========================================

const TIME_ZONE = "Africa/Lubumbashi";

const PLATFORM_ROLES = ["SUPER_ADMIN"];

const SCHOOL_ROLES = [
  "PROMOTER",
  "ADMIN",
  "MANAGER",
  "SECRETAIRE",
  "CAISSIER",
];

// ==========================================
// TOKEN GENERATION
// ==========================================

const generateRefreshToken = () => {
  return crypto.randomBytes(48).toString("hex");
};

const hashRefreshToken = (token) => {
  return crypto
    .createHash("sha256")
    .update(token)
    .digest("hex");
};

// ==========================================
// SESSION EXPIRATION
// ==========================================

// Retourne 23h59min59s de la journée locale.
// Fuseau horaire : Africa/Lubumbashi (UTC+2).

const getExpirationDate = () => {
  const now = new Date();

  const formatter = new Intl.DateTimeFormat("en-GB", {
    timeZone: TIME_ZONE,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hourCycle: "h23",
  });

  const getParts = (date) =>
    Object.fromEntries(
      formatter
        .formatToParts(date)
        .filter((part) => part.type !== "literal")
        .map((part) => [part.type, Number(part.value)])
    );

  const parts = getParts(now);

  // Minuit du jour suivant, exprimé provisoirement en UTC.
  const nextMidnightUTC = Date.UTC(
    parts.year,
    parts.month - 1,
    parts.day + 1,
    0,
    0,
    0
  );

  // Déterminer le décalage horaire du fuseau.
  const approximateDate = new Date(nextMidnightUTC);
  const offsetParts = getParts(approximateDate);

  const offsetUTC =
    Date.UTC(
      offsetParts.year,
      offsetParts.month - 1,
      offsetParts.day,
      offsetParts.hour,
      offsetParts.minute,
      offsetParts.second
    ) - approximateDate.getTime();

  // Retourner la dernière milliseconde avant minuit local.
  return new Date(nextMidnightUTC - offsetUTC - 1);
};

// ==========================================
// REQUEST INFORMATION
// ==========================================

const getRequestInfo = (req) => {
  const userAgent = req?.headers?.["user-agent"] || null;

  return {
    ip: req?.ip || req?.socket?.remoteAddress || null,
    userAgent,
    deviceInfo: userAgent,
  };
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

  // Le rôle principal doit obligatoirement
  // appartenir aux rôles attribués.

  if (
    !user.roleId ||
    !roleIds.includes(String(user.roleId))
  ) {
    return [];
  }

  // Vérifier la validité des identifiants MongoDB.

  if (!roleIds.every((id) => mongoose.isValidObjectId(id))) {
    return [];
  }

  return roleIds;
};

// ==========================================
// VALIDATE USER AND SCHOOL
// ==========================================

const validateUserAndSchool = async (user) => {
  // 1. Vérifier l'existence et l'état du compte.

  if (
    !user ||
    user.accountStatus !== "ACTIVE" ||
    user.isActive !== true
  ) {
    return false;
  }

  // 2. Vérifier les rôles attribués.

  const roleIds = getUserRoleIds(user);

  if (roleIds.length === 0) {
    return false;
  }

  // 3. Charger les rôles actifs.

  const roles = await Role.find({
    _id: { $in: roleIds },
    isActive: true,
  })
    .select("_id code scope isActive")
    .lean();

  // Tous les rôles attribués doivent être actifs et valides.

  if (roles.length !== roleIds.length) {
    return false;
  }

  // 4. Vérifier le compte de la plateforme.

  if (!user.schoolId) {
    return (
      roles.length === 1 &&
      roles[0].code === "SUPER_ADMIN" &&
      PLATFORM_ROLES.includes(roles[0].code) &&
      roles[0].scope === "PLATFORM"
    );
  }

  // 5. Vérifier l'établissement associé.

  const school = await School.findById(user.schoolId)
    .select("_id status isActive")
    .lean();

  if (!school) {
    return false;
  }

  // Un établissement doit être explicitement actif.

  if (
    school.status !== "ACTIVE" ||
    school.isActive !== true
  ) {
    return false;
  }

  // 6. Vérifier la portée des rôles scolaires.

  return roles.every(
    (role) =>
      role.scope === "SCHOOL" &&
      SCHOOL_ROLES.includes(role.code)
  );
};

// ==========================================
// CREATE SESSION
// ==========================================

const createSession = async ({ user, req }) => {
  if (!user?._id) {
    throw new Error(
      "Impossible de créer une session pour ce compte."
    );
  }

  const isAuthorized = await validateUserAndSchool(user);

  if (!isAuthorized) {
    throw new Error(
      "Compte utilisateur, rôle ou établissement non autorisé."
    );
  }

  const refreshToken = generateRefreshToken();

  const { ip, userAgent, deviceInfo } = getRequestInfo(req);

  const session = await UserSession.create({
    userId: user._id,
    schoolId: user.schoolId || null,
    refreshTokenHash: hashRefreshToken(refreshToken),
    deviceInfo,
    userAgent,
    ip,
    expiresAt: getExpirationDate(),
    lastUsedAt: new Date(),
  });

  return {
    session,
    refreshToken,
  };
};

// ==========================================
// REVOKE ONE SESSION
// ==========================================

const revokeSession = async (sessionId, userId = null) => {
  if (!sessionId) {
    throw new Error(
      "Identifiant de session obligatoire."
    );
  }

  const filter = {
    _id: sessionId,
    revokedAt: null,
  };

  if (userId) {
    filter.userId = userId;
  }

  return UserSession.findOneAndUpdate(
    filter,
    {
      $set: {
        revokedAt: new Date(),
      },
    },
    {
      returnDocument: "after",
    }
  );
};

// ==========================================
// REVOKE ALL USER SESSIONS
// ==========================================

const revokeAllUserSessions = async (userId) => {
  if (!userId) {
    throw new Error(
      "Identifiant utilisateur obligatoire."
    );
  }

  return UserSession.updateMany(
    {
      userId,
      revokedAt: null,
    },
    {
      $set: {
        revokedAt: new Date(),
      },
    }
  );
};

// ==========================================
// ROTATE REFRESH TOKEN
// ==========================================

const rotateSession = async (refreshToken, req) => {
  // 1. Vérifier le format du token.

  if (
    typeof refreshToken !== "string" ||
    !/^[a-f0-9]{96}$/i.test(refreshToken)
  ) {
    return null;
  }

  const tokenHash = hashRefreshToken(refreshToken);
  const now = new Date();

  // 2. Retrouver la session.

  const oldSession = await UserSession.findOne({
    refreshTokenHash: tokenHash,
  });

  if (!oldSession) {
    return null;
  }

  // 3. Détecter la réutilisation d'un ancien token.

  if (oldSession.revokedAt) {
    if (oldSession.replacedBySessionId) {
      await revokeAllUserSessions(oldSession.userId);
    }

    return null;
  }

  // 4. Vérifier l'expiration.

  if (
    !oldSession.expiresAt ||
    oldSession.expiresAt <= now
  ) {
    return null;
  }

  // 5. Vérifier l'utilisateur.

  const user = await User.findById(oldSession.userId);

  const isAuthorized = await validateUserAndSchool(user);

  if (!isAuthorized) {
    await revokeAllUserSessions(oldSession.userId);
    return null;
  }

  // 6. Vérifier la cohérence du rattachement scolaire.

  if (
    String(oldSession.schoolId || "") !==
    String(user.schoolId || "")
  ) {
    await revokeAllUserSessions(user._id);
    return null;
  }

  // 7. Préparer le nouveau token.

  const newRefreshToken = generateRefreshToken();

  const newRefreshTokenHash = hashRefreshToken(
    newRefreshToken
  );

  const { ip, userAgent, deviceInfo } = getRequestInfo(req);

  const dbSession = await mongoose.startSession();

  let result = null;

  try {
    await dbSession.withTransaction(async () => {
      // 8. Consommer atomiquement l'ancien token.

      const revokedSession = await UserSession.findOneAndUpdate(
        {
          _id: oldSession._id,
          userId: user._id,
          refreshTokenHash: tokenHash,
          revokedAt: null,
          expiresAt: { $gt: now },
        },
        {
          $set: {
            revokedAt: now,
            lastUsedAt: now,
          },
        },
        {
          returnDocument: "after",
          session: dbSession,
        }
      );

      if (!revokedSession) {
        const error = new Error("Refresh token déjà utilisé.");
        error.code = "REFRESH_TOKEN_ALREADY_USED";
        throw error;
      }

      // 9. Créer la nouvelle session.
      // Elle expire également à 23h59min59s.

      const [newSession] = await UserSession.create(
        [
          {
            userId: user._id,
            schoolId: user.schoolId || null,
            refreshTokenHash: newRefreshTokenHash,
            deviceInfo: deviceInfo || oldSession.deviceInfo,
            userAgent: userAgent || oldSession.userAgent,
            ip: ip || oldSession.ip,
            expiresAt: getExpirationDate(),
            lastUsedAt: now,
          },
        ],
        {
          session: dbSession,
        }
      );

      // 10. Associer l'ancienne session à la nouvelle.

      await UserSession.updateOne(
        {
          _id: oldSession._id,
          userId: user._id,
        },
        {
          $set: {
            replacedBySessionId: newSession._id,
          },
        },
        {
          session: dbSession,
        }
      );

      result = {
        session: newSession,
        refreshToken: newRefreshToken,
        user,
      };
    });

  } catch (error) {
    // 11. Réagir à une tentative de réutilisation.

    if (error.code === "REFRESH_TOKEN_ALREADY_USED") {
      await revokeAllUserSessions(oldSession.userId);
      return null;
    }

    throw error;

  } finally {
    await dbSession.endSession();
  }

  return result;
};

// ==========================================
// REVOKE ALL SCHOOL SESSIONS
// ==========================================

const revokeAllSchoolSessions = async (
  schoolId,
  session = null
) => {
  if (!schoolId) {
    throw new Error(
      "Identifiant de l'établissement obligatoire."
    );
  }

  const options = session ? { session } : {};

  return UserSession.updateMany(
    {
      schoolId,
      revokedAt: null,
    },
    {
      $set: {
        revokedAt: new Date(),
      },
    },
    options
  );
};

// ==========================================
// EXPORTS
// ==========================================

module.exports = {
  createSession,
  rotateSession,
  revokeSession,
  revokeAllUserSessions,
  revokeAllSchoolSessions,
  hashRefreshToken,
  validateUserAndSchool,
};
