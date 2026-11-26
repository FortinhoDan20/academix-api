
require("dotenv").config({ path: ".env.test" });

const mongoose = require("mongoose");
const crypto = require("crypto");

const User = require("../models/user");
const UserActivationToken = require("../models/userActivationToken");

const {
  issueActivationLink,
} = require("./userActivationService");

async function runTests() {
  let testUser = null;

  try {
    // Protection : interdiction de tester sur la base principale.
    const uri = process.env.MONGODB_URI;

    if (!uri) {
      throw new Error("MONGODB_URI est absent de .env.test.");
    }

    const databaseName = new URL(uri).pathname.slice(1);

    if (databaseName !== "academix_test") {
      throw new Error(
        `Base interdite pour les tests : ${databaseName}`
      );
    }

    if (process.env.EMAIL_MODE !== "mock") {
      throw new Error("Le mode e-mail doit être MOCK.");
    }

    await mongoose.connect(uri);

    await User.init();
    await UserActivationToken.init();

    console.log("\n===== TESTS USER ACTIVATION SERVICE =====\n");

    const suffix = crypto.randomBytes(5).toString("hex");

    testUser = await User.create({
      name: "UTILISATEUR TEST",
      email: `activation-${suffix}@example.com`,
      nomUtilisateur: `activation-${suffix}`,
      password: crypto.randomBytes(32).toString("hex"),
      accountStatus: "PENDING_ACTIVATION",
      isActive: false,
      mustChangePassword: true,
      emailVerifiedAt: null,
    });

    // TEST 1 : Émission du premier lien.
    const firstResult = await issueActivationLink({
      userId: testUser._id,
    });

    if (!firstResult.success) {
      throw new Error("Premier envoi non confirmé.");
    }

    console.log("✓ TEST 1 : Premier lien émis");

    const firstToken = await UserActivationToken.findOne({
      userId: testUser._id,
      purpose: "ACCOUNT_ACTIVATION",
    }).select("+tokenHash");

    if (!firstToken || !/^[a-f0-9]{64}$/i.test(firstToken.tokenHash)) {
      throw new Error("Hash du premier jeton invalide.");
    }

    console.log("✓ TEST 2 : Hash SHA-256 enregistré");

    // TEST 3 : Deuxième émission.
    await issueActivationLink({
      userId: testUser._id,
    });

    const tokens = await UserActivationToken.find({
      userId: testUser._id,
      purpose: "ACCOUNT_ACTIVATION",
    }).select("+tokenHash");

    if (tokens.length !== 2) {
      throw new Error("Deux jetons étaient attendus.");
    }

    const revokedTokens = tokens.filter(
      (token) => token.revokedAt !== null
    );

    const activeTokens = tokens.filter(
      (token) =>
        token.revokedAt === null &&
        token.usedAt === null &&
        token.expiresAt > new Date()
    );

    if (revokedTokens.length !== 1 || activeTokens.length !== 1) {
      throw new Error("La révocation de l'ancien lien a échoué.");
    }

    console.log("✓ TEST 3 : Ancien lien révoqué, nouveau lien actif");

    // TEST 4 : Vérification de la durée de validité.
    const validity =
      activeTokens[0].expiresAt.getTime() - Date.now();

    if (validity <= 0 || validity > 30 * 60 * 1000) {
      throw new Error("Durée de validité incorrecte.");
    }

    console.log("✓ TEST 4 : Expiration de 30 minutes");

    // TEST 5 : Refus d'un compte actif.
    testUser.accountStatus = "ACTIVE";
    testUser.isActive = true;
    await testUser.save();

    let activeAccountRejected = false;

    try {
      await issueActivationLink({
        userId: testUser._id,
      });
    } catch (error) {
      activeAccountRejected = true;
    }

    if (!activeAccountRejected) {
      throw new Error("Un compte actif a reçu un lien.");
    }

    console.log("✓ TEST 5 : Compte actif refusé");

    console.log("\n===== TOUS LES TESTS SONT RÉUSSIS =====\n");
  } finally {
    if (testUser) {
      await UserActivationToken.deleteMany({
        userId: testUser._id,
      });

      await User.deleteOne({
        _id: testUser._id,
      });
    }

    await mongoose.disconnect();
  }
}

runTests().catch((error) => {
  console.error("\nÉCHEC DES TESTS :", error.message);
  process.exitCode = 1;
});
