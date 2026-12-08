
const asyncHandler = require("express-async-handler");

const {
  createUser,
  listSchoolUsers,
  getSchoolUserById,
  updateSchoolUser: updateSchoolUserService,
  disableSchoolUser: disableSchoolUserService,
  enableSchoolUser: enableSchoolUserService,
  resendSchoolUserActivation: resendSchoolUserActivationService,
  getSchoolUserHistory: getSchoolUserHistoryService,
} = require("../services/userService");

// ==========================================
// CREATE SCHOOL USER
// ==========================================

const createSchoolUser = asyncHandler(async (req, res) => {
  console.log("DONNÉES REÇUES :", req.body);
  const result = await createUser(req.body || {}, req);

  return res.status(201).json({
    success: true,
    code: "USER_CREATED",
    message: "L'utilisateur a été créé avec succès.",
    data: result,
  });
});

// ==========================================
// GET SCHOOL USERS
// ==========================================

const getSchoolUsers = asyncHandler(async (req, res) => {
  const result = await listSchoolUsers(req.query || {}, req);

  return res.status(200).json({
    success: true,
    code: "SCHOOL_USERS_RETRIEVED",
    data: result,
  });
});

// ==========================================
// GET SCHOOL USER BY ID
// ==========================================

const getSchoolUser = asyncHandler(async (req, res) => {
  const result = await getSchoolUserById(req.params.id, req);

  return res.status(200).json({
    success: true,
    code: "SCHOOL_USER_RETRIEVED",
    data: result,
  });
});

// ==========================================
// UPDATE SCHOOL USER
// ==========================================

const updateSchoolUser = asyncHandler(async (req, res) => {
  const result = await updateSchoolUserService(
    req.params.id,
    req.body || {},
    req
  );

  return res.status(200).json({
    success: true,
    code: "SCHOOL_USER_UPDATED",
    message: "L'utilisateur a été modifié avec succès.",
    data: result,
  });
});

// ==========================================
// DISABLE SCHOOL USER
// ==========================================

const disableSchoolUser = asyncHandler(async (req, res) => {
  const result = await disableSchoolUserService(
    req.params.id,
    req.body || {},
    req
  );

  return res.status(200).json({
    success: true,
    code: "SCHOOL_USER_DISABLED",
    message: "Le compte a été désactivé.",
    data: result,
  });
});

// ==========================================
// ENABLE SCHOOL USER
// ==========================================

const enableSchoolUser = asyncHandler(async (req, res) => {
  const result = await enableSchoolUserService(req.params.id, req);

  return res.status(200).json({
    success: true,
    code: "SCHOOL_USER_ENABLED",
    message: "Le compte a été réactivé.",
    data: result,
  });
});

// ==========================================
// RESEND ACTIVATION LINK
// ==========================================

const resendSchoolUserActivation = asyncHandler(async (req, res) => {
  const result = await resendSchoolUserActivationService(
    req.params.id,
    req
  );

  return res.status(200).json({
    success: true,
    code: "ACTIVATION_LINK_RESENT",
    message: "Le lien d'activation a été traité.",
    data: result,
  });
});

// ==========================================
// GET SCHOOL USER HISTORY
// ==========================================

const getSchoolUserHistory = asyncHandler(async (req, res) => {
  const result = await getSchoolUserHistoryService(
    req.params.id,
    req.query || {},
    req
  );

  return res.status(200).json({
    success: true,
    code: "SCHOOL_USER_HISTORY_RETRIEVED",
    data: result,
  });
});

// ==========================================
// EXPORTS
// ==========================================

module.exports = {
  createSchoolUser,
  getSchoolUsers,
  getSchoolUser,
  updateSchoolUser,
  disableSchoolUser,
  enableSchoolUser,
  resendSchoolUserActivation,
  getSchoolUserHistory,
};
