const asyncHandler = require("express-async-handler");
const paymentService = require("../services/paymentService");

// =====================================================
// CREATE PAYMENT
// =====================================================

const createPayment = asyncHandler(async (req, res) => {
  const {
    registerId,
    amountPaid,
    feeType,
    paymentMode,
    month,
    tranche,
  } = req.body;

  const payment = await paymentService.createPayment({
    schoolId: req.user.schoolId,
    cashierId: req.user._id || req.user.id,
    registerId,
    amountPaid,
    feeType,
    paymentMode,
    month,
    tranche,
  });

  return res.status(201).json({
    success: true,
    message: "Paiement enregistré avec succès.",
    data: payment,
  });
});

// =====================================================
// GET ALL PAYMENTS
// =====================================================

const getAllPayments = asyncHandler(async (req, res) => {
  const filters = {
    feeType: req.query.feeType,
    registerId: req.query.registerId,
    yearId: req.query.yearId,
  };

  const payments = await paymentService.getAllPayments({
    schoolId: req.user.schoolId,
    filters,
  });

  return res.status(200).json({
    success: true,
    count: payments.length,
    data: payments,
  });
});

// =====================================================
// GET CURRENT YEAR PAYMENTS
// =====================================================

const getCurrentPayments = asyncHandler(async (req, res) => {
  const payments = await paymentService.getCurrentPayments({
    schoolId: req.user.schoolId,
  });

  return res.status(200).json({
    success: true,
    count: payments.length,
    data: payments,
  });
});


 // =====================================================
 // GET PAYMENT STATISTICS BY SCHOOL YEAR
 // =====================================================

const getPaymentStatsByYear = asyncHandler(async (req, res) => {
  const schoolId = req.user?.schoolId;

  if (!schoolId) {
    return res.status(403).json({
      success: false,
      message: "Accès refusé : établissement non identifié.",
    });
  }

  const { fromYear, toYear } = req.query;

  const stats = await paymentService.getPaymentStatsByYear({
    schoolId,
    fromYear,
    toYear,
  });

  return res.status(200).json({
    success: true,
    message:
      "Statistiques comparatives des paiements récupérées avec succès.",
    data: stats,
  });
});


// =====================================================
// GET PAYMENT DETAILS
// =====================================================

const getPaymentById = asyncHandler(async (req, res) => {
  const payment = await paymentService.getPaymentById({
    paymentId: req.params.paymentId,
    schoolId: req.user.schoolId,
  });

  return res.status(200).json({
    success: true,
    data: payment,
  });
});

// =====================================================
// GET  VERIFY PAYMENT DETAILS
// =====================================================

const verifyReceipt = asyncHandler(async (req, res) => {

  const payment = await paymentService.verifyPayment({
    paymentId: req.params.paymentId,
  });

  return res.status(200).json({
    success: true,
    message: "Reçu vérifié avec succès.",
    data: payment,
  });
});

// =====================================================
// GET STUDENT PAYMENT HISTORY
// =====================================================

const getStudentPaymentHistory = asyncHandler(async (req, res) => {
  const history = await paymentService.getStudentPaymentHistory({
    registerId: req.params.registerId,
    schoolId: req.user.schoolId,
  });

  return res.status(200).json({
    success: true,
    data: history,
  });
});

module.exports = {
  createPayment,
  getAllPayments,
  getCurrentPayments,
  getPaymentById,
  getStudentPaymentHistory,
  verifyReceipt,
  getPaymentStatsByYear
};