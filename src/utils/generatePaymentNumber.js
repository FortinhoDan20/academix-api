const Counter = require("../models/counter");

const generatePaymentNumber = async (schoolId, session) => {
  if (!schoolId) {
    throw new Error("L'identifiant de l'établissement est obligatoire.");
  }

  if (!session) {
    throw new Error("Une session MongoDB est obligatoire.");
  }

  const year = new Date().getFullYear().toString();
  const key = `payment:${schoolId}:${year}`;

  const counter = await Counter.findOneAndUpdate(
    { key },
    {
      $inc: { sequence: 1 },
      $setOnInsert: { key },
    },
    {
      new: true,
      upsert: true,
      setDefaultsOnInsert: true,
      session,
    }
  );

  if (!counter) {
    throw new Error("Impossible de générer le numéro de paiement.");
  }

  return `PAY-${year}-${counter.sequence.toString().padStart(5, "0")}`;
};

module.exports = generatePaymentNumber;