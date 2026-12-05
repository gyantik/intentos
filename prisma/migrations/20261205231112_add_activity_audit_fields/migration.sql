ALTER TABLE "ActivityLog"
ADD COLUMN "originalCommand" TEXT,
ADD COLUMN "selectedRole" TEXT,
ADD COLUMN "requestedAction" TEXT,
ADD COLUMN "permissionDecision" TEXT,
ADD COLUMN "details" TEXT;
