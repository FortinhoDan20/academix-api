
require("dotenv").config();

const mongoose = require("mongoose");

const connectDB = require("../config/db");
const Role = require("../models/role");
const ROLES = require("../constants/roles");
const PERMISSIONS = require("../constants/permissions");

const EXPECTED_ROLE_CODES = [
  "SUPER_ADMIN",
  "PROMOTER",
  "ADMIN",
  "MANAGER",
  "SECRETAIRE",
  "CAISSIER",
];

const REQUIRED_PERMISSIONS = {
  SUPER_ADMIN: [
    "platform.schools.activate",
    "platform.users.read",
    "platform.users.disable",
    "platform.users.activate",
  ],

  PROMOTER: [
    "registrations.read",
  ],

  ADMIN: [
    "users.activate",
    "registrations.read",
    "registrations.create",
    "registrations.update",
    "registrations.cancel",
    "registrations.suspend",
    "registrations.reactivate",
    "registrations.complete",
  ],

  MANAGER: [
    "registrations.read",
  ],

  SECRETAIRE: [
    "registrations.read",
    "registrations.create",
    "registrations.update",
    "registrations.suspend",
    "registrations.reactivate",
    "registrations.complete",
  ],

  CAISSIER: [
    "registrations.read",
  ],
};

// ==========================================
// VALIDATION DES RÔLES
// ==========================================

const validateRoles = () => {
  const roles = Object.values(ROLES);
  const validPermissions = new Set(Object.values(PERMISSIONS));

  if (roles.length !== EXPECTED_ROLE_CODES.length) {
    throw new Error(
      `Nombre de rôles incorrect : ${roles.length}. Six rôles attendus.`
    );
  }

  const codes = roles.map((role) => role.code);

  if (new Set(codes).size !== codes.length) {
    throw new Error("Des codes de rôles sont dupliqués.");
  }

  for (const expectedCode of EXPECTED_ROLE_CODES) {
    if (!codes.includes(expectedCode)) {
      throw new Error(`Rôle manquant : ${expectedCode}`);
    }
  }

  for (const role of roles) {
    if (!role.name || !role.description) {
      throw new Error(
        `Informations obligatoires manquantes pour ${role.code}.`
      );
    }

    if (!["PLATFORM", "SCHOOL"].includes(role.scope)) {
      throw new Error(`Périmètre invalide pour ${role.code}.`);
    }

    const expectedScope =
      role.code === "SUPER_ADMIN" ? "PLATFORM" : "SCHOOL";

    if (role.scope !== expectedScope) {
      throw new Error(`Périmètre incorrect pour ${role.code}.`);
    }

    if (
      !Array.isArray(role.permissions) ||
      role.permissions.some(
        (permission) =>
          typeof permission !== "string" || !permission.trim()
      )
    ) {
      throw new Error(`Permissions invalides pour ${role.code}.`);
    }

    if (new Set(role.permissions).size !== role.permissions.length) {
      throw new Error(`Permissions dupliquées pour ${role.code}.`);
    }

    for (const permission of role.permissions) {
      if (!validPermissions.has(permission)) {
        throw new Error(
          `Permission inconnue "${permission}" dans le rôle ${role.code}.`
        );
      }
    }

    if (
      role.code === "SUPER_ADMIN" &&
      role.permissions.some(
        (permission) =>
          !permission.startsWith("platform.") &&
          !permission.startsWith("auth.")
      )
    ) {
      throw new Error(
        "SUPER_ADMIN possède une permission scolaire interdite."
      );
    }

    if (
      role.scope === "SCHOOL" &&
      role.permissions.some((permission) =>
        permission.startsWith("platform.")
      )
    ) {
      throw new Error(
        `Le rôle ${role.code} possède une permission plateforme interdite.`
      );
    }

    const requiredPermissions =
      REQUIRED_PERMISSIONS[role.code] || [];

    for (const permission of requiredPermissions) {
      if (!role.permissions.includes(permission)) {
        throw new Error(
          `Permission obligatoire "${permission}" absente du rôle ${role.code}.`
        );
      }
    }
  }

  return roles;
};

// ==========================================
// SYNCHRONISATION DES RÔLES
// ==========================================

const seedRoles = async () => {
  let dbSession;

  try {
    await connectDB();

    console.log("Validation des rôles Academix...\n");

    const roles = validateRoles();
    const synchronizedRoles = [];

    dbSession = await mongoose.startSession();

    await dbSession.withTransaction(async () => {
      synchronizedRoles.length = 0;

      for (const role of roles) {
        const savedRole = await Role.findOneAndUpdate(
          { code: role.code },
          {
            $set: {
              name: role.name,
              description: role.description,
              scope: role.scope,
              permissions: [...role.permissions],
              isSystem: true,
              isActive: true,
            },
          },
          {
            upsert: true,
            returnDocument: "after",
            runValidators: true,
            setDefaultsOnInsert: true,
            session: dbSession,
          }
        );

        if (!savedRole) {
          throw new Error(
            `Impossible de synchroniser le rôle ${role.code}.`
          );
        }

        synchronizedRoles.push({
          name: savedRole.name,
          code: savedRole.code,
          permissionCount: savedRole.permissions.length,
        });
      }
    });

    for (const role of synchronizedRoles) {
      console.log(
        `✓ ${role.name} (${role.code}) : ${role.permissionCount} permissions`
      );
    }

    console.log(
      "\nLes six rôles Academix ont été synchronisés avec succès."
    );

    console.log(
      "Les identifiants des rôles existants et les comptes utilisateurs ont été préservés."
    );
  } catch (error) {
    console.error(
      "\nErreur pendant la synchronisation des rôles :",
      error.message
    );

    process.exitCode = 1;
  } finally {
    if (dbSession) {
      await dbSession.endSession();
    }

    await mongoose.disconnect();
  }
};

seedRoles();
