const mongoose = require("mongoose");
const crypto = require("crypto");

const School = require("../models/school");
const User = require("../models/user");
const Role = require("../models/role");

const {
  generateTemporaryPassword,
  hashPassword,
} = require("./passwordService");

const { createAuditLog } = require("./auditService");
const { revokeAllSchoolSessions } = require("./sessionService");
const { issueActivationLink } = require("./userActivationService");
const { getNextSequence, padSequence } = require("./numberingService");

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

const generateSlug = (schoolName) =>
  normalizeText(schoolName)
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");

// ==========================================
// USERNAME GENERATION
// ==========================================

const generateUsernameBase = (name, suffix) => {
  const words = normalizeText(name)
    .split(/[\s-]+/)
    .filter(Boolean);

  const initials = words
    .map((word) => word[0])
    .join("")
    .slice(0, 3);

  if (!initials) {
    throw new Error("Impossible de générer le nom d'utilisateur.");
  }

  return `${initials}.${suffix}`;
};

const generateAdminUsernameBase = (schoolName) =>
  generateUsernameBase(schoolName, "admin");

const generatePromoterUsernameBase = (schoolName) =>
  generateUsernameBase(schoolName, "promoter");

const generateUniqueUsername = async (baseUsername, session) => {
  let username = baseUsername;
  let counter = 2;

  while (
    await User.exists({
      nomUtilisateur: username,
    }).session(session)
  ) {
    username = `${baseUsername}${counter}`;
    counter++;
  }

  return username;
};

const generateUniqueAdminUsername = async (schoolName, session) =>
  generateUniqueUsername(generateAdminUsernameBase(schoolName), session);

const generateUniquePromoterUsername = async (schoolName, session) =>
  generateUniqueUsername(generatePromoterUsernameBase(schoolName), session);

// ==========================================
// REQUIRED ROLES
// ==========================================

const getRequiredRoles = async (session) => {
  const roles = await Role.find({
    code: { $in: ["ADMIN", "PROMOTER"] },
    scope: "SCHOOL",
    isActive: true,
  }).session(session);

  const adminRole = roles.find((role) => role.code === "ADMIN");
  const promoterRole = roles.find((role) => role.code === "PROMOTER");

  if (!adminRole || !promoterRole) {
    const error = new Error(
      "Les rôles ADMIN et PROMOTER doivent être initialisés avant la création d'un établissement.",
    );

    error.statusCode = 500;
    error.code = "REQUIRED_ROLES_NOT_INITIALIZED";

    throw error;
  }

  return {
    adminRole,
    promoterRole,
  };
};
// ==========================================
// VALIDATION HELPERS
// ==========================================

const createValidationError = (message) => {
  const error = new Error(message);
  error.statusCode = 400;
  error.code = "VALIDATION_ERROR";
  return error;
};

// ==========================================
// REQUIRED TEXT
// ==========================================

const validateRequiredText = (value, label, maxLength) => {
  if (typeof value !== "string" || !value.trim()) {
    throw createValidationError(`${label} est obligatoire.`);
  }

  const normalized = value.trim();

  if (normalized.length > maxLength) {
    throw createValidationError(
      `${label} ne peut pas dépasser ${maxLength} caractères.`,
    );
  }

  return normalized;
};

// ==========================================
// OPTIONAL TEXT
// ==========================================

const validateOptionalText = (value, label, maxLength) => {
  if (value === undefined || value === null || value === "") {
    return "";
  }

  if (typeof value !== "string") {
    throw createValidationError(`${label} doit être une chaîne de caractères.`);
  }

  const normalized = value.trim();

  if (normalized.length > maxLength) {
    throw createValidationError(
      `${label} ne peut pas dépasser ${maxLength} caractères.`,
    );
  }

  return normalized;
};

// ==========================================
// EMAIL VALIDATION
// ==========================================

const validateEmail = (email, label) => {
  if (typeof email !== "string" || !email.trim()) {
    throw createValidationError(
      `L'adresse e-mail de ${label} est obligatoire.`,
    );
  }

  const normalizedEmail = email.trim().toLowerCase();

  if (normalizedEmail.length > 254) {
    throw createValidationError(
      `L'adresse e-mail de ${label} est trop longue.`,
    );
  }

  const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

  if (!emailRegex.test(normalizedEmail)) {
    throw createValidationError(`L'adresse e-mail de ${label} est invalide.`);
  }

  return normalizedEmail;
};

// ==========================================
// PERSON VALIDATION
// ==========================================

const validatePerson = (person, label) => {
  if (!person || typeof person !== "object" || Array.isArray(person)) {
    throw createValidationError(`Les informations de ${label} sont invalides.`);
  }

  const name = validateRequiredText(
    person.name,
    `Le nom complet de ${label}`,
    150,
  );

  const email = validateEmail(person.email, label);

  return {
    name,
    email,
  };
};
// ==========================================
// GEOGRAPHIC VALIDATION
// ==========================================

const validateCoordinates = (latitude, longitude) => {
  const hasLatitude =
    latitude !== undefined && latitude !== null && latitude !== "";

  const hasLongitude =
    longitude !== undefined && longitude !== null && longitude !== "";

  if (hasLatitude !== hasLongitude) {
    throw createValidationError(
      "La latitude et la longitude doivent être renseignées ensemble.",
    );
  }

  if (!hasLatitude) {
    return {
      latitude: undefined,
      longitude: undefined,
    };
  }

  const normalizedLatitude = Number(latitude);
  const normalizedLongitude = Number(longitude);

  if (
    !Number.isFinite(normalizedLatitude) ||
    normalizedLatitude < -90 ||
    normalizedLatitude > 90
  ) {
    throw createValidationError("La latitude est invalide.");
  }

  if (
    !Number.isFinite(normalizedLongitude) ||
    normalizedLongitude < -180 ||
    normalizedLongitude > 180
  ) {
    throw createValidationError("La longitude est invalide.");
  }

  return {
    latitude: normalizedLatitude,
    longitude: normalizedLongitude,
  };
};

// ==========================================
// SCHOOL DATA VALIDATION
// ==========================================

const validateSchoolData = (data = {}) => {
  if (!data || typeof data !== "object" || Array.isArray(data)) {
    throw createValidationError(
      "Les données de l'établissement sont invalides.",
    );
  }

  // =========================================================
  // 1. INFORMATIONS GÉNÉRALES DE L'ÉTABLISSEMENT
  // =========================================================

  const schoolName = validateRequiredText(
    data.schoolName,
    "Le nom de l'établissement",
    200,
  );

  const address = validateRequiredText(
    data.address,
    "L'adresse de l'établissement",
    500,
  );

  const country = validateRequiredText(data.country, "Le pays", 100);

  const countryCode = validateRequiredText(
    data.countryCode,
    "Le code du pays",
    3,
  ).toUpperCase();

  if (!/^[A-Z]{2,3}$/.test(countryCode)) {
    throw createValidationError(
      "Le code du pays doit contenir 2 ou 3 lettres.",
    );
  }

  const province = validateRequiredText(
    data.province,
    "La province ou région",
    100,
  );

  const city = validateRequiredText(data.city, "La ville", 100);

  const commune = validateRequiredText(
    data.commune,
    "La commune ou subdivision administrative",
    100,
  );

  const neighborhood = validateOptionalText(
    data.neighborhood,
    "Le quartier",
    100,
  );

  const street = validateOptionalText(data.street, "La rue", 150);

  const streetNumber = validateOptionalText(
    data.streetNumber,
    "Le numéro de rue",
    30,
  );

  const postalCode = validateOptionalText(
    data.postalCode,
    "Le code postal",
    20,
  );

  const phone = validateOptionalText(data.phone, "Le numéro de téléphone", 30);

  const email =
    data.email === undefined || data.email === null || data.email === ""
      ? ""
      : validateEmail(data.email, "l'établissement");

  const logo = validateOptionalText(data.logo, "Le logo", 500);

  const coordinates = validateCoordinates(data.latitude, data.longitude);

  // =========================================================
  // 2. MODÈLE LINGUISTIQUE ET LANGUES D'ENSEIGNEMENT
  // =========================================================

  const languageModel = data.languageModel ?? "MONOLINGUAL";

  const allowedLanguageModels = ["MONOLINGUAL", "BILINGUAL", "MULTILINGUAL"];

  if (
    typeof languageModel !== "string" ||
    !allowedLanguageModels.includes(languageModel)
  ) {
    throw createValidationError(
      "Le modèle linguistique doit être MONOLINGUAL, BILINGUAL ou MULTILINGUAL.",
    );
  }

  if (!Array.isArray(data.instructionLanguages)) {
    throw createValidationError(
      "Les langues d'enseignement doivent être fournies sous forme de tableau.",
    );
  }

  if (data.instructionLanguages.length === 0) {
    throw createValidationError(
      "Au moins une langue d'enseignement doit être déclarée.",
    );
  }

  const instructionLanguages = data.instructionLanguages.map((language) =>
    validateRequiredText(
      language,
      "La langue d'enseignement",
      50,
    ).toLowerCase(),
  );

  if (new Set(instructionLanguages).size !== instructionLanguages.length) {
    throw createValidationError(
      "Une même langue d'enseignement ne peut pas être déclarée plusieurs fois.",
    );
  }

  const languageCount = instructionLanguages.length;

  if (
    (languageModel === "MONOLINGUAL" && languageCount !== 1) ||
    (languageModel === "BILINGUAL" && languageCount !== 2) ||
    (languageModel === "MULTILINGUAL" && languageCount < 3)
  ) {
    throw createValidationError(
      "Le nombre de langues ne correspond pas au modèle linguistique choisi.",
    );
  }

  // =========================================================
  // 3. ADMINISTRATEUR ET PROMOTEUR PRINCIPAUX
  // =========================================================

  // Compatibilité avec les deux anciens formats.
  const samePersonValue = data.samePerson ?? data.promoterAndAdminSamePerson;

  const samePerson =
    samePersonValue === undefined
      ? !data.promoter && !data.promoterName && !data.promoterEmail
      : samePersonValue;

  if (typeof samePerson !== "boolean") {
    throw createValidationError(
      "Le choix entre une ou deux personnes doit être un booléen.",
    );
  }

  const adminInput = data.admin || {
    name: data.adminName,
    email: data.adminEmail,
  };

  const promoterInput = data.promoter || {
    name: data.promoterName,
    email: data.promoterEmail,
  };

  const admin = validatePerson(adminInput, "l'ADMIN principal");

  let promoter;

  if (samePerson) {
    promoter = admin;
  } else {
    promoter = validatePerson(promoterInput, "le PROMOTER principal");

    if (
      admin.email.trim().toLowerCase() === promoter.email.trim().toLowerCase()
    ) {
      throw createValidationError(
        "L'ADMIN et le PROMOTER doivent avoir des adresses e-mail différentes.",
      );
    }
  }

  // =========================================================
  // 4. DONNÉES VALIDÉES
  // =========================================================

  return {
    schoolName,
    address,
    phone,
    email,
    logo,

    country,
    countryCode,
    province,
    city,
    commune,
    neighborhood,
    street,
    streetNumber,
    postalCode,

    languageModel,
    instructionLanguages,

    ...coordinates,

    samePerson,
    admin,
    promoter,
  };
};

const validateSchoolUpdateData = (data = {}) => {
  if (!data || typeof data !== "object" || Array.isArray(data)) {
    throw createValidationError("Les données de modification sont invalides.");
  }

  const schoolName = validateRequiredText(
    data.schoolName,
    "Le nom de l'établissement",
    200,
  );

  const address = validateRequiredText(
    data.address,
    "L'adresse de l'établissement",
    500,
  );

  const country = validateRequiredText(data.country, "Le pays", 100);

  const countryCode = validateRequiredText(
    data.countryCode,
    "Le code du pays",
    3,
  ).toUpperCase();

  if (!/^[A-Z]{2,3}$/.test(countryCode)) {
    throw createValidationError(
      "Le code du pays doit contenir 2 ou 3 lettres.",
    );
  }

  const province = validateRequiredText(
    data.province,
    "La province ou région",
    100,
  );

  const city = validateRequiredText(data.city, "La ville", 100);

  const commune = validateRequiredText(
    data.commune,
    "La commune ou subdivision administrative",
    100,
  );

  const neighborhood = validateOptionalText(
    data.neighborhood,
    "Le quartier",
    100,
  );

  const street = validateOptionalText(data.street, "La rue", 150);

  const streetNumber = validateOptionalText(
    data.streetNumber,
    "Le numéro de rue",
    30,
  );

  const postalCode = validateOptionalText(
    data.postalCode,
    "Le code postal",
    20,
  );

  const phone = validateOptionalText(data.phone, "Le numéro de téléphone", 30);

  const email =
    data.email === undefined || data.email === null || data.email === ""
      ? ""
      : validateEmail(data.email, "l'établissement");

  const logo = validateOptionalText(data.logo, "Le logo", 500);

  const coordinates = validateCoordinates(data.latitude, data.longitude);

  return {
    schoolName,
    address,
    country,
    countryCode,
    province,
    city,
    commune,
    neighborhood,
    street,
    streetNumber,
    postalCode,
    phone,
    email,
    logo,
    ...coordinates,
  };
};

// ==========================================
// PLATFORM REQUESTER VALIDATION
// ==========================================

const validatePlatformRequester = (
  req,
  permission = "platform.schools.create",
) => {
  const requester = req?.user;

  const isSuperAdmin =
    requester?.scope === "PLATFORM" &&
    Array.isArray(requester.roleCodes) &&
    requester.roleCodes.length === 1 &&
    requester.roleCodes.includes("SUPER_ADMIN") &&
    requester.schoolId === null &&
    requester.id;

  if (!isSuperAdmin) {
    const error = new Error(
      "Seul le SUPER_ADMIN de la plateforme est autorisé à effectuer cette opération.",
    );

    error.statusCode = 403;
    error.code = "PLATFORM_ACCESS_REQUIRED";

    throw error;
  }

  const hasPermission =
    Array.isArray(requester.permissions) &&
    requester.permissions.includes(permission);

  if (!hasPermission) {
    const error = new Error(`Permission insuffisante : ${permission}`);

    error.statusCode = 403;
    error.code = "INSUFFICIENT_PERMISSION";

    throw error;
  }
};
// ==========================================
// EMAIL VERIFICATION
// ==========================================

const checkExistingEmails = async (emails, session) => {
  const uniqueEmails = [...new Set(emails)];

  const existingUsers = await User.find({
    email: { $in: uniqueEmails },
  })
    .select("email")
    .session(session);

  if (existingUsers.length > 0) {
    const error = new Error(
      "Une ou plusieurs adresses e-mail sont déjà utilisées.",
    );

    error.statusCode = 409;
    error.code = "EMAIL_ALREADY_EXISTS";

    throw error;
  }
};

// ==========================================
// CREATE SCHOOL USER
// ==========================================
const createSchoolUser = async ({
  userId,
  schoolId,
  person,
  role,
  username,
  isPrimaryAdmin = false,
  isPrimaryPromoter = false,
  createdBy,
  session,
}) => {
  const internalSecret = crypto.randomBytes(48).toString("hex");
  const hashedPassword = await hashPassword(internalSecret);

  const [user] = await User.create(
    [
      {
        _id: userId,
        schoolId,
        name: person.name,
        email: normalizeEmail(person.email),
        nomUtilisateur: username,
        password: hashedPassword,

        roleIds: [role._id],
        roleId: role._id,
        role: role.code.toLowerCase(),

        isPrimaryAdmin,
        isPrimaryPromoter,

        accountStatus: "PENDING_ACTIVATION",
        isActive: false,
        mustChangePassword: true,
        emailVerifiedAt: null,
        preferredLanguage: "fr",

        createdBy,
      },
    ],
    { session },
  );

  return {
    user,
    credentials: {
      id: user._id,
      name: user.name,
      email: user.email,
      username: user.nomUtilisateur,
      role: role.code,
      accountStatus: user.accountStatus,
      isActive: user.isActive,
    },
  };
};

// ==========================================
// CREATE SCHOOL WITH ADMIN
// ==========================================
const createSchoolWithAdmin = async (data, req) => {
  validatePlatformRequester(req);

  const validatedData = validateSchoolData(data);

  const {
    schoolName,
    address,
    phone,
    email,
    logo,
    country,
    countryCode,
    province,
    city,
    commune,
    neighborhood,
    street,
    streetNumber,
    postalCode,
    latitude,
    longitude,
    languageModel,
    instructionLanguages,
    samePerson,
    admin,
    promoter,
  } = validatedData;

  if (samePerson) {
    const error = new Error(
      "L'ADMIN et le PROMOTER doivent être deux personnes distinctes.",
    );
    error.statusCode = 400;
    error.code = "DISTINCT_SCHOOL_RESPONSIBLES_REQUIRED";
    throw error;
  }

  const session = await mongoose.startSession();
  let result;

  try {
    await session.withTransaction(async () => {
      // 1. Récupération des rôles.
      const { adminRole, promoterRole } = await getRequiredRoles(session);

      // 2. Vérification du slug.
      const slug = generateSlug(schoolName);

      if (!slug) {
        throw new Error("Impossible de générer le slug de l'établissement.");
      }

      const existingSchool = await School.findOne({
        slug,
      }).session(session);

      if (existingSchool) {
        const error = new Error(
          "Un établissement portant un nom similaire existe déjà.",
        );
        error.statusCode = 409;
        error.code = "SCHOOL_SLUG_ALREADY_EXISTS";
        throw error;
      }

      // 3. Vérification de l'unicité globale des e-mails.
      await checkExistingEmails(
        [admin.email, promoter.email].map(normalizeEmail),
        session,
      );

      // 4. Pré-génération des identifiants.
      const schoolId = new mongoose.Types.ObjectId();
      const adminUserId = new mongoose.Types.ObjectId();
      const promoterUserId = new mongoose.Types.ObjectId();

      // 5. Génération du code unique de l'établissement.
      // Cette opération fait partie de la transaction MongoDB.
      const schoolSequence = await getNextSequence("SCHOOL:GLOBAL", session);

      const schoolCode = `ECO-${padSequence(schoolSequence, 6)}`;

      // 5. Génération des noms d'utilisateur.
      const adminUsername = await generateUniqueAdminUsername(
        schoolName,
        session,
      );

      const promoterUsername = await generateUniquePromoterUsername(
        schoolName,
        session,
      );

      // 6. Création de l'établissement.
      const [school] = await School.create(
        [
          {
            _id: schoolId,
            schoolCode,

            schoolName,
            slug,

            address,
            phone,
            email,
            logo,

            country,
            countryCode,
            province,
            city,
            commune,
            neighborhood,
            street,
            streetNumber,
            postalCode,

            latitude,
            longitude,

            languageModel,
            instructionLanguages,

            adminId: adminUserId,
            promoterId: promoterUserId,

            status: "PENDING_ACTIVATION",
            isInitialized: false,
            isActive: false,

            exempt: true,

            createdBy: req.user.id,
          },
        ],
        { session },
      );

      // 7. Création du compte ADMIN.
      const adminResult = await createSchoolUser({
        userId: adminUserId,
        schoolId,
        person: admin,
        role: adminRole,
        username: adminUsername,
        isPrimaryAdmin: true,
        createdBy: req.user.id,
        session,
      });

      // 8. Création du compte PROMOTER.
      const promoterResult = await createSchoolUser({
        userId: promoterUserId,
        schoolId,
        person: promoter,
        role: promoterRole,
        username: promoterUsername,
        isPrimaryPromoter: true,
        createdBy: req.user.id,
        session,
      });

      // ==========================================
      // 9. FINALISATION DE L'INITIALISATION
      // ==========================================

      school.isInitialized = true;
      school.initializedAt = new Date();
      school.initializedBy = req.user.id;

      await school.save({ session });

      // 10. Journalisation.
      await createAuditLog({
        req,
        module: "SCHOOLS",
        action: "CREATE",
        description: `Création de l'établissement ${school.schoolName}`,
        resourceType: "SCHOOL",
        resourceId: school._id,
        metadata: {
          schoolName: school.schoolName,
          schoolCode: school.schoolCode,
          slug: school.slug,
          languageModel,
          instructionLanguages,
          adminUserId,
          promoterUserId,
          adminUsername,
          promoterUsername,
        },
        session,
      });

      // 11. Préparation du résultat.
      result = {
        school: {
          id: school._id,
          schoolName: school.schoolName,
          schoolCode: school.schoolCode,
          slug: school.slug,
          languageModel: school.languageModel,
          instructionLanguages: school.instructionLanguages,
          status: school.status,
          isInitialized: school.isInitialized,
          isActive: school.isActive,
          exempt: school.exempt,
        },

        admin: adminResult.credentials,
        promoter: promoterResult.credentials,

        activation: {
          admin: null,
          promoter: null,
        },

        _activationUsers: {
          adminId: adminResult.user._id,
          promoterId: promoterResult.user._id,
        },
      };
    });

    // 12. Envoi des liens après validation de la transaction.
    const activationUsers = result._activationUsers;
    delete result._activationUsers;

    const sendActivation = async (userId) => {
      try {
        const activationResult = await issueActivationLink({
          userId,
          createdBy: req.user.id,
        });

        return {
          sent: true,
          expiresAt: activationResult?.expiresAt || null,
          development: activationResult?.development || null,
        };
      } catch (error) {
        console.error("Erreur d'envoi du lien d'activation :", error.message);

        return {
          sent: false,
          message: "Le lien d'activation n'a pas pu être envoyé.",
        };
      }
    };

    const [adminActivation, promoterActivation] = await Promise.all([
      sendActivation(activationUsers.adminId),
      sendActivation(activationUsers.promoterId),
    ]);

    result.activation = {
      admin: adminActivation,
      promoter: promoterActivation,
    };

    return result;
  } catch (error) {
    if (error.code === 11000) {
      const duplicateError = new Error(
        "Une ressource avec une valeur déjà utilisée existe.",
      );

      duplicateError.statusCode = 409;
      duplicateError.code = "DUPLICATE_RESOURCE";

      throw duplicateError;
    }

    throw error;
  } finally {
    await session.endSession();
  }
};

// ==========================================
// UPDATE SCHOOL
// ==========================================

const updateSchool = async (schoolId, data, req) => {
  validatePlatformRequester(req, "platform.schools.update");

  if (!mongoose.Types.ObjectId.isValid(schoolId)) {
    const error = new Error("L'identifiant de l'établissement est invalide.");

    error.statusCode = 400;
    error.code = "INVALID_SCHOOL_ID";

    throw error;
  }

  // Validation des données propres à l'établissement
  // sans exiger les informations ADMIN et PROMOTER.
  const validatedData = validateSchoolUpdateData(data);

  const {
    schoolName,
    address,
    phone,
    email,
    logo,
    country,
    countryCode,
    province,
    city,
    commune,
    neighborhood,
    street,
    streetNumber,
    postalCode,
    latitude,
    longitude,
  } = validatedData;

  const session = await mongoose.startSession();

  try {
    let updatedSchool;

    await session.withTransaction(async () => {
      const school = await School.findById(schoolId).session(session);

      if (!school) {
        const error = new Error("Établissement introuvable.");

        error.statusCode = 404;
        error.code = "SCHOOL_NOT_FOUND";

        throw error;
      }

      const newSlug = generateSlug(schoolName);

      const existingSchool = await School.findOne({
        _id: { $ne: school._id },
        slug: newSlug,
      }).session(session);

      if (existingSchool) {
        const error = new Error(
          "Un autre établissement utilise déjà un nom similaire.",
        );

        error.statusCode = 409;
        error.code = "SCHOOL_SLUG_ALREADY_EXISTS";

        throw error;
      }

      const oldValues = {
        schoolName: school.schoolName,
        slug: school.slug,
        address: school.address,
        email: school.email,
      };

      school.schoolName = schoolName;
      school.slug = newSlug;

      school.address = address;
      school.phone = phone;
      school.email = email;
      school.logo = logo;

      school.country = country;
      school.countryCode = countryCode;
      school.province = province;
      school.city = city;
      school.commune = commune;
      school.neighborhood = neighborhood;
      school.street = street;
      school.streetNumber = streetNumber;
      school.postalCode = postalCode;

      school.latitude = latitude;
      school.longitude = longitude;

      school.updatedBy = req.user.id;

      await school.save({ session });

      await createAuditLog({
        req,
        module: "SCHOOLS",
        action: "UPDATE",
        description: `Modification de l'établissement ${school.schoolName}`,
        resourceType: "SCHOOL",
        resourceId: school._id,
        metadata: {
          oldValues,
          newValues: {
            schoolName: school.schoolName,
            slug: school.slug,
            address: school.address,
            email: school.email,
          },
        },
        session,
      });

      updatedSchool = {
        id: school._id,
        schoolName: school.schoolName,
        slug: school.slug,
        address: school.address,
        phone: school.phone,
        email: school.email,
        logo: school.logo,
        country: school.country,
        countryCode: school.countryCode,
        province: school.province,
        city: school.city,
        commune: school.commune,
        neighborhood: school.neighborhood,
        street: school.street,
        streetNumber: school.streetNumber,
        postalCode: school.postalCode,
        latitude: school.latitude,
        longitude: school.longitude,
        isActive: school.isActive,
        exempt: school.exempt,
      };
    });

    return updatedSchool;
  } catch (error) {
    if (error.code === 11000) {
      const duplicateError = new Error(
        "Une ressource avec une valeur déjà utilisée existe.",
      );

      duplicateError.statusCode = 409;
      duplicateError.code = "DUPLICATE_RESOURCE";

      throw duplicateError;
    }

    throw error;
  } finally {
    await session.endSession();
  }
};

// ==========================================
// UPDATE SCHOOL STATUS
// ==========================================


const updateSchoolStatus = async (schoolId, isActive, req) => {
  const permission = isActive
    ? "platform.schools.activate"
    : "platform.schools.disable";

  validatePlatformRequester(req, permission);

  if (!mongoose.Types.ObjectId.isValid(schoolId)) {
    const error = new Error("L'identifiant de l'établissement est invalide.");
    error.statusCode = 400;
    error.code = "INVALID_SCHOOL_ID";
    throw error;
  }

  if (typeof isActive !== "boolean") {
    const error = new Error(
      "Le statut de l'établissement doit être un booléen."
    );
    error.statusCode = 400;
    error.code = "INVALID_SCHOOL_STATUS";
    throw error;
  }

  const session = await mongoose.startSession();

  try {
    let result;

    await session.withTransaction(async () => {
      const school = await School.findById(schoolId).session(session);

      if (!school) {
        const error = new Error("Établissement introuvable.");
        error.statusCode = 404;
        error.code = "SCHOOL_NOT_FOUND";
        throw error;
      }

      const targetStatus = isActive ? "ACTIVE" : "INACTIVE";

      if (
        school.status === targetStatus &&
        school.isActive === isActive
      ) {
        const error = new Error(
          isActive
            ? "Cet établissement est déjà actif."
            : "Cet établissement est déjà désactivé."
        );

        error.statusCode = 409;
        error.code = "SCHOOL_STATUS_UNCHANGED";
        throw error;
      }

      // Un établissement doit être initialisé avant activation.
      if (isActive && !school.isInitialized) {
        const error = new Error(
          "L'établissement doit être initialisé avant son activation."
        );

        error.statusCode = 400;
        error.code = "SCHOOL_NOT_INITIALIZED";
        throw error;
      }

      const previousStatus = school.status;
      const now = new Date();

      // Le statut est la source de vérité.
      // Le modèle School synchronisera automatiquement isActive.
      school.status = targetStatus;
      school.updatedBy = req.user.id;

      if (isActive) {
        school.activatedAt = now;
        school.activatedBy = req.user.id;

        school.disabledAt = null;
        school.disabledBy = null;
        school.disabledReason = null;
      } else {
        school.disabledAt = now;
        school.disabledBy = req.user.id;
      }

      await school.save({ session });

      // Révoquer toutes les sessions de l'établissement.
      if (!isActive) {
        await revokeAllSchoolSessions(school._id, session);
      }

      await createAuditLog({
        req,
        module: "SCHOOLS",
        action: isActive ? "ACTIVATE" : "DEACTIVATE",
        description: isActive
          ? `Activation de l'établissement ${school.schoolName}`
          : `Désactivation de l'établissement ${school.schoolName}`,
        resourceType: "SCHOOL",
        resourceId: school._id,
        metadata: {
          schoolName: school.schoolName,
          previousStatus,
          newStatus: school.status,
        },
        session,
      });

      result = {
        id: school._id,
        schoolName: school.schoolName,
        status: school.status,
        isActive: school.isActive,
        activatedAt: school.activatedAt,
        activatedBy: school.activatedBy,
        disabledAt: school.disabledAt,
        disabledBy: school.disabledBy,
      };
    });

    return result;
  } finally {
    await session.endSession();
  }
};


// ==========================================
// EXPORTS
// ==========================================

module.exports = {
  createSchoolWithAdmin,
  updateSchool,
  updateSchoolStatus,
};
