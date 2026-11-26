
require("dotenv").config({ path: ".env.test" });

const mongoose = require("mongoose");
const crypto = require("crypto");

const User = require("../models/user");
const UserActivationToken = require("../models/userActivationToken");

const USER_ID = "6afee7a8cc883b0c41fa07f0";

async function run() {
  try {
    // 1. Vérifier l'environnement.
    if (!process.env.MONGODB_URI) {
      throw new Error("MONGODB_URI absent de .env.test.");
    }

    const databaseName = new URL(process.env.MONGODB_URI).pathname.slice(1);

    if (databaseName !== "academix_test") {
      throw new Error(`Base interdite : ${databaseName}`);
    }

    // 2. Connexion à la base de test.
    await mongoose.connect(process.env.MONGODB_URI);

    console.log("Connexion à academix_test réussie.");

    // 3. Retrouver notre utilisateur déjà créé.
    const user = await User.findById(USER_ID);

    if (!user) {
      throw new Error("Utilisateur de test introuvable.");
    }

    if (
      user.accountStatus !== "PENDING_ACTIVATION" ||
      user.isActive !== false
    ) {
      throw new Error("Le compte n'est plus en attente d'activation.");
    }

    // 4. Révoquer les anciens jetons encore utilisables.
    const now = new Date();

    await UserActivationToken.updateMany(
      {
        userId: user._id,
        purpose: "ACCOUNT_ACTIVATION",
        usedAt: null,
        revokedAt: null,
      },
      {
        $set: { revokedAt: now },
      }
    );

    // 5. Générer un nouveau jeton.
    const rawToken = crypto.randomBytes(32).toString("hex");

    const tokenHash = crypto
      .createHash("sha256")
      .update(rawToken)
      .digest("hex");

    const expiresAt = new Date(now.getTime() + 30 * 60 * 1000);

    // 6. Enregistrer uniquement le hash.
    await UserActivationToken.create({
      userId: user._id,
      tokenHash,
      purpose: "ACCOUNT_ACTIVATION",
      expiresAt,
    });

    // 7. Afficher les informations nécessaires à Postman.
    console.log("\n===== PRÊT POUR POSTMAN =====");
    console.log("Utilisateur :", user.email);
    console.log("Statut :", user.accountStatus);
    console.log("Expiration :", expiresAt.toISOString());
    console.log("\nJETON DE TEST (à copier dans Postman) :");
    console.log(rawToken);
    console.log("\nNe partage pas ce jeton.");
    
  } catch (error) {
    console.error("\nÉCHEC :", error.message);
    process.exitCode = 1;
  } finally {
    if (mongoose.connection.readyState !== 0) {
      await mongoose.disconnect();
    }
  }
}

run();
