
const mongoose = require("mongoose");

const optionSchema = new mongoose.Schema(
  {
    sectionId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Section",
      required: true,
      immutable: true,
      index: true,
    },

    name: {
      type: String,
      required: [true, "Le nom de l'option est obligatoire."],
      trim: true,
      maxlength: 100,
    },

    normalizedName: {
      type: String,
      required: true,
      select: false,
    },

    isActive: {
      type: Boolean,
      default: true,
      index: true,
    },

    createdBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      default: null,
    },

    updatedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      default: null,
    },
  },
  {
    timestamps: true,
    versionKey: false,
  }
);

// Normalisation du nom avant validation
optionSchema.pre("validate", function () {
  if (this.name) {
    this.name = this.name.trim().replace(/\s+/g, " ");

    this.normalizedName = this.name
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .toLowerCase();
  }
});

// Une option ne peut pas exister deux fois
// dans une même section.
optionSchema.index(
  {
    sectionId: 1,
    normalizedName: 1,
  },
  {
    unique: true,
    name: "unique_option_per_section",
    partialFilterExpression: {
      normalizedName: { $type: "string" },
    },
  }
);

const Options =
  mongoose.models.Option ||
  mongoose.model("Option", optionSchema);

module.exports = Options;
