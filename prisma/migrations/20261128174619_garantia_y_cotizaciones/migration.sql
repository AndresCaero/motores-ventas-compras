-- CreateEnum
CREATE TYPE "ClaimStatus" AS ENUM ('ABIERTO', 'RESUELTO');

-- CreateEnum
CREATE TYPE "QuoteStatus" AS ENUM ('VIGENTE', 'CONVERTIDA', 'ANULADA');

-- AlterTable
ALTER TABLE "SaleItem" ADD COLUMN     "warrantyDays" INTEGER;

-- CreateTable
CREATE TABLE "WarrantyClaim" (
    "id" TEXT NOT NULL,
    "saleItemId" TEXT NOT NULL,
    "date" TIMESTAMP(3) NOT NULL,
    "description" TEXT NOT NULL,
    "status" "ClaimStatus" NOT NULL DEFAULT 'ABIERTO',
    "resolution" TEXT,
    "resolvedAt" TIMESTAMP(3),
    "createdById" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "WarrantyClaim_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Quote" (
    "id" TEXT NOT NULL,
    "number" SERIAL NOT NULL,
    "date" TIMESTAMP(3) NOT NULL,
    "validUntil" TIMESTAMP(3) NOT NULL,
    "customerId" TEXT,
    "customerName" TEXT NOT NULL,
    "customerPhone" TEXT,
    "currency" "Currency" NOT NULL,
    "exchangeRate" DECIMAL(10,4) NOT NULL,
    "totalCents" INTEGER NOT NULL,
    "notes" TEXT,
    "status" "QuoteStatus" NOT NULL DEFAULT 'VIGENTE',
    "saleId" TEXT,
    "createdById" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Quote_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "QuoteItem" (
    "id" TEXT NOT NULL,
    "quoteId" TEXT NOT NULL,
    "engineId" TEXT,
    "sparePartId" TEXT,
    "description" TEXT NOT NULL,
    "quantity" INTEGER NOT NULL,
    "unitPriceCents" INTEGER NOT NULL,
    "subtotalCents" INTEGER NOT NULL,
    "warrantyDays" INTEGER,

    CONSTRAINT "QuoteItem_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "BusinessSettings" (
    "id" INTEGER NOT NULL DEFAULT 1,
    "name" TEXT NOT NULL DEFAULT 'Motores · Ventas y compras',
    "nit" TEXT,
    "phone" TEXT,
    "address" TEXT,
    "city" TEXT,
    "quoteValidityDays" INTEGER NOT NULL DEFAULT 7,
    "defaultWarrantyDays" INTEGER NOT NULL DEFAULT 90,
    "quoteFooter" TEXT,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "BusinessSettings_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "WarrantyClaim_saleItemId_idx" ON "WarrantyClaim"("saleItemId");

-- CreateIndex
CREATE INDEX "WarrantyClaim_status_idx" ON "WarrantyClaim"("status");

-- CreateIndex
CREATE UNIQUE INDEX "Quote_number_key" ON "Quote"("number");

-- CreateIndex
CREATE UNIQUE INDEX "Quote_saleId_key" ON "Quote"("saleId");

-- CreateIndex
CREATE INDEX "Quote_date_idx" ON "Quote"("date");

-- CreateIndex
CREATE INDEX "Quote_status_idx" ON "Quote"("status");

-- CreateIndex
CREATE INDEX "QuoteItem_quoteId_idx" ON "QuoteItem"("quoteId");

-- AddForeignKey
ALTER TABLE "WarrantyClaim" ADD CONSTRAINT "WarrantyClaim_saleItemId_fkey" FOREIGN KEY ("saleItemId") REFERENCES "SaleItem"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "WarrantyClaim" ADD CONSTRAINT "WarrantyClaim_createdById_fkey" FOREIGN KEY ("createdById") REFERENCES "user"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Quote" ADD CONSTRAINT "Quote_customerId_fkey" FOREIGN KEY ("customerId") REFERENCES "Customer"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Quote" ADD CONSTRAINT "Quote_saleId_fkey" FOREIGN KEY ("saleId") REFERENCES "Sale"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Quote" ADD CONSTRAINT "Quote_createdById_fkey" FOREIGN KEY ("createdById") REFERENCES "user"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "QuoteItem" ADD CONSTRAINT "QuoteItem_quoteId_fkey" FOREIGN KEY ("quoteId") REFERENCES "Quote"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "QuoteItem" ADD CONSTRAINT "QuoteItem_engineId_fkey" FOREIGN KEY ("engineId") REFERENCES "Engine"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "QuoteItem" ADD CONSTRAINT "QuoteItem_sparePartId_fkey" FOREIGN KEY ("sparePartId") REFERENCES "SparePart"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- ---------------------------------------------------------------------
-- Datos iniciales y reglas de integridad escritas a mano
-- ---------------------------------------------------------------------
INSERT INTO "BusinessSettings" ("id", "updatedAt") VALUES (1, CURRENT_TIMESTAMP) ON CONFLICT ("id") DO NOTHING;
ALTER TABLE "BusinessSettings" ADD CONSTRAINT "BusinessSettings_una_fila" CHECK ("id" = 1);
ALTER TABLE "BusinessSettings" ADD CONSTRAINT "BusinessSettings_dias_validos" CHECK ("quoteValidityDays" BETWEEN 1 AND 365 AND "defaultWarrantyDays" BETWEEN 0 AND 3650);

ALTER TABLE "SaleItem" ADD CONSTRAINT "SaleItem_garantia_valida" CHECK ("warrantyDays" IS NULL OR "warrantyDays" BETWEEN 0 AND 3650);
ALTER TABLE "WarrantyClaim" ADD CONSTRAINT "WarrantyClaim_resolucion_completa" CHECK (("status" = 'RESUELTO') = ("resolvedAt" IS NOT NULL AND "resolution" IS NOT NULL));

ALTER TABLE "Quote" ADD CONSTRAINT "Quote_total_no_negativo" CHECK ("totalCents" >= 0 AND "exchangeRate" > 0);
ALTER TABLE "Quote" ADD CONSTRAINT "Quote_vigencia_valida" CHECK ("validUntil" >= "date");
ALTER TABLE "Quote" ADD CONSTRAINT "Quote_convertida_con_venta" CHECK (("status" = 'CONVERTIDA') = ("saleId" IS NOT NULL));
ALTER TABLE "QuoteItem" ADD CONSTRAINT "QuoteItem_valores_validos" CHECK ("quantity" > 0 AND "unitPriceCents" >= 0 AND "subtotalCents" >= 0 AND ("warrantyDays" IS NULL OR "warrantyDays" BETWEEN 0 AND 3650));
ALTER TABLE "QuoteItem" ADD CONSTRAINT "QuoteItem_motor_cantidad_uno" CHECK ("engineId" IS NULL OR "quantity" = 1);
