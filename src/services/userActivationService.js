
const crypto = require("crypto");
const mongoose = require("mongoose");

const User = require("../models/user");
const UserActivationToken = require("../models/userActivationToken");
const School = require("../models/school");

const { sendEmail } = require("./emailService");
const { hashPassword, validatePassword } = require("./passwordService");

const TOKEN_EXPIRATION_MINUTES = 30;
const TOKEN_EXPIRATION_MS = TOKEN_EXPIRATION_MINUTES * 60 * 1000;

/**
 * Échappe les caractères HTML.
 */
function escapeHtml(value = "") {
  return String(value).replace(/[&<>"']/g, (char) => {
    const entities = {
      "&": "&amp;",
      "<": "&lt;",
      ">": "&gt;",
      '"': "&quot;",
      "'": "&#039;",
    };

    return entities[char];
  });
}

/**
 * Génère un jeton d'activation aléatoire.
 */
function generateRawToken() {
  return crypto.randomBytes(32).toString("hex");
}

/**
 * Calcule le hash SHA-256 du jeton.
 */
function hashToken(token) {
  return crypto.createHash("sha256").update(token).digest("hex");
}

/**
 * Construit l'e-mail d'activation.
 */
function buildActivationEmail(name, activationUrl) {
  const safeName = escapeHtml(name);
  const safeUrl = escapeHtml(activationUrl);

  return {
    subject: "Activation de votre compte Academix ERP",

    html: `
      <div style="font-family: Arial, sans-serif; line-height: 1.6;">
        <h2>Bienvenue sur Academix ERP</h2>

        <p>Bonjour ${safeName},</p>

        <p>
          Votre compte Academix ERP a été créé.
          Pour l'activer, veuillez cliquer sur le bouton ci-dessous.
        </p>

        <p style="margin: 30px 0;">
          <a
            href="${safeUrl}"
            style="
              background-color: #2563eb;
              color: #ffffff;
              padding: 12px 24px;
              text-decoration: none;
              border-radius: 6px;
            "
          >
            Activer mon compte
          </a>
        </p>

        <p>
          Ce lien est valable pendant ${TOKEN_EXPIRATION_MINUTES} minutes.
        </p>

        <p>
          Si vous n'êtes pas à l'origine de cette création de compte,
          veuillez ignorer cet e-mail.
        </p>

        <p>L'équipe Academix ERP</p>
      </div>
    `,

    text: `
Bonjour ${name},

Votre compte Academix ERP a été créé.

Pour l'activer, veuillez utiliser ce lien :
${activationUrl}

Ce lien est valable pendant ${TOKEN_EXPIRATION_MINUTES} minutes.

L'équipe Academix ERP
    `,
  };
}

/**
 * Émet un lien d'activation pour un compte en attente.
 */
async function issueActivationLink({ userId, createdBy = null }) {
  if (!userId || !mongoose.isValidObjectId(userId)) {
    throw new Error("L'identifiant de l'utilisateur est invalide.");
  }

  const user = await User.findById(userId);

  if (!user) {
    throw new Error("Utilisateur introuvable.");
  }

  if (user.accountStatus !== "PENDING_ACTIVATION" || user.isActive) {
    throw new Error("Ce compte n'est pas en attente d'activation.");
  }

  if (!user.email) {
    throw new Error("Aucune adresse e-mail n'est associée à ce compte.");
  }

  if (!process.env.ACADEMIX_FRONTEND_URL) {
    throw new Error("L'URL du frontend Academix ERP n'est pas configurée.");
  }

  const frontendUrl = process.env.ACADEMIX_FRONTEND_URL.replace(/\/+$/, "");

  let parsedFrontendUrl;

  try {
    parsedFrontendUrl = new URL(frontendUrl);
  } catch {
    throw new Error("L'URL du frontend Academix ERP est invalide.");
  }

  if (
    !["http:", "https:"].includes(parsedFrontendUrl.protocol) ||
    (process.env.NODE_ENV === "production" &&
      parsedFrontendUrl.protocol !== "https:")
  ) {
    throw new Error("Le frontend doit utiliser une URL HTTPS en production.");
  }

  const rawToken = generateRawToken();
  const tokenHash = hashToken(rawToken);

  const now = new Date();
  const expiresAt = new Date(
    now.getTime() + TOKEN_EXPIRATION_MS
  );

  // Révoquer les anciens liens encore utilisables.
  await UserActivationToken.updateMany(
    {
      userId: user._id,
      purpose: "ACCOUNT_ACTIVATION",
      usedAt: null,
      revokedAt: null,
    },
    {
      $set: {
        revokedAt: now,
      },
    }
  );

  // Enregistrer uniquement le hash du nouveau jeton.
  const activationToken = await UserActivationToken.create({
    userId: user._id,
    tokenHash,
    purpose: "ACCOUNT_ACTIVATION",
    expiresAt,
    createdBy,
  });

  const activationUrl =
    `${frontendUrl}/activate-account?token=${encodeURIComponent(rawToken)}`;

  const email = buildActivationEmail(user.name, activationUrl);

  let emailResult;

  try {
    emailResult = await sendEmail({
      to: user.email,
      subject: email.subject,
      html: email.html,
      text: email.text,
    });
  } catch (error) {
    // Révoquer le jeton si l'envoi échoue.
    await UserActivationToken.updateOne(
      { _id: activationToken._id },
      {
        $set: {
          revokedAt: new Date(),
        },
      }
    );

    throw new Error("Impossible d'envoyer l'e-mail d'activation.");
  }

  const response = {
    success: true,
    message: "Le lien d'activation a été envoyé.",
    expiresAt,
  };

  // Récupération du lien d'activation uniquement
  // en environnement de développement avec le mode MOCK.
  const environment = (
    process.env.NODE_ENV || "development"
  ).trim().toLowerCase();

  const isDevelopment = ["development", "dev"].includes(environment);
  const isMockMode = emailResult?.mode === "mock";

  if (isDevelopment && isMockMode) {
    response.development = {
      activationUrl,
    };
  }

  return response;
}

/**
 * Active un compte à partir du jeton reçu.
 */

/**
 * Active un compte à partir du jeton reçu.
 *
 * Si le compte appartient au PROMOTER principal,
 * l'établissement est également activé dans la même transaction.
 */


async function activateAccount({
  token,
  password,
  confirmPassword,
}) {
  let currentStep = "VALIDATION";

  // ==========================================
  // 1. VALIDATION DES DONNÉES
  // ==========================================

  if (!token || typeof token !== "string" ||
      !/^[a-f0-9]{64}$/i.test(token)) {
    throw new Error("Le jeton d'activation est invalide.");
  }

  if (
    typeof password !== "string" ||
    typeof confirmPassword !== "string" ||
    !password ||
    !confirmPassword ||
    password !== confirmPassword
  ) {
    throw new Error("Les mots de passe ne correspondent pas.");
  }

  validatePassword(password);

  const tokenHash = hashToken(token);
  const hashedPassword = await hashPassword(password);

  const session = await mongoose.startSession();

  let result = null;

  try {
    await session.withTransaction(async () => {
      const now = new Date();

      // ==========================================
      // 2. RECHERCHE ET VALIDATION DU TOKEN
      // ==========================================

      currentStep = "TOKEN_LOOKUP";

      const activationToken = await UserActivationToken.findOne({
        tokenHash,
        purpose: "ACCOUNT_ACTIVATION",
        usedAt: null,
        revokedAt: null,
        expiresAt: { $gt: now },
      }).session(session);

      if (!activationToken) {
        throw new Error(
          "Le lien d'activation est invalide, expiré ou déjà utilisé."
        );
      }

      // ==========================================
      // 3. VÉRIFICATION DE LA RÉFÉRENCE UTILISATEUR
      // ==========================================

      currentStep = "USER_LOOKUP";

      if (
        !activationToken.userId ||
        !mongoose.isValidObjectId(activationToken.userId)
      ) {
        throw new Error(
          "La référence utilisateur du jeton est invalide."
        );
      }

      const userId = activationToken.userId;

      console.log("[ACTIVATION] Recherche utilisateur :", {
        database: mongoose.connection.name,
        collection: User.collection.name,
        userId: String(userId),
      });

      const user = await User.findOne({
        _id: userId,
      })
        .select("+password")
        .session(session);

      if (!user) {
        console.error("[ACTIVATION] Utilisateur introuvable :", {
          database: mongoose.connection.name,
          collection: User.collection.name,
          userId: String(userId),
        });

        throw new Error("Utilisateur introuvable.");
      }

      console.log("[ACTIVATION] Utilisateur retrouvé :", {
        userId: String(user._id),
        role: user.role,
        accountStatus: user.accountStatus,
        isActive: user.isActive,
      });

      // ==========================================
      // 4. VALIDATION DE L'ÉTAT DU COMPTE
      // ==========================================

      currentStep = "USER_VALIDATION";

      if (
        user.accountStatus !== "PENDING_ACTIVATION" ||
        user.isActive !== false
      ) {
        throw new Error(
          "Ce compte ne peut pas être activé."
        );
      }

      // ==========================================
      // 5. ACTIVATION DU COMPTE
      // ==========================================

      currentStep = "USER_ACTIVATION";

      user.password = hashedPassword;
      user.accountStatus = "ACTIVE";
      user.isActive = true;
      user.emailVerifiedAt = now;
      user.mustChangePassword = false;
      user.activatedAt = now;
      user.activatedBy = null;

      await user.save({ session });

      // ==========================================
      // 6. ACTIVATION DE L'ÉTABLISSEMENT
      // UNIQUEMENT POUR LE PROMOTER PRINCIPAL
      // ==========================================

      currentStep = "SCHOOL_ACTIVATION";

      let activatedSchool = null;

      if (user.isPrimaryPromoter === true) {
        if (!user.schoolId) {
          throw new Error(
            "Le compte PROMOTER n'est associé à aucun établissement."
          );
        }

        const school = await School.findById(user.schoolId)
          .session(session);

        if (!school) {
          throw new Error(
            "L'établissement associé au PROMOTER est introuvable."
          );
        }

        if (!school.isInitialized) {
          throw new Error(
            "L'établissement doit être initialisé avant son activation."
          );
        }

        if (school.status !== "ACTIVE") {
          school.status = "ACTIVE";
          school.activatedAt = now;
          school.activatedBy = user._id;
          school.updatedBy = user._id;

          school.disabledAt = null;
          school.disabledBy = null;
          school.disabledReason = null;

          await school.save({ session });
        }

        activatedSchool = {
          id: school._id,
          schoolName: school.schoolName,
          status: school.status,
          isActive: school.isActive,
        };
      }

      // ==========================================
      // 7. CONSOMMATION DU TOKEN
      // ==========================================

      currentStep = "TOKEN_CONSUMPTION";

      activationToken.usedAt = now;

      await activationToken.save({ session });

      // ==========================================
      // 8. PRÉPARATION DE LA RÉPONSE
      // ==========================================

      currentStep = "RESPONSE";

      result = {
        success: true,
        message: "Votre compte a été activé avec succès.",
        userId: user._id,
        schoolId: user.schoolId || null,
        user: {
          id: user._id,
          name: user.name,
          role: user.role,
          accountStatus: user.accountStatus,
          isActive: user.isActive,
        },
        school: activatedSchool,
      };
    });

    return result;

  } catch (error) {
    console.error("[ACTIVATION] Échec :", {
      step: currentStep,
      message: error.message,
      name: error.name,
      code: error.code,
    });

    throw error;

  } finally {
    await session.endSession();
  }
}

module.exports = {
  issueActivationLink,
  activateAccount,
};
