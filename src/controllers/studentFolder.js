
const studentFolderService = require('../services/studentFolderService')

// GET STUDENT FOLDER
const getStudentFolder = async (req, res) => {
  try {
    const schoolId = req.user.schoolId
    const studentId = req.params.studentId

    const folder = await studentFolderService.getStudentFolder(
      schoolId,
      studentId
    )

    return res.status(200).json({
      error: false,
      data: folder,
    })
  } catch (error) {
    return res.status(400).json({
      error: true,
      message: error.message,
    })
  }
}

// UPDATE STUDENT DOCUMENT
const updateStudentDocument = async (req, res) => {
  try {
    const schoolId = req.user.schoolId
    const studentId = req.params.studentId
    const documentType = req.params.documentType
    const documentData = req.body
    const updatedBy = req.user.userId || req.user._id

    const folder = await studentFolderService.updateStudentDocument(
      schoolId,
      studentId,
      documentType,
      documentData,
      updatedBy
    )

    return res.status(200).json({
      error: false,
      message: 'Document enregistré avec succès.',
      data: folder,
    })
  } catch (error) {
    return res.status(400).json({
      error: true,
      message: error.message,
    })
  }
}

module.exports = {
  getStudentFolder,
  updateStudentDocument,
}
