
//require("dotenv").config();



const express = require("express");
const cors = require("cors");
const cookieParser = require("cookie-parser");
const path = require("path");
const fs = require("fs");
const envFile = process.env.NODE_ENV === "test"
  ? ".env.test"
  : ".env";

require("dotenv").config({
  path: path.resolve(process.cwd(), envFile),
});

const app = express();

// ==========================================
// CONFIGURATION GÉNÉRALE
// ==========================================

const NODE_ENV = process.env.NODE_ENV || "development";

const FRONTEND_URL =
  process.env.FRONTEND_URL || "http://localhost:5173";

// Si l'application est derrière un proxy,
// configurer TRUST_PROXY dans le fichier .env.
if (process.env.TRUST_PROXY === "true") {
  app.set("trust proxy", 1);
}

// ==========================================
// CORS
// ==========================================

app.use(
  cors({
    origin: FRONTEND_URL,
    credentials: true,
    methods: ["GET", "POST", "PUT", "PATCH", "DELETE"],
    allowedHeaders: ["Content-Type", "Authorization"],
  })
);

// ==========================================
// BODY PARSERS
// ==========================================

app.use(express.json({ limit: "1mb" }));

app.use(
  express.urlencoded({
    extended: true,
    limit: "1mb",
  })
);

// ==========================================
// COOKIE PARSER
// ==========================================

app.use(cookieParser());

// ==========================================
// ROUTE DE TEST
// ==========================================

app.get("/", (req, res) => {
  return res.status(200).json({
    success: true,
    message: "WELCOME TO ACADEMIX-ERP MANAGEMENT",
    environment: NODE_ENV,
  });
});

// ==========================================
// CHARGEMENT DYNAMIQUE DES ROUTES
// ==========================================

const routesPath = path.join(__dirname, "routes");

if (!fs.existsSync(routesPath)) {
  throw new Error("Le dossier routes est introuvable.");
}

const routeFiles = fs
  .readdirSync(routesPath)
  .filter((file) => file.endsWith(".js"))
  .sort();

for (const file of routeFiles) {
  const routeName = path.basename(file, ".js");
  const routePath = path.join(routesPath, file);

  try {
    const route = require(routePath);

    if (typeof route !== "function") {
      throw new Error(
        `Le fichier ${file} n'exporte pas un routeur Express valide.`
      );
    }

    app.use(`/api/${routeName}`, route);

    console.log(`Route /api/${routeName} chargée`);

  } catch (error) {
    console.error(
      `Erreur de chargement de la route ${file}:`,
      error
    );

    // Ne pas démarrer avec des routes manquantes.
    throw error;
  }
}

// ==========================================
// ROUTE 404
// ==========================================

app.use((req, res) => {
  return res.status(404).json({
    success: false,
    code: "ROUTE_NOT_FOUND",
    message: `Route introuvable : ${req.method} ${req.originalUrl}`,
  });
});

// ==========================================
// GESTION GLOBALE DES ERREURS
// ==========================================

app.use((err, req, res, next) => {
  console.error("Erreur API :", err);

  if (res.headersSent) {
    return next(err);
  }

  const statusCode = err.statusCode || err.status || 500;

  return res.status(statusCode).json({
    success: false,
    code: err.code || "INTERNAL_SERVER_ERROR",
    message:
      statusCode >= 500 && NODE_ENV === "production"
        ? "Une erreur interne est survenue."
        : err.message || "Une erreur est survenue.",
  });
});

// ==========================================
// EXPORT
// ==========================================

module.exports = app;
