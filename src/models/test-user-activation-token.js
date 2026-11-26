
const mongoose = require("mongoose");
const UserActivationToken = require("./userActivationToken");

async function runTests() {
  console.log("\n===== TESTS USER ACTIVATION TOKEN =====\n");

  const userId = new mongoose.Types.ObjectId();

  // TEST 1 : Jeton valide
  const token = new UserActivationToken({
    userId,
    tokenHash: "hash_test_001",
    expiresAt: new Date(Date.now() + 30 * 60 * 1000),
  });

  await token.validate();
  console.log("✓ TEST 1 : Jeton valide");

  // TEST 2 : UserId obligatoire
  const missingUser = new UserActivationToken({
    tokenHash: "hash_test_002",
    expiresAt: new Date(Date.now() + 30 * 60 * 1000),
  });

  try {
    await missingUser.validate();
    throw new Error("Le test aurait dû échouer.");
  } catch (error) {
    if (error.name !== "ValidationError") throw error;
    console.log("✓ TEST 2 : UserId obligatoire");
  }

  // TEST 3 : Hash obligatoire
  const missingHash = new UserActivationToken({
    userId,
    expiresAt: new Date(Date.now() + 30 * 60 * 1000),
  });

  try {
    await missingHash.validate();
    throw new Error("Le test aurait dû échouer.");
  } catch (error) {
    if (error.name !== "ValidationError") throw error;
    console.log("✓ TEST 3 : Hash obligatoire");
  }

  // TEST 4 : Date d'expiration obligatoire
  const missingExpiry = new UserActivationToken({
    userId,
    tokenHash: "hash_test_004",
  });

  try {
    await missingExpiry.validate();
    throw new Error("Le test aurait dû échouer.");
  } catch (error) {
    if (error.name !== "ValidationError") throw error;
    console.log("✓ TEST 4 : Date d'expiration obligatoire");
  }

  // TEST 5 : Finalité non autorisée
  const invalidPurpose = new UserActivationToken({
    userId,
    tokenHash: "hash_test_005",
    purpose: "PASSWORD_RESET",
    expiresAt: new Date(Date.now() + 30 * 60 * 1000),
  });

  try {
    await invalidPurpose.validate();
    throw new Error("Le test aurait dû échouer.");
  } catch (error) {
    if (error.name !== "ValidationError") throw error;
    console.log("✓ TEST 5 : Finalité non autorisée");
  }

  // TEST 6 : Statut initial
  if (token.usedAt !== null || token.revokedAt !== null) {
    throw new Error("Le statut initial est incorrect.");
  }

  console.log("✓ TEST 6 : Jeton initialement inutilisé et non révoqué");

  console.log("\n===== TOUS LES TESTS SONT REUSSIS =====\n");
}

runTests()
  .catch((error) => {
    console.error("ÉCHEC DES TESTS :", error);
    process.exitCode = 1;
  });
