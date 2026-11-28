/**
 * Datos de ejemplo para desarrollo (rama Neon "dev").
 * Es idempotente: se puede ejecutar varias veces sin duplicar datos.
 *   pnpm db:seed
 *
 * Usuarios de prueba (contraseña: la de SEED_PASSWORD en .env):
 *   admin@motores.test     → ADMIN
 *   vendedor@motores.test  → VENDEDOR
 *
 * Las compras y ventas pasan por el mismo servicio que usa la aplicación
 * (`src/lib/operations/service.ts`): stock, costo promedio y foto de costo
 * quedan calculados igual que en el uso real.
 */
import "dotenv/config";
import { hashPassword } from "better-auth/crypto";
import { prisma } from "../src/lib/db";
import { operationDate } from "../src/lib/fechas";
import { formatMoney, parseAmountToCents, parseRate, validateExchangeRate } from "../src/lib/money/money";
import { lineMarginBoth } from "../src/lib/operations/rules";
import { registerPayment, registerPurchase, registerSale } from "../src/lib/operations/service";
import type { Role } from "../src/generated/prisma/enums";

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
//  Proveedores y clientes
// ---------------------------------------------------------------------

const SUPPLIERS = [
  { nit: "SEED-PROV-001", name: "Importadora Motores del Pacífico", city: "Iquique", country: "Chile", phone: "+56 9 0000 0001" },
  { nit: "SEED-PROV-002", name: "Repuestos El Alto", city: "El Alto", country: "Bolivia", phone: "+591 70000002" },
];

const CUSTOMERS = [
  { ciNit: "SEED-CLI-001", name: "Taller Mecánico Rodríguez", city: "Santa Cruz", phone: "+591 70000011" },
  { ciNit: "SEED-CLI-002", name: "Juan Pérez Mamani", city: "Cochabamba", phone: "+591 70000012" },
];

async function seedContacts() {
  for (const s of SUPPLIERS) await prisma.supplier.upsert({ where: { nit: s.nit }, create: s, update: {} });
  for (const c of CUSTOMERS) await prisma.customer.upsert({ where: { ciNit: c.ciNit }, create: c, update: {} });
}

// ---------------------------------------------------------------------
//  Operaciones de ejemplo (noviembre 2026)
// ---------------------------------------------------------------------

async function seedOperations(adminId: string, vendedorId: string) {
  if ((await prisma.purchase.count()) > 0) {
    console.log("Ya hay compras registradas: no se crean operaciones de ejemplo.");
    return;
  }
  const supplier = (nit: string) => prisma.supplier.findUniqueOrThrow({ where: { nit } }).then((s) => s.id);
  const customer = (ciNit: string) => prisma.customer.findUniqueOrThrow({ where: { ciNit } }).then((c) => c.id);
  const engine = (serialNumber: string) => prisma.engine.findUniqueOrThrow({ where: { serialNumber } }).then((e) => e.id);
  const part = (sku: string) => prisma.sparePart.findUniqueOrThrow({ where: { sku } }).then((p) => p.id);

  // Compra 1: motores importados, en dólares, a 6,96.
  await registerPurchase(
    {
      supplierId: await supplier("SEED-PROV-001"),
      date: operationDate("2026-11-03"),
      currency: "USD",
      rateE4: rate("6.96"),
      notes: "Contenedor de Iquique",
      lines: [
        {
          kind: "MOTOR",
          unitCostCents: cents("4800"),
          engine: {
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
        },
        {
          kind: "MOTOR",
          unitCostCents: cents("2900"),
          engine: {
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
        },
        {
          kind: "MOTOR",
          unitCostCents: cents("3600"),
          engine: {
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
        },
      ],
    },
    adminId,
  );

  // Compra 2: repuestos nuevos en bolivianos, a 7,05.
  await registerPurchase(
    {
      supplierId: await supplier("SEED-PROV-002"),
      date: operationDate("2026-11-06"),
      currency: "BOB",
      rateE4: rate("7.05"),
      lines: [
        { kind: "REPUESTO", quantity: 4, unitCostCents: cents("850"), newPart: { sku: "EMP-1KD", name: "Kit de empaquetaduras 1KD-FTV", brand: "Ajusa", compatibleWith: "1KD-FTV", minStock: 2 } },
        { kind: "REPUESTO", quantity: 3, unitCostCents: cents("620"), newPart: { sku: "BAG-1KD", name: "Bomba de agua 1KD/2KD", brand: "Aisin", compatibleWith: "1KD-FTV, 2KD-FTV", minStock: 1 } },
        { kind: "REPUESTO", quantity: 20, unitCostCents: cents("45"), newPart: { sku: "FIL-90915", name: "Filtro de aceite 90915-YZZD2", brand: "Toyota", compatibleWith: "1KD, 2KD, 2TR", minStock: 10 } },
        { kind: "REPUESTO", quantity: 2, unitCostCents: cents("1900"), newPart: { sku: "PIS-QR25", name: "Juego de pistones QR25DE STD", brand: "NPR", compatibleWith: "QR25DE", minStock: 1 } },
      ],
    },
    adminId,
  );

  // Compra 3: reposición de filtros en dólares, a 6,98 (mueve el costo promedio).
  await registerPurchase(
    {
      supplierId: await supplier("SEED-PROV-001"),
      date: operationDate("2026-11-12"),
      currency: "USD",
      rateE4: rate("6.98"),
      lines: [{ kind: "REPUESTO", quantity: 10, unitCostCents: cents("7.50"), sparePartId: await part("FIL-90915") }],
    },
    adminId,
  );

  // Venta 1: el motor 1KD con su kit de empaquetaduras, en dólares, a 7,10.
  await registerSale(
    {
      customerId: await customer("SEED-CLI-001"),
      date: operationDate("2026-11-20"),
      currency: "USD",
      rateE4: rate("7.10"),
      paymentMethod: "EFECTIVO",
      lines: [
        { kind: "MOTOR", engineId: await engine("1KD-7712345"), unitPriceCents: cents("6500") },
        { kind: "REPUESTO", sparePartId: await part("EMP-1KD"), quantity: 1, unitPriceCents: cents("160") },
      ],
    },
    vendedorId,
  );

  // Venta 2: repuestos en bolivianos, a 7,05.
  await registerSale(
    {
      customerId: await customer("SEED-CLI-002"),
      date: operationDate("2026-11-24"),
      currency: "BOB",
      rateE4: rate("7.05"),
      paymentMethod: "QR",
      lines: [
        { kind: "REPUESTO", sparePartId: await part("FIL-90915"), quantity: 5, unitPriceCents: cents("80") },
        { kind: "REPUESTO", sparePartId: await part("BAG-1KD"), quantity: 1, unitPriceCents: cents("950") },
      ],
    },
    vendedorId,
  );
}

// ---------------------------------------------------------------------
//  Fase 5: compra importada con costos extra y venta a crédito
// ---------------------------------------------------------------------

async function seedCreditoYCostos(adminId: string, vendedorId: string) {
  if ((await prisma.purchaseExtraCost.count()) > 0) {
    console.log("Ya hay compras con costos extra: no se crean los ejemplos de crédito.");
    return;
  }
  const supplier = await prisma.supplier.findUniqueOrThrow({ where: { nit: "SEED-PROV-001" } });
  const customer = await prisma.customer.findUniqueOrThrow({ where: { ciNit: "SEED-CLI-001" } });
  const filtro = await prisma.sparePart.findUniqueOrThrow({ where: { sku: "FIL-90915" } });

  // Compra a crédito: motor 1HZ y filtros, con flete en Bs y aduana en $us (cada uno con su TC).
  await registerPurchase(
    {
      supplierId: supplier.id,
      date: operationDate("2026-11-15"),
      currency: "USD",
      rateE4: rate("6.97"),
      notes: "Importación con flete y aduana",
      terms: "CREDITO",
      dueDate: new Date("2026-12-15T12:00:00-04:00"),
      downPaymentCents: cents("2000"),
      paymentMethod: "TRANSFERENCIA",
      extras: [
        { type: "FLETE", description: "Iquique – Santa Cruz", currency: "BOB", rateE4: rate("6.97"), amountCents: cents("1200") },
        { type: "ADUANA", description: "Despacho aduanero", currency: "USD", rateE4: rate("6.97"), amountCents: cents("350") },
      ],
      lines: [
        {
          kind: "MOTOR",
          unitCostCents: cents("3900"),
          engine: {
            serialNumber: "1HZ-0456789",
            code: "1HZ",
            brand: "Toyota",
            model: "1HZ 4.2",
            displacementCc: 4164,
            fuel: "DIESEL",
            year: 1998,
            compatibleVehicles: "Toyota Land Cruiser 70/80/100",
            condition: "USADO",
          },
        },
        { kind: "REPUESTO", quantity: 10, unitCostCents: cents("7.20"), sparePartId: filtro.id },
      ],
    },
    adminId,
  );

  // Venta a crédito del motor 2TR con anticipo; vencida para ver la alerta.
  const motor = await prisma.engine.findUniqueOrThrow({ where: { serialNumber: "2TR-9033441" } });
  const venta = await registerSale(
    {
      customerId: customer.id,
      date: operationDate("2026-11-22"),
      currency: "USD",
      rateE4: rate("7.05"),
      paymentMethod: "EFECTIVO",
      terms: "CREDITO",
      dueDate: new Date("2026-11-27T12:00:00-04:00"),
      downPaymentCents: cents("1500"),
      lines: [{ kind: "MOTOR", engineId: motor.id, unitPriceCents: cents("5400") }],
    },
    vendedorId,
  );

  // Un pago parcial en bolivianos: Bs 7.050 a 7,05 = $us 1.000 aplicados al saldo.
  await registerPayment(
    "VENTA",
    venta.id,
    { date: operationDate("2026-11-25"), currency: "BOB", rateE4: rate("7.05"), amountCents: cents("7050"), method: "QR" },
    vendedorId,
  );
}

// ---------------------------------------------------------------------
//  Resumen
// ---------------------------------------------------------------------

async function printSummary() {
  const [compras, ventas, motoresEnStock] = await Promise.all([
    prisma.purchase.count(),
    prisma.sale.count(),
    prisma.engine.count({ where: { status: "EN_STOCK" } }),
  ]);
  console.log(`Compras: ${compras} · Ventas: ${ventas} · Motores en stock: ${motoresEnStock}`);

  const parts = await prisma.sparePart.findMany({ orderBy: { sku: "asc" } });
  console.table(
    parts.map((p) => ({
      sku: p.sku,
      stock: p.stock,
      costoPromedioBs: formatMoney(p.avgCostBobCents, "BOB"),
      costoPromedioUsd: formatMoney(p.avgCostUsdCents, "USD"),
    })),
  );

  const items = await prisma.saleItem.findMany({
    where: { sale: { status: "REGISTRADA" } },
    include: { sale: true, engine: true, sparePart: true },
    orderBy: { sale: { number: "asc" } },
  });
  console.table(
    items.map((i) => {
      const m = lineMarginBoth(
        { subtotalCents: i.subtotalCents, currency: i.sale.currency, rateE4: parseRate(i.sale.exchangeRate) },
        i,
      );
      return {
        venta: i.sale.number,
        articulo: i.engine?.serialNumber ?? i.sparePart?.sku,
        cantidad: i.quantity,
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

  await seedContacts();
  await seedOperations(admin.id, vendedor.id);
  await seedCreditoYCostos(admin.id, vendedor.id);
  await printSummary();
  console.log("✅ Listo.");
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
