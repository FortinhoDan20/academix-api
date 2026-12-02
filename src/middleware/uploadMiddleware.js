
const multer = require("multer");
const { CloudinaryStorage } = require("multer-storage-cloudinary");
const cloudinary = require("../config/cloudinary");

const uploadCategories = require("../config/uploadCategories");


// Formats autorisés
const allowedMimeTypes = [
  "image/jpeg",
  "image/png",
  "image/webp",
  "application/pdf",
];

// Stockage Cloudinary

const storage = new CloudinaryStorage({
  cloudinary,
  params: {
    folder: (req, file) => {
      const category = uploadCategories[req.params.category];

      return category
        ? `academix/${category}`
        : "academix/uploads";
    },

    resource_type: "auto",
    allowed_formats: ["jpg", "jpeg", "png", "webp", "pdf"],
  },
});


// Validation du type de fichier
const fileFilter = (req, file, cb) => {
  if (allowedMimeTypes.includes(file.mimetype)) {
    return cb(null, true);
  }

  const error = new Error("Format de fichier non autorisé");
  error.code = "INVALID_FILE_TYPE";
  error.status = 400;

  return cb(error);
};

// Configuration Multer
const upload = multer({
  storage,
  fileFilter,

  limits: {
    fileSize: 1 * 1024 * 1024, 
    files: 1,                 
    fields: 5,                
    fieldNameSize: 100,        
    fieldSize: 100 * 1024,   
    parts: 6,                  
  },
});

module.exports = upload;
