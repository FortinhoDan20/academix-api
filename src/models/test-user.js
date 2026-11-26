
const mongoose = require("mongoose");
const assert = require("assert");
const User = require("./user");

async function runTests() {
  const schoolId = new mongoose.Types.ObjectId();

  console.log("\n===== TESTS DU MODELE USER =====\n");

  // TEST 1 : Valeurs par défaut
  const user = new User({
    name: "Utilisateur Test",
    email: "test@example.com",
    nomUtilisateur: "utilisateur.test",
    password: "hashed_password",
  });

  await user.validate();

  assert.strictEqual(user.accountStatus, "ACTIVE");
  assert.strictEqual(user.isActive, true);
  assert.strictEqual(user.mustChangePassword, true);

  console.log("✓ TEST 1 : Valeurs par défaut correctes");

  // TEST 2 : Responsable sans établissement
  const invalidResponsible = new User({
    name: "Admin Test",
    email: "admin@example.com",
    nomUtilisateur: "admin.test",
    password: "hashed_password",
    isPrimaryAdmin: true,
  });

  let responsibleRejected = false;

  try {
    await invalidResponsible.validate();
  } catch (error) {
    responsibleRejected = Boolean(error.errors?.schoolId);
  }

  assert.strictEqual(responsibleRejected, true);

  console.log("✓ TEST 2 : Responsable sans établissement refusé");

  // TEST 3 : ADMIN et PROMOTER simultanément
  const invalidRoles = new User({
    name: "Responsable Test",
    email: "responsable@example.com",
    nomUtilisateur: "responsable.test",
    password: "hashed_password",
    schoolId,
    isPrimaryAdmin: true,
    isPrimaryPromoter: true,
  });

  let doubleResponsibilityRejected = false;

  try {
    await invalidRoles.validate();
  } catch (error) {
    doubleResponsibilityRejected =
      Boolean(error.errors?.isPrimaryPromoter);
  }

  assert.strictEqual(doubleResponsibilityRejected, true);

  console.log("✓ TEST 3 : Double responsabilité refusée");

  // TEST 4 : Compte en attente d'activation
  const pendingUser = new User({
    name: "Nouvel Utilisateur",
    email: "nouveau@example.com",
    nomUtilisateur: "nouveau.test",
    password: "hashed_password",
    accountStatus: "PENDING_ACTIVATION",
    isActive: false,
  });

  await pendingUser.validate();

  assert.strictEqual(pendingUser.isActive, false);

  console.log("✓ TEST 4 : Compte en attente non actif");

  // TEST 5 : Compte désactivé
  const disabledUser = new User({
    name: "Utilisateur Désactivé",
    email: "desactive@example.com",
    nomUtilisateur: "desactive.test",
    password: "hashed_password",
    accountStatus: "DISABLED",
    isActive: false,
  });

  await disabledUser.validate();

  assert.strictEqual(disabledUser.isActive, false);

  console.log("✓ TEST 5 : Compte désactivé correctement");

  console.log("\n===== TOUS LES TESTS SONT REUSSIS =====\n");
}

runTests().catch((error) => {
  console.error("\nECHEC DES TESTS :");
  console.error(error);
  process.exitCode = 1;
});
