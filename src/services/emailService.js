
const nodemailer = require("nodemailer");

let transporter = null;

// ==========================================
// CONFIGURATION DU MODE D'ENVOI
// ==========================================

function getEmailMode() {
  const environment = (
    process.env.NODE_ENV || "development"
  ).toLowerCase();

  // En développement, MOCK est le mode par défaut.
  const defaultMode =
    environment === "production" ? "smtp" : "mock";

  const mode = (
    process.env.EMAIL_MODE || defaultMode
  ).trim().toLowerCase();

  if (!["mock", "smtp"].includes(mode)) {
    throw new Error("Le mode d'envoi des e-mails est invalide.");
  }

  // Sécurité : interdire MOCK en production.
  if (environment === "production" && mode === "mock") {
    throw new Error(
      "Le mode MOCK est interdit en environnement de production."
    );
  }

  return mode;
}

// ==========================================
// CONFIGURATION SMTP
// ==========================================

function getTransporter() {
  if (transporter) {
    return transporter;
  }

  const {
    SMTP_HOST,
    SMTP_PORT,
    SMTP_USER,
    SMTP_PASS,
  } = process.env;

  if (!SMTP_HOST || !SMTP_PORT || !SMTP_USER || !SMTP_PASS) {
    throw new Error("La configuration SMTP est incomplète.");
  }

  const port = Number(SMTP_PORT);

  if (!Number.isInteger(port) || port <= 0) {
    throw new Error("Le port SMTP est invalide.");
  }

  transporter = nodemailer.createTransport({
    host: SMTP_HOST,
    port,
    secure: port === 465,
    auth: {
      user: SMTP_USER,
      pass: SMTP_PASS,
    },
  });

  return transporter;
}

// ==========================================
// ENVOI DES E-MAILS
// ==========================================

async function sendEmail({ to, subject, html, text }) {
  if (!to || typeof to !== "string") {
    throw new Error("L'adresse du destinataire est obligatoire.");
  }

  if (!subject || !html) {
    throw new Error(
      "Le sujet et le contenu HTML sont obligatoires."
    );
  }

  const mode = getEmailMode();

  // ------------------------------------------
  // MODE MOCK
  // ------------------------------------------

  if (mode === "mock") {
    console.log("\n========== EMAIL MOCK ==========");
    console.log("Destinataire :", to);
    console.log("Sujet :", subject);
    console.log("Contenu texte :", text || "(non fourni)");
    console.log("================================\n");

    return {
      success: true,
      mode: "mock",
      messageId: `mock-${Date.now()}`,
      message: "E-mail simulé avec succès.",
    };
  }

  // ------------------------------------------
  // MODE SMTP
  // ------------------------------------------

  const fromName =
    process.env.EMAIL_FROM_NAME || "Academix ERP";

  const fromAddress = process.env.EMAIL_FROM_ADDRESS;

  if (!fromAddress) {
    throw new Error(
      "L'adresse expéditrice n'est pas configurée."
    );
  }

  const mailTransporter = getTransporter();

  try {
    const result = await mailTransporter.sendMail({
      from: {
        name: fromName,
        address: fromAddress,
      },
      to,
      subject,
      html,
      text: text || undefined,
    });

    return {
      success: true,
      mode: "smtp",
      messageId: result.messageId,
      message: "E-mail envoyé avec succès.",
    };
  } catch (error) {
    console.error("Erreur SMTP :", error.message);

    throw new Error("L'envoi de l'e-mail a échoué.");
  }
}

// ==========================================
// VERIFICATION DE LA CONNEXION EMAIL
// ==========================================

async function verifyEmailConnection() {
  const mode = getEmailMode();

  if (mode === "mock") {
    return {
      success: true,
      mode: "mock",
      message:
        "Mode simulation actif. Aucune connexion SMTP nécessaire.",
    };
  }

  const mailTransporter = getTransporter();

  try {
    await mailTransporter.verify();

    return {
      success: true,
      mode: "smtp",
      message: "Connexion SMTP réussie.",
    };
  } catch (error) {
    console.error("Erreur de vérification SMTP :", error.message);

    throw new Error(
      "Impossible de vérifier la connexion SMTP."
    );
  }
}

// ==========================================
// EXPORTS
// ==========================================

module.exports = {
  sendEmail,
  verifyEmailConnection,
};
