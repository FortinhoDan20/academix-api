
require("dotenv").config();

const mongoose = require("mongoose");

const connectDB = require("../config/db");
const School = require("../models/school");
const Counter = require("../models/counter");

const SCHOOL_ID = "6b0022ef87d94a5f700865bd";
const SCHOOL_CODE = "ECO-000001";
const COUNTER_KEY = "SCHOOL:GLOBAL";

const migrateSchoolCodes = async () => {
  let session;

  try {
    await connectDB();

    session = await mongoose.startSession();

    await session.withTransaction(async () => {
      const schoolObjectId = new mongoose.Types.ObjectId(SCHOOL_ID);

      // 1. Vérifier que l'établissement existe
      const school = await School.findById(SCHOOL_ID).session(session);

      if (!school) {
        throw new Error("Établissement introuvable.");
      }

      // 2. Vérifier que le code n'appartient pas à un autre établissement
      const existingCode = await School.findOne({
        schoolCode: SCHOOL_CODE,
        _id: { $ne: schoolObjectId },
      }).session(session);

      if (existingCode) {
        throw new Error(
          `Le code ${SCHOOL_CODE} appartient déjà à un autre établissement.`
        );
      }

      // 3. Vérifier les autres établissements sans code
      const schoolsWithoutCode = await School.find({
        _id: { $ne: schoolObjectId },
        $or: [
          { schoolCode: { $exists: false } },
          { schoolCode: null },
          { schoolCode: "" },
        ],
      })
        .select("_id schoolName")
        .session(session);

      if (schoolsWithoutCode.length > 0) {
        throw new Error(
          "D'autres établissements n'ont pas encore de code. " +
          "Migration interrompue pour éviter des données incohérentes."
        );
      }

      // 4. Attribuer le code à l'établissement s'il n'en possède pas
      if (school.schoolCode && school.schoolCode !== SCHOOL_CODE) {
        throw new Error(
          `L'établissement possède déjà le code ${school.schoolCode}.`
        );
      }

      if (!school.schoolCode) {
        const result = await School.collection.updateOne(
          {
            _id: schoolObjectId,
            $or: [
              { schoolCode: { $exists: false } },
              { schoolCode: null },
              { schoolCode: "" },
            ],
          },
          {
            $set: { schoolCode: SCHOOL_CODE },
          },
          { session }
        );

        if (result.modifiedCount !== 1) {
          throw new Error("Impossible d'attribuer le code à l'établissement.");
        }
      }

      // 5. Initialiser le compteur sans écraser une valeur existante
      const counter = await Counter.findOne({
        key: COUNTER_KEY,
      }).session(session);

      if (!counter) {
        await Counter.create(
          [
            {
              key: COUNTER_KEY,
              sequence: 1,
            },
          ],
          { session }
        );
      } else if (counter.sequence < 1) {
        await Counter.updateOne(
          { key: COUNTER_KEY },
          { $set: { sequence: 1 } },
          { session }
        );
      }

      console.log("Migration effectuée dans la transaction.");
    });

    console.log("Établissement :", SCHOOL_ID);
    console.log("Code attribué :", SCHOOL_CODE);
    console.log("Compteur :", COUNTER_KEY);
    console.log("Migration terminée avec succès.");
  } catch (error) {
    console.error("Échec de la migration :", error.message);
    process.exitCode = 1;
  } finally {
    if (session) {
      await session.endSession();
    }

    await mongoose.disconnect();
  }
};

migrateSchoolCodes();
