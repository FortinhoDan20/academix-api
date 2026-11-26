
const StudentFolder = require('../models/studentFolder')
const mongoose = require('mongoose')

// GET STUDENT FOLDER
const getStudentFolder = async (schoolId, studentId) => {
  if (!schoolId || !studentId) {
    throw new Error("L'établissement et l'élève sont obligatoires.")
  }

  if (!mongoose.Types.ObjectId.isValid(studentId)) {
    throw new Error("Identifiant de l'élève invalide.")
  }

  const folder = await StudentFolder.findOne({
    schoolId,
    studentId,
  })
    .populate('studentId', 'matricule nom postnom prenom sexe')
    .populate('createdBy', 'username')
    .populate('updatedBy', 'username')

  if (!folder) {
    throw new Error("Dossier scolaire introuvable.")
  }

  return folder
}

// UPDATE STUDENT DOCUMENT
const updateStudentDocument = async (
  schoolId,
  studentId,
  documentType,
  documentData,
  updatedBy
) => {
  const allowedDocuments = ['attestation', 'bulletin']

  if (!allowedDocuments.includes(documentType)) {
    throw new Error("Type de document non autorisé.")
  }

  if (!schoolId || !studentId) {
    throw new Error("L'établissement et l'élève sont obligatoires.")
  }

  if (!mongoose.Types.ObjectId.isValid(studentId)) {
    throw new Error("Identifiant de l'élève invalide.")
  }

  if (!documentData || !documentData.url || !documentData.publicId) {
    throw new Error("Les informations du document sont incomplètes.")
  }

  const folder = await StudentFolder.findOne({
    schoolId,
    studentId,
  })

  if (!folder) {
    throw new Error("Dossier scolaire introuvable.")
  }

  folder[documentType] = {
    url: documentData.url,
    publicId: documentData.publicId,
    fileName: documentData.fileName || null,
    uploadedAt: new Date(),
  }

  folder.updatedBy = updatedBy

  await folder.save()

  return folder
}

module.exports = {
  getStudentFolder,
  updateStudentDocument,
}
