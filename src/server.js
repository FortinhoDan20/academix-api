
//require("dotenv").config();
const path = require("path");

const envFile = process.env.NODE_ENV === "test"
  ? ".env.test"
  : ".env";

require("dotenv").config({
  path: path.resolve(process.cwd(), envFile),
});

const app = require("./app");
const connectDB = require("./config/db");

const PORT = process.env.PORT || 5001;

const startServer = async () => {
  try {
    await connectDB();

    const server = app.listen(PORT, () => {
      console.log(
        `Academix ERP démarré sur le port ${PORT}`
      );

      console.log(
        `Environnement : ${process.env.NODE_ENV || "development"}`
      );
    });

    return server;

  } catch (error) {
    console.error(
      "Erreur au démarrage du serveur :",
      error
    );

    process.exit(1);
  }
};

startServer();
