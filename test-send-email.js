require("dotenv").config();

const { sendEmail } = require("./src/services/emailService");

async function testSendEmail() {
  try {
    const result = await sendEmail({
      to: "fortinhodan@gmail.com",
      subject: "Test SMTP - Academix ERP",
      text: "Félicitations ! Academix ERP peut envoyer des e-mails via Brevo.",
      html: `
        <h2>Academix ERP</h2>
        <p>Félicitations !</p>
        <p>La configuration SMTP de Brevo fonctionne.</p>
      `,
    });

    console.log("ENVOI RÉUSSI :", result);
  } catch (error) {
    console.error("ÉCHEC DE L'ENVOI :", error.message);
    process.exitCode = 1;
  }
}

testSendEmail();