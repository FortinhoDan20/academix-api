const ClassGroup = require("../models/classGroup");
const SchoolYear = require("../models/schoolYear");
const Cycle = require("../models/cycle");
const Student = require("../models/student");
const Register = require("../models/register");
const Payment = require("../models/payment");
const Fees = require("../models/fees");
const Classroom = require("../models/classroom");
const Counter = require("../models/counter");
const StudentFolder = require("../models/studentFolder");
const QRCode = require("qrcode");
const mongoose = require("mongoose");
const School = require("../models/school");

// =====================================================
// CUSTOM SERVICE ERROR
// =====================================================
const createError = (message, status = 400) => {
  const error = new Error(message);
  error.status = status;
  return error;
};

// =====================================================
// VALIDATE OBJECT ID
// =====================================================
const validateObjectId = (value, fieldName) => {
  if (!value || !mongoose.Types.ObjectId.isValid(value)) {
    throw createError(`${fieldName} invalide.`);
  }
};

// =====================================================
// ADD STUDENT
// ADMISSION: STUDENT + REGISTER + STUDENT FOLDER
// =====================================================
const addStudent = async (schoolId, data, userId) => {
  const session = await mongoose.startSession();

  try {
    session.startTransaction();

    const {
      nom,
      postnom,
      prenom,
      sexe,
      nationalite,
      adresse,
      dateNaissance,
      nomPere,
      nomMere,
      telephonePere,
      telephoneMere,
      subCycle,
      yearId,
      cycleId,
      classGroupId,
      admissionFiles,
    } = data;

    // ================= VALIDATION =================

    if (
      !nom ||
      !postnom ||
      !prenom ||
      !sexe ||
      !nationalite ||
      !adresse ||
      !dateNaissance ||
      !nomPere ||
      !nomMere ||
      !yearId ||
      !cycleId ||
      !classGroupId
    ) {
      throw createError("Veuillez compléter tous les champs obligatoires.");
    }

    if (!schoolId) {
      throw createError("Identifiant de l’établissement manquant.");
    }

    validateObjectId(yearId, "yearId");
    validateObjectId(cycleId, "cycleId");
    validateObjectId(classGroupId, "classGroupId");

    // ================= DATE VALIDATION =================

    if (typeof dateNaissance !== "string") {
      throw createError("Date de naissance invalide.");
    }

    const dateParts = dateNaissance.split("-");

    if (dateParts.length !== 3) {
      throw createError("Date invalide. Utilisez YYYY-MM-DD ou DD-MM-YYYY.");
    }

    let year;
    let month;
    let day;

    // YYYY-MM-DD
    if (dateParts[0].length === 4) {
      year = Number(dateParts[0]);
      month = Number(dateParts[1]);
      day = Number(dateParts[2]);
    }
    // DD-MM-YYYY
    else if (dateParts[2].length === 4) {
      day = Number(dateParts[0]);
      month = Number(dateParts[1]);
      year = Number(dateParts[2]);
    } else {
      throw createError("Date invalide. Utilisez YYYY-MM-DD ou DD-MM-YYYY.");
    }

    if (
      !Number.isInteger(year) ||
      !Number.isInteger(month) ||
      !Number.isInteger(day)
    ) {
      throw createError("Date de naissance invalide.");
    }

    const birthDate = new Date(Date.UTC(year, month - 1, day));

    // Validation stricte contre les dates inexistantes
    if (
      birthDate.getUTCFullYear() !== year ||
      birthDate.getUTCMonth() !== month - 1 ||
      birthDate.getUTCDate() !== day
    ) {
      throw createError("Date de naissance invalide.");
    }

    // Interdire les dates futures
    const today = new Date();

    const todayUTC = Date.UTC(
      today.getFullYear(),
      today.getMonth(),
      today.getDate(),
    );

    if (birthDate.getTime() > todayUTC) {
      throw createError("La date de naissance ne peut pas être dans le futur.");
    }

    // ================= SCHOOL YEAR =================

    const schoolYear = await SchoolYear.findById(yearId).session(session);

    if (!schoolYear) {
      throw createError("Année scolaire introuvable.", 404);
    }

    // ================= CYCLE =================

    const cycle = await Cycle.findOne({
      _id: cycleId,
      schoolId,
      isActive: true,
    }).session(session);

    if (!cycle) {
      throw createError(
        "Cycle scolaire introuvable ou inactif dans cet établissement.",
        404,
      );
    }

    // ================= SUB-CYCLE VALIDATION =================

    const isSecondary =
      cycle.name?.toLowerCase().includes("secondaire") ||
      cycle.name?.toLowerCase().includes("secondary");

    if (isSecondary) {
      if (!subCycle) {
        throw createError("Veuillez sélectionner le sous-cycle.");
      }

      if (!["ORIENTATION", "HUMANITE"].includes(subCycle)) {
        throw createError("Sous-cycle invalide.");
      }
    }

    const validatedSubCycle = isSecondary ? subCycle : null;

    // ================= CLASS GROUP =================

    const classGroup = await ClassGroup.findOne({
      _id: classGroupId,
      schoolId,
      yearId,
      cycleId,
      isActive: true,
    }).session(session);

    if (!classGroup) {
      throw createError(
        "Groupe pédagogique introuvable, inactif ou incompatible avec les données sélectionnées.",
        404,
      );
    }

    // ================= CLASSROOM =================

    const classroom = await Classroom.findOne({
      _id: classGroup.classroomId,
      schoolId,
      isActive: true,
    }).session(session);

    if (!classroom) {
      throw createError(
        "La salle associée au groupe pédagogique est introuvable ou inactive.",
        404,
      );
    }

    // ================= FEES =================

    const fees = await Fees.findOne({
      schoolId,
      cycleId,
      yearId,
      status: "ONGOING",
    }).session(session);

    if (!fees) {
      throw createError(
        "Aucune grille tarifaire active configurée pour ce cycle et cette année scolaire.",
      );
    }

    // ================= CAPACITY =================

    const totalRegister = await Register.countDocuments({
      schoolId,
      yearId,
      classGroupId,
      registerStatus: {
        $in: ["ACTIVE", "SUSPENDED"],
      },
    }).session(session);

    if (totalRegister >= classroom.capacity) {
      throw createError(
        "Ce groupe pédagogique a atteint la capacité maximale de sa salle.",
      );
    }

    // ================= MATRICULE =================

    const school = await School.findById(schoolId).session(session);

    if (!school) {
      throw createError("Établissement introuvable.", 404);
    }

    if (!school.schoolCode) {
      throw createError("Le code de l'établissement est manquant.", 400);
    }

    const currentYear = new Date().getFullYear();
    const shortYear = String(currentYear).slice(-2);

    // Compteur permanent par établissement
    const counterKey = `student:${school.schoolCode}`;

    const counter = await Counter.findOneAndUpdate(
      { key: counterKey },
      { $inc: { sequence: 1 } },
      {
        upsert: true,
        returnDocument: "after",
        session,
      },
    );

    const seq = counter.sequence;

    const matricule = `${school.schoolCode}${shortYear}${String(seq).padStart(3, "0")}A`;
    // ================= CREATE STUDENT =================

    const students = await Student.create(
      [
        {
          schoolId,
          matricule,
          nom: nom.trim(),
          postnom: postnom.trim(),
          prenom: prenom.trim(),
          sexe,
          nationalite: nationalite.trim(),
          adresse: adresse.trim(),
          dateNaissance: birthDate,
          nomPere: nomPere.trim(),
          nomMere: nomMere.trim(),
          telephonePere,
          telephoneMere,
        },
      ],
      { session },
    );

    const createdStudent = students[0];

    // ================= QR CODE =================

    const studentInfoUrl = `https://academix-app-673b.onrender.com/student/infos/qrcode/${createdStudent._id}`;

    createdStudent.qrCode = await QRCode.toDataURL(studentInfoUrl);

    await createdStudent.save({ session });

    // ================= CREATE REGISTER =================

    const registers = await Register.create(
      [
        {
          schoolId,
          studentId: createdStudent._id,
          yearId,
          subCycle: validatedSubCycle,
          classGroupId,
          registerDate: new Date(),
          registerStatus: "ACTIVE",
          yearStatus: "ONGOING",
          fraisInscription: fees.registerTotal,
          registrationFeePaid: false,
          tuitionFee: fees.tuitionFee,
          montantPaye: 0,
          reste: fees.tuitionFee,
          paidStatus: "AUCUN_PAIEMENT",
        },
      ],
      { session },
    );

    const createdRegister = registers[0];

    // ================= CREATE STUDENT FOLDER =================

    const attestation = admissionFiles?.attestation;
    const bulletin = admissionFiles?.bulletin;

    const studentFolders = await StudentFolder.create(
      [
        {
          schoolId,
          studentId: createdStudent._id,

          attestation: attestation?.url
            ? {
                url: attestation.url,
                publicId: attestation.public_id,
                fileName: attestation.name,
                uploadedAt: new Date(),
              }
            : {},

          bulletin: bulletin?.url
            ? {
                url: bulletin.url,
                publicId: bulletin.public_id,
                fileName: bulletin.name,
                uploadedAt: new Date(),
              }
            : {},

          createdBy: userId,
          updatedBy: userId,
        },
      ],
      { session },
    );

    const createdStudentFolder = studentFolders[0];

    // ================= COMMIT =================

    await session.commitTransaction();

    return {
      student: createdStudent,
      register: createdRegister,
      studentFolder: createdStudentFolder,
    };
  } catch (error) {
    if (session.inTransaction()) {
      await session.abortTransaction();
    }

    if (error.code === 11000) {
      console.error("DUPLICATE KEY ERROR:", error.keyPattern);
      console.error("DUPLICATE KEY VALUE:", error.keyValue);
      console.error("ERROR MESSAGE:", error.message);
      console.error("ERROR STACK:", error.stack);

      throw createError("Un doublon existe déjà.", 400);
    }

    throw error;
  } finally {
    await session.endSession();
  }
};

// =====================================================
// GET ALL STUDENTS
// =====================================================
const getAllStudents = async (schoolId) => {
  if (!schoolId) {
    throw createError("Identifiant de l’établissement manquant.");
  }

  return Student.find({ schoolId }).sort({ createdAt: -1 });
};

// =====================================================
// GET STUDENT BY ID
// =====================================================
const getStudentById = async (schoolId, studentId) => {
  if (!schoolId) {
    throw createError("Identifiant de l’établissement manquant.");
  }

  validateObjectId(studentId, "studentId");

  const student = await Student.findOne({
    _id: studentId,
    schoolId,
  }).populate("schoolId");

  if (!student) {
    throw createError("Élève introuvable.", 404);
  }

const registers = await Register.find({
  schoolId,
  studentId: student._id,
})
  .populate("yearId", "year")
  .populate({
    path: "classGroupId",
    populate: [
      {
        path: "cycleId",
        select: "name",
      },
      {
        path: "sectionId",
        select: "name",
      },
      {
        path: "optionId",
        select: "name",
      },
      {
        path: "classroomId",
        select: "name",
      },
    ],
  });

  const registersWithPayments = await Promise.all(
    registers.map(async (register) => {
      const payments = await Payment.find({
        registerId: register._id,
      }).populate("cashierId", "nom prenom");

      return {
        ...register.toObject(),
        payments,
      };
    }),
  );

  return {
    student,
    registers: registersWithPayments,
  };
};

// =====================================================
// UPDATE STUDENT
// =====================================================
const updateStudent = async (schoolId, studentId, data) => {
  if (!schoolId) {
    throw createError("Identifiant de l’établissement manquant.");
  }

  validateObjectId(studentId, "studentId");

  // Fields permitted for student profile update
  const allowedFields = [
    "nom",
    "postnom",
    "prenom",
    "sexe",
    "nationalite",
    "adresse",
    "dateNaissance",
    "nomPere",
    "nomMere",
    "telephonePere",
    "telephoneMere",
  ];

  const updateData = {};

  for (const field of allowedFields) {
    if (Object.prototype.hasOwnProperty.call(data, field)) {
      updateData[field] = data[field];
    }
  }

  if (Object.keys(updateData).length === 0) {
    throw createError("Aucune donnée autorisée à modifier.");
  }

  if (updateData.dateNaissance !== undefined) {
    const dateValue = updateData.dateNaissance;

    if (typeof dateValue === "string") {
      let parsedDate;

      if (dateValue.includes("-")) {
        const parts = dateValue.split("-");

        if (parts[0].length === 4) {
          parsedDate = new Date(
            Number(parts[0]),
            Number(parts[1]) - 1,
            Number(parts[2]),
          );
        } else {
          parsedDate = new Date(
            Number(parts[2]),
            Number(parts[1]) - 1,
            Number(parts[0]),
          );
        }
      }

      if (!parsedDate || isNaN(parsedDate.getTime())) {
        throw createError("Date de naissance invalide.");
      }

      updateData.dateNaissance = parsedDate;
    }
  }

  const updatedStudent = await Student.findOneAndUpdate(
    {
      _id: studentId,
      schoolId,
    },
    { $set: updateData },
    {
      returnDocument: "after",
      runValidators: true,
    },
  );

  if (!updatedStudent) {
    throw createError("Élève introuvable.", 404);
  }

  return updatedStudent;
};

// =====================================================
// SEARCH STUDENTS FOR RE-REGISTRATION
// =====================================================
const searchStudents = async (schoolId, search) => {
  if (typeof search !== "string" || !search.trim()) {
    throw createError("Veuillez saisir un terme de recherche.");
  }

  if (!schoolId) {
    throw createError("Identifiant de l’établissement manquant.");
  }

  const safeSearch = search.trim().replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const regex = new RegExp(safeSearch, "i");

  return Student.find({
    schoolId,
    $or: [
      { matricule: regex },
      { nom: regex },
      { postnom: regex },
      { prenom: regex },
    ],
  })
    .select(
      "matricule nom postnom prenom sexe dateNaissance nationalite status",
    )
    .sort({ nom: 1, postnom: 1, prenom: 1 })
    .limit(20);
};

// =====================================================
// EXPORT
// =====================================================
module.exports = {
  addStudent,
  getAllStudents,
  getStudentById,
  updateStudent,
  searchStudents,
};
