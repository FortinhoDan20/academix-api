
const crypto = require("crypto");
const bcrypt = require("bcryptjs");

const SALT_ROUNDS = 12;

// Générer un mot de passe temporaire sécurisé
const generateTemporaryPassword = (length = 16) => {
  return crypto.randomBytes(length).toString("base64url");
};

// Hasher un mot de passe
const hashPassword = async (password) => {
  return bcrypt.hash(password, SALT_ROUNDS);
};

// Vérifier un mot de passe
const comparePassword = async (password, hashedPassword) => {
  return bcrypt.compare(password, hashedPassword);
};

// Valider un nouveau mot de passe
const validatePassword = (password) => {
  if (typeof password !== "string" || password.length < 12) {
    return {
      valid: false,
      message: "Le mot de passe doit contenir au moins 12 caractères",
    };
  }

  if (!/[A-Z]/.test(password)) {
    return {
      valid: false,
      message: "Le mot de passe doit contenir au moins une majuscule",
    };
  }

  if (!/[a-z]/.test(password)) {
    return {
      valid: false,
      message: "Le mot de passe doit contenir au moins une minuscule",
    };
  }

  if (!/[0-9]/.test(password)) {
    return {
      valid: false,
      message: "Le mot de passe doit contenir au moins un chiffre",
    };
  }

  if (!/[^A-Za-z0-9]/.test(password)) {
    return {
      valid: false,
      message: "Le mot de passe doit contenir au moins un caractère spécial",
    };
  }

  return { valid: true };
};

module.exports = {
  generateTemporaryPassword,
  hashPassword,
  comparePassword,
  validatePassword,
};
