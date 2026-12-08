
const nodemailer = require("nodemailer");

let transporter = null;

// ==========================================
// CONFIGURATION DU MODE D'ENVOI
// ==========================================

function getEmailMode() {
  const environment = (
    process.env.NODE_ENV || "development"
  ).trim().toLowerCase();

  // MOCK par défaut en développement.
  // SMTP par défaut en production.
  const defaultMode =
    environment === "production" ? "smtp" : "mock";

  const mode = (
    process.env.EMAIL_MODE || defaultMode
  ).trim().toLowerCase();

  if (!["mock", "smtp"].includes(mode)) {
    throw new Error(
      "Le mode d'envoi des e-mails est invalide."
    );
  }

  // MOCK interdit en production.
  if (environment === "production" && mode === "mock") {
    throw new Error(
      "Le mode MOCK est interdit en production."
    );
  }

  return mode;
}

// ==========================================
// VALIDATION DE LA CONFIGURATION SMTP
// ==========================================

function getSmtpConfig() {
  const {
    SMTP_HOST,
    SMTP_PORT,
    SMTP_USER,
    SMTP_PASS,
    SMTP_FROM_NAME,
    SMTP_FROM_EMAIL,
  } = process.env;

  if (
    !SMTP_HOST ||
    !SMTP_PORT ||
    !SMTP_USER ||
    !SMTP_PASS ||
    !SMTP_FROM_EMAIL
  ) {
    throw new Error(
      "La configuration SMTP est incomplète."
    );
  }

  const port = Number(SMTP_PORT);

  if (!Number.isInteger(port) || port <= 0) {
    throw new Error("Le port SMTP est invalide.");
  }

  if (
    port !== 587 &&
    port !== 465 &&
    port !== 25
  ) {
    throw new Error(
      "Le port SMTP configuré n'est pas pris en charge."
    );
  }

  return {
    host: SMTP_HOST.trim(),
    port,
    user: SMTP_USER.trim(),
    pass: SMTP_PASS,
    fromName: SMTP_FROM_NAME?.trim() || "Academix ERP",
    fromEmail: SMTP_FROM_EMAIL.trim(),
  };
}

// ==========================================
// CRÉATION DU TRANSPORTEUR SMTP
// ==========================================

function getTransporter() {
  if (transporter) {
    return transporter;
  }

  const config = getSmtpConfig();

  transporter = nodemailer.createTransport({
    host: config.host,
    port: config.port,

    // Port 465 : TLS direct.
    // Port 587 : STARTTLS.
    secure: config.port === 465,

    // Exiger STARTTLS sur le port 587.
    requireTLS: config.port === 587,

    auth: {
      user: config.user,
      pass: config.pass,
    },

    connectionTimeout: 15000,
    greetingTimeout: 15000,
    socketTimeout: 30000,
  });

  return transporter;
}

// ==========================================
// CONFIGURATION DE L'EXPÉDITEUR
// ==========================================

function getEmailSender() {
  const config = getSmtpConfig();

  return {
    name: config.fromName,
    address: config.fromEmail,
  };
}

// ==========================================
// ENVOI DES E-MAILS
// ==========================================

async function sendEmail({
  to,
  subject,
  html,
  text,
}) {
  if (!to || typeof to !== "string") {
    throw new Error(
      "L'adresse du destinataire est obligatoire."
    );
  }

  if (
    !subject ||
    typeof subject !== "string" ||
    !html ||
    typeof html !== "string"
  ) {
    throw new Error(
      "Le sujet et le contenu HTML sont obligatoires."
    );
  }

  const mode = getEmailMode();

  // ========================================
  // MODE MOCK
  // ========================================

  if (mode === "mock") {
    console.log("\n========== EMAIL MOCK ==========");
    console.log("Destinataire :", to);
    console.log("Sujet :", subject);
    console.log(
      "Contenu texte :",
      text || "(non fourni)"
    );
    console.log("================================\n");

    return {
      success: true,
      mode: "mock",
      messageId: `mock-${Date.now()}`,
      message: "E-mail simulé avec succès.",
    };
  }

  // ========================================
  // MODE SMTP
  // ========================================

  try {
    const mailTransporter = getTransporter();
    const sender = getEmailSender();

    const result = await mailTransporter.sendMail({
      from: sender,
      to,
      subject,
      html,
      text: text || undefined,
    });

    console.log(
      "[EMAIL] E-mail envoyé avec succès :",
      result.messageId
    );

    return {
      success: true,
      mode: "smtp",
      messageId: result.messageId,
      message: "E-mail envoyé avec succès.",
    };
  } catch (error) {
    // Ne jamais exposer les identifiants SMTP.
    console.error("[EMAIL] Échec de l'envoi :", {
      message: error.message,
      code: error.code,
      responseCode: error.responseCode,
    });

    throw new Error(
      "L'envoi de l'e-mail a échoué."
    );
  }
}

// ==========================================
// VÉRIFICATION DE LA CONNEXION SMTP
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

  try {
    const mailTransporter = getTransporter();

    await mailTransporter.verify();

    return {
      success: true,
      mode: "smtp",
      message: "Connexion SMTP réussie.",
    };
  } catch (error) {
    console.error("[EMAIL] Échec de vérification SMTP :", {
      message: error.message,
      code: error.code,
      responseCode: error.responseCode,
    });

    throw new Error(
      "Impossible de vérifier la connexion SMTP."
    );
  }
}

// ==========================================
// FERMETURE DU TRANSPORTEUR
// ==========================================

function closeEmailTransporter() {
  if (transporter) {
    transporter.close();
    transporter = null;
  }
}

// ==========================================
// EXPORTS
// ==========================================

module.exports = {
  sendEmail,
  verifyEmailConnection,
  closeEmailTransporter,
};
