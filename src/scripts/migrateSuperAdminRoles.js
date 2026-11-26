
require("dotenv").config();

const mongoose = require("mongoose");
const connectDB = require("../config/db");
const User = require("../models/user");
const Role = require("../models/role");

async function migrateSuperAdminRoles() {
  try {
    await connectDB();

    const user = await User.findOne({
      nomUtilisateur: "academix",
    });

    if (!user) {
      throw new Error("Compte academix introuvable.");
    }

    if (user.schoolId !== null && user.schoolId !== undefined) {
      throw new Error("Le compte est associé à une école. Migration annulée.");
    }

    if (user.role !== "super_admin" || !user.isActive) {
      throw new Error("Le compte ne satisfait pas les conditions attendues.");
    }

    const role = await Role.findOne({
      _id: user.roleId,
      code: "SUPER_ADMIN",
      scope: "PLATFORM",
      isActive: true,
    });

    if (!role) {
      throw new Error("Rôle SUPER_ADMIN invalide ou introuvable.");
    }

    if (user.roleIds && user.roleIds.length > 0) {
      throw new Error(
        "roleIds n'est pas vide. Aucune modification effectuée."
      );
    }

    user.roleIds = [role._id];
    await user.save();

    const updatedUser = await User.findById(user._id)
      .select("role roleId roleIds schoolId isActive")
      .lean();

    console.log("\nMigration effectuée avec succès.");
    console.log("Compte :", String(user._id));
    console.log("RoleIds :", updatedUser.roleIds.map(String));
    console.log("School ID :", updatedUser.schoolId);
    console.log("Compte actif :", updatedUser.isActive);
  } catch (error) {
    console.error("Migration annulée :", error.message);
    process.exitCode = 1;
  } finally {
    await mongoose.disconnect();
  }
}

migrateSuperAdminRoles();
