
const mongoose = require("mongoose");
const assert = require("assert");
const School = require('./school')

async function runTests() {
  const promoterId = new mongoose.Types.ObjectId();
  const adminId = new mongoose.Types.ObjectId();
  const createdBy = new mongoose.Types.ObjectId();

  console.log("\n===== TESTS COMPLEMENTAIRES SCHOOL =====\n");

  // TEST 5 : Désactivation
  const inactiveSchool = new School({
    schoolName: "School Inactive",
    promoterId,
    adminId,
    createdBy,
    status: "INACTIVE",
    isInitialized: true,
  });

  await inactiveSchool.validate();
  assert.strictEqual(inactiveSchool.isActive, false);

  console.log("✓ TEST 5 : Désactivation synchronisée");

  // TEST 6 : Suspension
  const suspendedSchool = new School({
    schoolName: "School Suspended",
    promoterId,
    adminId,
    createdBy,
    status: "SUSPENDED",
    isInitialized: true,
  });

  await suspendedSchool.validate();
  assert.strictEqual(suspendedSchool.isActive, false);

  console.log("✓ TEST 6 : Suspension synchronisée");

  // TEST 7 : Statut invalide
  const invalidSchool = new School({
    schoolName: "School Invalid",
    promoterId,
    adminId,
    createdBy,
    status: "UNKNOWN",
  });

  let invalidStatusRejected = false;

  try {
    await invalidSchool.validate();
  } catch (error) {
    invalidStatusRejected = Boolean(error.errors?.status);
  }

  assert.strictEqual(invalidStatusRejected, true);

  console.log("✓ TEST 7 : Statut non autorisé refusé");

  // TEST 8 : Facturation
  const billingSchool = new School({
    schoolName: "School Billing",
    promoterId,
    adminId,
    createdBy,
    billing: {
      isExempt: false,
      billingStatus: "PENDING",
    },
  });

  await billingSchool.validate();

  assert.strictEqual(billingSchool.exempt, false);
  assert.strictEqual(billingSchool.billing.isExempt, false);

  console.log("✓ TEST 8 : Facturation synchronisée");

  console.log("\n===== TOUS LES TESTS COMPLEMENTAIRES SONT REUSSIS =====\n");
}

runTests().catch((error) => {
  console.error("\nECHEC DES TESTS :");
  console.error(error);
  process.exitCode = 1;
});
