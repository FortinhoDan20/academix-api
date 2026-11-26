
const mongoose = require("mongoose");

const auditLogSchema = new mongoose.Schema(
  {
    // ==========================================
    // RATTACHEMENT
    // ==========================================

    schoolId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "School",
      default: null,
      index: true,
    },

    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
      index: true,
    },

    // ==========================================
    // OPERATION
    // ==========================================

    module: {
      type: String,
      required: true,
      trim: true,
      maxlength: 100,
    },

    action: {
      type: String,
      enum: [
        "CREATE",
        "UPDATE",
        "DELETE",
        "VIEW",
        "ACTIVATE",
        "DEACTIVATE",
        "DISABLE",
        "LOGIN",
        "LOGOUT",
        "PASSWORD_CHANGE",
        "PASSWORD_RESET",
        "EXPORT",
      ],
      required: true,
    },

    // ==========================================
    // RESSOURCE CONCERNEE
    // ==========================================

    resourceType: {
      type: String,
      default: null,
      trim: true,
      maxlength: 100,
    },

    resourceId: {
      type: mongoose.Schema.Types.ObjectId,
      default: null,
    },

    description: {
      type: String,
      required: true,
      trim: true,
      maxlength: 1000,
    },

    // ==========================================
    // INFORMATIONS DE REQUETE
    // ==========================================

    ip: {
      type: String,
      default: null,
    },

    userAgent: {
      type: String,
      default: null,
    },

    requestId: {
      type: String,
      default: null,
    },

    // ==========================================
    // METADONNEES
    // ==========================================

    metadata: {
      type: mongoose.Schema.Types.Mixed,
      default: null,
    },
  },
  {
    timestamps: true,
    versionKey: false,
  }
);

// ==========================================
// INDEXES
// ==========================================

auditLogSchema.index({
  schoolId: 1,
  createdAt: -1,
});

auditLogSchema.index({
  userId: 1,
  createdAt: -1,
});

auditLogSchema.index({
  module: 1,
  action: 1,
  createdAt: -1,
});

// ==========================================
// EXPORT
// ==========================================

module.exports =
  mongoose.models.AuditLog ||
  mongoose.model("AuditLog", auditLogSchema);
