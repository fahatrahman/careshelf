-- Six-digit email verification codes and account deletion.
ALTER TYPE "AccountStatus" ADD VALUE 'DELETED';
ALTER TABLE "EmailToken" ADD COLUMN "attempts" INTEGER NOT NULL DEFAULT 0;
ALTER TABLE "User" ADD COLUMN "deletedAt" TIMESTAMP(3);
