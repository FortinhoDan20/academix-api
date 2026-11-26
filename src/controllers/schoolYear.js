const asyncHandler = require("express-async-handler");

const mongoose = require("mongoose");
const Year = require("../models/schoolYear");



const addYear = asyncHandler(async (req, res) => {
  const { year } = req.body;

  // 1. Validation du format
  if (typeof year !== "string" || !/^\d{4}-\d{4}$/.test(year.trim())) {
    return res.status(400).json({
      error: true,
      message: "Le format de l'année scolaire doit être YYYY-YYYY.",
    });
  }

  const normalizedYear = year.trim();
  const [startYear, endYear] = normalizedYear.split("-").map(Number);

  if (endYear !== startYear + 1) {
    return res.status(400).json({
      error: true,
      message: "L'année scolaire doit couvrir deux années consécutives.",
    });
  }

  const session = await mongoose.startSession();

  try {
    let createdYear;

    await session.withTransaction(async () => {
      // 2. Vérifier si l'année existe déjà
      const existingYear = await Year.findOne({
        year: normalizedYear,
      }).session(session);

      if (existingYear) {
        const error = new Error(
          "Cette année scolaire existe déjà sur la plateforme."
        );
        error.statusCode = 409;
        throw error;
      }

      // 3. Désactiver l'ancienne année en cours
      await Year.updateMany(
        { current: true },
        {
          $set: {
            current: false,
            updatedBy: req.user._id,
          },
        },
        { session }
      );

      // 4. Créer la nouvelle année en cours
      const [newYear] = await Year.create(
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
      message: "L'année scolaire a été créée et définie comme année en cours.",
      data: createdYear,
    });

  } catch (error) {
    if (error.code === 11000) {
      return res.status(409).json({
        error: true,
        message: "Cette année scolaire existe déjà ou une autre année est en cours.",
      });
    }

    return res.status(error.statusCode || 500).json({
      error: true,
      message: error.statusCode
        ? error.message
        : "Erreur lors de la création de l'année scolaire.",
    });

  } finally {
    await session.endSession();
  }
});

 const getAllYears = asyncHandler(async(req, res) => {

    try {
        const years = await Year.find().sort({ year: -1})

        res.status(200).json({
            error: false,
            data: years
        })
    } catch (e) {
        res.status(500).json({
            error: true,
            message: e.message
        })
    }
}) 

module.exports = {  addYear, getAllYears }