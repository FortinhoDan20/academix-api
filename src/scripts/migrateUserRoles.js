
require("dotenv").config();

const mongoose = require("mongoose");

const connectDB = require("../config/db");
const User = require("../models/user");
const Role = require("../models/role");
const School = require("../models/school");

const migrateUserRoles = async () => {
  let failed = false;

  try {
    await connectDB();

    console.log("\n===== MIGRATION DES RÔLES =====\n");

    const users = await User.find({}).select(
      "name nomUtilisateur role roleId schoolId"
    );

    for (const user of users) {
      try {
        if (!user.role) {
          throw new Error("Ancien rôle absent");
        }

        const roleCode = user.role.toUpperCase();

        const role = await Role.findOne({
          code: roleCode,
          isActive: true,
        });

        if (!role) {
          throw new Error(`Rôle ${roleCode} introuvable ou inactif`);
        }

        // Vérification de la portée du rôle
        if (role.scope === "PLATFORM") {
          if (user.schoolId) {
            throw new Error(
              "Un rôle PLATFORM ne doit pas avoir de schoolId"
            );
          }
        } else if (role.scope === "SCHOOL") {
          if (!user.schoolId) {
            throw new Error("Utilisateur scolaire sans schoolId");
          }

          const schoolExists = await School.exists({
            _id: user.schoolId,
          });

          if (!schoolExists) {
            throw new Error("École associée introuvable");
          }
        } else {
          throw new Error(`Portée inconnue : ${role.scope}`);
        }

        // Vérifier si le rôle est déjà attribué
        if (user.roleId) {
          if (user.roleId.equals(role._id)) {
            console.log(
              `Déjà migré : ${user.nomUtilisateur}`
            );
            continue;
          }

          throw new Error(
            "Un roleId différent est déjà attribué"
          );
        }

        // Attribution du nouveau roleId
        user.roleId = role._id;
        await user.save();

        console.log(
          `Migré : ${user.nomUtilisateur} → ${role.code}`
        );

      } catch (error) {
        failed = true;

        console.error(
          `Échec pour ${user.nomUtilisateur} :`,
          error.message
        );
      }
    }

    console.log("\n===== RÉSULTAT =====");
    console.log(`Utilisateurs examinés : ${users.length}`);
    console.log(
      failed
        ? "Migration terminée avec des anomalies."
        : "Migration terminée avec succès."
    );

  } catch (error) {
    failed = true;
    console.error("Erreur de migration :", error);
  } finally {
    await mongoose.disconnect();
  }

  if (failed) {
    process.exitCode = 1;
  }
};

migrateUserRoles();
