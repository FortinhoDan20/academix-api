
const Counter = require("../models/counter");

// ==========================================
// VALIDATION
// ==========================================

const validateCounterKey = (key) => {
  if (typeof key !== "string" || !key.trim()) {
    const error = new Error("La clé du compteur est obligatoire.");
    error.statusCode = 400;
    error.code = "INVALID_COUNTER_KEY";
    throw error;
  }

  return key.trim();
};

// ==========================================
// INITIALISATION D'UN COMPTEUR
// À appeler hors transaction
// ==========================================

const initializeCounter = async (key) => {
  const normalizedKey = validateCounterKey(key);

  try {
    await Counter.updateOne(
      { key: normalizedKey },
      {
        $setOnInsert: {
          sequence: 0,
        },
      },
      {
        upsert: true,
      },
    );
  } catch (error) {
    // Une autre requête a éventuellement créé
    // le même compteur simultanément.
    if (error.code !== 11000) {
      throw error;
    }

    const existingCounter = await Counter.findOne({
      key: normalizedKey,
    });

    if (!existingCounter) {
      throw error;
    }
  }
};

// ==========================================
// OBTENIR LE PROCHAIN NUMÉRO
// À utiliser dans la transaction métier
// ==========================================

const getNextSequence = async (key, session) => {
  const normalizedKey = validateCounterKey(key);

const options = {
  returnDocument: "after",
  upsert: false,
  runValidators: true,
};

  if (session) {
    options.session = session;
  }

  const counter = await Counter.findOneAndUpdate(
    { key: normalizedKey },
    {
      $inc: {
        sequence: 1,
      },
    },
    options,
  );

  if (!counter) {
    const error = new Error(
      `Le compteur "${normalizedKey}" n'est pas initialisé.`,
    );

    error.statusCode = 500;
    error.code = "COUNTER_NOT_INITIALIZED";

    throw error;
  }

  return counter.sequence;
};

// ==========================================
// FORMATAGE DES NUMÉROS
// ==========================================

const padSequence = (sequence, length = 6) => {
  if (!Number.isSafeInteger(sequence) || sequence < 1) {
    throw new Error("Le numéro de séquence est invalide.");
  }

  return String(sequence).padStart(length, "0");
};

// ==========================================
// EXPORTS
// ==========================================

module.exports = {
  initializeCounter,
  getNextSequence,
  padSequence,
};
