
const express = require('express')
const { auth, authorizePermission } = require('../middleware/authMiddleware')
const { getStudentFolder, updateStudentDocument } = require('../controllers/studentFolder')

const router = express.Router()

// GET STUDENT FOLDER
router.get(
  '/:studentId',
  auth,
  authorizePermission('students.read'),
  getStudentFolder
)

// ADD OR REPLACE STUDENT DOCUMENT
router.patch(
  '/:studentId/:documentType',
  auth,
  authorizePermission('students.update'),
  updateStudentDocument
)

module.exports = router
