
const mongoose = require("mongoose");

const Option = require("../models/options");
const Section = require("../models/section");
const Register = require("../models/register");

// Gestion centralisée des erreurs
const createServiceError = (message, statusCode = 400) => {
  const error = new Error(message);
  error.statusCode = statusCode;
  return error;
};

// Validation des identifiants
const validateObjectId = (id, fieldName = "Identifiant") => {
  if (!mongoose.Types.ObjectId.isValid(id)) {
    throw createServiceError(`${fieldName} invalide.`, 400);
  }
};

// Normalisation du nom
const normalizeName = (name) => {
  if (typeof name !== "string" || !name.trim()) {
    throw createServiceError("Le nom de l'option est obligatoire.");
  }

  const cleanName = name.trim().replace(/\s+/g, " ");

  if (cleanName.length > 100) {
    throw createServiceError(
      "Le nom de l'option ne peut pas dépasser 100 caractères."
    );
  }

  return cleanName;
};

const generateNormalizedName = (name) =>
  name
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase();

// Vérifier la section et son établissement
const findActiveSection = async (sectionId, schoolId) => {
  validateObjectId(sectionId, "Identifiant de la section");

  const section = await Section.findOne({
    _id: sectionId,
    schoolId,
    isActive: true,
  });

  if (!section) {
    throw createServiceError(
      "Section introuvable ou désactivée dans votre établissement.",
      404
    );
  }

  return section;
};

// Retrouver une option appartenant à l'établissement
const findOption = async (optionId, schoolId) => {
  validateObjectId(optionId, "Identifiant de l'option");

  const option = await Option.findById(optionId);

  if (!option) {
    throw createServiceError("Option introuvable.", 404);
  }

  const section = await Section.findOne({
    _id: option.sectionId,
    schoolId,
  });

  if (!section) {
    throw createServiceError(
      "Option introuvable dans votre établissement.",
      404
    );
  }

  return { option, section };
};

// Vérifier les doublons dans une section
const checkDuplicateOption = async ({
  sectionId,
  name,
  excludeId = null,
}) => {
  const filter = {
    sectionId,
    normalizedName: generateNormalizedName(name),
  };

  if (excludeId) {
    filter._id = { $ne: excludeId };
  }

  const existingOption = await Option.findOne(filter);

  if (existingOption) {
    throw createServiceError(
      "Une option portant ce nom existe déjà dans cette section.",
      409
    );
  }
};

// 1. CRÉER UNE OPTION
const createOption = async ({
  name,
  sectionId,
  schoolId,
  userId,
}) => {
  if (!schoolId) {
    throw createServiceError("Établissement non identifié.", 400);
  }

  const cleanName = normalizeName(name);

  const section = await findActiveSection(sectionId, schoolId);

  await checkDuplicateOption({
    sectionId: section._id,
    name: cleanName,
  });

  return Option.create({
    sectionId: section._id,
    name: cleanName,
    isActive: true,
    createdBy: userId || null,
  });
};

// 2. CONSULTER LES OPTIONS
const getAllOptions = async (
  schoolId,
  { sectionId = null, includeInactive = false } = {}
) => {
  if (!schoolId) {
    throw createServiceError("Établissement non identifié.", 400);
  }

  let sectionIds;

  if (sectionId) {
    const section = await Section.findOne({
      _id: sectionId,
      schoolId,
    });

    if (!section) {
      throw createServiceError(
        "Section introuvable dans votre établissement.",
        404
      );
    }

    sectionIds = [section._id];
  } else {
    const sections = await Section.find({ schoolId }).select("_id");
    sectionIds = sections.map((section) => section._id);
  }

  const filter = {
    sectionId: { $in: sectionIds },
  };

  if (!includeInactive) {
    filter.isActive = true;
  }

  return Option.find(filter)
    .populate({
      path: "sectionId",
      select: "name cycleId",
      populate: {
        path: "cycleId",
        select: "name",
      },
    })
    .sort({ name: 1 });
};

// 3. CONSULTER UNE OPTION
const getOptionById = async (optionId, schoolId) => {
  const { option } = await findOption(optionId, schoolId);

  return option.populate({
    path: "sectionId",
    select: "name cycleId",
    populate: {
      path: "cycleId",
      select: "name",
    },
  });
};

// 4. MODIFIER UNE OPTION
const updateOption = async ({
  optionId,
  schoolId,
  name,
  userId,
}) => {
  const { option, section } = await findOption(optionId, schoolId);

  if (!option.isActive) {
    throw createServiceError(
      "Impossible de modifier une option désactivée.",
      400
    );
  }

  if (!section.isActive) {
    throw createServiceError(
      "Impossible de modifier une option dont la section est désactivée.",
      400
    );
  }

  const cleanName = normalizeName(name);

  await checkDuplicateOption({
    sectionId: option.sectionId,
    name: cleanName,
    excludeId: option._id,
  });

  option.name = cleanName;
  option.updatedBy = userId || null;

  await option.save();

  return option;
};

// 5. DÉSACTIVER UNE OPTION
const disableOption = async ({
  optionId,
  schoolId,
  userId,
}) => {
  const { option } = await findOption(optionId, schoolId);

  if (!option.isActive) {
    throw createServiceError(
      "Cette option est déjà désactivée.",
      409
    );
  }

  option.isActive = false;
  option.updatedBy = userId || null;

  await option.save();

  return option;
};

// 6. RÉACTIVER UNE OPTION
const enableOption = async ({
  optionId,
  schoolId,
  userId,
}) => {
  const { option, section } = await findOption(optionId, schoolId);

  if (option.isActive) {
    throw createServiceError(
      "Cette option est déjà active.",
      409
    );
  }

  if (!section.isActive) {
    throw createServiceError(
      "Impossible de réactiver une option dont la section est désactivée.",
      400
    );
  }

  option.isActive = true;
  option.updatedBy = userId || null;

  await option.save();

  return option;
};



module.exports = {
  createOption,
  getAllOptions,
  getOptionById,
  updateOption,
  disableOption,
  enableOption,
};
