
const asyncHandler = require("express-async-handler");
const bcrypt = require("bcryptjs");
const crypto = require("crypto");

const User = require("../models/user");
const Role = require("../models/role");
const School = require("../models/school");
const AuditLogger = require("../models/auditLog");

const {
  issueActivationLink,
} = require("../services/userActivationService");

// ==========================================
// CONSTANTES
// ==========================================

const SCHOOL_USER_ROLES = [
  "MANAGER",
  "SECRETAIRE",
  "CAISSIER",
];

const PLATFORM_PROVISIONED_ROLES = [
  "ADMIN",
  "PROMOTER",
];

// ==========================================
// OUTILS
// ==========================================

const createAccountPasswordHash = async () => {
  // Secret aléatoire non communiqué à l'utilisateur.
  const randomSecret = crypto.randomBytes(48).toString("hex");

  return bcrypt.hash(randomSecret, 12);
};

const normalizeUserData = ({ name, email, nomUtilisateur }) => ({
  name: typeof name === "string" ? name.trim() : "",
  email: typeof email === "string" ? email.trim().toLowerCase() : "",
  nomUtilisateur:
    typeof nomUtilisateur === "string"
      ? nomUtilisateur.trim().toLowerCase()
      : "",
});

const validateUserData = ({ name, email, nomUtilisateur }) => {
  if (!name || !email || !nomUtilisateur) {
    return "Le nom, l'adresse e-mail et le nom d'utilisateur sont obligatoires.";
  }

  return null;
};

const checkUserUniqueness = async ({ email, nomUtilisateur }) => {
  const existingUser = await User.findOne({
    $or: [
      { email },
      { nomUtilisateur },
    ],
  }).select("_id email nomUtilisateur");

  if (!existingUser) return null;

  if (existingUser.email === email) {
    return "Cette adresse e-mail est déjà utilisée.";
  }

  if (existingUser.nomUtilisateur === nomUtilisateur) {
    return "Ce nom d'utilisateur est déjà utilisé.";
  }

  return "Un utilisateur possédant ces informations existe déjà.";
};

const writeUserAudit = async ({
  req,
  action,
  description,
  metadata,
}) => {
  await AuditLogger({
    req,
    module: "USER",
    action,
    description,
    metadata,
  });
};

// Création commune aux deux parcours.
const createPendingUser = async ({
  req,
  schoolId,
  selectedRole,
  userData,
  isPrimaryAdmin = false,
  isPrimaryPromoter = false,
}) => {
  const passwordHash = await createAccountPasswordHash();

  const user = await User.create({
    schoolId,
    name: userData.name,
    email: userData.email,
    nomUtilisateur: userData.nomUtilisateur,

    password: passwordHash,
    mustChangePassword: true,

    accountStatus: "PENDING_ACTIVATION",
    isActive: false,
    emailVerifiedAt: null,

    roleId: selectedRole._id,
    roleIds: [selectedRole._id],
    role: selectedRole.code.toLowerCase(),

    isPrimaryAdmin,
    isPrimaryPromoter,

    createdBy: req.user.id,
  });

  return user;
};

// L'échec de l'e-mail ne supprime pas le compte créé.
// Le compte reste en attente et pourra recevoir un nouveau lien.
const sendActivation = async (user, createdBy) => {
  try {
    await issueActivationLink({
      userId: user._id,
      createdBy,
    });

    return {
      sent: true,
    };
  } catch (error) {
    console.error(
      "Échec de l'envoi du lien d'activation :",
      error.message
    );

    return {
      sent: false,
    };
  }
};

const handleDuplicateKeyError = (error, res) => {
  if (error && error.code === 11000) {
    return res.status(409).json({
      success: false,
      code: "USER_ALREADY_EXISTS",
      message:
        "Cette adresse e-mail ou ce nom d'utilisateur est déjà utilisé.",
    });
  }

  return null;
};

// ==========================================
// 1. CRÉATION D'UN UTILISATEUR SCOLAIRE
// ADMIN UNIQUEMENT
// ==========================================

const addUser = asyncHandler(async (req, res) => {
  if (req.user.roleCode !== "ADMIN") {
    return res.status(403).json({
      success: false,
      code: "ROLE_ACCESS_DENIED",
      message:
        "Seul l'administrateur de l'établissement peut créer ces utilisateurs.",
    });
  }

  const userData = normalizeUserData(req.body);

  const validationError = validateUserData(userData);

  if (validationError) {
    return res.status(400).json({
      success: false,
      code: "INVALID_USER_DATA",
      message: validationError,
    });
  }

  const uniquenessError = await checkUserUniqueness(userData);

  if (uniquenessError) {
    return res.status(409).json({
      success: false,
      code: "USER_ALREADY_EXISTS",
      message: uniquenessError,
    });
  }

  const requestedRole = String(req.body.role || "")
    .trim()
    .toUpperCase();

  if (!SCHOOL_USER_ROLES.includes(requestedRole)) {
    return res.status(400).json({
      success: false,
      code: "INVALID_ROLE",
      message:
        "L'ADMIN peut uniquement créer des MANAGER, SECRETAIRE et CAISSIER.",
    });
  }

  const selectedRole = await Role.findOne({
    code: requestedRole,
    scope: "SCHOOL",
    isActive: true,
  });

  if (!selectedRole) {
    return res.status(400).json({
      success: false,
      code: "ROLE_NOT_AVAILABLE",
      message: "Le rôle demandé est introuvable ou désactivé.",
    });
  }

  try {
    const user = await createPendingUser({
      req,
      schoolId: req.user.schoolId,
      selectedRole,
      userData,
    });

    const activation = await sendActivation(user, req.user.id);

    await writeUserAudit({
      req,
      action: "CREATE",
      description: `Création du compte utilisateur ${user.name}`,
      metadata: {
        targetUserId: user._id,
        targetRole: selectedRole.code,
        targetEmail: user.email,
        accountStatus: user.accountStatus,
        activationEmailSent: activation.sent,
      },
    });

    return res.status(201).json({
      success: true,
      code: activation.sent
        ? "USER_CREATED_ACTIVATION_SENT"
        : "USER_CREATED_ACTIVATION_EMAIL_FAILED",
      message: activation.sent
        ? "Utilisateur créé. Un lien d'activation a été envoyé par e-mail."
        : "Utilisateur créé, mais l'envoi du lien d'activation a échoué. Le compte reste en attente.",
      data: {
        id: user._id,
        name: user.name,
        email: user.email,
        nomUtilisateur: user.nomUtilisateur,
        role: selectedRole.code,
        accountStatus: user.accountStatus,
        isActive: user.isActive,
        activationEmailSent: activation.sent,
      },
    });
  } catch (error) {
    const duplicateResponse = handleDuplicateKeyError(error, res);

    if (duplicateResponse) return duplicateResponse;

    throw error;
  }
});

// ==========================================
// 2. PROVISIONNEMENT INITIAL
// SUPER_ADMIN UNIQUEMENT
// ADMIN OU PROMOTER
// ==========================================

const provisionSchoolUser = asyncHandler(async (req, res) => {
  if (req.user.roleCode !== "SUPER_ADMIN") {
    return res.status(403).json({
      success: false,
      code: "ROLE_ACCESS_DENIED",
      message:
        "Seul le SUPER_ADMIN peut provisionner les responsables d'un établissement.",
    });
  }

  const { schoolId } = req.body;

  if (!schoolId) {
    return res.status(400).json({
      success: false,
      code: "SCHOOL_ID_REQUIRED",
      message: "L'identifiant de l'établissement est obligatoire.",
    });
  }

  if (!/^[a-f\d]{24}$/i.test(String(schoolId))) {
    return res.status(400).json({
      success: false,
      code: "INVALID_SCHOOL_ID",
      message: "Identifiant d'établissement invalide.",
    });
  }

  const userData = normalizeUserData(req.body);

  const validationError = validateUserData(userData);

  if (validationError) {
    return res.status(400).json({
      success: false,
      code: "INVALID_USER_DATA",
      message: validationError,
    });
  }

  const requestedRole = String(req.body.role || "")
    .trim()
    .toUpperCase();

  if (!PLATFORM_PROVISIONED_ROLES.includes(requestedRole)) {
    return res.status(400).json({
      success: false,
      code: "INVALID_ROLE",
      message:
        "Le SUPER_ADMIN peut uniquement provisionner un ADMIN ou un PROMOTER.",
    });
  }

  const school = await School.findById(schoolId)
    .select("_id isActive");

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
      message:
        "Impossible de provisionner un utilisateur dans un établissement désactivé.",
    });
  }

  const uniquenessError = await checkUserUniqueness(userData);

  if (uniquenessError) {
    return res.status(409).json({
      success: false,
      code: "USER_ALREADY_EXISTS",
      message: uniquenessError,
    });
  }

  const selectedRole = await Role.findOne({
    code: requestedRole,
    scope: "SCHOOL",
    isActive: true,
  });

  if (!selectedRole) {
    return res.status(400).json({
      success: false,
      code: "ROLE_NOT_AVAILABLE",
      message: "Le rôle demandé est introuvable ou désactivé.",
    });
  }

  const isPrimaryAdmin = requestedRole === "ADMIN";
  const isPrimaryPromoter = requestedRole === "PROMOTER";

  // Empêcher plusieurs responsables principaux en attente
  // ou actifs pour le même établissement.
  const responsibilityQuery = {
    schoolId: school._id,
    [isPrimaryAdmin
      ? "isPrimaryAdmin"
      : "isPrimaryPromoter"]: true,
    accountStatus: {
      $in: ["PENDING_ACTIVATION", "ACTIVE"],
    },
  };

  const existingPrimary = await User.findOne(
    responsibilityQuery
  ).select("_id");

  if (existingPrimary) {
    return res.status(409).json({
      success: false,
      code: isPrimaryAdmin
        ? "PRIMARY_ADMIN_ALREADY_EXISTS"
        : "PRIMARY_PROMOTER_ALREADY_EXISTS",
      message: isPrimaryAdmin
        ? "Un ADMIN principal existe déjà ou attend son activation pour cet établissement."
        : "Un PROMOTER principal existe déjà ou attend son activation pour cet établissement.",
    });
  }

  try {
    const user = await createPendingUser({
      req,
      schoolId: school._id,
      selectedRole,
      userData,
      isPrimaryAdmin,
      isPrimaryPromoter,
    });

    const activation = await sendActivation(user, req.user.id);

    await writeUserAudit({
      req,
      action: "PROVISION",
      description: `Provisionnement du compte ${selectedRole.code} pour un établissement`,
      metadata: {
        targetUserId: user._id,
        targetSchoolId: school._id,
        targetRole: selectedRole.code,
        targetEmail: user.email,
        isPrimaryAdmin,
        isPrimaryPromoter,
        activationEmailSent: activation.sent,
      },
    });

    return res.status(201).json({
      success: true,
      code: activation.sent
        ? "SCHOOL_USER_PROVISIONED"
        : "SCHOOL_USER_PROVISIONED_EMAIL_FAILED",
      message: activation.sent
        ? "Responsable créé. Le lien d'activation a été envoyé par e-mail."
        : "Responsable créé, mais le lien d'activation n'a pas pu être envoyé. Le compte reste en attente.",
      data: {
        id: user._id,
        schoolId: school._id,
        name: user.name,
        email: user.email,
        nomUtilisateur: user.nomUtilisateur,
        role: selectedRole.code,
        isPrimaryAdmin: user.isPrimaryAdmin,
        isPrimaryPromoter: user.isPrimaryPromoter,
        accountStatus: user.accountStatus,
        isActive: user.isActive,
        activationEmailSent: activation.sent,
      },
    });
  } catch (error) {
    const duplicateResponse = handleDuplicateKeyError(error, res);

    if (duplicateResponse) return duplicateResponse;

    throw error;
  }
});

// ==========================================
// 3. CONSULTER TOUS LES UTILISATEURS
// SUPER_ADMIN
// ==========================================

const getAllUsers = asyncHandler(async (req, res) => {
  if (req.user.roleCode !== "SUPER_ADMIN") {
    return res.status(403).json({
      success: false,
      code: "ROLE_ACCESS_DENIED",
      message: "Accès réservé au SUPER_ADMIN.",
    });
  }

  const users = await User.find()
    .select("-password")
    .populate("schoolId", "SchoolName name");

  return res.status(200).json({
    success: true,
    data: users,
  });
});

// ==========================================
// 4. CONSULTER LES UTILISATEURS DE SON ÉCOLE
// ==========================================

const getUsers = asyncHandler(async (req, res) => {
  const users = await User.find({
    schoolId: req.user.schoolId,
  })
    .select("-password")
    .populate("roleId", "name code scope");

  return res.status(200).json({
    success: true,
    data: users,
  });
});

// ==========================================
// 5. CONSULTER UN UTILISATEUR
// ==========================================

const getUserById = asyncHandler(async (req, res) => {
  const user = await User.findById(req.params.id)
    .populate("schoolId", "SchoolName name address phone")
    .populate("roleId", "name code scope")
    .select("-password");

  if (!user) {
    return res.status(404).json({
      success: false,
      code: "USER_NOT_FOUND",
      message: "Utilisateur introuvable.",
    });
  }

  const isSuperAdmin = req.user.roleCode === "SUPER_ADMIN";

  const sameSchool =
    user.schoolId &&
    req.user.schoolId &&
    String(user.schoolId._id) === String(req.user.schoolId);

  if (!isSuperAdmin && !sameSchool) {
    return res.status(403).json({
      success: false,
      code: "ACCESS_DENIED",
      message: "Accès refusé.",
    });
  }

  return res.status(200).json({
    success: true,
    data: {
      id: user._id,
      name: user.name,
      email: user.email,
      nomUtilisateur: user.nomUtilisateur,
      role: user.roleId,
      accountStatus: user.accountStatus,
      isActive: user.isActive,
      isPrimaryAdmin: user.isPrimaryAdmin,
      isPrimaryPromoter: user.isPrimaryPromoter,
      lastLogin: user.lastLogin,
      school: user.schoolId
        ? {
            id: user.schoolId._id,
            name:
              user.schoolId.SchoolName ||
              user.schoolId.name,
            address: user.schoolId.address,
            phone: user.schoolId.phone,
          }
        : null,
    },
  });
});

// ==========================================
// PROFIL DE L'UTILISATEUR CONNECTÉ
// ==========================================

const getMyProfile = asyncHandler(async (req, res) => {
  const user = await User.findById(req.user.id)
    .select(
      [
        "_id",
        "name",
        "email",
        "nomUtilisateur",
        "preferredLanguage",
        "role",
        "roleId",
        "accountStatus",
        "isActive",
        "isPrimaryAdmin",
        "isPrimaryPromoter",
        "mustChangePassword",
        "emailVerifiedAt",
        "lastLogin",
        "createdAt",
        "updatedAt",
        "schoolId",
      ].join(" ")
    )
    .populate("roleId", "name code scope")
    .populate("schoolId", "SchoolName name address phone")
    .lean();

  if (!user) {
    return res.status(404).json({
      success: false,
      code: "USER_NOT_FOUND",
      message: "Utilisateur connecté introuvable.",
    });
  }

  return res.status(200).json({
    success: true,
    code: "MY_PROFILE_RETRIEVED",
    data: {
      id: user._id,
      name: user.name,
      email: user.email,
      nomUtilisateur: user.nomUtilisateur,
      preferredLanguage: user.preferredLanguage,

      role: user.roleId || {
        code: String(user.role || "").toUpperCase(),
      },

      accountStatus: user.accountStatus,
      isActive: user.isActive,

      isPrimaryAdmin: user.isPrimaryAdmin,
      isPrimaryPromoter: user.isPrimaryPromoter,

      mustChangePassword: user.mustChangePassword,
      emailVerifiedAt: user.emailVerifiedAt,
      lastLogin: user.lastLogin,

      createdAt: user.createdAt,
      updatedAt: user.updatedAt,

      school: user.schoolId
        ? {
            id: user.schoolId._id,
            name:
              user.schoolId.SchoolName ||
              user.schoolId.name,
            address: user.schoolId.address,
            phone: user.schoolId.phone,
          }
        : null,
    },
  });
});

// ==========================================
// 6. MODIFIER UN UTILISATEUR
// ==========================================

const updateUser = asyncHandler(async (req, res) => {
  const user = await User.findById(req.params.id);

  if (!user) {
    return res.status(404).json({
      success: false,
      code: "USER_NOT_FOUND",
      message: "Utilisateur introuvable.",
    });
  }

  const isSuperAdmin = req.user.roleCode === "SUPER_ADMIN";

  const sameSchool =
    user.schoolId &&
    req.user.schoolId &&
    String(user.schoolId) === String(req.user.schoolId);

  if (!isSuperAdmin && !sameSchool) {
    return res.status(403).json({
      success: false,
      code: "ACCESS_DENIED",
      message: "Accès refusé.",
    });
  }

  if (isSuperAdmin) {
    return res.status(403).json({
      success: false,
      code: "PLATFORM_USER_MODIFICATION_FORBIDDEN",
      message:
        "Le SUPER_ADMIN ne peut pas modifier le profil des utilisateurs scolaires.",
    });
  }

  if (req.user.roleCode !== "ADMIN") {
    return res.status(403).json({
      success: false,
      code: "ROLE_ACCESS_DENIED",
      message:
        "Seul l'ADMIN peut modifier les utilisateurs de son établissement.",
    });
  }

  if (user.role === "super_admin") {
    return res.status(403).json({
      success: false,
      code: "PROTECTED_ACCOUNT",
      message: "Ce compte ne peut pas être modifié.",
    });
  }

  const { name } = req.body;

  if (name !== undefined) {
    if (
      typeof name !== "string" ||
      !name.trim()
    ) {
      return res.status(400).json({
        success: false,
        code: "INVALID_NAME",
        message: "Le nom fourni est invalide.",
      });
    }

    user.name = name.trim();
  }

  // Les changements d'e-mail et de rôle doivent passer
  // par des processus spécifiques.
  if (req.body.email !== undefined || req.body.role !== undefined) {
    return res.status(400).json({
      success: false,
      code: "USE_DEDICATED_OPERATION",
      message:
        "La modification de l'e-mail ou du rôle nécessite une opération dédiée.",
    });
  }

  const oldData = {
    name: user.name,
  };

  user.updatedBy = req.user.id;

  await user.save();

  await writeUserAudit({
    req,
    action: "UPDATE",
    description: `Modification de l'utilisateur ${user.name}`,
    metadata: {
      targetUserId: user._id,
      before: oldData,
      after: {
        name: user.name,
      },
    },
  });

  return res.status(200).json({
    success: true,
    message: "Utilisateur mis à jour.",
    data: {
      id: user._id,
      name: user.name,
    },
  });
});

// ==========================================
// 7. ACTIVER / DÉSACTIVER UN UTILISATEUR
// ==========================================

const toggleUserStatus = asyncHandler(async (req, res) => {
  const targetUser = await User.findById(req.params.id);

  if (!targetUser) {
    return res.status(404).json({
      success: false,
      code: "USER_NOT_FOUND",
      message: "Utilisateur introuvable.",
    });
  }

  const isSuperAdmin = req.user.roleCode === "SUPER_ADMIN";
  const isAdmin = req.user.roleCode === "ADMIN";

  if (targetUser.role === "super_admin") {
    return res.status(403).json({
      success: false,
      code: "PROTECTED_ACCOUNT",
      message:
        "Impossible de modifier le statut d'un SUPER_ADMIN.",
    });
  }

  if (
    !isSuperAdmin &&
    (
      !isAdmin ||
      !req.user.schoolId ||
      String(targetUser.schoolId) !== String(req.user.schoolId)
    )
  ) {
    return res.status(403).json({
      success: false,
      code: "ACCESS_DENIED",
      message: "Accès refusé.",
    });
  }

  if (targetUser.accountStatus === "PENDING_ACTIVATION") {
    return res.status(409).json({
      success: false,
      code: "ACCOUNT_PENDING_ACTIVATION",
      message:
        "Ce compte attend son activation par e-mail. Il ne peut pas être activé administrativement.",
    });
  }

  const permissionToUse = targetUser.isActive
    ? (
        isSuperAdmin
          ? "platform.users.disable"
          : "users.disable"
      )
    : (
        isSuperAdmin
          ? "platform.users.activate"
          : "users.activate"
      );

  if (!req.user.permissions.includes(permissionToUse)) {
    return res.status(403).json({
      success: false,
      code: "INSUFFICIENT_PERMISSIONS",
      message:
        "Vous ne possédez pas la permission nécessaire pour cette opération.",
    });
  }

  const oldStatus = targetUser.accountStatus;

  targetUser.isActive = !targetUser.isActive;

  targetUser.accountStatus = targetUser.isActive
    ? "ACTIVE"
    : "DISABLED";

  targetUser.disabledAt = targetUser.isActive
    ? null
    : new Date();

  targetUser.disabledBy = targetUser.isActive
    ? null
    : req.user.id;

  targetUser.updatedBy = req.user.id;

  await targetUser.save();

  await writeUserAudit({
    req,
    action: targetUser.isActive
      ? "ACTIVATE"
      : "DEACTIVATE",
    description: `${
      targetUser.isActive ? "Activation" : "Désactivation"
    } du compte ${targetUser.name}`,
    metadata: {
      targetUserId: targetUser._id,
      targetRole: targetUser.role,
      previousStatus: oldStatus,
      newStatus: targetUser.accountStatus,
    },
  });

  return res.status(200).json({
    success: true,
    message: targetUser.isActive
      ? "Utilisateur activé."
      : "Utilisateur désactivé.",
    data: {
      id: targetUser._id,
      accountStatus: targetUser.accountStatus,
      isActive: targetUser.isActive,
    },
  });
});



// ==========================================
// EXPORTS
// ==========================================

module.exports = {
  addUser,
  provisionSchoolUser,
  getAllUsers,
  getUsers,
  getUserById,
  getMyProfile,
  updateUser,
  toggleUserStatus,
};
