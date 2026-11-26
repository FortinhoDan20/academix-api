
require("dotenv").config();

const mongoose = require("mongoose");
const connectDB = require("../config/db");
const User = require("../models/user");
const Role = require("../models/role");

async function checkSuperAdmin() {
  try {
    await connectDB();

    const user = await User.findOne({
      nomUtilisateur: "academix",
    })
      .select(
        "_id schoolId role roleId roleIds isActive isPrimaryAdmin isPrimaryPromoter"
      )
      .lean();

    if (!user) {
      throw new Error("Compte SUPER_ADMIN academix introuvable.");
    }

    const ids = [
      ...new Set([
        ...(user.roleIds || []).map(String),
        ...(user.roleId ? [String(user.roleId)] : []),
      ]),
    ];

    const roles = await Role.find({
      _id: { $in: ids },
    })
      .select("code scope isActive")
      .lean();

    console.log("\n===== VERIFICATION SUPER_ADMIN =====");
    console.log("User ID :", String(user._id));
    console.log("School ID :", user.schoolId || null);
    console.log("Role legacy :", user.role);
    console.log("RoleId :", user.roleId ? String(user.roleId) : null);
    console.log("RoleIds :", (user.roleIds || []).map(String));
    console.log("Compte actif :", user.isActive);
    console.log("Roles trouvés :", roles);

    console.log("\n===== FIN DE VERIFICATION =====");
  } catch (error) {
    console.error("Erreur :", error.message);
    process.exitCode = 1;
  } finally {
    await mongoose.disconnect();
  }
}

checkSuperAdmin();
