-- AlterTable
ALTER TABLE "users" ADD COLUMN IF NOT EXISTS "email_verified_at" TIMESTAMP(3);

-- CreateEnum
DO $$
BEGIN
    CREATE TYPE "VerificationPurpose" AS ENUM ('EMAIL_VERIFICATION', 'PASSWORD_RESET');
EXCEPTION
    WHEN duplicate_object THEN NULL;
END $$;

-- CreateTable
CREATE TABLE IF NOT EXISTS "verification_codes" (
    "id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "email" TEXT NOT NULL,
    "purpose" "VerificationPurpose" NOT NULL,
    "code_hash" TEXT NOT NULL,
    "expires_at" TIMESTAMP(3) NOT NULL,
    "attempts" INTEGER NOT NULL DEFAULT 0,
    "max_attempts" INTEGER NOT NULL DEFAULT 5,
    "consumed_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "verification_codes_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX IF NOT EXISTS "verification_codes_user_id_purpose_consumed_at_idx" ON "verification_codes"("user_id", "purpose", "consumed_at");

-- CreateIndex
CREATE INDEX IF NOT EXISTS "verification_codes_email_purpose_idx" ON "verification_codes"("email", "purpose");

-- CreateIndex
CREATE INDEX IF NOT EXISTS "verification_codes_expires_at_idx" ON "verification_codes"("expires_at");

-- AddForeignKey
DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1
        FROM pg_constraint
        WHERE conname = 'verification_codes_user_id_fkey'
          AND conrelid = '"verification_codes"'::regclass
    ) THEN
        ALTER TABLE "verification_codes"
            ADD CONSTRAINT "verification_codes_user_id_fkey"
            FOREIGN KEY ("user_id") REFERENCES "users"("id")
            ON DELETE CASCADE ON UPDATE CASCADE;
    END IF;
END $$;

-- Backfill existing users with an email as verified (idempotent)
UPDATE "users"
SET "email_verified_at" = COALESCE("created_at", CURRENT_TIMESTAMP)
WHERE "email" IS NOT NULL
  AND "email_verified_at" IS NULL;
