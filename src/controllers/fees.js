
const feesService = require("../services/feesService");

// Création d'une grille tarifaire
const createFees = async (req, res) => {
  try {
    const data = await feesService.createFees(
      req.user.schoolId,
      req.body,
      req.user.userId || req.user._id
    );

    return res.status(201).json({
      error: false,
      message: "Grille tarifaire créée avec succès.",
      data,
    });
  } catch (error) {
    return res.status(error.status || 500).json({
      error: true,
      message: error.message || "Erreur lors de la création des frais.",
    });
  }
};

// Liste des grilles tarifaires
const getAllFees = async (req, res) => {
  try {
    const data = await feesService.getAllFees(
      req.user.schoolId,
      req.query
    );

    return res.status(200).json({
      error: false,
      count: data.length,
      data,
    });
  } catch (error) {
    return res.status(error.status || 500).json({
      error: true,
      message: error.message || "Erreur lors de la récupération des frais.",
    });
  }
};

// Récupération d'une grille tarifaire par ID
const getFeesById = async (req, res) => {
  try {
    const data = await feesService.getFeesById(
      req.user.schoolId,
      req.params.id
    );

    return res.status(200).json({
      error: false,
      data,
    });
  } catch (error) {
    return res.status(error.status || 500).json({
      error: true,
      message: error.message || "Erreur lors de la récupération de la grille tarifaire.",
    });
  }
};

// Récupération des frais par cycle et année scolaire
const getFeesByCycle = async (req, res) => {
  try {
    const data = await feesService.getFeesByCycle(
      req.user.schoolId,
      req.params.cycleId,
      req.params.yearId
    );

    return res.status(200).json({
      error: false,
      data,
    });
  } catch (error) {
    return res.status(error.status || 500).json({
      error: true,
      message: error.message || "Erreur lors de la récupération des frais.",
    });
  }
};

// Modification d'une grille tarifaire
const updateFees = async (req, res) => {
  try {
    const data = await feesService.updateFees(
      req.user.schoolId,
      req.params.id,
      req.body,
      req.user.userId || req.user._id
    );

    return res.status(200).json({
      error: false,
      message: "Grille tarifaire modifiée avec succès.",
      data,
    });
  } catch (error) {
    return res.status(error.status || 500).json({
      error: true,
      message: error.message || "Erreur lors de la modification des frais.",
    });
  }
};

// Archivage d'une grille tarifaire
const archiveFees = async (req, res) => {
  try {
    const data = await feesService.archiveFees(
      req.user.schoolId,
      req.params.id,
      req.user.userId || req.user._id
    );

    return res.status(200).json({
      error: false,
      message: "Grille tarifaire archivée avec succès.",
      data,
    });
  } catch (error) {
    return res.status(error.status || 500).json({
      error: true,
      message: error.message || "Erreur lors de l'archivage des frais.",
    });
  }
};

module.exports = {
  createFees,
  getAllFees,
  getFeesById,
  getFeesByCycle,
  updateFees,
  archiveFees,
};
