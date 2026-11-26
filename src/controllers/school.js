
const mongoose = require("mongoose");

const School = require("../models/school");

const {
  createSchoolWithAdmin,
  updateSchool: updateSchoolService,
  updateSchoolStatus: updateSchoolStatusService,
} = require("../services/schoolService");

// ==========================================
// CONFIGURATION
// ==========================================

const DEFAULT_PAGE = 1;
const DEFAULT_LIMIT = 20;
const MAX_LIMIT = 100;

const ALLOWED_SORT_FIELDS = [
  "createdAt",
  "updatedAt",
  "schoolName",
  "city",
];

// ==========================================
// CHAMPS AUTORISÉS À LA CONSULTATION
// ==========================================

const SCHOOL_FIELDS = [
  "schoolName",
  "slug",
  "email",
  "phone",
  "logo",
  "address",
  "country",
  "countryCode",
  "province",
  "city",
  "commune",
  "neighborhood",
  "street",
  "streetNumber",
  "postalCode",
  "latitude",
  "longitude",
  "exempt",
  "isActive",

  // Traçabilité activation / désactivation
  "activatedAt",
  "activatedBy",
  "disabledAt",
  "disabledBy",
  "disabledReason",

  // Traçabilité générale
  "createdBy",
  "updatedBy",
  "createdAt",
  "updatedAt",
].join(" ");

// ==========================================
// GESTION CENTRALISÉE DES ERREURS
// ==========================================

const handleControllerError = (
  res,
  error,
  defaultCode,
  defaultMessage
) => {
  console.error(`[${defaultCode}]`, error);

  let statusCode = Number(error.statusCode) || 500;

  if (error.code === 11000) {
    statusCode = 409;

    return res.status(statusCode).json({
      success: false,
      code: "DUPLICATE_RESOURCE",
      message: "Cette information existe déjà.",
    });
  }

  if (statusCode < 400 || statusCode > 599) {
    statusCode = 500;
  }

  return res.status(statusCode).json({
    success: false,
    code: error.code || defaultCode,
    message:
      statusCode >= 500
        ? defaultMessage
        : error.message,
  });
};

// ==========================================
// VALIDATION DES IDENTIFIANTS
// ==========================================

const validateSchoolId = (id, res) => {
  if (!mongoose.isValidObjectId(id)) {
    res.status(400).json({
      success: false,
      code: "INVALID_SCHOOL_ID",
      message: "Identifiant de l'établissement invalide.",
    });

    return false;
  }

  return true;
};

// ==========================================
// VALIDATION DU CORPS DE LA REQUÊTE
// ==========================================

const validateRequestBody = (body, res) => {
  if (
    !body ||
    typeof body !== "object" ||
    Array.isArray(body)
  ) {
    res.status(400).json({
      success: false,
      code: "INVALID_REQUEST_BODY",
      message: "Les données envoyées sont invalides.",
    });

    return false;
  }

  return true;
};

// ==========================================
// OUTILS DE VALIDATION DES PARAMÈTRES
// ==========================================

const parsePositiveInteger = (value, defaultValue) => {
  if (value === undefined) {
    return defaultValue;
  }

  if (!/^\d+$/.test(String(value))) {
    return null;
  }

  const parsedValue = Number(value);

  if (
    !Number.isSafeInteger(parsedValue) ||
    parsedValue < 1
  ) {
    return null;
  }

  return parsedValue;
};

// Protection des recherches par expression régulière
const escapeRegex = (value) => {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
};  
// ==========================================
// CRÉATION D'UN ÉTABLISSEMENT
// ==========================================

const createSchool = async (req, res) => {
  try {
    if (!validateRequestBody(req.body, res)) return;

    const result = await createSchoolWithAdmin(
      req.body,
      req
    );

    return res.status(201).json({
      success: true,
      message:
        "Établissement et comptes initiaux créés avec succès.",
      data: result,
    });
  } catch (error) {
    return handleControllerError(
      res,
      error,
      "SCHOOL_CREATION_FAILED",
      "Erreur interne lors de la création de l'établissement."
    );
  }
};

// ==========================================
// RÉCUPÉRATION DE TOUS LES ÉTABLISSEMENTS
// AVEC PAGINATION, RECHERCHE ET FILTRES
// ==========================================

const getAllSchools = async (req, res) => {
  try {
    const {
      page: pageParam,
      limit: limitParam,
      search,
      isActive,
      sortBy,
      order,
    } = req.query;

    // Pagination
    const page = parsePositiveInteger(
      pageParam,
      DEFAULT_PAGE
    );

    const requestedLimit = parsePositiveInteger(
      limitParam,
      DEFAULT_LIMIT
    );

    if (page === null || requestedLimit === null) {
      return res.status(400).json({
        success: false,
        code: "INVALID_PAGINATION",
        message:
          "Les paramètres page et limit doivent être des entiers positifs.",
      });
    }

    const limit = Math.min(requestedLimit, MAX_LIMIT);

    // Recherche
    if (
      search !== undefined &&
      typeof search !== "string"
    ) {
      return res.status(400).json({
        success: false,
        code: "INVALID_SEARCH",
        message: "Le paramètre search est invalide.",
      });
    }

    const searchTerm = (search || "").trim();

    if (searchTerm.length > 100) {
      return res.status(400).json({
        success: false,
        code: "SEARCH_TOO_LONG",
        message:
          "La recherche ne peut pas dépasser 100 caractères.",
      });
    }

    // Construction du filtre MongoDB
    const filter = {};

    if (searchTerm) {
      const safeSearch = escapeRegex(searchTerm);

      const searchRegex = new RegExp(
        safeSearch,
        "i"
      );

      filter.$or = [
        { schoolName: searchRegex },
        { city: searchRegex },
        { province: searchRegex },
        { country: searchRegex },
      ];
    }

    // Filtrage par statut
    if (isActive !== undefined) {
      if (
        isActive !== "true" &&
        isActive !== "false"
      ) {
        return res.status(400).json({
          success: false,
          code: "INVALID_SCHOOL_STATUS",
          message:
            "Le paramètre isActive doit être true ou false.",
        });
      }

      filter.isActive = isActive === "true";
    }

    // Tri contrôlé
    const selectedSortField =
      sortBy || "createdAt";

    if (!ALLOWED_SORT_FIELDS.includes(selectedSortField)) {
      return res.status(400).json({
        success: false,
        code: "INVALID_SORT_FIELD",
        message: "Champ de tri non autorisé.",
      });
    }

    const sortOrder = order || "desc";

    if (
      sortOrder !== "asc" &&
      sortOrder !== "desc"
    ) {
      return res.status(400).json({
        success: false,
        code: "INVALID_SORT_ORDER",
        message: "Ordre de tri invalide.",
      });
    }

    const sort = {
      [selectedSortField]:
        sortOrder === "asc" ? 1 : -1,
    };

    // Calcul de la pagination
    const skip = (page - 1) * limit;

    if (!Number.isSafeInteger(skip)) {
      return res.status(400).json({
        success: false,
        code: "INVALID_PAGINATION",
        message: "Page demandée trop élevée.",
      });
    }

    // Exécution des requêtes
    const [schools, total] = await Promise.all([
      School.find(filter)
        .select(SCHOOL_FIELDS)
        .sort(sort)
        .skip(skip)
        .limit(limit)
        .lean(),

      School.countDocuments(filter),
    ]);

    const totalPages = Math.ceil(total / limit);

    return res.status(200).json({
      success: true,
      message: "Liste des établissements récupérée.",
      data: schools,
      meta: {
        page,
        limit,
        total,
        totalPages,
        hasNextPage: page < totalPages,
        hasPreviousPage: page > 1,
      },
    });
  } catch (error) {
    return handleControllerError(
      res,
      error,
      "SCHOOLS_FETCH_FAILED",
      "Erreur lors de la récupération des établissements."
    );
  }
};

// ==========================================
// RÉCUPÉRATION D'UN ÉTABLISSEMENT
// ==========================================

const getSchool = async (req, res) => {
  try {
    const { id } = req.params;

    if (!validateSchoolId(id, res)) return;

    const school = await School.findById(id)
      .select(SCHOOL_FIELDS)
      .lean();

    if (!school) {
      return res.status(404).json({
        success: false,
        code: "SCHOOL_NOT_FOUND",
        message: "Établissement introuvable.",
      });
    }

    return res.status(200).json({
      success: true,
      data: school,
    });
  } catch (error) {
    return handleControllerError(
      res,
      error,
      "SCHOOL_FETCH_FAILED",
      "Erreur lors de la récupération de l'établissement."
    );
  }
};

// ==========================================
// MODIFICATION D'UN ÉTABLISSEMENT
// ==========================================

const updateSchool = async (req, res) => {
  try {
    const { id } = req.params;

    if (!validateSchoolId(id, res)) return;

    if (!validateRequestBody(req.body, res)) return;

    const result = await updateSchoolService(
      id,
      req.body,
      req
    );

    return res.status(200).json({
      success: true,
      message: "Établissement modifié avec succès.",
      data: result,
    });
  } catch (error) {
    return handleControllerError(
      res,
      error,
      "SCHOOL_UPDATE_FAILED",
      "Erreur interne lors de la modification de l'établissement."
    );
  }
};

// ==========================================
// ACTIVATION D'UN ÉTABLISSEMENT
// ==========================================

const activateSchool = async (req, res) => {
  try {
    const { id } = req.params;

    if (!validateSchoolId(id, res)) return;

    const result = await updateSchoolStatusService(
      id,
      true,
      req
    );

    return res.status(200).json({
      success: true,
      message: "Établissement activé avec succès.",
      data: result,
    });
  } catch (error) {
    return handleControllerError(
      res,
      error,
      "SCHOOL_ACTIVATION_FAILED",
      "Erreur interne lors de l'activation de l'établissement."
    );
  }
};

// ==========================================
// DÉSACTIVATION D'UN ÉTABLISSEMENT
// ==========================================

const disableSchool = async (req, res) => {
  try {
    const { id } = req.params;

    if (!validateSchoolId(id, res)) return;

    const result = await updateSchoolStatusService(
      id,
      false,
      req
    );

    return res.status(200).json({
      success: true,
      message: "Établissement désactivé avec succès.",
      data: result,
    });
  } catch (error) {
    return handleControllerError(
      res,
      error,
      "SCHOOL_DEACTIVATION_FAILED",
      "Erreur interne lors de la désactivation de l'établissement."
    );
  }
};

// ==========================================
// EXPORTS
// ==========================================

module.exports = {
  createSchool,
  getAllSchools,
  getSchool,
  updateSchool,
  activateSchool,
  disableSchool,
};
