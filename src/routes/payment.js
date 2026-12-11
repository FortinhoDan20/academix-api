
const express = require("express");

const { auth, authorizePermission } = require("../middleware/authMiddleware");

const {
  createPayment,
  getAllPayments,
  getCurrentPayments,
  getPaymentStatsByYear,
  getPaymentById,
  getStudentPaymentHistory,
  verifyReceipt,
} = require("../controllers/payment");

const router = express.Router();

// =====================================================
// CREATE PAYMENT
// =====================================================

router.post(
  "/",
  auth,
  authorizePermission("payments.create"),
  createPayment
);

// =====================================================
// PAYMENT LISTS
// Les routes statiques doivent précéder /:paymentId
// =====================================================

router.get(
  "/all",
  auth,
  authorizePermission("payments.read"),
  getAllPayments
);

// =====================================================
// PAYMENT STATISTICS BY SCHOOL YEAR
// =====================================================

router.get(
  "/stats/by-year",
  auth,
  authorizePermission("payments.read"),
  getPaymentStatsByYear
);

router.get(
  "/current",
  auth,
  authorizePermission("payments.read"),
  getCurrentPayments
);

// =====================================================
// PAYMENT HISTORY BY REGISTRATION
// =====================================================

router.get(
  "/register/:registerId/history",
  auth,
  authorizePermission("payments.read"),
  getStudentPaymentHistory
);

// Vérification publique d'un reçu

router.get("/:paymentId/verify", verifyReceipt);

// =====================================================
// PAYMENT DETAILS
// =====================================================

router.get(
  "/:paymentId",
  auth,
  authorizePermission("payments.read"),
  getPaymentById
);



module.exports = router;
