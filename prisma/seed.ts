/**
 * Datos de ejemplo para desarrollo (rama Neon "dev").
 * Es idempotente: se puede ejecutar varias veces sin duplicar datos.
 *   pnpm db:seed
 *
 * Usuarios de prueba (contraseña: la de SEED_PASSWORD en .env):
 *   admin@motores.test     → ADMIN
 *   vendedor@motores.test  → VENDEDOR
 *
 * Todos los montos se calculan con `src/lib/money` (enteros en centavos).
 */
import "dotenv/config";
import { hashPassword } from "better-auth/crypto";
import { prisma, type Tx } from "../src/lib/db";
import {
  formatMoney,
  formatRate,
  lineSubtotalCents,
  marginBoth,
  parseAmountToCents,
  parseRate,
  rateToDecimalString,
  sumCents,
  validateExchangeRate,
  type Currency,
} from "../src/lib/money/money";
import type { EngineCondition, FuelType, PaymentMethod, Role } from "../src/generated/prisma/enums";

function seedPassword(): string {
  const password = process.env.SEED_PASSWORD;
  if (!password || password.length < 8) {
    throw new Error("Define SEED_PASSWORD en .env (mínimo 8 caracteres) para crear los usuarios de prueba.");
  }
  return password;
}

/** "4800" o "160,50" → centavos. */
const cents = (amount: string) => parseAmountToCents(amount);

function rate(value: string): number {
  const rateE4 = parseRate(value);
  const error = validateExchangeRate(rateE4);
  if (error) throw new Error(error);
  return rateE4;
}

// ---------------------------------------------------------------------
//  Usuarios
// ---------------------------------------------------------------------

async function seedUser(email: string, name: string, role: Role, passwordHash: string) {
  const existing = await prisma.user.findUnique({ where: { email } });
  if (existing) return existing;

  // Usuario y cuenta juntos: si falla la cuenta, no queda un usuario sin contraseña.
  const id = crypto.randomUUID();
  return prisma.user.create({
    data: {
      id,
      email,
      name,
      role,
      emailVerified: true,
      accounts: { create: { id: crypto.randomUUID(), accountId: id, providerId: "credential", password: passwordHash } },
    },
  });
}

// ---------------------------------------------------------------------
//  Catálogo y terceros
// ---------------------------------------------------------------------

const SUPPLIERS = [
  { nit: "SEED-PROV-001", name: "Importadora Motores del Pacífico", city: "Iquique", country: "Chile", phone: "+56 9 0000 0001" },
  { nit: "SEED-PROV-002", name: "Repuestos El Alto", city: "El Alto", country: "Bolivia", phone: "+591 70000002" },
];

const CUSTOMERS = [
  { ciNit: "SEED-CLI-001", name: "Taller Mecánico Rodríguez", city: "Santa Cruz", phone: "+591 70000011" },
  { ciNit: "SEED-CLI-002", name: "Juan Pérez Mamani", city: "Cochabamba", phone: "+591 70000012" },
];

const ENGINES: {
  serialNumber: string;
  code: string;
  brand: string;
  model: string;
  displacementCc: number;
  fuel: FuelType;
  year: number;
  compatibleVehicles: string;
  condition: EngineCondition;
}[] = [
  {
    serialNumber: "1KD-7712345",
    code: "1KD-FTV",
    brand: "Toyota",
    model: "1KD 3.0 D-4D",
    displacementCc: 2982,
    fuel: "DIESEL",
    year: 2012,
    compatibleVehicles: "Toyota Hilux, Fortuner, Land Cruiser Prado 2005-2015",
    condition: "USADO",
  },
  {
    serialNumber: "QR25-552211",
    code: "QR25DE",
    brand: "Nissan",
    model: "QR25 2.5",
    displacementCc: 2488,
    fuel: "GASOLINA",
    year: 2010,
    compatibleVehicles: "Nissan X-Trail, Navara, Altima 2007-2013",
    condition: "REACONDICIONADO",
  },
  {
    serialNumber: "2TR-9033441",
    code: "2TR-FE",
    brand: "Toyota",
    model: "2TR 2.7 VVT-i",
    displacementCc: 2694,
    fuel: "GASOLINA",
    year: 2015,
    compatibleVehicles: "Toyota Hilux, Hiace, Fortuner 2005-2020",
    condition: "USADO",
  },
];

const SPARE_PARTS = [
  { sku: "EMP-1KD", name: "Kit de empaquetaduras 1KD-FTV", brand: "Ajusa", compatibleWith: "1KD-FTV", minStock: 2 },
  { sku: "BAG-1KD", name: "Bomba de agua 1KD/2KD", brand: "Aisin", compatibleWith: "1KD-FTV, 2KD-FTV", minStock: 1 },
  { sku: "FIL-90915", name: "Filtro de aceite 90915-YZZD2", brand: "Toyota", compatibleWith: "1KD, 2KD, 2TR", minStock: 10 },
  { sku: "PIS-QR25", name: "Juego de pistones QR25DE STD", brand: "NPR", compatibleWith: "QR25DE", minStock: 1 },
];

async function seedCatalog() {
  for (const s of SUPPLIERS) {
    await prisma.supplier.upsert({ where: { nit: s.nit }, create: s, update: {} });
  }
  for (const c of CUSTOMERS) {
    await prisma.customer.upsert({ where: { ciNit: c.ciNit }, create: c, update: {} });
  }
  // Los motores y el stock los crean las compras de ejemplo (más abajo).
}

// ---------------------------------------------------------------------
//  Operaciones de ejemplo
// ---------------------------------------------------------------------

type LineInput = { engineSerial?: string; sku?: string; quantity: number; unitCents: number };

async function resolveLines(tx: Tx, lines: LineInput[]) {
  const resolved = [];
  for (const line of lines) {
    const subtotalCents = lineSubtotalCents(line.quantity, line.unitCents);
    if (line.engineSerial) {
      const engine = await tx.engine.findUniqueOrThrow({ where: { serialNumber: line.engineSerial } });
      resolved.push({ ...line, subtotalCents, engineId: engine.id, sparePartId: null });
    } else {
      const part = await tx.sparePart.findUniqueOrThrow({ where: { sku: line.sku } });
      resolved.push({ ...line, subtotalCents, engineId: null, sparePartId: part.id });
    }
  }
  return resolved;
}

async function createPurchase(
  tx: Tx,
  input: { supplierNit: string; date: string; currency: Currency; rateE4: number; userId: string; lines: LineInput[] },
) {
  const supplier = await tx.supplier.findUniqueOrThrow({ where: { nit: input.supplierNit } });
  const lines = await resolveLines(tx, input.lines);
  const purchase = await tx.purchase.create({
    data: {
      date: new Date(input.date),
      supplierId: supplier.id,
      currency: input.currency,
      exchangeRate: rateToDecimalString(input.rateE4),
      totalCents: sumCents(lines.map((l) => l.subtotalCents)),
      createdById: input.userId,
      items: {
        create: lines.map((l) => ({
          engineId: l.engineId,
          sparePartId: l.sparePartId,
          quantity: l.quantity,
          unitCostCents: l.unitCents,
          subtotalCents: l.subtotalCents,
        })),
      },
    },
  });
  for (const l of lines) {
    if (l.sparePartId) {
      await tx.sparePart.update({ where: { id: l.sparePartId }, data: { stock: { increment: l.quantity } } });
    }
  }
  return purchase;
}

async function createSale(
  tx: Tx,
  input: {
    customerCiNit: string;
    date: string;
    currency: Currency;
    rateE4: number;
    paymentMethod: PaymentMethod;
    userId: string;
    lines: LineInput[];
  },
) {
  const customer = await tx.customer.findUniqueOrThrow({ where: { ciNit: input.customerCiNit } });
  const lines = await resolveLines(tx, input.lines);
  const sale = await tx.sale.create({
    data: {
      date: new Date(input.date),
      customerId: customer.id,
      currency: input.currency,
      exchangeRate: rateToDecimalString(input.rateE4),
      totalCents: sumCents(lines.map((l) => l.subtotalCents)),
      paymentMethod: input.paymentMethod,
      createdById: input.userId,
      items: {
        create: lines.map((l) => ({
          engineId: l.engineId,
          sparePartId: l.sparePartId,
          quantity: l.quantity,
          unitPriceCents: l.unitCents,
          subtotalCents: l.subtotalCents,
        })),
      },
    },
  });
  for (const l of lines) {
    if (l.engineId) {
      const { count } = await tx.engine.updateMany({
        where: { id: l.engineId, status: "EN_STOCK" },
        data: { status: "VENDIDO" },
      });
      if (count === 0) throw new Error(`El motor ${l.engineSerial} no está en stock.`);
    } else if (l.sparePartId) {
      // `updateMany` con condición: no deja el stock en negativo.
      const { count } = await tx.sparePart.updateMany({
        where: { id: l.sparePartId, stock: { gte: l.quantity } },
        data: { stock: { decrement: l.quantity } },
      });
      if (count === 0) throw new Error(`Stock insuficiente para ${l.sku}.`);
    }
  }
  return sale;
}

async function seedOperations(adminId: string, vendedorId: string) {
  if ((await prisma.purchase.count()) > 0) {
    console.log("Ya hay compras registradas: no se crean operaciones de ejemplo.");
    return;
  }

  await prisma.$transaction(
    async (tx) => {
      for (const e of ENGINES) await tx.engine.create({ data: e });
      for (const p of SPARE_PARTS) await tx.sparePart.create({ data: p });

      // Compra 1: motores importados, en dólares, a 6,96.
      await createPurchase(tx, {
        supplierNit: "SEED-PROV-001",
        date: "2026-11-03T14:00:00-04:00",
        currency: "USD",
        rateE4: rate("6.96"),
        userId: adminId,
        lines: [
          { engineSerial: "1KD-7712345", quantity: 1, unitCents: cents("4800") },
          { engineSerial: "QR25-552211", quantity: 1, unitCents: cents("2900") },
          { engineSerial: "2TR-9033441", quantity: 1, unitCents: cents("3600") },
        ],
      });

      // Compra 2: repuestos en bolivianos, registrada con 7,05.
      await createPurchase(tx, {
        supplierNit: "SEED-PROV-002",
        date: "2026-11-06T10:30:00-04:00",
        currency: "BOB",
        rateE4: rate("7.05"),
        userId: adminId,
        lines: [
          { sku: "EMP-1KD", quantity: 4, unitCents: cents("850") },
          { sku: "BAG-1KD", quantity: 3, unitCents: cents("620") },
          { sku: "FIL-90915", quantity: 20, unitCents: cents("45") },
          { sku: "PIS-QR25", quantity: 2, unitCents: cents("1900") },
        ],
      });

      // Venta 1: el motor 1KD con su kit de empaquetaduras, en dólares, a 7,10.
      await createSale(tx, {
        customerCiNit: "SEED-CLI-001",
        date: "2026-11-20T16:15:00-04:00",
        currency: "USD",
        rateE4: rate("7.10"),
        paymentMethod: "EFECTIVO",
        userId: vendedorId,
        lines: [
          { engineSerial: "1KD-7712345", quantity: 1, unitCents: cents("6500") },
          { sku: "EMP-1KD", quantity: 1, unitCents: cents("160") },
        ],
      });

      // Venta 2: repuestos en bolivianos, a 7,05.
      await createSale(tx, {
        customerCiNit: "SEED-CLI-002",
        date: "2026-11-24T11:00:00-04:00",
        currency: "BOB",
        rateE4: rate("7.05"),
        paymentMethod: "QR",
        userId: vendedorId,
        lines: [
          { sku: "FIL-90915", quantity: 5, unitCents: cents("80") },
          { sku: "BAG-1KD", quantity: 1, unitCents: cents("950") },
        ],
      });
    },
    { timeout: 30_000 },
  );
}

// ---------------------------------------------------------------------
//  Resumen: margen de cada motor vendido, en Bs y USD
// ---------------------------------------------------------------------

async function printEngineMargins() {
  const sold = await prisma.saleItem.findMany({
    where: { engineId: { not: null }, sale: { status: "REGISTRADA" } },
    include: { sale: true, engine: { include: { purchaseItem: { include: { purchase: true } } } } },
  });

  console.table(
    sold.map((item) => {
      const cost = item.engine?.purchaseItem;
      if (!cost) return { motor: item.engine?.serialNumber, aviso: "sin compra registrada" };
      const saleRate = parseRate(item.sale.exchangeRate);
      const costRate = parseRate(cost.purchase.exchangeRate);
      const m = marginBoth(
        { cents: item.subtotalCents, currency: item.sale.currency, rateE4: saleRate },
        { cents: cost.subtotalCents, currency: cost.purchase.currency, rateE4: costRate },
      );
      return {
        motor: item.engine?.serialNumber,
        costo: `${formatMoney(cost.subtotalCents, cost.purchase.currency)} a ${formatRate(costRate)}`,
        venta: `${formatMoney(item.subtotalCents, item.sale.currency)} a ${formatRate(saleRate)}`,
        margenBs: formatMoney(m.bobCents, "BOB"),
        margenUsd: formatMoney(m.usdCents, "USD"),
      };
    }),
  );
}

async function main() {
  const passwordHash = await hashPassword(seedPassword());
  const admin = await seedUser("admin@motores.test", "Administrador", "ADMIN", passwordHash);
  const vendedor = await seedUser("vendedor@motores.test", "Vendedor de prueba", "VENDEDOR", passwordHash);

  await seedCatalog();
  await seedOperations(admin.id, vendedor.id);

  const [compras, ventas, motoresEnStock] = await Promise.all([
    prisma.purchase.count(),
    prisma.sale.count(),
    prisma.engine.count({ where: { status: "EN_STOCK" } }),
  ]);
  console.log(`Compras: ${compras} · Ventas: ${ventas} · Motores en stock: ${motoresEnStock}`);
  console.table(await prisma.sparePart.findMany({ select: { sku: true, name: true, stock: true }, orderBy: { sku: "asc" } }));
  await printEngineMargins();
  console.log("✅ Listo.");
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
