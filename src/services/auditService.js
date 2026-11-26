
const AuditLog = require("../models/auditLog");

const createAuditLog = async ({
  req,
  actorId = null,
  schoolId = null,
  module,
  action,
  description,
  resourceType = null,
  resourceId = null,
  metadata = null,
  session = null,
}) => {
  const userId = req?.user?.id || actorId;
  const resolvedSchoolId = req?.user?.schoolId || schoolId || null;

  if (!userId) {
    throw new Error("Acteur non identifié pour l'audit");
  }

  const auditData = {
    userId,
    schoolId: resolvedSchoolId,
    module,
    action,
    description,
    resourceType,
    resourceId,
    ip:
      req?.headers?.["x-forwarded-for"]?.split(",")[0]?.trim() ||
      req?.socket?.remoteAddress ||
      req?.ip ||
      null,
    userAgent: req?.headers?.["user-agent"] || null,
    requestId: req?.id || null,
    metadata,
  };

  const auditLog = new AuditLog(auditData);

  return auditLog.save(session ? { session } : {});
};

module.exports = {
  createAuditLog,
};
