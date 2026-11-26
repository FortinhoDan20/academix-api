const mongoose = require("mongoose");

const connectDB = async () => {
  try {
    await mongoose.connect(process.env.MONGODB_URI);

    console.log("MongoDB connecté");
    console.log("Base de données active :", mongoose.connection.name);
    console.log("Environnement :", process.env.NODE_ENV || "development");

  } catch (error) {
    console.error("Erreur connexion MongoDB :", error);
    process.exit(1);
  }
};

module.exports = connectDB;