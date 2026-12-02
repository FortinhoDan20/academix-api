  const express = require('express')
  const { auth, authorizePermission } = require('../middleware/authMiddleware')

  const {
    addStudent,
    getAllStudents,
    getStudentById,
    updateStudent,
    searchStudents,
  } = require('../controllers/student')

  const router = express.Router()

  // ==========================================
  // STUDENTS ROUTES - RBAC
  // ==========================================

  // Création d'un élève
  router.post(
    '/add',
    auth,
    authorizePermission('students.create'),
    addStudent
  )

  // Liste des élèves
  router.get(
    '/all',
    auth,
    authorizePermission('students.read'),
    getAllStudents
  )

  // Recherche des élèves pour réinscription
  router.get(
    '/search',
    auth,
    authorizePermission('students.read'),
    searchStudents
  )

  // Consultation d'un élève
  router.get(
    '/:id',
    auth,
    authorizePermission('students.read'),
    getStudentById
  )

  // Modification d'un élève
  router.patch(
    '/:id',
    auth,
    authorizePermission('students.update'),
    updateStudent
  )

  module.exports = router