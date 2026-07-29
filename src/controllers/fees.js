const Fees = require("../models/fees");
const asyncHandler = require("express-async-handler");

// CREATE FEES
const createFees = asyncHandler(async (req, res) => {
  try {
    // 🔐 AUTH CHECK
    if (req.user.role !== "admin") {
      return res.status(403).json({
        success: false,
        message: "Vous n'êtes pas autorisé",
      });
    }

    const {
      cycleId,
      yearId,
      registerFee,
      tuitionFee,
    } = req.body;

    // 📌 VALIDATION BASIC
    if (
      !cycleId ||
      !yearId ||
      registerFee === undefined ||
      tuitionFee === undefined
    ) {
      return res.status(400).json({
        success: false,
        message: "Champs obligatoires manquants",
      });
    }

    const baseAmount = Number(registerFee);
    const tuitionAmount = Number(tuitionFee);

    if (isNaN(baseAmount) || baseAmount <= 0) {
      return res.status(400).json({
        success: false,
        message: "Frais d'inscription invalide",
      });
    }

    if (isNaN(tuitionAmount) || tuitionAmount < 0) {
      return res.status(400).json({
        success: false,
        message: "Frais scolaires invalides",
      });
    }

    // 💰 LOGIQUE MÉTIER
    const SYSTEM_FEE = 5;

    const systemFee = SYSTEM_FEE;

    const registerTotal = baseAmount + systemFee;

    // Total général demandé à l'élève
    const total = registerTotal + tuitionAmount;

    // 📌 Rechercher les frais en cours du même cycle
    const feesOngoing = await Fees.findOne({
      schoolId: req.user.schoolId,
      cycleId,
      status: "ONGOING",
    });

    // Archiver l'ancien s'il existe
    if (feesOngoing) {
      await Fees.findByIdAndUpdate(
        feesOngoing._id,
        { status: "ANTERIOR" }
      );
    }

    // 💾 SAVE
    const fees = await Fees.create({
      schoolId: req.user.schoolId,
      cycleId,
      yearId,

      registerFee: baseAmount,
      systemFee,
      registerTotal,

      tuitionFee: tuitionAmount,

      total,

      status: "ONGOING",
    });

    return res.status(201).json({
      success: true,
      message: "Frais enregistrés avec succès",
      data: fees,
    });

  } catch (error) {
    console.error("ERREUR createFees :", error);

    return res.status(500).json({
      success: false,
      message: error.message,
    });
  }
})

const getAllFees = asyncHandler(async (req, res) => {
  try {
    const fees = await Fees.find({schoolId: req.user.schoolId,}).populate({
        path: "cycleId",
        select: "name",
      })
      .populate({
        path: "yearId",
        select: "year",
      }).sort({ createdAt: -1 });

    res.status(200).json({
      success: true,
      data: fees,
    });

  } catch (e) {
    res.status(500).json({
      success: false,
      message: e.message,
    });
  }
});

/* const getAllFees = asyncHandler(async (req, res) => {
  try {
    const fees = await Fees.find({
      cycleId: req.params.id,
      schoolId: req.user.schoolId,
    }).sort({ createdAt: -1 });

    res.status(200).json({
      success: true,
      data: fees,
    });

  } catch (e) {
    res.status(500).json({
      success: false,
      message: e.message,
    });
  }
}); */



module.exports = { createFees, getAllFees };