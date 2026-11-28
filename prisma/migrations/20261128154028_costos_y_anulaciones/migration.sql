-- AlterTable
ALTER TABLE "Purchase" ADD COLUMN     "annulReason" TEXT,
ADD COLUMN     "annulledAt" TIMESTAMP(3),
ADD COLUMN     "annulledById" TEXT;

-- AlterTable
ALTER TABLE "Sale" ADD COLUMN     "annulReason" TEXT,
ADD COLUMN     "annulledAt" TIMESTAMP(3),
ADD COLUMN     "annulledById" TEXT;

-- AlterTable
ALTER TABLE "SaleItem" ADD COLUMN     "costBobCents" INTEGER NOT NULL DEFAULT 0,
ADD COLUMN     "costUsdCents" INTEGER NOT NULL DEFAULT 0;

-- AlterTable
ALTER TABLE "SparePart" ADD COLUMN     "avgCostBobCents" INTEGER NOT NULL DEFAULT 0,
ADD COLUMN     "avgCostUsdCents" INTEGER NOT NULL DEFAULT 0;

-- AddForeignKey
ALTER TABLE "Purchase" ADD CONSTRAINT "Purchase_annulledById_fkey" FOREIGN KEY ("annulledById") REFERENCES "user"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Sale" ADD CONSTRAINT "Sale_annulledById_fkey" FOREIGN KEY ("annulledById") REFERENCES "user"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- ---------------------------------------------------------------------
-- Reglas de integridad escritas a mano (Prisma no modela CHECK)
-- ---------------------------------------------------------------------
ALTER TABLE "SparePart" ADD CONSTRAINT "SparePart_costo_promedio_no_negativo" CHECK ("avgCostBobCents" >= 0 AND "avgCostUsdCents" >= 0);
ALTER TABLE "SaleItem" ADD CONSTRAINT "SaleItem_costo_no_negativo" CHECK ("costBobCents" >= 0 AND "costUsdCents" >= 0);
-- Una operación anulada siempre dice cuándo y por qué.
ALTER TABLE "Purchase" ADD CONSTRAINT "Purchase_anulacion_completa" CHECK (("status" = 'ANULADA') = ("annulledAt" IS NOT NULL AND "annulReason" IS NOT NULL));
ALTER TABLE "Sale" ADD CONSTRAINT "Sale_anulacion_completa" CHECK (("status" = 'ANULADA') = ("annulledAt" IS NOT NULL AND "annulReason" IS NOT NULL));
