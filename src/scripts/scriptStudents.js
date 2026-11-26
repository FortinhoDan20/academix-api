require("dotenv").config();

const mongoose = require("mongoose");
const connectDB = require("../config/db");
const User = require("../models/user");
const { addStudent } = require("../services/studentService");

// ==========================================
// CONFIGURATION
// ==========================================

const SCHOOL_ID = "6b0022ef87d94a5f700865bd";
const YEAR_ID = "6b0544a67fc24106ff1f579d";
const CYCLE_ID = "6b0197d21049b43edbce162d";
const CLASS_GROUP_ID = "6b05bb865791a00bbf170dec";

const TOTAL_STUDENTS = 39;

// ==========================================
// DONNEES FICTIVES
// ==========================================

const students = [
  ["KALONJI", "MUKUNA", "ALAIN", "M", "2018-03-12"],
  ["MBALA", "KASONGO", "PATRICK", "M", "2017-07-21"],
  ["ILUNGA", "KABONGO", "DAVID", "M", "2018-01-15"],
  ["KABILA", "LUNDA", "SARAH", "F", "2017-11-08"],
  ["MUKENDI", "BOLINGO", "JULIE", "F", "2018-05-14"],
  ["NGOY", "MUTOMBO", "JEAN", "M", "2017-09-23"],
  ["KASEBA", "MWAMBA", "PAUL", "M", "2018-06-19"],
  ["BONGA", "KALALA", "MIREILLE", "F", "2017-02-17"],
  ["LUBO", "KABWE", "CHRISTIAN", "M", "2018-04-11"],
  ["MABIALA", "KANKU", "ESTHER", "F", "2017-12-05"],
  ["TSHILOMBO", "MULUMBA", "JOSEPH", "M", "2018-08-20"],
  ["KIMBALA", "MALU", "GRACE", "F", "2017-06-10"],
  ["BAMBA", "KASAI", "MICHEL", "M", "2018-09-16"],
  ["LUKUSA", "MABELE", "ANNE", "F", "2017-04-22"],
  ["KABONGO", "MUKALA", "EMMANUEL", "M", "2018-02-13"],
  ["MUTU", "KALONDA", "DANIEL", "M", "2017-10-09"],
  ["MANGALA", "LUKOMBO", "RUTH", "F", "2018-07-18"],
  ["KASONGO", "MABIALA", "JACQUES", "M", "2017-03-27"],
  ["MBUYI", "KABILA", "CHRISTELLE", "F", "2018-10-12"],
  ["MULUMBA", "BONGO", "FRANCOIS", "M", "2017-05-19"],
  ["KANKU", "LUNDA", "BEATRICE", "F", "2018-12-07"],
  ["MWAMBA", "ILUNGA", "JEROME", "M", "2017-08-14"],
  ["KALALA", "MUKENDI", "ROSE", "F", "2018-11-22"],
  ["MABELE", "NGOY", "HERVE", "M", "2017-01-30"],
  ["MALU", "KASEBA", "DIANE", "F", "2018-03-09"],
  ["LUKOMBO", "TSHILOMBO", "ERIC", "M", "2017-06-26"],
  ["MUKALA", "BAMBA", "SANDRA", "F", "2018-08-03"],
  ["KABWE", "MANGALA", "ARTHUR", "M", "2017-12-18"],
  ["MUTOMBO", "KIMBALA", "FLORENCE", "F", "2018-05-23"],
  ["MABIALA", "MBALA", "RODRIGUE", "M", "2017-09-11"],
  ["LUNDA", "MUTU", "CLEMENT", "M", "2018-01-28"],
  ["BOLINGO", "KALONJI", "NAOMI", "F", "2017-07-04"],
  ["MULU", "KASONGO", "FELIX", "M", "2018-04-16"],
  ["KALONDA", "KABONGO", "IRENE", "F", "2017-02-24"],
  ["MUKUNA", "LUBO", "OLIVIER", "M", "2018-09-27"],
  ["KASAI", "MABELE", "CECILE", "F", "2017-11-16"],
  ["KANKU", "MANGALA", "ALEX", "M", "2018-06-05"],
  ["BONGO", "MWAMBA", "ELISE", "F", "2017-04-07"],
  ["MALU", "MBUYI", "BENJAMIN", "M", "2018-10-29"],
];

// ==========================================
// GENERATION DES DONNEES
// ==========================================

const generateStudentData = (student, index) => {
  const [nom, postnom, prenom, sexe, dateNaissance] = student;

  return {
    nom,
    postnom,
    prenom,
    sexe,
    nationalite: "CONGOLAISE",
    adresse: "Kisangani, RDC",
    dateNaissance,

    nomPere: `PERE ${index + 1}`,
    nomMere: `MERE ${index + 1}`,

    telephonePere: "",
    telephoneMere: "",

    yearId: YEAR_ID,
    cycleId: CYCLE_ID,
    classGroupId: CLASS_GROUP_ID,
  };
};

// ==========================================
// SCRIPT
// ==========================================

const seedStudents = async () => {
  let successCount = 0;
  let errorCount = 0;

  try {
    await connectDB();

    console.log("\n====================================");
    console.log("  INSCRIPTION DE 39 ELEVES");
    console.log("====================================\n");

    // ADMIN PRINCIPAL
    const admin = await User.findOne({
      schoolId: SCHOOL_ID,
      isPrimaryAdmin: true,
      isActive: true,
      accountStatus: "ACTIVE",
    });

    if (!admin) {
      throw new Error(
        "ADMIN principal actif introuvable pour cet établissement."
      );
    }

    console.log(`ADMIN trouvé : ${admin.name}`);
    console.log(`Nombre d'élèves à inscrire : ${TOTAL_STUDENTS}\n`);

    for (let i = 0; i < students.length; i++) {
      const studentData = generateStudentData(students[i], i);

      try {
        const result = await addStudent(
          SCHOOL_ID,
          studentData,
          admin._id
        );

        successCount++;

        console.log(
          `✓ ${successCount}/${TOTAL_STUDENTS} - ${result.student.nom} ${result.student.postnom} ${result.student.prenom} - ${result.student.matricule}`
        );
      } catch (error) {
        errorCount++;

        console.error(
          `✗ Élève ${i + 1} : ${students[i][0]} ${students[i][1]} ${students[i][2]}`
        );

        console.error(`  Motif : ${error.message}\n`);
      }
    }

    console.log("\n====================================");
    console.log("  BILAN");
    console.log("====================================");
    console.log(`Inscrits avec succès : ${successCount}`);
    console.log(`Échecs : ${errorCount}`);
    console.log(`Total traité : ${successCount + errorCount}`);
    console.log("====================================\n");
  } catch (error) {
    console.error("\nErreur du script :", error.message);
    process.exitCode = 1;
  } finally {
    await mongoose.disconnect();
    console.log("Connexion MongoDB fermée.");
  }
};

seedStudents();