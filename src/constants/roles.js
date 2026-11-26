
const PERMISSIONS = require("./permissions");

const ROLES = {
  // ==================================================
  // 1. SUPER ADMIN — ADMINISTRATION DE LA PLATEFORME
  // ==================================================

  SUPER_ADMIN: {
    name: "Super Administrateur",
    code: "SUPER_ADMIN",
    description:
      "Administration et supervision de la plateforme Academix ERP.",
    scope: "PLATFORM",

    permissions: [
      // Gestion des établissements
      PERMISSIONS.PLATFORM_SCHOOLS_READ,
      PERMISSIONS.PLATFORM_SCHOOLS_CREATE,
      PERMISSIONS.PLATFORM_SCHOOLS_UPDATE,
      PERMISSIONS.PLATFORM_SCHOOLS_DISABLE,
      PERMISSIONS.PLATFORM_SCHOOLS_ACTIVATE,

      // Configurations financières de la plateforme
      PERMISSIONS.PLATFORM_FEES_READ,
      PERMISSIONS.PLATFORM_FEES_CREATE,

      // Consultation et gestion des statuts utilisateurs
      PERMISSIONS.PLATFORM_USERS_READ,
      PERMISSIONS.PLATFORM_USERS_DISABLE,
      PERMISSIONS.PLATFORM_USERS_ACTIVATE,

      // Provisionnement initial des responsables
      PERMISSIONS.PLATFORM_SCHOOL_USERS_PROVISION,

      // Statistiques globales
      PERMISSIONS.PLATFORM_STATISTICS_READ,

      // Audit de la plateforme
      PERMISSIONS.PLATFORM_AUDIT_READ,

      // Sécurité et historique des connexions
      PERMISSIONS.AUTH_LOGIN_HISTORY_READ,
    ],
  },

  // ==================================================
  // 2. PROMOTER — PROPRIÉTÉ ET CONTRÔLE FINANCIER
  // ==================================================

  PROMOTER: {
    name: "Promoteur",
    code: "PROMOTER",
    description:
      "Propriétaire de l'établissement, responsable du contrôle financier et de la supervision stratégique.",
    scope: "SCHOOL",

    permissions: [
      // Consultation des utilisateurs
      PERMISSIONS.USERS_READ,

      // Consultation des données scolaires
      PERMISSIONS.STUDENTS_READ,
      PERMISSIONS.REGISTRATIONS_READ,

      // Sécurité et supervision des accès
      PERMISSIONS.AUTH_LOGIN_HISTORY_READ,

      // Paiements
      PERMISSIONS.PAYMENTS_READ,
      PERMISSIONS.PAYMENTS_CREATE,
      PERMISSIONS.PAYMENTS_UPDATE,
      PERMISSIONS.PAYMENTS_CANCEL,
      PERMISSIONS.PAYMENTS_REFUND,

      // Frais scolaires
      PERMISSIONS.FEES_READ,
      PERMISSIONS.FEES_CREATE,
      PERMISSIONS.FEES_UPDATE,
      PERMISSIONS.FEES_DELETE,

      // Recettes
      PERMISSIONS.REVENUES_READ,
      PERMISSIONS.REVENUES_CREATE,
      PERMISSIONS.REVENUES_UPDATE,
      PERMISSIONS.REVENUES_CANCEL,

      // Dépenses
      PERMISSIONS.EXPENSES_READ,
      PERMISSIONS.EXPENSES_CREATE,
      PERMISSIONS.EXPENSES_UPDATE,
      PERMISSIONS.EXPENSES_APPROVE,
      PERMISSIONS.EXPENSES_CANCEL,

      // Caisse
      PERMISSIONS.CASHBOXES_READ,
      PERMISSIONS.CASHBOXES_CREATE,
      PERMISSIONS.CASHBOXES_RECONCILE,

      // Rapports
      PERMISSIONS.REPORTS_READ,
      PERMISSIONS.REPORTS_EXPORT,
      PERMISSIONS.FINANCIAL_REPORTS_READ,
      PERMISSIONS.FINANCIAL_REPORTS_EXPORT,

      // Paramètres
      PERMISSIONS.SETTINGS_READ,
    ],
  },

  // ==================================================
  // 3. ADMIN — ADMINISTRATION DE L'ÉTABLISSEMENT
  // ==================================================

  ADMIN: {
    name: "Administrateur",
    code: "ADMIN",
    description:
      "Responsable de la gestion administrative, des utilisateurs et du fonctionnement quotidien de l'établissement.",
    scope: "SCHOOL",

    permissions: [
      // Gestion des utilisateurs ordinaires
      PERMISSIONS.USERS_READ,
      PERMISSIONS.USERS_CREATE,
      PERMISSIONS.USERS_UPDATE,
      PERMISSIONS.USERS_DISABLE,
      PERMISSIONS.USERS_ACTIVATE,

      // Sécurité et historique des connexions
      PERMISSIONS.AUTH_LOGIN_HISTORY_READ,

      // Élèves
      PERMISSIONS.STUDENTS_READ,
      PERMISSIONS.STUDENTS_CREATE,
      PERMISSIONS.STUDENTS_UPDATE,
      PERMISSIONS.STUDENTS_DELETE,
      PERMISSIONS.STUDENTS_PAYMENT_STATUS_READ,

      // Inscriptions
      PERMISSIONS.REGISTRATIONS_READ,
      PERMISSIONS.REGISTRATIONS_CREATE,
      PERMISSIONS.REGISTRATIONS_UPDATE,
      PERMISSIONS.REGISTRATIONS_CANCEL,
      PERMISSIONS.REGISTRATIONS_SUSPEND,
      PERMISSIONS.REGISTRATIONS_REACTIVATE,
      PERMISSIONS.REGISTRATIONS_COMPLETE,

      // Paiements limités
      PERMISSIONS.PAYMENTS_READ,
      PERMISSIONS.PAYMENTS_CREATE,

      // Frais scolaires
      PERMISSIONS.FEES_READ,
      PERMISSIONS.FEES_CREATE,
      PERMISSIONS.FEES_UPDATE,

      // Rapports généraux
      PERMISSIONS.REPORTS_READ,

      // Paramètres
      PERMISSIONS.SETTINGS_READ,
      PERMISSIONS.SETTINGS_UPDATE,
    ],
  },

  // ==================================================
  // 4. MANAGER — SUPERVISION OPÉRATIONNELLE
  // ==================================================

  MANAGER: {
    name: "Gestionnaire",
    code: "MANAGER",
    description:
      "Supervision des activités scolaires et coordination des opérations quotidiennes.",
    scope: "SCHOOL",

    permissions: [
      // Élèves
      PERMISSIONS.STUDENTS_READ,
      PERMISSIONS.STUDENTS_CREATE,
      PERMISSIONS.STUDENTS_UPDATE,

      // Inscriptions — supervision
      PERMISSIONS.REGISTRATIONS_READ,

      // Rapports
      PERMISSIONS.REPORTS_READ,
    ],
  },

  // ==================================================
  // 5. SECRETAIRE — GESTION SCOLAIRE
  // ==================================================

  SECRETAIRE: {
    name: "Secrétaire",
    code: "SECRETAIRE",
    description:
      "Gestion des dossiers des élèves et des inscriptions scolaires.",
    scope: "SCHOOL",

    permissions: [
      // Élèves
      PERMISSIONS.STUDENTS_READ,
      PERMISSIONS.STUDENTS_CREATE,
      PERMISSIONS.STUDENTS_UPDATE,

      // Inscriptions — gestion opérationnelle
      PERMISSIONS.REGISTRATIONS_READ,
      PERMISSIONS.REGISTRATIONS_CREATE,
      PERMISSIONS.REGISTRATIONS_UPDATE,
      PERMISSIONS.REGISTRATIONS_SUSPEND,
      PERMISSIONS.REGISTRATIONS_REACTIVATE,
      PERMISSIONS.REGISTRATIONS_COMPLETE,
    ],
  },

  // ==================================================
  // 6. CAISSIER — ENCAISSEMENT
  // ==================================================

  CAISSIER: {
    name: "Caissier",
    code: "CAISSIER",
    description:
      "Enregistrement des paiements et émission des reçus sous contrôle du promoteur.",
    scope: "SCHOOL",

    permissions: [
      // Consultation des élèves et de leur situation financière
      PERMISSIONS.STUDENTS_READ,
      PERMISSIONS.STUDENTS_PAYMENT_STATUS_READ,
      PERMISSIONS.REGISTRATIONS_READ,

      // Paiements
      PERMISSIONS.PAYMENTS_READ,
      PERMISSIONS.PAYMENTS_CREATE,
    ],
  },
};

module.exports = ROLES;
