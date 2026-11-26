
const studentService = require("../services/studentService");

// =====================================================
// ADD STUDENT
// =====================================================
const addStudent = async (req, res) => {
  try {
    const result = await studentService.addStudent(
      req.user.schoolId,
      req.body,
      req.user.userId || req.user._id
    );

    return res.status(201).json({
      error: false,
      message: "Élève enregistré avec succès.",
      data: result,
    });
  } catch (error) {
    return res.status(error.status || 500).json({
      error: true,
      message: error.message || "Erreur serveur.",
    });
  }
};

// =====================================================
// GET ALL STUDENTS
// =====================================================
const getAllStudents = async (req, res) => {
  try {
    const students = await studentService.getAllStudents(
      req.user.schoolId
    );

    return res.json(students);
  } catch (error) {
    return res.status(error.status || 500).json({
      error: true,
      message: error.message,
    });
  }
};

// =====================================================
// GET STUDENT BY ID
// =====================================================
const getStudentById = async (req, res) => {
  try {
    const result = await studentService.getStudentById(
      req.user.schoolId,
      req.params.id
    );

    return res.json({
      error: false,
      data: result,
    });
  } catch (error) {
    return res.status(error.status || 500).json({
      error: true,
      message: error.message,
    });
  }
};

// =====================================================
// UPDATE STUDENT
// =====================================================
const updateStudent = async (req, res) => {
  try {
    const updatedStudent = await studentService.updateStudent(
      req.user.schoolId,
      req.params.id,
      req.body
    );

    return res.json({
      message: "Student updated successfully",
      student: updatedStudent,
    });
  } catch (error) {
    return res.status(error.status || 500).json({
      error: true,
      message: error.message,
    });
  }
};

// =====================================================
// SEARCH STUDENTS FOR RE-REGISTRATION
// =====================================================
const searchStudents = async (req, res) => {
  try {
    const students = await studentService.searchStudents(
      req.user.schoolId,
      req.query.search
    );

    return res.status(200).json({
      error: false,
      count: students.length,
      data: students,
    });
  } catch (error) {
    return res.status(error.status || 400).json({
      error: true,
      message: error.message || "Erreur lors de la recherche des élèves.",
    });
  }
};

// =====================================================
// EXPORT CONTROLLERS
// =====================================================
module.exports = {
  addStudent,
  getAllStudents,
  getStudentById,
  updateStudent,
  searchStudents,
};
