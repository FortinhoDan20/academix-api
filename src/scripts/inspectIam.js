
require("dotenv").config();

const mongoose = require("mongoose");
const connectDB = require("../config/db");
const User = require("../models/user");
const Role = require("../models/role");

const inspectIam = async () => {
  try {
    await connectDB();

    const users = await User.find({})
      .select("name email nomUtilisateur role roleId schoolId isActive")
      .lean();

    const roles = await Role.find({})
      .select("name code scope permissions isActive")
      .lean();

    console.log("\n========== USERS ==========");

    console.table(
      users.map((user) => ({
        id: String(user._id),
        username: user.nomUtilisateur,
        role: user.role,
        roleId: user.roleId ? String(user.roleId) : null,
        schoolId: user.schoolId ? String(user.schoolId) : null,
        isActive: user.isActive,
      }))
    );

    console.log("\n========== ROLES ==========");

    console.table(
      roles.map((role) => ({
        code: role.code,
        name: role.name,
        scope: role.scope,
        permissions: role.permissions.length,
        isActive: role.isActive,
      }))
    );

  } catch (error) {
    console.error("Erreur inspection IAM :", error);
    process.exitCode = 1;
  } finally {
    await mongoose.disconnect();
  }
};

inspectIam();
