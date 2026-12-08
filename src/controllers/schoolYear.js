
const asyncHandler = require("express-async-handler");
const mongoose = require("mongoose");

const SchoolYear = require("../models/schoolYear");

/**
 * Créer une nouvelle année scolaire.
 *
 * Règles :
 * - Format obligatoire : YYYY-YYYY
 * - Les deux années doivent être consécutives.
 * - Une année scolaire ne peut exister qu'une seule fois.
 * - La nouvelle année devient automatiquement l'année courante.
 * - L'ancienne année courante est automatiquement désactivée.
 * - Opération réservée au SUPER_ADMIN.
 */
const addYear = asyncHandler(async (req, res) => {
  const { year } = req.body;

  // 1. Vérification du format
  if (typeof year !== "string" || !/^\d{4}-\d{4}$/.test(year.trim())) {
    return res.status(400).json({
      error: true,
      message: "Le format de l'année scolaire doit être YYYY-YYYY.",
    });
  }

  const normalizedYear = year.trim();
  const [startYear, endYear] = normalizedYear.split("-").map(Number);

  // 2. Vérification de la succession des années
  if (endYear !== startYear + 1) {
    return res.status(400).json({
      error: true,
      message: "L'année scolaire doit couvrir deux années consécutives.",
    });
  }

  // 3. Vérification de l'utilisateur connecté
  if (!req.user || !req.user._id) {
    return res.status(401).json({
      error: true,
      message: "Utilisateur non authentifié.",
    });
  }

  let session;

  try {
    session = await mongoose.startSession();

    let createdYear;

    // 4. Exécution atomique de l'opération
    await session.withTransaction(async () => {
      // Vérifier si l'année existe déjà
      const existingYear = await SchoolYear.findOne({
        year: normalizedYear,
      }).session(session);

      if (existingYear) {
        const error = new Error(
          "Cette année scolaire existe déjà sur la plateforme."
        );
        error.statusCode = 409;
        throw error;
      }

      // Désactiver l'ancienne année courante
      await SchoolYear.updateMany(
        { current: true },
        {
          $set: {
            current: false,
            updatedBy: req.user._id,
          },
        },
        { session }
      );

      // Créer la nouvelle année courante
      const [newYear] = await SchoolYear.create(
        [
          {
            year: normalizedYear,
            current: true,
            createdBy: req.user._id,
          },
        ],
        { session }
      );

      createdYear = newYear;
    });

    return res.status(201).json({
      error: false,
      message:
        "L'année scolaire a été créée et définie comme année en cours.",
      data: createdYear,
    });
  } catch (error) {
    // Gestion des doublons MongoDB
    if (error.code === 11000) {
      const duplicatedField = Object.keys(error.keyPattern || {})[0];

      if (duplicatedField === "year") {
        return res.status(409).json({
          error: true,
          message: "Cette année scolaire existe déjà sur la plateforme.",
        });
      }

      return res.status(409).json({
        error: true,
        message:
          "Une contrainte d'unicité empêche la création de cette année scolaire.",
      });
    }

    // Erreurs métier
    if (error.statusCode) {
      return res.status(error.statusCode).json({
        error: true,
        message: error.message,
      });
    }

    console.error("Erreur addYear :", error);

    return res.status(500).json({
      error: true,
      message: "Erreur lors de la création de l'année scolaire.",
    });
  } finally {
    if (session) {
      await session.endSession();
    }
  }
});

/**
 * Récupérer toutes les années scolaires.
 *
 * Accessible à tous les utilisateurs authentifiés.
 */
const getAllYears = asyncHandler(async (req, res) => {
  const years = await SchoolYear.find()
    .sort({ year: -1 })
    .lean();

  return res.status(200).json({
    error: false,
    count: years.length,
    data: years,
  });
});

module.exports = {
  addYear,
  getAllYears,
};
