
const express = require('express');
const register = require('../controllers/register');
const {
  auth,
  authorizePermission
} = require('../middleware/authMiddleware');

const router = express.Router();

// =====================================================
// GET ALL REGISTRATIONS
// =====================================================

// Toutes les inscriptions
router.get(
  '/all',
  auth,
  authorizePermission('registrations.read'),
  register.getAllRegistrations
);

// =====================================================
// REGISTRATION STATISTICS
// =====================================================

// Statistiques générales des inscriptions
router.get(
  '/stats',
  auth,
  authorizePermission('registrations.read'),
  register.getRegistrationStats
);

// Statistiques comparatives des inscriptions par année scolaire
router.get(
  '/stats/by-year',
  auth,
  authorizePermission('registrations.read'),
  register.getRegistrationStatsByYear
);

// =====================================================
// REGISTRATIONS BY STUDENT / CLASS
// =====================================================

// Inscriptions d'un étudiant
router.get(
  '/student/:studentId',
  auth,
  authorizePermission('registrations.read'),
  register.getRegistrationsByStudent
);

// Inscriptions d'une classe
router.get(
  '/class-group/:classGroupId',
  auth,
  authorizePermission('registrations.read'),
  register.getRegistrationsByClassGroup
);

// =====================================================
// CREATE REGISTRATION
// =====================================================

// Créer une inscription
router.post(
  '/',
  auth,
  authorizePermission('registrations.create'),
  register.createRegistration
);

// =====================================================
// UPDATE REGISTRATION
// =====================================================

// Modifier une inscription
router.put(
  '/:registrationId',
  auth,
  authorizePermission('registrations.update'),
  register.updateRegistration
);

// =====================================================
// REGISTRATION FEES
// =====================================================

// Inscriptions dont les frais d'inscription ne sont pas payés
router.get(
  '/no-registration-fee-paid',
  auth,
  authorizePermission('registrations.read'),
  register.getRegistersNoFeePaid
);

// =====================================================
// REGISTRATION DETAILS
// =====================================================

// Détails d'une inscription
router.get(
  '/:registrationId',
  auth,
  authorizePermission('registrations.read'),
  register.getRegistrationById
);

// =====================================================
// REGISTRATION STATUS MANAGEMENT
// =====================================================

// Suspendre une inscription
router.patch(
  '/:registrationId/suspend',
  auth,
  authorizePermission('registrations.suspend'),
  register.suspendRegistration
);

// Réactiver une inscription
router.patch(
  '/:registrationId/reactivate',
  auth,
  authorizePermission('registrations.reactivate'),
  register.reactivateRegistration
);

// Annuler une inscription
router.patch(
  '/:registrationId/cancel',
  auth,
  authorizePermission('registrations.cancel'),
  register.cancelRegistration
);

// Terminer une inscription
router.patch(
  '/:registrationId/complete',
  auth,
  authorizePermission('registrations.complete'),
  register.completeRegistration
);

module.exports = router;
