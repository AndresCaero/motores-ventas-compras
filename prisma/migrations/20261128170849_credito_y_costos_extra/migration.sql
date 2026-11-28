-- CreateEnum
CREATE TYPE "PaymentTerms" AS ENUM ('CONTADO', 'CREDITO');

-- CreateEnum
CREATE TYPE "ExtraCostType" AS ENUM ('FLETE', 'ADUANA', 'TRANSPORTE', 'OTRO');

-- AlterTable
ALTER TABLE "Purchase" ADD COLUMN     "dueDate" TIMESTAMP(3),
ADD COLUMN     "terms" "PaymentTerms" NOT NULL DEFAULT 'CONTADO';

-- AlterTable
ALTER TABLE "PurchaseItem" ADD COLUMN     "extraBobCents" INTEGER NOT NULL DEFAULT 0,
ADD COLUMN     "extraUsdCents" INTEGER NOT NULL DEFAULT 0;

-- AlterTable
ALTER TABLE "Sale" ADD COLUMN     "dueDate" TIMESTAMP(3),
ADD COLUMN     "terms" "PaymentTerms" NOT NULL DEFAULT 'CONTADO';

-- CreateTable
CREATE TABLE "PurchaseExtraCost" (
    "id" TEXT NOT NULL,
    "purchaseId" TEXT NOT NULL,
    "type" "ExtraCostType" NOT NULL,
    "description" TEXT,
    "currency" "Currency" NOT NULL,
    "exchangeRate" DECIMAL(10,4) NOT NULL,
    "amountCents" INTEGER NOT NULL,

    CONSTRAINT "PurchaseExtraCost_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "SalePayment" (
    "id" TEXT NOT NULL,
    "saleId" TEXT NOT NULL,
    "date" TIMESTAMP(3) NOT NULL,
    "currency" "Currency" NOT NULL,
    "exchangeRate" DECIMAL(10,4) NOT NULL,
    "amountCents" INTEGER NOT NULL,
    "appliedCents" INTEGER NOT NULL,
    "method" "PaymentMethod" NOT NULL,
    "notes" TEXT,
    "status" "OperationStatus" NOT NULL DEFAULT 'REGISTRADA',
    "annulledAt" TIMESTAMP(3),
    "annulReason" TEXT,
    "createdById" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "SalePayment_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "PurchasePayment" (
    "id" TEXT NOT NULL,
    "purchaseId" TEXT NOT NULL,
    "date" TIMESTAMP(3) NOT NULL,
    "currency" "Currency" NOT NULL,
    "exchangeRate" DECIMAL(10,4) NOT NULL,
    "amountCents" INTEGER NOT NULL,
    "appliedCents" INTEGER NOT NULL,
    "method" "PaymentMethod" NOT NULL,
    "notes" TEXT,
    "status" "OperationStatus" NOT NULL DEFAULT 'REGISTRADA',
    "annulledAt" TIMESTAMP(3),
    "annulReason" TEXT,
    "createdById" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "PurchasePayment_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "PurchaseExtraCost_purchaseId_idx" ON "PurchaseExtraCost"("purchaseId");

-- CreateIndex
CREATE INDEX "SalePayment_saleId_idx" ON "SalePayment"("saleId");

-- CreateIndex
CREATE INDEX "SalePayment_date_idx" ON "SalePayment"("date");

-- CreateIndex
CREATE INDEX "PurchasePayment_purchaseId_idx" ON "PurchasePayment"("purchaseId");

-- CreateIndex
CREATE INDEX "PurchasePayment_date_idx" ON "PurchasePayment"("date");

-- AddForeignKey
ALTER TABLE "PurchaseExtraCost" ADD CONSTRAINT "PurchaseExtraCost_purchaseId_fkey" FOREIGN KEY ("purchaseId") REFERENCES "Purchase"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SalePayment" ADD CONSTRAINT "SalePayment_saleId_fkey" FOREIGN KEY ("saleId") REFERENCES "Sale"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SalePayment" ADD CONSTRAINT "SalePayment_createdById_fkey" FOREIGN KEY ("createdById") REFERENCES "user"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PurchasePayment" ADD CONSTRAINT "PurchasePayment_purchaseId_fkey" FOREIGN KEY ("purchaseId") REFERENCES "Purchase"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PurchasePayment" ADD CONSTRAINT "PurchasePayment_createdById_fkey" FOREIGN KEY ("createdById") REFERENCES "user"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- ---------------------------------------------------------------------
-- Las operaciones anteriores a esta migración fueron de contado (ADR-0003):
-- se registra un pago por su total, en su moneda y con su tipo de cambio.
-- ---------------------------------------------------------------------
INSERT INTO "SalePayment" ("id", "saleId", "date", "currency", "exchangeRate", "amountCents", "appliedCents", "method", "notes", "status", "createdById", "createdAt")
SELECT gen_random_uuid()::text, s."id", s."date", s."currency", s."exchangeRate", s."totalCents", s."totalCents", s."paymentMethod", 'Pago de contado (registrado al migrar)', 'REGISTRADA', s."createdById", CURRENT_TIMESTAMP
FROM "Sale" s
WHERE s."totalCents" > 0;

INSERT INTO "PurchasePayment" ("id", "purchaseId", "date", "currency", "exchangeRate", "amountCents", "appliedCents", "method", "notes", "status", "createdById", "createdAt")
SELECT gen_random_uuid()::text, p."id", p."date", p."currency", p."exchangeRate", p."totalCents", p."totalCents", 'OTRO', 'Pago de contado (registrado al migrar)', 'REGISTRADA', p."createdById", CURRENT_TIMESTAMP
FROM "Purchase" p
WHERE p."totalCents" > 0;

-- ---------------------------------------------------------------------
-- Reglas de integridad escritas a mano (Prisma no modela CHECK)
-- ---------------------------------------------------------------------
ALTER TABLE "SalePayment" ADD CONSTRAINT "SalePayment_montos_positivos" CHECK ("amountCents" > 0 AND "appliedCents" > 0 AND "exchangeRate" > 0);
ALTER TABLE "PurchasePayment" ADD CONSTRAINT "PurchasePayment_montos_positivos" CHECK ("amountCents" > 0 AND "appliedCents" > 0 AND "exchangeRate" > 0);
ALTER TABLE "SalePayment" ADD CONSTRAINT "SalePayment_anulacion_completa" CHECK (("status" = 'ANULADA') = ("annulledAt" IS NOT NULL AND "annulReason" IS NOT NULL));
ALTER TABLE "PurchasePayment" ADD CONSTRAINT "PurchasePayment_anulacion_completa" CHECK (("status" = 'ANULADA') = ("annulledAt" IS NOT NULL AND "annulReason" IS NOT NULL));
ALTER TABLE "PurchaseExtraCost" ADD CONSTRAINT "PurchaseExtraCost_monto_positivo" CHECK ("amountCents" > 0 AND "exchangeRate" > 0);
ALTER TABLE "PurchaseItem" ADD CONSTRAINT "PurchaseItem_extras_no_negativos" CHECK ("extraBobCents" >= 0 AND "extraUsdCents" >= 0);
