
const mongoose = require("mongoose");
const crypto = require("crypto");

const User = require("../models/user");
const Role = require("../models/role");
const School = require("../models/school");
const AuditLog = require("../models/auditLog");
const { revokeAllUserSessions } = require("./sessionService");

const { hashPassword } = require("./passwordService");
const { createAuditLog } = require("./auditService");
const { issueActivationLink } = require("./userActivationService");

// ==========================================
// CONFIGURATION
// ==========================================

const ALLOWED_ROLES = ["MANAGER", "SECRETAIRE", "CAISSIER"];

// ==========================================
// ERREURS MÉTIER
// ==========================================

const createError = (message, statusCode, code) => {
  const error = new Error(message);
  error.statusCode = statusCode;
  error.code = code;
  return error;
};

// ==========================================
// NORMALISATION
// ==========================================

const normalizeText = (value) =>
  value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .trim();

const normalizeEmail = (email) => email.trim().toLowerCase();

const normalizeUsername = (username) =>
  normalizeText(username)
    .replace(/[^a-z0-9.]+/g, ".")
    .replace(/\.{2,}/g, ".")
    .replace(/^\.|\.$/g, "");

// ==========================================
// VALIDATION DE L'ADMIN
// ==========================================

const validateAdminRequester = (req) => {
  const requester = req?.user;

  const isAdmin =
    requester?.scope === "SCHOOL" &&
    Array.isArray(requester.roleCodes) &&
    requester.roleCodes.includes("ADMIN") &&
    requester.schoolId &&
    requester.id;

  if (!isAdmin) {
    throw createError(
      "Seul l'ADMIN de l'établissement peut créer des utilisateurs.",
      403,
      "SCHOOL_ADMIN_REQUIRED"
    );
  }

  if (!mongoose.isValidObjectId(requester.schoolId)) {
    throw createError(
      "L'identifiant de l'établissement est invalide.",
      400,
      "INVALID_SCHOOL_ID"
    );
  }

  return requester;
};

// ==========================================
// VALIDATION DES DONNÉES
// ==========================================

const validateUserData = (data) => {
  const name = String(data.name || "").trim();
  const email = String(data.email || "").trim();

  const roleCode = String(data.roleCode || "")
    .trim()
    .toUpperCase();

  if (!name || name.length > 150) {
    throw createError(
      "Le nom est obligatoire et ne doit pas dépasser 150 caractères.",
      400,
      "INVALID_NAME"
    );
  }

  if (
    !email ||
    email.length > 254 ||
    !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)
  ) {
    throw createError(
      "Veuillez fournir une adresse e-mail valide.",
      400,
      "INVALID_EMAIL"
    );
  }

  if (!ALLOWED_ROLES.includes(roleCode)) {
    throw createError(
      "Le rôle demandé n'est pas autorisé.",
      400,
      "INVALID_ROLE"
    );
  }

  const username = data.username
    ? normalizeUsername(String(data.username))
    : null;

  if (username && (username.length < 3 || username.length > 50)) {
    throw createError(
      "Le nom d'utilisateur doit contenir entre 3 et 50 caractères.",
      400,
      "INVALID_USERNAME"
    );
  }

  return {
    name,
    email: normalizeEmail(email),
    roleCode,
    username,
  };
};

// ==========================================
// GÉNÉRATION DU NOM D'UTILISATEUR
// ==========================================

const generateUsernameBase = (name) => {
  const base = normalizeText(name)
    .replace(/[^a-z0-9]+/g, ".")
    .replace(/\.{2,}/g, ".")
    .replace(/^\.|\.$/g, "");

  if (!base) {
    throw createError(
      "Impossible de générer le nom d'utilisateur.",
      400,
      "USERNAME_GENERATION_FAILED"
    );
  }

  return base.slice(0, 45);
};

const generateUniqueUsername = async (base, session) => {
  let username = base;
  let counter = 2;

  while (
    await User.exists({
      nomUtilisateur: username,
    }).session(session)
  ) {
    const suffix = String(counter);
    username = `${base.slice(0, 50 - suffix.length)}${suffix}`;
    counter++;
  }

  return username;
};

// ==========================================
// CRÉATION D'UN UTILISATEUR
// ==========================================

const createUser = async (data, req) => {
  const requester = validateAdminRequester(req);
  const validatedData = validateUserData(data);

  const {
    name,
    email,
    roleCode,
    username: requestedUsername,
  } = validatedData;

  const session = await mongoose.startSession();

  let createdUser = null;
  let finalUsername = null;
  let roleName = null;

  try {
    await session.withTransaction(async () => {
      // Vérifier l'établissement de l'ADMIN.

      const school = await School.findById(requester.schoolId)
        .session(session);

      if (!school) {
        throw createError(
          "Établissement introuvable.",
          404,
          "SCHOOL_NOT_FOUND"
        );
      }

      if (school.status !== "ACTIVE" || !school.isActive) {
        throw createError(
          "L'établissement doit être actif pour créer des utilisateurs.",
          403,
          "SCHOOL_NOT_ACTIVE"
        );
      }

      // Vérifier l'adresse e-mail globalement.

      const existingEmail = await User.exists({ email }).session(session);

      if (existingEmail) {
        throw createError(
          "Cette adresse e-mail est déjà utilisée sur la plateforme.",
          409,
          "EMAIL_ALREADY_EXISTS"
        );
      }

      // Charger le rôle autorisé.

      const role = await Role.findOne({
        code: roleCode,
        scope: "SCHOOL",
        isActive: true,
      }).session(session);

      if (!role) {
        throw createError(
          "Le rôle demandé n'existe pas ou n'est pas actif.",
          404,
          "ROLE_NOT_FOUND"
        );
      }

      // Générer ou vérifier le nom d'utilisateur.

      if (requestedUsername) {
        const existingUsername = await User.exists({
          nomUtilisateur: requestedUsername,
        }).session(session);

        if (existingUsername) {
          throw createError(
            "Ce nom d'utilisateur est déjà utilisé.",
            409,
            "USERNAME_ALREADY_EXISTS"
          );
        }

        finalUsername = requestedUsername;
      } else {
        finalUsername = await generateUniqueUsername(
          generateUsernameBase(name),
          session
        );
      }

      // Secret interne : le nouvel utilisateur définira
      // lui-même son mot de passe avec son lien d'activation.

      const internalSecret = crypto.randomBytes(48).toString("hex");
      const hashedPassword = await hashPassword(internalSecret);

      const [user] = await User.create(
        [
          {
            schoolId: school._id,

            name,
            email,

            nomUtilisateur: finalUsername,
            password: hashedPassword,

            roleIds: [role._id],
            roleId: role._id,
            role: role.code.toLowerCase(),

            isPrimaryAdmin: false,
            isPrimaryPromoter: false,

            accountStatus: "PENDING_ACTIVATION",
            isActive: false,
            mustChangePassword: true,
            emailVerifiedAt: null,

            createdBy: requester.id,
          },
        ],
        { session }
      );

      createdUser = user;
      roleName = role.code;

      // Journal d'audit.

      await createAuditLog({
        req,
        module: "USERS",
        action: "CREATE",
        description: `Création du compte ${user.name} (${role.code})`,
        resourceType: "USER",
        resourceId: user._id,
        metadata: {
          name: user.name,
          email: user.email,
          username: user.nomUtilisateur,
          role: role.code,
          accountStatus: user.accountStatus,
        },
        session,
      });
    });

    // Lien d'activation envoyé après le commit MongoDB.

    let activation = {
      sent: false,
      message: "Le lien d'activation n'a pas pu être envoyé.",
    };

    try {
      const activationResult = await issueActivationLink({
        userId: createdUser._id,
        createdBy: requester.id,
      });

      activation = {
        sent: true,
        expiresAt: activationResult?.expiresAt || null,
        development: activationResult?.development || null,
      };
    } catch (error) {
      console.error(
        "Erreur d'envoi du lien d'activation :",
        error.message
      );
    }

    return {
      user: {
        id: createdUser._id,
        name: createdUser.name,
        email: createdUser.email,
        username: createdUser.nomUtilisateur,
        role: roleName,
        accountStatus: createdUser.accountStatus,
        isActive: createdUser.isActive,
      },
      activation,
    };
  } catch (error) {
    if (error.code === 11000) {
      throw createError(
        "Une adresse e-mail ou un nom d'utilisateur est déjà utilisé.",
        409,
        "DUPLICATE_RESOURCE"
      );
    }

    throw error;
  } finally {
    await session.endSession();
  }
};


// ==========================================
// CONSULTATION DES UTILISATEURS DE L'ÉTABLISSEMENT
// ==========================================

const listSchoolUsers = async (query, req) => {
  const requester = validateAdminRequester(req);

  const page = Math.max(1, Number.parseInt(query.page, 10) || 1);
  const requestedLimit = Number.parseInt(query.limit, 10) || 10;
  const limit = Math.min(100, Math.max(1, requestedLimit));

  const search = String(query.search || "").trim();
  const roleCode = String(query.roleCode || "").trim().toUpperCase();
  const accountStatus = String(query.accountStatus || "")
    .trim()
    .toUpperCase();

  if (search.length > 100) {
    throw createError(
      "La recherche ne doit pas dépasser 100 caractères.",
      400,
      "INVALID_SEARCH"
    );
  }

  const allowedRoles = [
    "ADMIN",
    "PROMOTER",
    "MANAGER",
    "SECRETAIRE",
    "CAISSIER",
  ];

  const allowedStatuses = [
    "ACTIVE",
    "PENDING_ACTIVATION",
    "DISABLED",
  ];

  if (roleCode && !allowedRoles.includes(roleCode)) {
    throw createError(
      "Le rôle demandé est invalide.",
      400,
      "INVALID_ROLE_FILTER"
    );
  }

  if (accountStatus && !allowedStatuses.includes(accountStatus)) {
    throw createError(
      "Le statut du compte demandé est invalide.",
      400,
      "INVALID_ACCOUNT_STATUS"
    );
  }

  // L'ADMIN ne consulte que les utilisateurs de son établissement.
  const filter = {
    schoolId: requester.schoolId,
  };

  if (roleCode) {
    filter.role = roleCode.toLowerCase();
  }

  if (accountStatus) {
    filter.accountStatus = accountStatus;
  }

  if (search) {
    const escapedSearch = search.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    const searchRegex = new RegExp(escapedSearch, "i");

    filter.$or = [
      { name: searchRegex },
      { email: searchRegex },
      { nomUtilisateur: searchRegex },
    ];
  }

  const total = await User.countDocuments(filter);

  const users = await User.find(filter)
    .select(
      "_id name email nomUtilisateur role roleId roleIds accountStatus isActive preferredLanguage isPrimaryAdmin isPrimaryPromoter lastLogin createdAt"
    )
    .sort({ createdAt: -1, _id: -1 })
    .skip((page - 1) * limit)
    .limit(limit)
    .lean();

  return {
    users: users.map((user) => ({
      id: user._id,
      name: user.name,
      email: user.email,
      nomUtilisateur: user.nomUtilisateur,
      role: String(user.role || "").toUpperCase(),
      roleId: user.roleId || null,
      roleIds: user.roleIds || [],
      accountStatus: user.accountStatus,
      isActive: user.isActive,
      preferredLanguage: user.preferredLanguage,
      isPrimaryAdmin: user.isPrimaryAdmin,
      isPrimaryPromoter: user.isPrimaryPromoter,
      lastLogin: user.lastLogin || null,
      createdAt: user.createdAt,
    })),
    pagination: {
      total,
      page,
      limit,
      totalPages: Math.ceil(total / limit),
    },
  };
};


// ==========================================
// CONSULTATION DÉTAILLÉE D'UN UTILISATEUR
// ==========================================

const getSchoolUserById = async (userId, req) => {
  const requester = validateAdminRequester(req);

  if (!mongoose.isValidObjectId(userId)) {
    throw createError(
      "L'identifiant de l'utilisateur est invalide.",
      400,
      "INVALID_USER_ID"
    );
  }

  // Recherche limitée à l'établissement de l'ADMIN.
  const user = await User.findOne({
    _id: userId,
    schoolId: requester.schoolId,
  })
    .select(
      "_id name email nomUtilisateur role roleId roleIds accountStatus isActive preferredLanguage isPrimaryAdmin isPrimaryPromoter emailVerifiedAt lastLogin createdAt updatedAt"
    )
    .lean();

  if (!user) {
    throw createError(
      "Utilisateur introuvable dans votre établissement.",
      404,
      "USER_NOT_FOUND"
    );
  }

  return {
    id: user._id,
    name: user.name,
    email: user.email,
    nomUtilisateur: user.nomUtilisateur,
    role: String(user.role || "").toUpperCase(),
    roleId: user.roleId || null,
    roleIds: user.roleIds || [],
    accountStatus: user.accountStatus,
    isActive: user.isActive,
    preferredLanguage: user.preferredLanguage,
    isPrimaryAdmin: user.isPrimaryAdmin,
    isPrimaryPromoter: user.isPrimaryPromoter,
    emailVerifiedAt: user.emailVerifiedAt || null,
    lastLogin: user.lastLogin || null,
    createdAt: user.createdAt,
    updatedAt: user.updatedAt,
  };
};


// ==========================================
// OUTIL : CHARGER UN UTILISATEUR GÉRABLE
// ==========================================

const getManageableSchoolUser = async (userId, requester, session = null) => {
  if (!mongoose.isValidObjectId(userId)) {
    throw createError(
      "L'identifiant de l'utilisateur est invalide.",
      400,
      "INVALID_USER_ID"
    );
  }

  let query = User.findOne({
    _id: userId,
    schoolId: requester.schoolId,
  });

  if (session) query = query.session(session);

  const user = await query;

  if (!user) {
    throw createError(
      "Utilisateur introuvable dans votre établissement.",
      404,
      "USER_NOT_FOUND"
    );
  }

  if (user.isPrimaryAdmin || user.isPrimaryPromoter) {
    throw createError(
      "Les comptes principaux ADMIN et PROMOTER ne peuvent pas être gérés depuis cet espace.",
      403,
      "PRIMARY_ACCOUNT_PROTECTED"
    );
  }

  return user;
};

// ==========================================
// OUTIL : FORMAT DE RÉPONSE UTILISATEUR
// ==========================================

const formatSchoolUser = (user) => ({
  id: user._id,
  name: user.name,
  email: user.email,
  nomUtilisateur: user.nomUtilisateur,
  role: String(user.role || "").toUpperCase(),
  roleId: user.roleId || null,
  roleIds: user.roleIds || [],
  accountStatus: user.accountStatus,
  isActive: user.isActive,
  preferredLanguage: user.preferredLanguage,
  isPrimaryAdmin: user.isPrimaryAdmin,
  isPrimaryPromoter: user.isPrimaryPromoter,
  emailVerifiedAt: user.emailVerifiedAt || null,
  lastLogin: user.lastLogin || null,
  createdAt: user.createdAt,
  updatedAt: user.updatedAt,
});

// ==========================================
// MODIFICATION D'UN UTILISATEUR
// ==========================================

const updateSchoolUser = async (userId, data, req) => {
  const requester = validateAdminRequester(req);

  if (!data || typeof data !== "object" || Array.isArray(data)) {
    throw createError(
      "Les données de modification sont invalides.",
      400,
      "INVALID_UPDATE_DATA"
    );
  }

  const allowedFields = [
    "name",
    "email",
    "username",
    "preferredLanguage",
    "roleCode",
  ];

  const submittedFields = Object.keys(data);

  if (
    submittedFields.length === 0 ||
    submittedFields.some((field) => !allowedFields.includes(field))
  ) {
    throw createError(
      "Les champs transmis sont vides ou non autorisés.",
      400,
      "INVALID_UPDATE_FIELDS"
    );
  }

  const session = await mongoose.startSession();

  let updatedUser = null;
  let roleChanged = false;

  try {
    await session.withTransaction(async () => {
      const user = await getManageableSchoolUser(
        userId,
        requester,
        session
      );

      const changes = {};

      // Nom
      if (Object.prototype.hasOwnProperty.call(data, "name")) {
        const name = String(data.name || "").trim();

        if (!name || name.length > 150) {
          throw createError(
            "Le nom est obligatoire et ne doit pas dépasser 150 caractères.",
            400,
            "INVALID_NAME"
          );
        }

        if (name !== user.name) changes.name = name;
      }

      // E-mail globalement unique
      if (Object.prototype.hasOwnProperty.call(data, "email")) {
        const email = String(data.email || "").trim().toLowerCase();

        if (
          !email ||
          email.length > 254 ||
          !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)
        ) {
          throw createError(
            "Veuillez fournir une adresse e-mail valide.",
            400,
            "INVALID_EMAIL"
          );
        }

        const duplicateEmail = await User.exists({
          email,
          _id: { $ne: user._id },
        }).session(session);

        if (duplicateEmail) {
          throw createError(
            "Cette adresse e-mail est déjà utilisée.",
            409,
            "EMAIL_ALREADY_EXISTS"
          );
        }

        if (email !== user.email) changes.email = email;
      }

      // Nom d'utilisateur globalement unique
      if (Object.prototype.hasOwnProperty.call(data, "username")) {
        const username = normalizeUsername(String(data.username || ""));

        if (username.length < 3 || username.length > 50) {
          throw createError(
            "Le nom d'utilisateur doit contenir entre 3 et 50 caractères.",
            400,
            "INVALID_USERNAME"
          );
        }

        const duplicateUsername = await User.exists({
          nomUtilisateur: username,
          _id: { $ne: user._id },
        }).session(session);

        if (duplicateUsername) {
          throw createError(
            "Ce nom d'utilisateur est déjà utilisé.",
            409,
            "USERNAME_ALREADY_EXISTS"
          );
        }

        if (username !== user.nomUtilisateur) {
          changes.nomUtilisateur = username;
        }
      }

      // Langue préférée
      if (
        Object.prototype.hasOwnProperty.call(data, "preferredLanguage")
      ) {
        const language = String(data.preferredLanguage || "")
          .trim()
          .toLowerCase();

        if (!["fr", "en"].includes(language)) {
          throw createError(
            "La langue doit être fr ou en.",
            400,
            "INVALID_LANGUAGE"
          );
        }

        if (language !== user.preferredLanguage) {
          changes.preferredLanguage = language;
        }
      }

      // Changement de rôle
      if (Object.prototype.hasOwnProperty.call(data, "roleCode")) {
        const roleCode = String(data.roleCode || "")
          .trim()
          .toUpperCase();

        if (!ALLOWED_ROLES.includes(roleCode)) {
          throw createError(
            "L'ADMIN ne peut attribuer que les rôles MANAGER, SECRETAIRE et CAISSIER.",
            403,
            "INVALID_ROLE"
          );
        }

        const role = await Role.findOne({
          code: roleCode,
          scope: "SCHOOL",
          isActive: true,
        }).session(session);

        if (!role) {
          throw createError(
            "Le rôle demandé n'existe pas ou n'est pas actif.",
            404,
            "ROLE_NOT_FOUND"
          );
        }

        if (String(user.roleId) !== String(role._id)) {
          changes.role = role.code.toLowerCase();
          changes.roleId = role._id;
          changes.roleIds = [role._id];
          roleChanged = true;
        }
      }

      if (Object.keys(changes).length === 0) {
        throw createError(
          "Aucune modification n'a été détectée.",
          400,
          "NO_CHANGES"
        );
      }

      Object.assign(user, changes);
      user.updatedBy = requester.id;

      await user.save({ session });

      await createAuditLog({
        req,
        module: "USERS",
        action: "UPDATE",
        description: `Modification du compte ${user.name}`,
        resourceType: "USER",
        resourceId: user._id,
        metadata: {
          changedFields: Object.keys(changes),
          roleChanged,
        },
        session,
      });

      updatedUser = user;
    });

    // Les sessions existantes sont révoquées après un changement de rôle.
    if (roleChanged) {
      await revokeAllUserSessions(updatedUser._id);
    }

    return formatSchoolUser(updatedUser);
  } catch (error) {
    if (error.code === 11000) {
      throw createError(
        "L'adresse e-mail ou le nom d'utilisateur est déjà utilisé.",
        409,
        "DUPLICATE_RESOURCE"
      );
    }

    throw error;
  } finally {
    await session.endSession();
  }
};

// ==========================================
// DÉSACTIVATION D'UN UTILISATEUR
// ==========================================

const disableSchoolUser = async (userId, data, req) => {
  const requester = validateAdminRequester(req);

  const reason = String(data?.reason || "").trim();

  if (reason.length > 500) {
    throw createError(
      "Le motif ne doit pas dépasser 500 caractères.",
      400,
      "INVALID_DISABLE_REASON"
    );
  }

  const session = await mongoose.startSession();
  let disabledUser = null;

  try {
    await session.withTransaction(async () => {
      const user = await getManageableSchoolUser(
        userId,
        requester,
        session
      );

      if (user.accountStatus === "DISABLED") {
        throw createError(
          "Ce compte est déjà désactivé.",
          409,
          "USER_ALREADY_DISABLED"
        );
      }

      if (user.accountStatus === "PENDING_ACTIVATION") {
        throw createError(
          "Un compte en attente d'activation ne peut pas être désactivé par cette opération.",
          409,
          "USER_PENDING_ACTIVATION"
        );
      }

      user.accountStatus = "DISABLED";
      user.isActive = false;
      user.disabledAt = new Date();
      user.disabledBy = requester.id;
      user.disabledReason = reason || null;
      user.updatedBy = requester.id;

      await user.save({ session });

      await createAuditLog({
        req,
        module: "USERS",
        action: "DISABLE",
        description: `Désactivation du compte ${user.name}`,
        resourceType: "USER",
        resourceId: user._id,
        metadata: { reason: reason || null },
        session,
      });

      disabledUser = user;
    });

    await revokeAllUserSessions(disabledUser._id);

    return formatSchoolUser(disabledUser);
  } finally {
    await session.endSession();
  }
};

// ==========================================
// RÉACTIVATION D'UN UTILISATEUR DÉSACTIVÉ
// ==========================================

const enableSchoolUser = async (userId, req) => {
  const requester = validateAdminRequester(req);

  const session = await mongoose.startSession();
  let enabledUser = null;

  try {
    await session.withTransaction(async () => {
      const user = await getManageableSchoolUser(
        userId,
        requester,
        session
      );

      if (user.accountStatus !== "DISABLED") {
        throw createError(
          "Seul un compte désactivé peut être réactivé par cette opération.",
          409,
          "USER_NOT_DISABLED"
        );
      }

      user.accountStatus = "ACTIVE";
      user.isActive = true;
      user.activatedAt = new Date();
      user.activatedBy = requester.id;

      user.disabledAt = null;
      user.disabledBy = null;
      user.disabledReason = null;

      user.updatedBy = requester.id;

      await user.save({ session });

      await createAuditLog({
        req,
        module: "USERS",
        action: "ACTIVATE",
        description: `Réactivation du compte ${user.name}`,
        resourceType: "USER",
        resourceId: user._id,
        session,
      });

      enabledUser = user;
    });

    return formatSchoolUser(enabledUser);
  } finally {
    await session.endSession();
  }
};

// ==========================================
// RENVOI DU LIEN D'ACTIVATION
// ==========================================

const resendSchoolUserActivation = async (userId, req) => {
  const requester = validateAdminRequester(req);

  const user = await User.findOne({
    _id: userId,
    schoolId: requester.schoolId,
  });

  if (!user) {
    throw createError(
      "Utilisateur introuvable dans votre établissement.",
      404,
      "USER_NOT_FOUND"
    );
  }

  if (user.isPrimaryAdmin || user.isPrimaryPromoter) {
    throw createError(
      "Le lien d'activation du compte principal ne peut pas être renvoyé depuis cet espace.",
      403,
      "PRIMARY_ACCOUNT_PROTECTED"
    );
  }

  if (user.accountStatus !== "PENDING_ACTIVATION") {
    throw createError(
      "Le renvoi est réservé aux comptes en attente d'activation.",
      409,
      "USER_NOT_PENDING_ACTIVATION"
    );
  }

  const activation = await issueActivationLink({
    userId: user._id,
    createdBy: requester.id,
  });

  await createAuditLog({
    req,
    module: "USERS",
    action: "UPDATE",
    description: `Renvoi du lien d'activation pour ${user.name}`,
    resourceType: "USER",
    resourceId: user._id,
    metadata: {
      operation: "RESEND_ACTIVATION",
    },
  });

  return {
    userId: user._id,
    activation: {
      sent: true,
      expiresAt: activation?.expiresAt || null,
      development: activation?.development || null,
    },
  };
};

// ==========================================
// HISTORIQUE D'UN UTILISATEUR
// ==========================================

const getSchoolUserHistory = async (userId, query, req) => {
  const requester = validateAdminRequester(req);

  if (!mongoose.isValidObjectId(userId)) {
    throw createError(
      "L'identifiant de l'utilisateur est invalide.",
      400,
      "INVALID_USER_ID"
    );
  }

  const user = await User.findOne({
    _id: userId,
    schoolId: requester.schoolId,
  }).select("_id");

  if (!user) {
    throw createError(
      "Utilisateur introuvable dans votre établissement.",
      404,
      "USER_NOT_FOUND"
    );
  }

  const page = Math.max(1, Number.parseInt(query.page, 10) || 1);
  const requestedLimit = Number.parseInt(query.limit, 10) || 10;
  const limit = Math.min(100, Math.max(1, requestedLimit));

  const filter = {
    schoolId: requester.schoolId,
    resourceType: "USER",
    resourceId: user._id,
  };

  const total = await AuditLog.countDocuments(filter);

  const logs = await AuditLog.find(filter)
    .select(
      "userId module action description resourceType resourceId ip userAgent requestId metadata createdAt"
    )
    .sort({ createdAt: -1, _id: -1 })
    .skip((page - 1) * limit)
    .limit(limit)
    .populate("userId", "name email nomUtilisateur")
    .lean();

  return {
    history: logs.map((log) => ({
      id: log._id,
      actor: log.userId
        ? {
            id: log.userId._id,
            name: log.userId.name,
            email: log.userId.email,
            username: log.userId.nomUtilisateur,
          }
        : null,
      module: log.module,
      action: log.action,
      description: log.description,
      metadata: log.metadata || null,
      ip: log.ip || null,
      createdAt: log.createdAt,
    })),
    pagination: {
      total,
      page,
      limit,
      totalPages: Math.ceil(total / limit),
    },
  };
};



module.exports = {
  createUser,
  listSchoolUsers,
  getSchoolUserById,
  updateSchoolUser,
  disableSchoolUser,
  enableSchoolUser,
  resendSchoolUserActivation,
  getSchoolUserHistory,
};

