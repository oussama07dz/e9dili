-- AlterTable
ALTER TABLE "wallet_transactions" ADD COLUMN     "notes" TEXT;

-- CreateIndex
CREATE UNIQUE INDEX "wallet_transactions_chargily_checkout_id_key" ON "wallet_transactions"("chargily_checkout_id");
