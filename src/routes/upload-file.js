const express = require("express");
const router = express.Router();
const upload = require("../middleware/uploadMiddleware");
const { uploadFile } = require("../controllers/uploasFile");
const uploadCategories = require("../config/uploadCategories");
const { auth } = require("../middleware/authMiddleware");

// Vérifier la catégorie demandée
const validateUploadCategory = (req, res, next) => {
  const category = req.params.category;

  if (!Object.prototype.hasOwnProperty.call(uploadCategories, category)) {
    const error = new Error("Catégorie d'upload non autorisée");
    error.code = "INVALID_UPLOAD_CATEGORY";
    error.status = 400;

    return next(error);
  }

  next();
};

// Upload avec catégorie
router.post(
  "/:category",
  auth,
  validateUploadCategory,
  upload.single("file"),
  uploadFile,
);

// Upload général conservé
router.post(
  "/",
  auth,
  upload.single("file"),
  uploadFile
);

module.exports = router;
