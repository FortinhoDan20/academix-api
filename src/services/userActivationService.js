
const crypto = require("crypto");
const mongoose = require("mongoose");

const User = require("../models/user");
const UserActivationToken = require("../models/userActivationToken");
const School = require("../models/school");

const { sendEmail } = require("./emailService");
const { hashPassword, validatePassword } = require("./passwordService");

const TOKEN_EXPIRATION_MINUTES = 30;
const TOKEN_EXPIRATION_MS = TOKEN_EXPIRATION_MINUTES * 60 * 1000;

// ==========================================
// UTILITAIRES
// ==========================================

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

function generateRawToken() {
  return crypto.randomBytes(32).toString("hex");
}

function hashToken(token) {
  return crypto.createHash("sha256").update(token).digest("hex");
}

// ==========================================
// EMAIL D'ACTIVATION
// ==========================================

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

// ==========================================
// ÉMISSION DU LIEN D'ACTIVATION
// ==========================================

async function issueActivationLink({ userId, createdBy = null }) {
  // 1. Vérifier l'identifiant utilisateur

  if (!userId || !mongoose.isValidObjectId(userId)) {
    throw new Error("L'identifiant de l'utilisateur est invalide.");
  }

  // 2. Vérifier l'existence du compte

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

  // 3. Vérifier l'URL frontend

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
    throw new Error(
      "Le frontend doit utiliser une URL HTTPS en production."
    );
  }

  // 4. Générer le nouveau jeton

  const rawToken = generateRawToken();
  const tokenHash = hashToken(rawToken);

  const now = new Date();

  const expiresAt = new Date(
    now.getTime() + TOKEN_EXPIRATION_MS
  );

  // 5. Enregistrer le nouveau jeton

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

  // 6. Envoyer le nouvel e-mail

  let emailResult;

  try {
    emailResult = await sendEmail({
      to: user.email,
      subject: email.subject,
      html: email.html,
      text: email.text,
    });
  } catch (error) {
    // L'envoi a échoué : le nouveau jeton ne doit pas rester utilisable.

    try {
      await UserActivationToken.updateOne(
        { _id: activationToken._id },
        {
          $set: {
            revokedAt: new Date(),
          },
        }
      );
    } catch (revokeError) {
      console.error(
        "[ACTIVATION] Impossible de révoquer le jeton après échec d'envoi :",
        revokeError.message
      );
    }

    console.error(
      "[ACTIVATION] Échec de l'envoi de l'e-mail :",
      error.message
    );

    throw new Error("Impossible d'envoyer l'e-mail d'activation.");
  }

  // 7. Révoquer les anciens jetons uniquement après
  // confirmation de l'envoi du nouvel e-mail.

  let previousTokensRevoked = true;

  try {
    await UserActivationToken.updateMany(
      {
        userId: user._id,
        purpose: "ACCOUNT_ACTIVATION",
        _id: { $ne: activationToken._id },
        usedAt: null,
        revokedAt: null,
      },
      {
        $set: {
          revokedAt: new Date(),
        },
      }
    );
  } catch (error) {
    // Important : ne jamais révoquer le nouveau jeton ici.
    // L'e-mail a déjà été envoyé à l'utilisateur.

    previousTokensRevoked = false;

    console.error(
      "[ACTIVATION] Échec de révocation des anciens jetons :",
      error.message
    );
  }

  // 8. Préparer la réponse

  const response = {
    success: true,
    message: "Le lien d'activation a été envoyé.",
    expiresAt,
    previousTokensRevoked,
  };

  // Retourner le lien uniquement en développement avec MOCK.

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

// ==========================================
// ACTIVATION DU COMPTE
// ==========================================

async function activateAccount({
  token,
  password,
  confirmPassword,
}) {
  let session = null;
  let currentStep = "VALIDATION";

  try {
    // ========================================
    // 1. VALIDATION DES DONNÉES
    // ========================================

    if (
      !token ||
      typeof token !== "string" ||
      !/^[a-f0-9]{64}$/i.test(token)
    ) {
      throw new Error("Le jeton d'activation est invalide.");
    }

    if (
      typeof password !== "string" ||
      typeof confirmPassword !== "string" ||
      !password ||
      !confirmPassword
    ) {
      throw new Error(
        "Le mot de passe et sa confirmation sont obligatoires."
      );
    }

    if (password !== confirmPassword) {
      throw new Error("Les mots de passe ne correspondent pas.");
    }

    // 2. Vérifier la politique de sécurité du mot de passe

    const passwordValidation = validatePassword(password);

    if (!passwordValidation.valid) {
      throw new Error(passwordValidation.message);
    }

    const tokenHash = hashToken(token);

    // ========================================
    // 3. VÉRIFICATION PRÉALABLE DU JETON
    // ========================================

    currentStep = "TOKEN_PRECHECK";

    const existingToken = await UserActivationToken.findOne({
      tokenHash,
      purpose: "ACCOUNT_ACTIVATION",
      usedAt: null,
      revokedAt: null,
      expiresAt: { $gt: new Date() },
    }).select("_id");

    if (!existingToken) {
      throw new Error(
        "Le lien est invalide, expiré ou déjà utilisé."
      );
    }

    // Hacher le mot de passe uniquement après validation
    // du jeton et des données.

    const hashedPassword = await hashPassword(password);

    // ========================================
    // 4. DÉMARRER LA TRANSACTION
    // ========================================

    currentStep = "TRANSACTION";

    session = await mongoose.startSession();

    let result = null;

    await session.withTransaction(async () => {
      const now = new Date();

      // ======================================
      // 5. CONSOMMATION ATOMIQUE DU JETON
      // ======================================

      currentStep = "TOKEN_CONSUMPTION";

      const activationToken =
        await UserActivationToken.findOneAndUpdate(
          {
            tokenHash,
            purpose: "ACCOUNT_ACTIVATION",
            usedAt: null,
            revokedAt: null,
            expiresAt: { $gt: now },
          },
          {
            $set: {
              usedAt: now,
            },
          },
          {
            new: true,
            session,
          }
        );

      if (!activationToken) {
        throw new Error(
          "Le lien est invalide, expiré ou déjà utilisé."
        );
      }

      // ======================================
      // 6. RECHERCHE DE L'UTILISATEUR
      // ======================================

      currentStep = "USER_LOOKUP";

      if (
        !activationToken.userId ||
        !mongoose.isValidObjectId(activationToken.userId)
      ) {
        throw new Error(
          "La référence utilisateur du jeton est invalide."
        );
      }

      const user = await User.findById(
        activationToken.userId
      ).session(session);

      if (!user) {
        throw new Error("Utilisateur introuvable.");
      }

      // ======================================
      // 7. VÉRIFICATION DE L'ÉTAT DU COMPTE
      // ======================================

      currentStep = "USER_VALIDATION";

      if (
        user.accountStatus !== "PENDING_ACTIVATION" ||
        user.isActive !== false
      ) {
        throw new Error("Ce compte ne peut pas être activé.");
      }

      // ======================================
      // 8. ACTIVATION DU COMPTE UTILISATEUR
      // ======================================

      currentStep = "USER_ACTIVATION";

      user.password = hashedPassword;
      user.accountStatus = "ACTIVE";
      user.isActive = true;
      user.emailVerifiedAt = now;
      user.mustChangePassword = false;
      user.activatedAt = now;
      user.activatedBy = null;

      await user.save({ session });

      // ======================================
      // 9. ACTIVATION DE L'ÉTABLISSEMENT
      // UNIQUEMENT POUR LE PROMOTER PRINCIPAL
      // ======================================

      currentStep = "SCHOOL_ACTIVATION";

      let activatedSchool = null;

      if (user.isPrimaryPromoter === true) {
        if (!user.schoolId) {
          throw new Error(
            "Le compte PROMOTER n'est associé à aucun établissement."
          );
        }

        const school = await School.findById(
          user.schoolId
        ).session(session);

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

      // ======================================
      // 10. PRÉPARER LE RÉSULTAT
      // ======================================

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
    if (session) {
      await session.endSession();
    }
  }
}

// ==========================================
// EXPORTS
// ==========================================

module.exports = {
  issueActivationLink,
  activateAccount,
};
