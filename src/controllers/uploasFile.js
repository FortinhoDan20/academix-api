const asyncHandler = require("express-async-handler");

const uploadFile = asyncHandler(async (req, res) => {
  if (!req.file) {
    res.status(400);
    throw new Error("Aucun fichier n'a été envoyé.");
  }

  res.status(201).json({
    success: true,
    message: "Fichier téléversé avec succès.",
    data: {
      url: req.file.path,
      public_id: req.file.filename,
      originalName: req.file.originalname,
      mimeType: req.file.mimetype,
      size: req.file.size,
    },
  });
});

module.exports = {
  uploadFile,
};