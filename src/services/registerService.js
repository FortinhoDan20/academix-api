
const mongoose = require("mongoose");

const Register = require("../models/register");
const Student = require("../models/student");
const School = require("../models/school");
const SchoolYear = require("../models/schoolYear");
const ClassGroup = require("../models/classGroup");
const Fees = require("../models/fees");
const PlatformFeeConfig = require("../models/platformFeeConfig");

// =====================================================
// HELPERS
// =====================================================

const validateObjectId = (id, fieldName = "Identifiant") => {
  if (!mongoose.Types.ObjectId.isValid(id)) {
    throw new Error(`${fieldName} invalide.`);
  }
};

const ensureSchoolId = (schoolId) => {
  if (!schoolId) {
    throw new Error("Identifiant de l'établissement obligatoire.");
  }

  validateObjectId(schoolId, "schoolId");
};

const ensureRegistrationIsEditable = (registration) => {
  if (registration.registerStatus === "CANCELLED") {
    throw new Error("Une inscription annulée ne peut plus être modifiée.");
  }

  if (registration.registerStatus === "COMPLETED") {
    throw new Error("Une inscription clôturée ne peut plus être modifiée.");
  }
};

const validateStatus = (status, allowed, fieldName) => {
  if (status && !allowed.includes(status)) {
    throw new Error(`${fieldName} invalide.`);
  }
};

const REGISTRATION_STATUSES = [
  "ACTIVE",
  "SUSPENDED",
  "CANCELLED",
  "COMPLETED",
];

const PAYMENT_STATUSES = [
  "AUCUN_PAIEMENT",
  "PAIEMENT_ENCOURS",
  "SOLDE",
];

const safeRegex = (value) =>
  value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

const addStatusHistory = (
  registration,
  newStatus,
  reason = "",
  changedBy = null
) => {
  registration.statusHistory.push({
    previousStatus: registration.registerStatus,
    newStatus,
    reason: reason || "",
    date: new Date(),
    changedBy: changedBy || null,
  });
};

const getClassGroupIdsByFilter = async ({
  schoolId,
  yearId,
  cycleId,
  sectionId,
  optionId,
  classGroupId,
  subCycle,
  level,
} = {}) => {
  const filter = { schoolId };

  if (yearId) filter.yearId = yearId;
  if (cycleId) filter.cycleId = cycleId;
  if (sectionId) filter.sectionId = sectionId;
  if (optionId) filter.optionId = optionId;
  if (subCycle) filter.subCycle = subCycle;
  if (level) filter.level = level;

  if (classGroupId) {
    filter._id = classGroupId;
  }

  return ClassGroup.find(filter).select("_id");
};

const buildStudentSearchIds = async (schoolId, search) => {
  if (!search || !search.trim()) return null;

  const regex = new RegExp(safeRegex(search.trim()), "i");

  const students = await Student.find({
    schoolId,
    $or: [
      { matricule: regex },
      { nom: regex },
      { postnom: regex },
      { prenom: regex },
    ],
  }).select("_id");

  return students.map((s) => s._id);
};

// =====================================================
// CREATE REGISTRATION
// =====================================================

const createRegistration = async ({
  schoolId,
  studentId,
  yearId,
  cycleId,
  subCycle,
  sectionId,
  optionId,
  classGroupId,
  userId,
}) => {
  ensureSchoolId(schoolId);

  validateObjectId(studentId, "studentId");
  validateObjectId(yearId, "yearId");
  validateObjectId(classGroupId, "classGroupId");

  // 1. Vérifier l'établissement
  const school = await School.findById(schoolId);

  if (!school) {
    throw new Error("Établissement introuvable.");
  }

  // 2. Vérifier l'élève
  const student = await Student.findById(studentId);

  if (!student) {
    throw new Error("Élève introuvable.");
  }

  if (student.schoolId.toString() !== schoolId.toString()) {
    throw new Error(
      "Cet élève n'appartient pas à cet établissement."
    );
  }

  if (student.status !== "ACTIVE") {
    throw new Error("Cet élève n'est pas actif.");
  }

  // 3. Vérifier l'année scolaire
  const schoolYear = await SchoolYear.findById(yearId);

  if (!schoolYear) {
    throw new Error("Année scolaire introuvable.");
  }

  // 4. Vérifier le groupe pédagogique
  const classGroup = await ClassGroup.findById(classGroupId);

  if (!classGroup) {
    throw new Error("Groupe pédagogique introuvable.");
  }

  if (!classGroup.isActive) {
    throw new Error("Ce groupe pédagogique est désactivé.");
  }

  if (classGroup.schoolId.toString() !== schoolId.toString()) {
    throw new Error(
      "Ce groupe pédagogique n'appartient pas à cet établissement."
    );
  }

  if (classGroup.yearId.toString() !== yearId.toString()) {
    throw new Error(
      "Ce groupe pédagogique ne correspond pas à cette année scolaire."
    );
  }

  // 5. Vérifier les données académiques transmises
  const normalizeId = (value) => {
    if (!value) return null;

    return value._id
      ? value._id.toString()
      : value.toString();
  };

  const normalizeText = (value) => {
    if (value === undefined || value === null || value === "") {
      return null;
    }

    return value.toString().trim();
  };

  // Vérifier les identifiants optionnels
  if (cycleId) {
    validateObjectId(cycleId, "cycleId");
  }

  if (sectionId) {
    validateObjectId(sectionId, "sectionId");
  }

  if (optionId) {
    validateObjectId(optionId, "optionId");
  }

  // Cycle
  if (
    cycleId !== undefined &&
    normalizeId(classGroup.cycleId) !== normalizeId(cycleId)
  ) {
    throw new Error(
      "Le cycle sélectionné ne correspond pas au groupe pédagogique."
    );
  }

  // Sous-cycle
  if (
    subCycle !== undefined &&
    normalizeText(classGroup.subCycle) !== normalizeText(subCycle)
  ) {
    throw new Error(
      "Le sous-cycle sélectionné ne correspond pas au groupe pédagogique."
    );
  }

  // Section
  if (
    sectionId !== undefined &&
    normalizeId(classGroup.sectionId) !== normalizeId(sectionId)
  ) {
    throw new Error(
      "La section sélectionnée ne correspond pas au groupe pédagogique."
    );
  }

  // Option
  if (
    optionId !== undefined &&
    normalizeId(classGroup.optionId) !== normalizeId(optionId)
  ) {
    throw new Error(
      "L'option sélectionnée ne correspond pas au groupe pédagogique."
    );
  }

  // 6. Empêcher une double inscription pour la même année
  const existingRegistration = await Register.findOne({
    schoolId,
    studentId,
    yearId,
  });

  if (existingRegistration) {
    throw new Error(
      "Cet élève possède déjà une inscription pour cette année scolaire."
    );
  }

  // 7. Récupérer les frais scolaires
  const fees = await Fees.findOne({
    schoolId,
    cycleId: classGroup.cycleId,
    yearId,
    status: "ONGOING",
  });

  if (!fees) {
    throw new Error(
      "Les frais scolaires ne sont pas configurés pour ce cycle et cette année."
    );
  }

  // 8. Calculer les frais système
  let systemFee = 0;

  if (!school.billing?.isExempt) {
    const now = new Date();

    const platformFeeConfig = await PlatformFeeConfig.findOne({
      type: "REGISTRATION",
      isActive: true,
      effectiveFrom: { $lte: now },
      $or: [
        { effectiveTo: null },
        { effectiveTo: { $gte: now } },
      ],
    }).sort({ effectiveFrom: -1 });

    if (!platformFeeConfig) {
      throw new Error(
        "Configuration des frais système d'inscription introuvable."
      );
    }

    systemFee = platformFeeConfig.amount;
  }

  const registerTotal = fees.registerFee + systemFee;

  // 9. Créer l'inscription
  const registration = await Register.create({
    schoolId,
    studentId,
    yearId,
    classGroupId,

    registerDate: new Date(),

    registerStatus: "ACTIVE",
    yearStatus: "ONGOING",

    fraisInscription: registerTotal,
    registrationFeePaid: false,

    tuitionFee: fees.tuitionFee,
    payments: [],
    montantPaye: 0,
    reste: fees.tuitionFee,
    paidStatus: "AUCUN_PAIEMENT",

    statusHistory: [
      {
        previousStatus: null,
        newStatus: "ACTIVE",
        reason: "Création de l'inscription",
        date: new Date(),
        changedBy: userId || null,
      },
    ],
  });

  return registration;
};



// =====================================================
// ADVANCED SEARCH + PAGINATION
// =====================================================

const getAllRegistrations = async ({
  schoolId,
  yearId,
  fromYear,
  toYear,
  cycleId,
  subCycle,
  sectionId,
  optionId,
  level,
  classGroupId,
  studentId,
  registerStatus,
  paidStatus,
  registrationFeePaid,
  search,
  page = 1,
  limit = 20,
} = {}) => {
  ensureSchoolId(schoolId);

  if (yearId) validateObjectId(yearId, "yearId");
  if (cycleId) validateObjectId(cycleId, "cycleId");
  if (sectionId) validateObjectId(sectionId, "sectionId");
  if (optionId) validateObjectId(optionId, "optionId");
  if (classGroupId) validateObjectId(classGroupId, "classGroupId");
  if (studentId) validateObjectId(studentId, "studentId");

  validateStatus(registerStatus, REGISTRATION_STATUSES, "Statut d'inscription");
  validateStatus(paidStatus, PAYMENT_STATUSES, "Statut de paiement");

  const filter = { schoolId };

  if (yearId) {
    filter.yearId = yearId;
  } else if (fromYear || toYear) {
    const yearFilter = {};

    if (fromYear) {
      yearFilter.$gte = fromYear;
    }

    if (toYear) {
      yearFilter.$lte = toYear;
    }

    const years = await SchoolYear.find({
      year: yearFilter,
    }).select("_id");

    filter.yearId = { $in: years.map((y) => y._id) };
  }

  if (studentId) filter.studentId = studentId;
  if (registerStatus) filter.registerStatus = registerStatus;
  if (paidStatus) filter.paidStatus = paidStatus;

  if (registrationFeePaid !== undefined) {
    filter.registrationFeePaid =
      registrationFeePaid === true ||
      registrationFeePaid === "true";
  }

  const classGroups = await getClassGroupIdsByFilter({
    schoolId,
    yearId: filter.yearId,
    cycleId,
    sectionId,
    optionId,
    classGroupId,
    subCycle,
    level,
  });

  if (
    cycleId ||
    sectionId ||
    optionId ||
    classGroupId ||
    subCycle ||
    level
  ) {
    filter.classGroupId = {
      $in: classGroups.map((g) => g._id),
    };
  }

  if (search && search.trim()) {
    const studentIds = await buildStudentSearchIds(schoolId, search);

    if (filter.studentId) {
      filter.studentId = {
        $in: studentIds.filter(
          (id) => id.toString() === filter.studentId.toString()
        ),
      };
    } else {
      filter.studentId = { $in: studentIds };
    }
  }

  const safePage = Math.max(1, Number(page) || 1);
  const safeLimit = Math.min(100, Math.max(1, Number(limit) || 20));
  const skip = (safePage - 1) * safeLimit;

  const [data, total] = await Promise.all([
    Register.find(filter)
      .populate({
        path: "studentId",
        select: "matricule nom postnom prenom sexe status",
      })
      .populate("yearId")
      .populate({
        path: "classGroupId",
        populate: [
          { path: "cycleId" },
          { path: "sectionId" },
          { path: "optionId" },
          { path: "classroomId" },
        ],
      })
      .sort({ registerDate: -1 })
      .skip(skip)
      .limit(safeLimit),

    Register.countDocuments(filter),
  ]);

  return {
    data,
    pagination: {
      total,
      page: safePage,
      limit: safeLimit,
      totalPages: Math.ceil(total / safeLimit),
    },
  };
};

// =====================================================
// GET REGISTRATION BY ID
// =====================================================

const getRegistrationById = async ({
  schoolId,
  registrationId,
}) => {
  ensureSchoolId(schoolId);
  validateObjectId(registrationId, "registrationId");

  const registration = await Register.findOne({
    _id: registrationId,
    schoolId,
  })
    .populate({
      path: "studentId",
      select: "matricule nom postnom prenom sexe status dateNaissance",
    })
    .populate("yearId")
    .populate({
      path: "classGroupId",
      populate: [
        { path: "cycleId" },
        { path: "sectionId" },
        { path: "optionId" },
        { path: "classroomId" },
      ],
    })
    .populate("payments.paymentId")
    .populate("statusHistory.changedBy");

  if (!registration) {
    throw new Error("Inscription introuvable.");
  }

  return registration;
};

// =====================================================
// UPDATE REGISTRATION
// =====================================================

const updateRegistration = async ({
  schoolId,
  registrationId,
  classGroupId,
  userId,
}) => {
  ensureSchoolId(schoolId);
  validateObjectId(registrationId, "registrationId");

  const registration = await Register.findOne({
    _id: registrationId,
    schoolId,
  });

  if (!registration) {
    throw new Error("Inscription introuvable.");
  }

  ensureRegistrationIsEditable(registration);

  if (registration.registerStatus === "SUSPENDED") {
    throw new Error("Une inscription suspendue doit être réactivée avant modification.");
  }

  if (classGroupId) {
    validateObjectId(classGroupId, "classGroupId");

    const classGroup = await ClassGroup.findById(classGroupId);

    if (!classGroup) {
      throw new Error("Groupe pédagogique introuvable.");
    }

    if (!classGroup.isActive) {
      throw new Error("Ce groupe pédagogique est désactivé.");
    }

    if (classGroup.schoolId.toString() !== schoolId.toString()) {
      throw new Error("Ce groupe pédagogique n'appartient pas à cet établissement.");
    }

    if (classGroup.yearId.toString() !== registration.yearId.toString()) {
      throw new Error("Le groupe pédagogique ne correspond pas à l'année de l'inscription.");
    }

    registration.classGroupId = classGroupId;
  }

  registration.updatedBy = userId || registration.updatedBy;

  await registration.save();

  return registration;
};

// =====================================================
// SUSPEND REGISTRATION
// =====================================================

const suspendRegistration = async ({
  schoolId,
  registrationId,
  reason,
  userId,
}) => {
  ensureSchoolId(schoolId);
  validateObjectId(registrationId, "registrationId");

  if (!reason || !reason.trim()) {
    throw new Error("Le motif de suspension est obligatoire.");
  }

  const registration = await Register.findOne({
    _id: registrationId,
    schoolId,
  });

  if (!registration) {
    throw new Error("Inscription introuvable.");
  }

  if (registration.registerStatus !== "ACTIVE") {
    throw new Error("Seule une inscription active peut être suspendue.");
  }

  addStatusHistory(registration, "SUSPENDED", reason.trim(), userId);

  registration.registerStatus = "SUSPENDED";

  await registration.save();

  return registration;
};

// =====================================================
// REACTIVATE REGISTRATION
// =====================================================

const reactivateRegistration = async ({
  schoolId,
  registrationId,
  reason = "Réactivation de l'inscription",
  userId,
}) => {
  ensureSchoolId(schoolId);
  validateObjectId(registrationId, "registrationId");

  const registration = await Register.findOne({
    _id: registrationId,
    schoolId,
  });

  if (!registration) {
    throw new Error("Inscription introuvable.");
  }

  if (registration.registerStatus !== "SUSPENDED") {
    throw new Error("Seule une inscription suspendue peut être réactivée.");
  }

  addStatusHistory(registration, "ACTIVE", reason, userId);

  registration.registerStatus = "ACTIVE";

  await registration.save();

  return registration;
};

// =====================================================
// CANCEL REGISTRATION
// =====================================================

const cancelRegistration = async ({
  schoolId,
  registrationId,
  reason,
  userId,
}) => {
  ensureSchoolId(schoolId);
  validateObjectId(registrationId, "registrationId");

  if (!reason || !reason.trim()) {
    throw new Error("Le motif d'annulation est obligatoire.");
  }

  const registration = await Register.findOne({
    _id: registrationId,
    schoolId,
  });

  if (!registration) {
    throw new Error("Inscription introuvable.");
  }

  if (
    registration.registerStatus === "CANCELLED" ||
    registration.registerStatus === "COMPLETED"
  ) {
    throw new Error("Cette inscription est déjà clôturée ou annulée.");
  }

  addStatusHistory(registration, "CANCELLED", reason.trim(), userId);

  registration.registerStatus = "CANCELLED";

  await registration.save();

  return registration;
};

// =====================================================
// COMPLETE REGISTRATION
// =====================================================

const completeRegistration = async ({
  schoolId,
  registrationId,
  reason = "Clôture de l'inscription",
  userId,
}) => {
  ensureSchoolId(schoolId);
  validateObjectId(registrationId, "registrationId");

  const registration = await Register.findOne({
    _id: registrationId,
    schoolId,
  });

  if (!registration) {
    throw new Error("Inscription introuvable.");
  }

  if (registration.registerStatus !== "ACTIVE") {
    throw new Error("Seule une inscription active peut être clôturée.");
  }

  addStatusHistory(registration, "COMPLETED", reason, userId);

  registration.registerStatus = "COMPLETED";
  registration.yearStatus = "FINISHED";

  await registration.save();

  return registration;
};

// =====================================================
// GET REGISTRATIONS BY STUDENT
// =====================================================

const getRegistrationsByStudent = async ({
  schoolId,
  studentId,
}) => {
  ensureSchoolId(schoolId);
  validateObjectId(studentId, "studentId");

  const student = await Student.findOne({
    _id: studentId,
    schoolId,
  });

  if (!student) {
    throw new Error("Élève introuvable dans cet établissement.");
  }

  return Register.find({
    schoolId,
    studentId,
  })
    .populate("yearId")
    .populate({
      path: "classGroupId",
      populate: [
        { path: "cycleId" },
        { path: "sectionId" },
        { path: "optionId" },
      ],
    })
    .sort({ registerDate: -1 });
};

// =====================================================
// GET REGISTRATIONS BY CLASS GROUP
// =====================================================

const getRegistrationsByClassGroup = async ({
  schoolId,
  classGroupId,
  registerStatus,
}) => {
  ensureSchoolId(schoolId);
  validateObjectId(classGroupId, "classGroupId");

  validateStatus(registerStatus, REGISTRATION_STATUSES, "Statut d'inscription");

  const classGroup = await ClassGroup.findOne({
    _id: classGroupId,
    schoolId,
  });

  if (!classGroup) {
    throw new Error("Groupe pédagogique introuvable.");
  }

  const filter = {
    schoolId,
    classGroupId,
  };

  if (registerStatus) {
    filter.registerStatus = registerStatus;
  }

  return Register.find(filter)
    .populate({
      path: "studentId",
      select: "matricule nom postnom prenom sexe",
    })
    .populate("yearId")
    .sort({ registerDate: -1 });
};

// =====================================================
// GENERAL STATISTICS
// =====================================================

const getRegistrationStats = async ({
  schoolId,
  yearId,
  fromYear,
  toYear,
} = {}) => {
  ensureSchoolId(schoolId);

  const filter = { schoolId };

  if (yearId) {
    validateObjectId(yearId, "yearId");
    filter.yearId = yearId;
  } else if (fromYear || toYear) {
    const yearFilter = {};

    if (fromYear) yearFilter.$gte = fromYear;
    if (toYear) yearFilter.$lte = toYear;

    const years = await SchoolYear.find({
      year: yearFilter,
    }).select("_id");

    filter.yearId = { $in: years.map((y) => y._id) };
  }

  const registrations = await Register.find(filter).lean();

  const stats = {
    total: registrations.length,

    registerStatus: {
      ACTIVE: 0,
      SUSPENDED: 0,
      CANCELLED: 0,
      COMPLETED: 0,
    },

    registrationFees: {
      paid: 0,
      unpaid: 0,
      totalAmount: 0,
    },

    tuition: {
      SOLDE: 0,
      PAIEMENT_ENCOURS: 0,
      AUCUN_PAIEMENT: 0,
      totalAmount: 0,
      collected: 0,
      remaining: 0,
    },
  };

  for (const registration of registrations) {
    if (stats.registerStatus[registration.registerStatus] !== undefined) {
      stats.registerStatus[registration.registerStatus]++;
    }

    if (registration.registrationFeePaid) {
      stats.registrationFees.paid++;
    } else {
      stats.registrationFees.unpaid++;
    }

    stats.registrationFees.totalAmount += registration.fraisInscription || 0;

    if (stats.tuition[registration.paidStatus] !== undefined) {
      stats.tuition[registration.paidStatus]++;
    }

    stats.tuition.totalAmount += registration.tuitionFee || 0;
    stats.tuition.collected += registration.montantPaye || 0;
    stats.tuition.remaining += registration.reste || 0;
  }

  return stats;
};

// =====================================================
// GENERIC GROUP STATISTICS
// =====================================================

const getGroupedRegistrationStats = async ({
  schoolId,
  yearId,
  groupField,
  lookupModel,
  lookupField,
  outputName,
}) => {
  ensureSchoolId(schoolId);

  if (yearId) validateObjectId(yearId, "yearId");

  const filter = { schoolId };

  if (yearId) {
    filter.yearId = yearId;
  }

  const registrations = await Register.find(filter)
    .populate({
      path: "classGroupId",
      populate: [
        { path: "cycleId" },
        { path: "sectionId" },
        { path: "optionId" },
      ],
    })
    .populate("studentId", "sexe");

  const groups = {};

  for (const registration of registrations) {
    const group = registration.classGroupId;

    if (!group) continue;

    let key;
    let label;

    if (groupField === "cycleId") {
      key = group.cycleId?._id?.toString();
      label = group.cycleId?.name || group.cycleId?.label || "Cycle non renseigné";
    } else if (groupField === "sectionId") {
      key = group.sectionId?._id?.toString() || "none";
      label = group.sectionId?.name || group.sectionId?.label || "Sans section";
    } else if (groupField === "optionId") {
      key = group.optionId?._id?.toString() || "none";
      label = group.optionId?.name || group.optionId?.label || "Sans option";
    } else if (groupField === "classGroupId") {
      key = group._id.toString();
      label = group.name;
    } else if (groupField === "subCycle") {
      key = group.subCycle || "none";
      label = group.subCycle || "Sans sous-cycle";
    } else if (groupField === "level") {
      key = group.level || "none";
      label = group.level || "Niveau non renseigné";
    }

    if (!key) key = "none";

    if (!groups[key]) {
      groups[key] = {
        [outputName]: label,
        total: 0,
        active: 0,
        suspended: 0,
        cancelled: 0,
        completed: 0,
        tuitionAmount: 0,
        tuitionCollected: 0,
        tuitionRemaining: 0,
      };
    }

    groups[key].total++;

    if (groups[key][registration.registerStatus] !== undefined) {
      groups[key][registration.registerStatus]++;
    }

    groups[key].tuitionAmount += registration.tuitionFee || 0;
    groups[key].tuitionCollected += registration.montantPaye || 0;
    groups[key].tuitionRemaining += registration.reste || 0;
  }

  return Object.values(groups).sort((a, b) => b.total - a.total);
};

// =====================================================
// STATS BY CYCLE
// =====================================================

const getRegistrationStatsByCycle = async ({ schoolId, yearId } = {}) => {
  return getGroupedRegistrationStats({
    schoolId,
    yearId,
    groupField: "cycleId",
    outputName: "cycle",
  });
};

// =====================================================
// STATS BY SECTION
// =====================================================

const getRegistrationStatsBySection = async ({ schoolId, yearId } = {}) => {
  return getGroupedRegistrationStats({
    schoolId,
    yearId,
    groupField: "sectionId",
    outputName: "section",
  });
};

// =====================================================
// STATS BY OPTION
// =====================================================

const getRegistrationStatsByOption = async ({ schoolId, yearId } = {}) => {
  return getGroupedRegistrationStats({
    schoolId,
    yearId,
    groupField: "optionId",
    outputName: "option",
  });
};

// =====================================================
// STATS BY CLASS GROUP
// =====================================================

const getRegistrationStatsByClassGroup = async ({
  schoolId,
  yearId,
} = {}) => {
  return getGroupedRegistrationStats({
    schoolId,
    yearId,
    groupField: "classGroupId",
    outputName: "classGroup",
  });
};

// =====================================================
// STATS BY SUB-CYCLE
// =====================================================

const getRegistrationStatsBySubCycle = async ({
  schoolId,
  yearId,
} = {}) => {
  return getGroupedRegistrationStats({
    schoolId,
    yearId,
    groupField: "subCycle",
    outputName: "subCycle",
  });
};

// =====================================================
// STATS BY LEVEL
// =====================================================

const getRegistrationStatsByLevel = async ({
  schoolId,
  yearId,
} = {}) => {
  return getGroupedRegistrationStats({
    schoolId,
    yearId,
    groupField: "level",
    outputName: "level",
  });
};

// =====================================================
// STATS BY GENDER
// =====================================================

const getRegistrationStatsByGender = async ({
  schoolId,
  yearId,
} = {}) => {
  ensureSchoolId(schoolId);

  const filter = { schoolId };

  if (yearId) {
    validateObjectId(yearId, "yearId");
    filter.yearId = yearId;
  }

  const registrations = await Register.find(filter)
    .populate("studentId", "sexe");

  const stats = {
    total: registrations.length,
    M: 0,
    F: 0,
    unknown: 0,
  };

  for (const registration of registrations) {
    const sexe = registration.studentId?.sexe;

    if (sexe === "M") stats.M++;
    else if (sexe === "F") stats.F++;
    else stats.unknown++;
  }

  return stats;
};

// =====================================================
// STATS BY SCHOOL YEAR
// =====================================================

const getRegistrationStatsByYear = async ({
  schoolId,
  fromYear,
  toYear,
} = {}) => {
  ensureSchoolId(schoolId);

  const yearFilter = {};

  if (fromYear) yearFilter.$gte = fromYear;
  if (toYear) yearFilter.$lte = toYear;

  const years = await SchoolYear.find(
    Object.keys(yearFilter).length ? { year: yearFilter } : {}
  ).sort({ year: 1 });

  const results = [];

  for (const year of years) {
    const stats = await getRegistrationStats({
      schoolId,
      yearId: year._id,
    });

    results.push({
      yearId: year._id,
      year: year.year,
      ...stats,
    });
  }

  return results;
};

// =====================================================
// NEW STUDENTS STATISTICS
// =====================================================

const getNewStudentsStats = async ({
  schoolId,
  yearId,
} = {}) => {
  ensureSchoolId(schoolId);
  validateObjectId(yearId, "yearId");

  const registrations = await Register.find({
    schoolId,
    yearId,
  }).populate("studentId");

  const result = {
    total: registrations.length,
    newStudents: 0,
    reEnrolledStudents: 0,
    newStudentsList: [],
    reEnrolledStudentsList: [],
  };

  for (const registration of registrations) {
    if (!registration.studentId) continue;

    const previousRegistration = await Register.findOne({
      schoolId,
      studentId: registration.studentId._id,
      registerDate: { $lt: registration.registerDate },
    });

    if (previousRegistration) {
      result.reEnrolledStudents++;
      result.reEnrolledStudentsList.push(registration);
    } else {
      result.newStudents++;
      result.newStudentsList.push(registration);
    }
  }

  return result;
};

// =====================================================
// RE-REGISTRATION STATISTICS
// =====================================================

const getReRegistrationStats = async ({
  schoolId,
  yearId,
} = {}) => {
  return getNewStudentsStats({ schoolId, yearId });
};

// =====================================================
// COMPARISON BETWEEN TWO SCHOOL YEARS
// =====================================================

const getRegistrationComparisonStats = async ({
  schoolId,
  yearId1,
  yearId2,
} = {}) => {
  ensureSchoolId(schoolId);

  validateObjectId(yearId1, "yearId1");
  validateObjectId(yearId2, "yearId2");

  const [year1, year2] = await Promise.all([
    SchoolYear.findById(yearId1),
    SchoolYear.findById(yearId2),
  ]);

  if (!year1 || !year2) {
    throw new Error("Une des années scolaires est introuvable.");
  }

  const [stats1, stats2] = await Promise.all([
    getRegistrationStats({ schoolId, yearId: yearId1 }),
    getRegistrationStats({ schoolId, yearId: yearId2 }),
  ]);

  const calculateVariation = (value1, value2) => {
    const difference = value2 - value1;

    return {
      value1,
      value2,
      difference,
      percentage:
        value1 === 0
          ? null
          : Number(((difference / value1) * 100).toFixed(2)),
    };
  };

  return {
    years: {
      year1: year1.year,
      year2: year2.year,
    },

    totalRegistrations: calculateVariation(
      stats1.total,
      stats2.total
    ),

    active: calculateVariation(
      stats1.registerStatus.ACTIVE,
      stats2.registerStatus.ACTIVE
    ),

    suspended: calculateVariation(
      stats1.registerStatus.SUSPENDED,
      stats2.registerStatus.SUSPENDED
    ),

    cancelled: calculateVariation(
      stats1.registerStatus.CANCELLED,
      stats2.registerStatus.CANCELLED
    ),

    completed: calculateVariation(
      stats1.registerStatus.COMPLETED,
      stats2.registerStatus.COMPLETED
    ),

    tuitionAmount: calculateVariation(
      stats1.tuition.totalAmount,
      stats2.tuition.totalAmount
    ),

    tuitionCollected: calculateVariation(
      stats1.tuition.collected,
      stats2.tuition.collected
    ),

    tuitionRemaining: calculateVariation(
      stats1.tuition.remaining,
      stats2.tuition.remaining
    ),

    registrationFeesPaid: calculateVariation(
      stats1.registrationFees.paid,
      stats2.registrationFees.paid
    ),

    registrationFeesUnpaid: calculateVariation(
      stats1.registrationFees.unpaid,
      stats2.registrationFees.unpaid
    ),
  };
};

// =====================================================
// EXPORT SERVICE
// =====================================================

module.exports = {
  createRegistration,
  getAllRegistrations,
  getRegistrationById,
  updateRegistration,
  suspendRegistration,
  reactivateRegistration,
  cancelRegistration,
  completeRegistration,
  getRegistrationsByStudent,
  getRegistrationsByClassGroup,

  getRegistrationStats,
  getRegistrationStatsByCycle,
  getRegistrationStatsBySection,
  getRegistrationStatsByOption,
  getRegistrationStatsByClassGroup,
  getRegistrationStatsBySubCycle,
  getRegistrationStatsByLevel,
  getRegistrationStatsByGender,
  getRegistrationStatsByYear,

  getNewStudentsStats,
  getReRegistrationStats,
  getRegistrationComparisonStats,
};
