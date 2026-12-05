
const express = require('express')
const register = require('../controllers/register')
const { auth, authorizePermission } = require('../middleware/authMiddleware')

const router = express.Router()

// Toutes les inscriptions
router.get(
  '/all',
  auth,
  authorizePermission('registrations.read'),
  register.getAllRegistrations
)

// Statistiques des inscriptions
router.get(
  '/stats',
  auth,
  authorizePermission('registrations.read'),
  register.getRegistrationStats
)

// Inscriptions d'un étudiant
router.get(
  '/student/:studentId',
  auth,
  authorizePermission('registrations.read'),
  register.getRegistrationsByStudent
)

// Inscriptions d'une classe
router.get(
  '/class-group/:classGroupId',
  auth,
  authorizePermission('registrations.read'),
  register.getRegistrationsByClassGroup
)

// Créer une inscription
router.post(
  '/',
  auth,
  authorizePermission('registrations.create'),
  register.createRegistration
)

// Modifier une inscription
router.put(
  '/:registrationId',
  auth,
  authorizePermission('registrations.update'),
  register.updateRegistration
)
router.get(
  "/no-registration-fee-paid",
  auth,
  authorizePermission('registrations.read'),
  register.getRegistersNoFeePaid,
);

// Détails d'une inscription
router.get(
  '/:registrationId',
  auth,
  authorizePermission('registrations.read'),
  register.getRegistrationById
)

// Suspendre une inscription
router.patch(
  '/:registrationId/suspend',
  auth,
  authorizePermission('registrations.suspend'),
  register.suspendRegistration
)

// Réactiver une inscription
router.patch(
  '/:registrationId/reactivate',
  auth,
  authorizePermission('registrations.reactivate'),
  register.reactivateRegistration
)

// Annuler une inscription
router.patch(
  '/:registrationId/cancel',
  auth,
  authorizePermission('registrations.cancel'),
  register.cancelRegistration
)

// Terminer une inscription
router.patch(
  '/:registrationId/complete',
  auth,
  authorizePermission('registrations.complete'),
  register.completeRegistration
)




module.exports = router
