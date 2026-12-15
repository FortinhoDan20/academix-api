
const registerService = require("../services/registerService");

// =====================================================
// HELPER : RÉCUPÉRER LE SCHOOL ID
// =====================================================
const getSchoolId = (req) => {
  return req.user?.schoolId;
};

const getUserId = (req) => {
  return req.user?._id || req.user?.id;
};

// =====================================================
// CREATE REGISTRATION
// =====================================================


const createRegistration = async (req, res) => {
  
  try {
    const {
      studentId,
      yearId,
      cycleId,
      subCycle,
      sectionId,
      optionId,
      classGroupId,
    } = req.body;

    const schoolId = getSchoolId(req);
    const userId = getUserId(req);

   

    // Vérifier que l'établissement est identifié
    if (!schoolId) {
      return res.status(403).json({
        message: "Accès refusé : établissement non identifié.",
      });
    }

    // Vérifier les champs obligatoires
    if (!studentId || !yearId || !classGroupId) {
      return res.status(400).json({
        message:
          "studentId, yearId et classGroupId sont obligatoires.",
      });
    }

    // Création de l'inscription
    const registration = await registerService.createRegistration({
      schoolId,
      studentId,
      yearId,
      cycleId,
      subCycle,
      sectionId,
      optionId,
      classGroupId,
      userId,
    });

    return res.status(201).json({
      message: "Inscription créée avec succès.",
      data: registration,
    });
  } catch (error) {
    return res.status(400).json({
      message:
        error.message ||
        "Erreur lors de la création de l'inscription.",
    });
  }
};



// =====================================================
// GET ALL REGISTRATIONS
// =====================================================
const getAllRegistrations = async (req, res) => {
  try {
    const schoolId = getSchoolId(req);

    if (!schoolId) {
      return res.status(403).json({
        message: "Accès refusé : établissement non identifié.",
      });
    }

    const {
      yearId,
      classGroupId,
      studentId,
      registerStatus,
      paidStatus,
      page,
      limit,
      search,
    } = req.query;

    const result = await registerService.getAllRegistrations({
      schoolId,
      yearId,
      classGroupId,
      studentId,
      registerStatus,
      paidStatus,
      page,
      limit,
      search,
    });

    console.log("liste des inscrits :", result.data, "pagination:", result.pagination)

    return res.status(200).json({
      message: "Liste des inscriptions récupérée avec succès.",
      data: result.data,
      pagination: result.pagination,
    });
  } catch (error) {
    return res.status(400).json({
      message: error.message || "Erreur lors de la récupération des inscriptions.",
    });
  }
};

// =====================================================
// GET REGISTRATION BY ID
// =====================================================
const getRegistrationById = async (req, res) => {
  try {
    const schoolId = getSchoolId(req);
    const { registrationId } = req.params;

    if (!schoolId) {
      return res.status(403).json({
        message: "Accès refusé : établissement non identifié.",
      });
    }

    if (!registrationId) {
      return res.status(400).json({
        message: "registrationId est obligatoire.",
      });
    }

    const registration = await registerService.getRegistrationById({
      schoolId,
      registrationId,
    });

    return res.status(200).json({
      message: "Inscription récupérée avec succès.",
      data: registration,
    });
  } catch (error) {
    return res.status(400).json({
      message: error.message || "Erreur lors de la récupération de l'inscription.",
    });
  }
};

// =====================================================
// UPDATE REGISTRATION
// =====================================================
const updateRegistration = async (req, res) => {
  try {
    const schoolId = getSchoolId(req);
    const { registrationId } = req.params;
    const { classGroupId } = req.body;

    if (!schoolId) {
      return res.status(403).json({
        message: "Accès refusé : établissement non identifié.",
      });
    }

    if (!registrationId) {
      return res.status(400).json({
        message: "registrationId est obligatoire.",
      });
    }

    const registration = await registerService.updateRegistration({
      schoolId,
      registrationId,
      classGroupId,
    });

    return res.status(200).json({
      message: "Inscription mise à jour avec succès.",
      data: registration,
    });
  } catch (error) {
    return res.status(400).json({
      message: error.message || "Erreur lors de la mise à jour de l'inscription.",
    });
  }
};

// =====================================================
// SUSPEND REGISTRATION
// =====================================================
const suspendRegistration = async (req, res) => {
  try {
    const schoolId = getSchoolId(req);
    const { registrationId } = req.params;
   const { reason } = req.body || {};

    if (!schoolId) {
      return res.status(403).json({
        message: "Accès refusé : établissement non identifié.",
      });
    }

    if (!registrationId || !reason) {
      return res.status(400).json({
        message: "registrationId et reason sont obligatoires.",
      });
    }

    const registration = await registerService.suspendRegistration({
      schoolId,
      registrationId,
      reason,
    });

    return res.status(200).json({
      message: "Inscription suspendue avec succès.",
      data: registration,
    });
  } catch (error) {
    return res.status(400).json({
      message: error.message || "Erreur lors de la suspension de l'inscription.",
    });
  }
};

// =====================================================
// REACTIVATE REGISTRATION
// =====================================================
const reactivateRegistration = async (req, res) => {
  try {
    const schoolId = getSchoolId(req);
    const { registrationId } = req.params;

    if (!schoolId) {
      return res.status(403).json({
        message: "Accès refusé : établissement non identifié.",
      });
    }

    if (!registrationId) {
      return res.status(400).json({
        message: "registrationId est obligatoire.",
      });
    }

    const registration = await registerService.reactivateRegistration({
      schoolId,
      registrationId,
    });

    return res.status(200).json({
      message: "Inscription réactivée avec succès.",
      data: registration,
    });
  } catch (error) {
    return res.status(400).json({
      message: error.message || "Erreur lors de la réactivation de l'inscription.",
    });
  }
};

// =====================================================
// CANCEL REGISTRATION
// =====================================================
const cancelRegistration = async (req, res) => {
  try {
    const schoolId = getSchoolId(req);
    const { registrationId } = req.params;
    const { reason } = req.body || {};

    if (!schoolId) {
      return res.status(403).json({
        message: "Accès refusé : établissement non identifié.",
      });
    }

   

    if (!registrationId || !reason) {
      return res.status(400).json({
        message: "registrationId et reason sont obligatoires.",
      });
    }

    const registration = await registerService.cancelRegistration({
      schoolId,
      registrationId,
      reason,
    });

    return res.status(200).json({
      message: "Inscription annulée avec succès.",
      data: registration,
    });
  } catch (error) {
    return res.status(400).json({
      message: error.message || "Erreur lors de l'annulation de l'inscription.",
    });
  }
};

// =====================================================
// COMPLETE REGISTRATION
// =====================================================
const completeRegistration = async (req, res) => {
  try {
    const schoolId = getSchoolId(req);
    const { registrationId } = req.params;

    if (!schoolId) {
      return res.status(403).json({
        message: "Accès refusé : établissement non identifié.",
      });
    }

    if (!registrationId) {
      return res.status(400).json({
        message: "registrationId est obligatoire.",
      });
    }

    const registration = await registerService.completeRegistration({
      schoolId,
      registrationId,
    });

    return res.status(200).json({
      message: "Inscription clôturée avec succès.",
      data: registration,
    });
  } catch (error) {
    return res.status(400).json({
      message: error.message || "Erreur lors de la clôture de l'inscription.",
    });
  }
};

// =====================================================
// GET REGISTRATIONS BY STUDENT
// =====================================================
const getRegistrationsByStudent = async (req, res) => {
  try {
    const schoolId = getSchoolId(req);
    const { studentId } = req.params;

    if (!schoolId) {
      return res.status(403).json({
        message: "Accès refusé : établissement non identifié.",
      });
    }

    if (!studentId) {
      return res.status(400).json({
        message: "studentId est obligatoire.",
      });
    }

    const registrations = await registerService.getRegistrationsByStudent({
      schoolId,
      studentId,
    });

    return res.status(200).json({
      message: "Historique des inscriptions récupéré avec succès.",
      data: registrations,
    });
  } catch (error) {
    return res.status(400).json({
      message: error.message || "Erreur lors de la récupération de l'historique.",
    });
  }
};

// =====================================================
// GET REGISTRATIONS BY CLASS GROUP
// =====================================================
const getRegistrationsByClassGroup = async (req, res) => {
  try {
    const schoolId = getSchoolId(req);
    const { classGroupId } = req.params;
    const { registerStatus } = req.query;

    if (!schoolId) {
      return res.status(403).json({
        message: "Accès refusé : établissement non identifié.",
      });
    }

    if (!classGroupId) {
      return res.status(400).json({
        message: "classGroupId est obligatoire.",
      });
    }

    const registrations = await registerService.getRegistrationsByClassGroup({
      schoolId,
      classGroupId,
      registerStatus,
    });

    return res.status(200).json({
      message: "Inscriptions du groupe récupérées avec succès.",
      data: registrations,
    });
  } catch (error) {
    return res.status(400).json({
      message: error.message || "Erreur lors de la récupération des inscriptions du groupe.",
    });
  }
};

// =====================================================
// GET REGISTRATION STATISTICS
// =====================================================
const getRegistrationStats = async (req, res) => {
  try {
    const schoolId = getSchoolId(req);
    const { yearId } = req.query;

    if (!schoolId) {
      return res.status(403).json({
        message: "Accès refusé : établissement non identifié.",
      });
    }

    const stats = await registerService.getRegistrationStats({
      schoolId,
      yearId,
    });

    return res.status(200).json({
      message: "Statistiques des inscriptions récupérées avec succès.",
      data: stats,
    });
  } catch (error) {
    return res.status(400).json({
      message: error.message || "Erreur lors du calcul des statistiques.",
    });
  }
};


const getRegistersNoFeePaid = async (req, res) => {
  try {
     console.log("GET REGISTERS NO FEE PAID");
    const registrations =
      await registerService.getRegistrationsNoFeePaid({
        schoolId: req.user.schoolId,
      });

    return res.status(200).json({
      success: true,
      message: "Liste des inscriptions dont les frais d'inscription ne sont pas payés.",
      count: registrations.length,
      data: registrations,
    });
  } catch (error) {
    return res.status(500).json({
      success: false,
      message: error.message || "Erreur lors de la récupération des inscriptions non payées.",
    });
  }
};

// =====================================================
// GET REGISTRATION STATISTICS BY SCHOOL YEAR
// =====================================================
const getRegistrationStatsByYear = async (req, res) => {
  try {
    const schoolId = getSchoolId(req);
    const { fromYear, toYear } = req.query;

    if (!schoolId) {
      return res.status(403).json({
        message: "Accès refusé : établissement non identifié.",
      });
    }

    const stats = await registerService.getRegistrationStatsByYear({
      schoolId,
      fromYear,
      toYear,
    });

    return res.status(200).json({
      message:
        "Statistiques comparatives des inscriptions récupérées avec succès.",
      data: stats,
    });
  } catch (error) {
    return res.status(400).json({
      message:
        error.message ||
        "Erreur lors du calcul des statistiques comparatives.",
    });
  }
};

// =====================================================
// EXPORT CONTROLLER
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
  getRegistersNoFeePaid,
  getRegistrationStatsByYear
};
