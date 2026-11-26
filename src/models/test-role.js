
const assert = require("assert");
const Role = require("./role");

async function runTests() {
  console.log("\n===== TESTS DU MODELE ROLE =====\n");

  // TEST 1 : Création d'un SUPER_ADMIN valide

  const superAdmin = new Role({
    name: "Super Administrateur",
    code: "SUPER_ADMIN",
    scope: "PLATFORM",
    permissions: [
      "platform.schools.read",
      "platform.schools.create",
    ],
  });

  await superAdmin.validate();

  assert.strictEqual(superAdmin.code, "SUPER_ADMIN");
  assert.strictEqual(superAdmin.scope, "PLATFORM");
  assert.strictEqual(superAdmin.isSystem, true);

  console.log("✓ TEST 1 : SUPER_ADMIN valide");

  // TEST 2 : Création d'un rôle SCHOOL valide

  const secretary = new Role({
    name: "Secrétaire",
    code: "SECRETAIRE",
    scope: "SCHOOL",
    permissions: [
      "school.students.enroll",
      "school.students.records.read",
    ],
  });

  await secretary.validate();

  assert.strictEqual(secretary.scope, "SCHOOL");

  console.log("✓ TEST 2 : Rôle SCHOOL valide");

  // TEST 3 : Périmètre incorrect

  const invalidScope = new Role({
    name: "Super Administrateur",
    code: "SUPER_ADMIN",
    scope: "SCHOOL",
  });

  let scopeRejected = false;

  try {
    await invalidScope.validate();
  } catch (error) {
    scopeRejected = Boolean(error.errors?.scope);
  }

  assert.strictEqual(scopeRejected, true);

  console.log("✓ TEST 3 : Périmètre incorrect refusé");

  // TEST 4 : Rôle non autorisé

  const invalidRole = new Role({
    name: "Directeur",
    code: "DIRECTEUR",
    scope: "SCHOOL",
  });

  let roleRejected = false;

  try {
    await invalidRole.validate();
  } catch (error) {
    roleRejected = Boolean(error.errors?.code);
  }

  assert.strictEqual(roleRejected, true);

  console.log("✓ TEST 4 : Rôle non prédéfini refusé");

  // TEST 5 : Permission dupliquée

  const duplicatePermission = new Role({
    name: "Manager",
    code: "MANAGER",
    scope: "SCHOOL",
    permissions: [
      "school.students.read",
      "school.students.read",
    ],
  });

  let duplicateRejected = false;

  try {
    await duplicatePermission.validate();
  } catch (error) {
    duplicateRejected = Boolean(error.errors?.permissions);
  }

  assert.strictEqual(duplicateRejected, true);

  console.log("✓ TEST 5 : Permission dupliquée refusée");

  // TEST 6 : Rôle non système

  const nonSystemRole = new Role({
    name: "Caissier",
    code: "CAISSIER",
    scope: "SCHOOL",
    isSystem: false,
  });

  let nonSystemRejected = false;

  try {
    await nonSystemRole.validate();
  } catch (error) {
    nonSystemRejected = Boolean(error.errors?.isSystem);
  }

  assert.strictEqual(nonSystemRejected, true);

  console.log("✓ TEST 6 : Rôle non système refusé");

  console.log("\n===== TOUS LES TESTS SONT REUSSIS =====\n");
}

runTests().catch((error) => {
  console.error("\nECHEC DES TESTS :");
  console.error(error);
  process.exitCode = 1;
});
