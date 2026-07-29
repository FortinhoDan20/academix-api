const Student = require("../models/student");
const Register = require("../models/register");
const Payment = require("../models/payment");
const Fees = require("../models/fees");
const Classroom = require("../models/classroom");
const QRCode = require("qrcode");
const AuditLogger = require("../models/auditLog");
const Counter = require("../models/counter");

const mongoose = require("mongoose");

const addStudent = async (req, res) => {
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
      yearId,
      cycleId,
      classroomId,
      sectionId,
      optionId,
    } = req.body;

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
      !classroomId
    ) {
      throw new Error("Veuillez compléter tous les champs obligatoires.");
    }

    // ================= VALIDATION OBJECT ID =================

    const objectIds = {
      yearId,
      cycleId,
      classroomId,
    };

    for (const [key, value] of Object.entries(objectIds)) {
      if (!mongoose.Types.ObjectId.isValid(value)) {
        throw new Error(`${key} invalide.`);
      }
    }

    if (sectionId && !mongoose.Types.ObjectId.isValid(sectionId)) {
      throw new Error("sectionId invalide.");
    }

    if (optionId && !mongoose.Types.ObjectId.isValid(optionId)) {
      throw new Error("optionId invalide.");
    }

    // ================= DATE =================

    let birthDate;

    if (dateNaissance.includes("-")) {
      const parts = dateNaissance.split("-");

      // Cas input HTML : YYYY-MM-DD
      if (parts[0].length === 4) {
        birthDate = new Date(
          Number(parts[0]),
          Number(parts[1]) - 1,
          Number(parts[2]),
        );
      }

      // Cas manuel : DD-MM-YYYY
      else {
        birthDate = new Date(
          Number(parts[2]),
          Number(parts[1]) - 1,
          Number(parts[0]),
        );
      }
    }

    if (!birthDate || isNaN(birthDate.getTime())) {
      throw new Error("Date invalide. Utilisez DD-MM-YYYY.");
    }

    // ================= MATRICULE =================

    const currentYear = new Date().getFullYear();

    const shortYear = currentYear.toString().slice(-2);

    const counter = await Counter.findOneAndUpdate(
      {
        name: "student",
        schoolId: req.user.schoolId,
        year: currentYear,
      },

      {
        $inc: {
          seq: 1,
        },
      },

      {
        upsert: true,
        returnDocument: "after",
        session,
      },
    );

    let seq = counter.seq;

    let matricule = `${shortYear}${String(seq).padStart(5, "0")}`;

    // Sécurité doublon matricule

    while (
      await Student.exists({
        schoolId: req.user.schoolId,
        matricule,
      }).session(session)
    ) {
      seq++;

      await Counter.findOneAndUpdate(
        {
          name: "student",
          schoolId: req.user.schoolId,
          year: currentYear,
        },

        {
          $set: {
            seq,
          },
        },

        {
          session,
        },
      );

      matricule = `${shortYear}${String(seq).padStart(5, "0")}`;
    }

    console.log("Matricule généré :", matricule);

    // ================= FRAIS =================

    const fees = await Fees.findOne({
      schoolId: req.user.schoolId,
      cycleId,
      status: "ONGOING",
    }).session(session);

    if (!fees) {
      throw new Error("Aucun frais configuré pour ce cycle.");
    }

    // ================= CLASSE =================

    const classroom = await Classroom.findById(classroomId).session(session);

    if (!classroom) {
      throw new Error("Salle de classe introuvable.");
    }

    const totalRegister = await Register.countDocuments({
      classroomId,

      yearId,
    }).session(session);

    if (totalRegister >= classroom.nombrePlace) {
      throw new Error("Cette salle est déjà complète.");
    }

    // ================= CREATION STUDENT =================

    const students = await Student.create(
      [
        {
          schoolId: req.user.schoolId,

          matricule,

          nom,

          postnom,

          prenom,

          sexe,

          nationalite,

          adresse,

          dateNaissance: birthDate,

          nomPere,

          nomMere,

          telephonePere,

          telephoneMere,
        },
      ],

      {
        session,
      },
    );

    const createdStudent = students[0];

    // ================= QR CODE =================

    const qrData = `${process.env.FRONTEND_URL}/student-dossier-byqrcode/${createdStudent._id}`;

    const qrCode = await QRCode.toDataURL(qrData);

    createdStudent.qrCode = qrCode;

    await createdStudent.save({
      session,
    });

    // ================= REGISTER =================

    const registers = await Register.create(
      [
        {
          schoolId: req.user.schoolId,
          studentId: createdStudent._id,
          yearId,
          cycleId,
          sectionId: sectionId || null,
          optionId: optionId || null,
          classroomId,
          registerDate: new Date(),
          registrationFeePaid: false,
          tuitionStatus: "Unpaid",
          registerStatus: "ACTIVE",
          yearStatus: "ONGOING",
          fraisInscription: Number(fees.registerTotal),
          tuitionFee: Number(fees.tuitionFee),
          montantPaye: 0,
          reste: Number(fees.tuitionFee),
          paidStatus: "AUCUN_PAIEMENT",
        },
      ],

      {
        session,
      },
    );

    const createdRegister = registers[0];

    // ================= VALIDATION =================

    await session.commitTransaction();

    return res.status(201).json({
      error: false,

      message: "Élève enregistré avec succès.",

      data: {
        student: createdStudent,

        register: createdRegister,
      },
    });
  } catch (error) {
    await session.abortTransaction();

      if (error.code === 11000) {
      return res.status(400).json({
        error: true,

        message: error.keyPattern?.matricule
          ? `Le matricule ${error.keyValue.matricule} existe déjà.`
          : "Un doublon existe déjà.",
      });
    }

    return res.status(500).json({
      error: true,

      message: error.message || "Erreur serveur.",
    });
  } finally {
    session.endSession();
  }
};

const getAllStudents = async (req, res) => {
  try {
    const students = await Student.find({ schoolId: req.user.schoolId })
      .populate("schoolId")
      .sort({ createdAt: -1 });

    res.json(students);
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

const getStudentById = async (req, res) => {
  try {
    const student = await Student.findById(req.params.id).populate("schoolId");

    if (!student) {
      return res.status(404).json({ message: "Student not found" });
    }

    const registers = await Register.find({
      studentId: req.params.id,
    })
      .populate("yearId", "year")
      .populate("cycleId", "name")
      .populate("sectionId", "name")
      .populate("optionId", "name")
      .populate("classroomId", "name");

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

    res.json({
      error: false,
      data: {
        student,
        registers: registersWithPayments,
      },
    });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

const updateStudent = async (req, res) => {
  try {
    const updated = await Student.findByIdAndUpdate(
      req.params.id,
      { $set: req.body },
      { returnDocument: "after" },
    );

    if (!updated) {
      return res.status(404).json({ message: "Student not found" });
    }

    res.json({
      message: "Student updated successfully",
      student: updated,
    });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

module.exports = {
  addStudent,
  getAllStudents,
  getStudentById,
  updateStudent,
};
