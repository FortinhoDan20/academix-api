
require("dotenv").config();

const {
  verifyEmailConnection,
} = require("./src/services/emailService")

async function testSMTP() {
  try {
    console.log("Test de connexion à Brevo...");

    const result = await verifyEmailConnection();

    console.log("SUCCÈS :", result.message);
  } catch (error) {
    console.error("ÉCHEC :", error.message);
    process.exitCode = 1;
  }
}

testSMTP();
