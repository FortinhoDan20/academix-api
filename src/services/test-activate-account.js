
require("dotenv").config({ path: ".env.test" });

const mongoose = require("mongoose");
const crypto = require("crypto");
const bcrypt = require("bcryptjs");

const User = require("../models/user");
const UserActivationToken = require("../models/userActivationToken");

const { activateAccount } = require("./userActivationService");
const { hashPassword } = require("./passwordService");

const createdUserIds = [];

function createToken() {
  return crypto.randomBytes(32).toString("hex");
}

function hashToken(token) {
  return crypto.createHash("sha256").update(token).digest("hex");
}

async function createPendingUser(suffix) {
  const initialPassword = await hashPassword(
    "InitialPassword123!"
  );

  const user = await User.create({
    name: "UTILISATEUR TEST",
    email: `activation-${suffix}@example.com`,
    nomUtilisateur: `activation-${suffix}`,
    password: initialPassword,
    accountStatus: "PENDING_ACTIVATION",
    isActive: false,
    mustChangePassword: true,
    emailVerifiedAt: null,
  });

  createdUserIds.push(user._id);

  return user;
}

async function createActivationToken(userId, token, options = {}) {
  return UserActivationToken.create({
    userId,
    tokenHash: hashToken(token),
    purpose: "ACCOUNT_ACTIVATION",
    expiresAt: options.expiresAt || new Date(Date.now() + 30 * 60 * 1000),
    usedAt: options.usedAt || null,
    revokedAt: options.revokedAt || null,
  });
}

async function expectActivationFailure(token, password, message) {
  let rejected = false;

  try {
    await activateAccount({
      token,
      password,
      confirmPassword: password,
    });
  } catch (error) {
    rejected = true;
  }

  if (!rejected) {
    throw new Error(message);
  }
}

async function runTests() {
  try {
    // Protection contre toute utilisation de la base principale.
    if (!process.env.MONGODB_URI) {
      throw new Error("MONGODB_URI absent de .env.test.");
    }

    const databaseName = new URL(
      process.env.MONGODB_URI
    ).pathname.slice(1);

    if (databaseName !== "academix_test") {
      throw new Error(
        `Base interdite : ${databaseName}. academix_test est obligatoire.`
      );
    }

    await mongoose.connect(process.env.MONGODB_URI);

    await User.init();
    await UserActivationToken.init();

    console.log("\n===== TESTS ACTIVATION DES COMPTES =====\n");

    const suffix = crypto.randomBytes(5).toString("hex");
    const validPassword = "AcademixSecure123!";

    // TEST 1 : activation réussie.
    const validUser = await createPendingUser(`${suffix}a`);
    const validToken = createToken();

    await createActivationToken(validUser._id, validToken);

    const result = await activateAccount({
      token: validToken,
      password: validPassword,
      confirmPassword: validPassword,
    });

    const activatedUser = await User.findById(
      validUser._id
    ).select("+password");

    const consumedToken = await UserActivationToken.findOne({
      userId: validUser._id,
    }).select("+tokenHash");

    if (
      !result.success ||
      activatedUser.accountStatus !== "ACTIVE" ||
      activatedUser.isActive !== true ||
      !activatedUser.emailVerifiedAt ||
      activatedUser.mustChangePassword !== false ||
      !consumedToken.usedAt
    ) {
      throw new Error("Les données d'activation sont incorrectes.");
    }

    if (
      !(await bcrypt.compare(
        validPassword,
        activatedUser.password
      ))
    ) {
      throw new Error("Le mot de passe bcrypt est incorrect.");
    }

    console.log("✓ TEST 1 : Activation réussie et mot de passe hashé");

    // TEST 2 : jeton expiré.
    const expiredUser = await createPendingUser(`${suffix}b`);
    const expiredToken = createToken();

    await createActivationToken(expiredUser._id, expiredToken, {
      expiresAt: new Date(Date.now() - 60 * 1000),
    });

    await expectActivationFailure(
      expiredToken,
      validPassword,
      "Un jeton expiré a été accepté."
    );

    console.log("✓ TEST 2 : Jeton expiré refusé");

    // TEST 3 : jeton révoqué.
    const revokedUser = await createPendingUser(`${suffix}c`);
    const revokedToken = createToken();

    await createActivationToken(revokedUser._id, revokedToken, {
      revokedAt: new Date(),
    });

    await expectActivationFailure(
      revokedToken,
      validPassword,
      "Un jeton révoqué a été accepté."
    );

    console.log("✓ TEST 3 : Jeton révoqué refusé");

    // TEST 4 : jeton déjà utilisé.
    const usedUser = await createPendingUser(`${suffix}d`);
    const usedToken = createToken();

    await createActivationToken(usedUser._id, usedToken, {
      usedAt: new Date(),
    });

    await expectActivationFailure(
      usedToken,
      validPassword,
      "Un jeton déjà utilisé a été accepté."
    );

    console.log("✓ TEST 4 : Jeton déjà utilisé refusé");

    // TEST 5 : mot de passe non conforme.
    const passwordUser = await createPendingUser(`${suffix}e`);
    const passwordToken = createToken();

    await createActivationToken(
      passwordUser._id,
      passwordToken
    );

    await expectActivationFailure(
      passwordToken,
      "faible",
      "Un mot de passe non conforme a été accepté."
    );

    const passwordUserAfter = await User.findById(
      passwordUser._id
    );

    if (passwordUserAfter.accountStatus !== "PENDING_ACTIVATION") {
      throw new Error("Le compte a été modifié malgré le refus.");
    }

    console.log("✓ TEST 5 : Mot de passe non conforme refusé");

    console.log("\n===== TOUS LES TESTS SONT RÉUSSIS =====\n");
  } finally {
    if (createdUserIds.length > 0) {
      await UserActivationToken.deleteMany({
        userId: { $in: createdUserIds },
      });

      await User.deleteMany({
        _id: { $in: createdUserIds },
      });
    }

    if (mongoose.connection.readyState !== 0) {
      await mongoose.disconnect();
    }
  }
}

runTests().catch((error) => {
  console.error("\nÉCHEC DES TESTS :", error.message);
  process.exitCode = 1;
});
