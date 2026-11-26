
const PERMISSIONS = {
  // ==========================================
  // PLATEFORME ACADEMIX
  // ==========================================

  // Gestion des établissements
  PLATFORM_SCHOOLS_READ: "platform.schools.read",
  PLATFORM_SCHOOLS_CREATE: "platform.schools.create",
  PLATFORM_SCHOOLS_UPDATE: "platform.schools.update",
  PLATFORM_SCHOOLS_DISABLE: "platform.schools.disable",
  PLATFORM_SCHOOLS_ACTIVATE: "platform.schools.activate",

  // Configurations financières de la plateforme
  PLATFORM_FEES_READ: "platform.fees.read",
  PLATFORM_FEES_CREATE: "platform.fees.create",

  // Consultation et gestion des utilisateurs de la plateforme
  PLATFORM_USERS_READ: "platform.users.read",
  PLATFORM_USERS_DISABLE: "platform.users.disable",
  PLATFORM_USERS_ACTIVATE: "platform.users.activate",

  // Initialisation des comptes des établissements
  PLATFORM_SCHOOL_USERS_PROVISION: "platform.school_users.provision",

  // Statistiques globales
  PLATFORM_STATISTICS_READ: "platform.statistics.read",

  // Audit de la plateforme
  PLATFORM_AUDIT_READ: "platform.audit.read",

  // ==========================================
  // AUTHENTIFICATION ET HISTORIQUE
  // ==========================================

  AUTH_LOGIN_HISTORY_READ: "auth.login_history.read",

  // ==========================================
  // GESTION DES UTILISATEURS SCOLAIRES
  // ==========================================

  USERS_READ: "users.read",
  USERS_CREATE: "users.create",
  USERS_UPDATE: "users.update",
  USERS_DISABLE: "users.disable",
  USERS_ACTIVATE: "users.activate",

  // ==========================================
  // ÉLÈVES
  // MODULE MÉTIER - VERSION ULTÉRIEURE
  // ==========================================

  STUDENTS_READ: "students.read",
  STUDENTS_CREATE: "students.create",
  STUDENTS_UPDATE: "students.update",
  STUDENTS_DELETE: "students.delete",
  STUDENTS_PAYMENT_STATUS_READ: "students.payment_status.read",

  // ==========================================
  // INSCRIPTIONS
  // ==========================================

  REGISTRATIONS_READ: "registrations.read",
  REGISTRATIONS_CREATE: "registrations.create",
  REGISTRATIONS_UPDATE: "registrations.update",
  REGISTRATIONS_CANCEL: "registrations.cancel",
  REGISTRATIONS_SUSPEND: "registrations.suspend",
  REGISTRATIONS_REACTIVATE: "registrations.reactivate",
  REGISTRATIONS_COMPLETE: "registrations.complete",

  // ==========================================
  // PAIEMENTS
  // ==========================================

  PAYMENTS_READ: "payments.read",
  PAYMENTS_CREATE: "payments.create",
  PAYMENTS_UPDATE: "payments.update",
  PAYMENTS_CANCEL: "payments.cancel",
  PAYMENTS_REFUND: "payments.refund",

  // ==========================================
  // FRAIS SCOLAIRES
  // ==========================================

  FEES_READ: "fees.read",
  FEES_CREATE: "fees.create",
  FEES_UPDATE: "fees.update",
  FEES_DELETE: "fees.delete",

  // ==========================================
  // RECETTES
  // ==========================================

  REVENUES_READ: "revenues.read",
  REVENUES_CREATE: "revenues.create",
  REVENUES_UPDATE: "revenues.update",
  REVENUES_CANCEL: "revenues.cancel",

  // ==========================================
  // DÉPENSES
  // ==========================================

  EXPENSES_READ: "expenses.read",
  EXPENSES_CREATE: "expenses.create",
  EXPENSES_UPDATE: "expenses.update",
  EXPENSES_APPROVE: "expenses.approve",
  EXPENSES_CANCEL: "expenses.cancel",

  // ==========================================
  // CAISSE
  // ==========================================

  CASHBOXES_READ: "cashboxes.read",
  CASHBOXES_CREATE: "cashboxes.create",
  CASHBOXES_RECONCILE: "cashboxes.reconcile",

  // ==========================================
  // RAPPORTS
  // ==========================================

  REPORTS_READ: "reports.read",
  REPORTS_EXPORT: "reports.export",
  FINANCIAL_REPORTS_READ: "financial.reports.read",
  FINANCIAL_REPORTS_EXPORT: "financial.reports.export",

  // ==========================================
  // PARAMÈTRES DE L'ÉTABLISSEMENT
  // ==========================================

  SETTINGS_READ: "settings.read",
  SETTINGS_UPDATE: "settings.update",
};

module.exports = PERMISSIONS;
