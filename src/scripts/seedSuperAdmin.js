
require("dotenv").config();

const mongoose = require("mongoose");
const connectDB = require("../config/db");

const User = require("../models/user");
const Role = require("../models/role");

const {
  generateTemporaryPassword,
  hashPassword,
} = require("../services/passwordService");

const seedSuperAdmin = async () => {
  try {
    await connectDB();

    console.log("Initialisation du SUPER_ADMIN Academix...");

    // Vérifier si le compte existe déjà
    const existingAdmin = await User.findOne({
      nomUtilisateur: "academix",
    });

    if (existingAdmin) {
      throw new Error(
        "Le nom d'utilisateur academix existe déjà. Aucun compte créé."
      );
    }

    // Vérifier l'adresse e-mail
    const existingEmail = await User.findOne({
      email: "contact-superadmin@acamedix-erp.com",
    });

    if (existingEmail) {
      throw new Error(
        "Cette adresse e-mail existe déjà. Aucun compte créé."
      );
    }

    // Récupérer le rôle SUPER_ADMIN
    const superAdminRole = await Role.findOne({
      code: "SUPER_ADMIN",
      scope: "PLATFORM",
      isActive: true,
    });

    if (!superAdminRole) {
      throw new Error(
        "Le rôle SUPER_ADMIN est introuvable ou inactif."
      );
    }

    // Générer le mot de passe temporaire
    const temporaryPassword = generateTemporaryPassword(18);

    const hashedPassword = await hashPassword(
      temporaryPassword
    );

    // Créer le compte SUPER_ADMIN
    const superAdmin = await User.create({
      schoolId: null,

      name: "ADMINISTRATEUR PRINCIPAL ACADEMIX",

      email: "contact-superadmin@acamedix-erp.com",

      nomUtilisateur: "academix",

      password: hashedPassword,

      // Ancien système
      role: "super_admin",

      // Nouveau système multi-rôles
      roleIds: [superAdminRole._id],

      // Compatibilité
      roleId: superAdminRole._id,

      isPrimaryAdmin: false,
      isPrimaryPromoter: false,

      isActive: true,

      mustChangePassword: true,
    });

    console.log("\nSUPER_ADMIN créé avec succès.\n");

    console.log("IDENTIFIANTS INITIAUX");
    console.log("---------------------");

    console.log("Nom :", superAdmin.name);
    console.log("Username :", superAdmin.nomUtilisateur);
    console.log("Email :", superAdmin.email);
    console.log("Mot de passe temporaire :", temporaryPassword);
    console.log("School ID :", superAdmin.schoolId);
    console.log("Role : SUPER_ADMIN");
    console.log("Scope : PLATFORM");
    console.log("Role IDs :", superAdmin.roleIds);

    console.log(
      "\nChangement de mot de passe obligatoire : OUI"
    );

    console.log(
      "\nConserve ces identifiants dans un endroit sécurisé."
    );

  } catch (error) {
    console.error("\nErreur :", error.message);
    process.exitCode = 1;
  } finally {
    await mongoose.disconnect();
  }
};

seedSuperAdmin();
