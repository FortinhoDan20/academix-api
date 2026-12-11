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

function buildActivationEmail(name, username, schoolName, activationUrl) {
  const safeName = escapeHtml(name);
  const safeUsername = escapeHtml(username);
  const safeSchoolName = escapeHtml(schoolName || "Academix ERP");
  const safeUrl = escapeHtml(activationUrl);

  return {
    subject: "Activation de votre compte Academix ERP",

    html: `
      <div style="font-family: Arial, sans-serif; line-height: 1.7; color: #333; max-width: 600px; margin: auto;">
        <h2 style="color: #2563eb;">Bienvenue sur Academix ERP</h2>

        <p>Bonjour <strong>${safeName}</strong>,</p>

        <p>
          Votre compte a été créé avec succès sur Academix ERP.
        </p>

        <p>
          Établissement : <strong>${safeSchoolName}</strong>
        </p>

        <h3>Vos informations de connexion</h3>

        <div style="background: #f3f4f6; padding: 16px; border-radius: 8px;">
          <p>
            <strong>Nom d'utilisateur :</strong>
            ${safeUsername}
          </p>

          <p>
            <strong>Mot de passe :</strong>
            À définir lors de l'activation.
          </p>
        </div>

        <p>
          Cliquez sur le bouton ci-dessous pour activer votre compte
          et définir votre mot de passe.
        </p>

        <p style="margin: 30px 0;">
          <a
            href="${safeUrl}"
            style="background: #2563eb; color: white; padding: 12px 24px; text-decoration: none; border-radius: 6px; display: inline-block;"
          >
            Activer mon compte
          </a>
        </p>

        <p>
          Ce lien expire après ${TOKEN_EXPIRATION_MINUTES} minutes.
        </p>

        <p>
          Conservez votre nom d'utilisateur pour vos prochaines connexions.
        </p>

        <p>
          Si vous n'êtes pas à l'origine de cette création,
          veuillez ignorer cet e-mail.
        </p>

        <p>
          Cordialement,<br />
          <strong>L'équipe Academix ERP</strong>
        </p>
      </div>
    `,

    text: `
Bonjour ${name},

Votre compte Academix ERP a été créé avec succès.

Établissement : ${schoolName || "Academix ERP"}

INFORMATIONS DE CONNEXION
Nom d'utilisateur : ${username}
Mot de passe : À définir lors de l'activation.

Activez votre compte et définissez votre mot de passe en utilisant ce lien :
${activationUrl}

Ce lien expire après ${TOKEN_EXPIRATION_MINUTES} minutes.

Conservez votre nom d'utilisateur pour vos prochaines connexions.

Cordialement,
L'équipe Academix ERP
    `,
  };
}
// ==========================================
// ÉMISSION DU LIEN D'ACTIVATION
// ==========================================

async function issueActivationLink({ userId, createdBy = null }) {
  // 1. Vérifier l'identifiant utilisateur.
  if (!userId || !mongoose.isValidObjectId(userId)) {
    throw new Error("L'identifiant de l'utilisateur est invalide.");
  }

  // 2. Vérifier l'existence et l'état du compte.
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

  if (!user.nomUtilisateur) {
    throw new Error("Aucun nom d'utilisateur n'est associé à ce compte.");
  }

  // 3. Récupérer l'établissement associé au compte.
  const school = user.schoolId
    ? await School.findById(user.schoolId).select("schoolName")
    : null;

  if (!school) {
    throw new Error(
      "L'établissement associé à cet utilisateur est introuvable.",
    );
  }

  // 4. Vérifier l'URL frontend.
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

  // 5. Générer le nouveau jeton.
  const rawToken = generateRawToken();
  const tokenHash = hashToken(rawToken);
  const now = new Date();
  const expiresAt = new Date(now.getTime() + TOKEN_EXPIRATION_MS);

  // 6. Enregistrer le jeton avant l'envoi de l'e-mail.
  const activationToken = await UserActivationToken.create({
    userId: user._id,
    tokenHash,
    purpose: "ACCOUNT_ACTIVATION",
    expiresAt,
    createdBy,
  });

  const activationUrl = `${frontendUrl}/activate-account?token=${encodeURIComponent(rawToken)}`;

  const email = buildActivationEmail(
    user.name,
    user.nomUtilisateur,
    school.schoolName,
    activationUrl,
  );

  // 7. Envoyer le nouvel e-mail.
  let emailResult;

  try {
    emailResult = await sendEmail({
      to: user.email,
      subject: email.subject,
      html: email.html,
      text: email.text,
    });
  } catch (error) {
    // Si l'envoi échoue, le jeton créé ne doit plus être utilisable.
    try {
      await UserActivationToken.updateOne(
        { _id: activationToken._id },
        {
          $set: {
            revokedAt: new Date(),
          },
        },
      );
    } catch (revokeError) {
      console.error(
        "[ACTIVATION] Impossible de révoquer le jeton après échec d'envoi :",
        revokeError.message,
      );
    }

    console.error("[ACTIVATION] Échec de l'envoi de l'e-mail :", error.message);

    throw new Error("Impossible d'envoyer l'e-mail d'activation.");
  }

  // 8. Révoquer les anciens jetons uniquement après confirmation de l'envoi.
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
      },
    );
  } catch (error) {
    previousTokensRevoked = false;

    console.error(
      "[ACTIVATION] Échec de révocation des anciens jetons :",
      error.message,
    );
  }

  // 9. Préparer la réponse.
  const response = {
    success: true,
    message: "Le lien d'activation a été envoyé.",
    expiresAt,
    previousTokensRevoked,
  };

  // Retourner le lien uniquement en développement avec le mode MOCK.
  const environment = (process.env.NODE_ENV || "development")
    .trim()
    .toLowerCase();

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

async function activateAccount({ token, password, confirmPassword }) {
  let session = null;
  let currentStep = "VALIDATION";

  try {
    // 1. Validation des données.
    if (!token || typeof token !== "string" || !/^[a-f0-9]{64}$/i.test(token)) {
      throw new Error("Le jeton d'activation est invalide.");
    }

    if (
      typeof password !== "string" ||
      typeof confirmPassword !== "string" ||
      !password ||
      !confirmPassword
    ) {
      throw new Error("Le mot de passe et sa confirmation sont obligatoires.");
    }

    if (password !== confirmPassword) {
      throw new Error("Les mots de passe ne correspondent pas.");
    }

    // 2. Vérifier la politique de sécurité du mot de passe.
    const passwordValidation = validatePassword(password);

    if (!passwordValidation.valid) {
      throw new Error(passwordValidation.message);
    }

    const tokenHash = hashToken(token);

    // 3. Vérification préalable du jeton.
    currentStep = "TOKEN_PRECHECK";

    const existingToken = await UserActivationToken.findOne({
      tokenHash,
      purpose: "ACCOUNT_ACTIVATION",
      usedAt: null,
      revokedAt: null,
      expiresAt: { $gt: new Date() },
    }).select("_id");

    if (!existingToken) {
      throw new Error("Le lien est invalide, expiré ou déjà utilisé.");
    }

    const hashedPassword = await hashPassword(password);

    // 4. Démarrer la transaction.
    currentStep = "TRANSACTION";
    session = await mongoose.startSession();

    let result = null;

    await session.withTransaction(async () => {
      const now = new Date();

      // 5. Consommation atomique du jeton.
      currentStep = "TOKEN_CONSUMPTION";

      const activationToken = await UserActivationToken.findOneAndUpdate(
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
        },
      );

      if (!activationToken) {
        throw new Error("Le lien est invalide, expiré ou déjà utilisé.");
      }

      // 6. Rechercher l'utilisateur.
      currentStep = "USER_LOOKUP";

      if (
        !activationToken.userId ||
        !mongoose.isValidObjectId(activationToken.userId)
      ) {
        throw new Error("La référence utilisateur du jeton est invalide.");
      }

      const user = await User.findById(activationToken.userId).session(session);

      if (!user) {
        throw new Error("Utilisateur introuvable.");
      }

      // 7. Vérifier l'état du compte.
      currentStep = "USER_VALIDATION";

      if (
        user.accountStatus !== "PENDING_ACTIVATION" ||
        user.isActive !== false
      ) {
        throw new Error("Ce compte ne peut pas être activé.");
      }

      // 8. Activer le compte utilisateur.
      currentStep = "USER_ACTIVATION";

      user.password = hashedPassword;
      user.accountStatus = "ACTIVE";
      user.isActive = true;
      user.emailVerifiedAt = now;
      user.mustChangePassword = false;
      user.activatedAt = now;
      user.activatedBy = null;

      await user.save({ session });

      // 9. Activation automatique uniquement lors de
      // la première activation du PROMOTER principal.

      currentStep = "SCHOOL_ACTIVATION";

      let activatedSchool = null;

      if (user.isPrimaryPromoter === true) {
        if (!user.schoolId) {
          throw new Error(
            "Le compte PROMOTER n'est associé à aucun établissement.",
          );
        }

        const school = await School.findById(user.schoolId).session(session);

        if (!school) {
          throw new Error(
            "L'établissement associé au PROMOTER est introuvable.",
          );
        }

        if (!school.isInitialized) {
          throw new Error(
            "L'établissement doit être initialisé avant son activation.",
          );
        }

        // Seul le statut initial PENDING_ACTIVATION
        // permet l'activation automatique par le PROMOTER.
        if (school.status === "PENDING_ACTIVATION") {
          school.status = "ACTIVE";
          school.activatedAt = now;
          school.activatedBy = user._id;
          school.updatedBy = user._id;

          school.disabledAt = null;
          school.disabledBy = null;
          school.disabledReason = null;

          await school.save({ session });
        }

        // INACTIVE et SUSPENDED ne sont jamais
        // réactivés par l'activation du compte PROMOTER.
        activatedSchool = {
          id: school._id,
          schoolName: school.schoolName,
          status: school.status,
          isActive: school.status === "ACTIVE",
        };
      }

      // 10. Préparer le résultat.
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
