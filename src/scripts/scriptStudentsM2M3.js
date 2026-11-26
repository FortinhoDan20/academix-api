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

const CLASS_GROUPS = [
  {
    name: "M2",
    classGroupId: "6b07218788d96dcbaef5f530",
    students: [
      ["KABASELE", "MUKONGO", "FELICITE", "F", "2017-02-14"],
      ["MBOKA", "LUKALA", "JONATHAN", "M", "2017-06-21"],
      ["KALAMBA", "MUTUNGA", "SANDRINE", "F", "2017-03-09"],
      ["MUKADI", "KASONGO", "BENJAMIN", "M", "2017-08-17"],
      ["BOLANDA", "MABIKA", "ESTELLE", "F", "2017-11-12"],
      ["KISANGANI", "MULONGO", "ARMAND", "M", "2017-04-25"],
      ["MANGENE", "KALONJI", "CHRISTINE", "F", "2017-09-16"],
      ["KAMBA", "MBALA", "DANIEL", "M", "2017-01-19"],
      ["LUKI", "MUTOMBO", "CAROLINE", "F", "2017-12-04"],
      ["BASOKO", "MUKENDI", "PATRICK", "M", "2017-05-11"],
      ["KIBONGE", "MALU", "JULIETTE", "F", "2017-07-28"],
      ["MABUNDA", "KASAI", "MICHEL", "M", "2017-03-17"],
      ["KALUNGA", "BONGO", "IRENE", "F", "2017-10-23"],
      ["MUKWANGA", "KABILA", "JEAN", "M", "2017-02-07"],
      ["KASEREKA", "LUNDA", "MIREILLE", "F", "2017-06-14"],
      ["MUTSHIMA", "KANKU", "OLIVIER", "M", "2017-08-03"],
      ["BILONGO", "MABELE", "RACHEL", "F", "2017-04-18"],
      ["KABAMBA", "MWAMBA", "DAVID", "M", "2017-11-25"],
      ["MUKOMBO", "ILUNGA", "SANDRA", "F", "2017-01-13"],
      ["KALIMA", "NGOY", "ALEX", "M", "2017-09-07"],
      ["MALENGA", "MUKALA", "GRACE", "F", "2017-05-29"],
      ["KASIKA", "KABWE", "EMMANUEL", "M", "2017-12-16"],
      ["MABONGO", "MANGALA", "DIANE", "F", "2017-07-05"],
      ["LUKAMBA", "TSHILOMBO", "ERIC", "M", "2017-03-22"],
      ["KIMONDO", "MUTU", "BEATRICE", "F", "2017-10-11"],
      ["BAMUKA", "KALONDA", "FRANCOIS", "M", "2017-02-26"],
      ["MUKALAY", "MBUYI", "NAOMI", "F", "2017-06-30"],
      ["KASEMBE", "BOLINGO", "ARTHUR", "M", "2017-08-22"],
      ["KABONGO", "MABIALA", "FLORENCE", "F", "2017-04-05"],
      ["MULENDA", "MUKUNA", "RODRIGUE", "M", "2017-11-19"],
      ["KALENGA", "KASONGO", "CLEMENT", "M", "2017-01-27"],
      ["MABUYA", "LUBO", "NAOMI", "F", "2017-09-13"],
      ["KAMULE", "MABELE", "FELIX", "M", "2017-05-08"],
      ["MUKASA", "KABONGO", "IRENE", "F", "2017-12-21"],
      ["BANGALA", "MUTOMBO", "OLIVIER", "M", "2017-03-15"],
      ["KASONGO", "KALALA", "CECILE", "F", "2017-07-19"],
      ["MUKENDI", "KANKU", "ALEX", "M", "2017-10-06"],
      ["MABIKA", "MWAMBA", "ELISE", "F", "2017-04-28"],
      ["KALONJI", "MALU", "BENJAMIN", "M", "2017-08-10"],
      ["LUNGA", "MUKADI", "SOPHIE", "F", "2017-11-02"],
    ],
  },

  {
    name: "M3",
    classGroupId: "6b0721da88d96dcbaef5f531",
    students: [
      ["KABUYA", "MUKONGO", "JACQUES", "M", "2016-02-11"],
      ["MABASA", "LUKALA", "FABIENNE", "F", "2016-06-23"],
      ["KALONDA", "MUTUNGA", "CHRISTIAN", "M", "2016-03-17"],
      ["MUKWENA", "KASONGO", "SANDRA", "F", "2016-08-19"],
      ["BOLINGA", "MABIKA", "PATRICK", "M", "2016-11-09"],
      ["KISULU", "MULONGO", "ESTHER", "F", "2016-04-26"],
      ["MANGALA", "KALONJI", "DAVID", "M", "2016-09-14"],
      ["KAMBA", "MBALA", "MIREILLE", "F", "2016-01-22"],
      ["LUKONGO", "MUTOMBO", "JEAN", "M", "2016-12-07"],
      ["BASILE", "MUKENDI", "CAROLINE", "F", "2016-05-18"],
      ["KIBASA", "MALU", "OLIVIER", "M", "2016-07-13"],
      ["MABENGA", "KASAI", "JULIETTE", "F", "2016-03-28"],
      ["KALUBI", "BONGO", "MICHEL", "M", "2016-10-15"],
      ["MUKUNA", "KABILA", "RACHEL", "F", "2016-02-05"],
      ["KASONGO", "LUNDA", "ARMAND", "M", "2016-06-17"],
      ["MUTOMBO", "KANKU", "IRENE", "F", "2016-08-24"],
      ["BILAMBA", "MABELE", "BENJAMIN", "M", "2016-04-12"],
      ["KABONGO", "MWAMBA", "GRACE", "F", "2016-11-27"],
      ["MUKOMBE", "ILUNGA", "DANIEL", "M", "2016-01-16"],
      ["KALIMA", "NGOY", "SANDRINE", "F", "2016-09-03"],
      ["MALONDA", "MUKALA", "ERIC", "M", "2016-05-25"],
      ["KASIKA", "KABWE", "BEATRICE", "F", "2016-12-14"],
      ["MABONGA", "MANGALA", "FRANCOIS", "M", "2016-07-08"],
      ["LUKAMBA", "TSHILOMBO", "NAOMI", "F", "2016-03-21"],
      ["KIMBONGO", "MUTU", "ARTHUR", "M", "2016-10-29"],
      ["BAMUKI", "KALONDA", "DIANE", "F", "2016-02-18"],
      ["MUKALU", "MBUYI", "RODRIGUE", "M", "2016-06-09"],
      ["KASEMBA", "BOLINGO", "CECILE", "F", "2016-08-06"],
      ["KABILA", "MABIALA", "FELIX", "M", "2016-04-23"],
      ["MULUNDA", "MUKUNA", "SOPHIE", "F", "2016-11-16"],
      ["KALENGA", "KASONGO", "PATRICK", "M", "2016-01-30"],
      ["MABUYA", "LUBO", "ESTELLE", "F", "2016-09-21"],
      ["KAMUNGA", "MABELE", "JONATHAN", "M", "2016-05-14"],
      ["MUKASA", "KABONGO", "CAROLINE", "F", "2016-12-02"],
      ["BANGALA", "MUTOMBO", "DAVID", "M", "2016-03-12"],
      ["KASAI", "KALALA", "MIREILLE", "F", "2016-07-27"],
      ["MUKENDI", "KANKU", "MICHEL", "M", "2016-10-08"],
      ["MABIKA", "MWAMBA", "RACHEL", "F", "2016-04-16"],
      ["KALONJI", "MALU", "OLIVIER", "M", "2016-08-29"],
      ["LUNGA", "MUKADI", "JULIETTE", "F", "2016-11-20"],
    ],
  },
];

// ==========================================
// GENERATION DES DONNEES
// ==========================================

const generateStudentData = (student, index, group) => {
  const [nom, postnom, prenom, sexe, dateNaissance] = student;

  return {
    nom,
    postnom,
    prenom,
    sexe,
    nationalite: "CONGOLAISE",
    adresse: "Kisangani, RDC",
    dateNaissance,

    nomPere: `PERE ${group.name} ${index + 1}`,
    nomMere: `MERE ${group.name} ${index + 1}`,

    telephonePere: "",
    telephoneMere: "",

    yearId: YEAR_ID,
    cycleId: CYCLE_ID,
    classGroupId: group.classGroupId,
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
    console.log("  INSCRIPTION DES ELEVES M2 ET M3");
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

    console.log(`ADMIN trouvé : ${admin.name}\n`);

    for (const group of CLASS_GROUPS) {
      console.log("\n------------------------------------");
      console.log(`  INSCRIPTION ${group.name}`);
      console.log("------------------------------------\n");

      console.log(`Nombre d'élèves : ${group.students.length}\n`);

      for (let i = 0; i < group.students.length; i++) {
        const studentData = generateStudentData(
          group.students[i],
          i,
          group
        );

        try {
          const result = await addStudent(
            SCHOOL_ID,
            studentData,
            admin._id
          );

          successCount++;

          console.log(
            `✓ ${group.name} - ${i + 1}/${group.students.length} - ${result.student.nom} ${result.student.postnom} ${result.student.prenom} - ${result.student.matricule}`
          );
        } catch (error) {
          errorCount++;

          console.error(
            `✗ ${group.name} - Élève ${i + 1} : ${group.students[i][0]} ${group.students[i][1]} ${group.students[i][2]}`
          );

          console.error(`  Motif : ${error.message}\n`);
        }
      }
    }

    console.log("\n====================================");
    console.log("  BILAN GLOBAL");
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