# Plan: Fase 1 · Base y modelo de datos

## Summary
Levantar el proyecto Next.js 16 + Prisma 7 + Neon + Better Auth con el mismo stack que `farmacia-ucebol`, y dejar resuelto el modelo de datos de motores, repuestos, proveedores, clientes, compras y ventas. Cada operación guarda moneda, monto en centavos y tipo de cambio `Decimal(10,4)`. Toda conversión Bs/USD pasa por un único módulo `money` con aritmética entera y redondeo bancario, probado con Vitest. Un seed crea datos de ejemplo contra la rama `dev` de Neon.

## User Story
Como dueño del emprendimiento de motores, quiero que cada compra y venta quede guardada con su moneda y su tipo de cambio, para que los reportes en Bs y USD y el margen de cada motor sean exactos y no cambien con el tipo de cambio de hoy.

## Problem → Solution
Repositorio solo con PRD y ADRs → proyecto que compila, con esquema migrado en Neon, módulo `money` probado y datos de ejemplo.

## Metadata
- **Complexity**: Large (proyecto nuevo, ~25 archivos)
- **Source PRD**: `.claude/PRPs/prds/motores-ventas-compras.prd.md`
- **PRD Phase**: 1 · Base y modelo de datos
- **Estimated Files**: 25

---

## UX Design

### Before
N/A: no hay aplicación.

### After
```
┌──────────────────────────────────────────┐
│ Motores · Ventas y compras               │
│ Página de inicio con el estado del       │
│ sistema (fase 1). Sin formularios aún.   │
└──────────────────────────────────────────┘
```

### Interaction Changes
| Touchpoint | Before | After | Notes |
|---|---|---|---|
| `/` | No existe | Página de inicio en español | Solo presentación; los formularios son fase 2 |
| `/api/auth/*` | No existe | Endpoints de Better Auth | Correo y contraseña, rol `ADMIN` / `VENDEDOR` |

---

## Mandatory Reading

| Priority | File | Lines | Why |
|---|---|---|---|
| P0 | `docs/adr/0002-tipo-de-cambio-por-operacion.md` | all | Regla de dinero y tipo de cambio |
| P0 | `../farmacia-ucebol/prisma.config.ts` | all | Config de Prisma 7 con `DIRECT_URL` |
| P0 | `../farmacia-ucebol/src/lib/db.ts` | all | Cliente Prisma con `PrismaNeon` y singleton en dev |
| P0 | `../farmacia-ucebol/src/lib/auth.ts` | all | Better Auth + `prismaAdapter` + `nextCookies()` al final |
| P0 | `../farmacia-ucebol/src/lib/dal.ts` | all | `getSession` / `requireUser` / `requireRole` |
| P1 | `../farmacia-ucebol/pnpm-workspace.yaml` | all | `allowBuilds` para pnpm 12 |
| P1 | `../farmacia-ucebol/prisma/schema.prisma` | 1-120 | Generator `prisma-client`, modelos de Better Auth |
| P1 | `../farmacia-ucebol/prisma/seed.ts` | 148-167 | Usuario + cuenta `credential` con `hashPassword` |
| P2 | `node_modules/next/dist/docs/` | índice | Cambios de Next 16 (Cache Components, `LayoutProps`) |

## External Documentation

| Topic | Source | Key Takeaway |
|---|---|---|
| Prisma 7 config | `prisma/config` (`defineConfig`, `env`) | La URL del datasource va en `prisma.config.ts`, no en `schema.prisma` |
| Prisma 7 generator | `provider = "prisma-client"` | Salida en `src/generated/prisma`, se importa `@/generated/prisma/client` |
| Next 16 | `node_modules/next/dist/docs` | `cacheComponents: true`; lo que lee sesión va dentro de `<Suspense>` |

KEY_INSIGHT: el tag `latest` de `prisma` en npm apunta a 8.0.0-rc. APPLIES_TO: `package.json`. GOTCHA: fijar `prisma` y `@prisma/client` en `7.10.1` exacto (sin `^`).
KEY_INSIGHT: el tag `latest` de `typescript` es 7.x (compilador nativo). APPLIES_TO: devDependencies. GOTCHA: usar `typescript@^5` como farmacia para no romper `eslint-config-next`.

---

## Patterns to Mirror

### NAMING_CONVENTION
// SOURCE: ../farmacia-ucebol/prisma/schema.prisma
Modelos en inglés PascalCase, enums con valores en español (`CLIENTE`, `COMPLETADA`), montos con sufijo `Cents` (`unitPriceCents`). Mensajes de error y comentarios en español.

### ERROR_HANDLING
// SOURCE: ../farmacia-ucebol/src/lib/loyalty/rules.ts:125
```ts
throw new Error("La cantidad de cada producto debe ser un entero mayor a 0.");
```
Errores de dominio con clase propia (`export class LoyaltyError extends Error {}`, service.ts:27) → aquí `MoneyError`.

### REPOSITORY_PATTERN
// SOURCE: ../farmacia-ucebol/src/lib/db.ts
```ts
const adapter = new PrismaNeon({ connectionString });
return new PrismaClient({ adapter });
```

### SERVICE_PATTERN
// SOURCE: ../farmacia-ucebol/src/lib/dal.ts
```ts
export async function requireRole(...roles: Role[]) {
  const user = await requireUser();
  if (!roles.includes(user.role)) redirect("/");
  return user;
}
```

### TEST_STRUCTURE
// SOURCE: ../farmacia-ucebol/src/lib/loyalty/rules.test.ts:1-30
`describe`/`it` en español, archivo `*.test.ts` junto al módulo, funciones puras sin base de datos.

---

## Files to Change

| File | Action | Justification |
|---|---|---|
| `package.json` | CREATE | Scripts `dev/build/lint/typecheck/test/db:*`, versiones fijadas |
| `pnpm-workspace.yaml` | CREATE | `allowBuilds` (prisma, engines, esbuild) |
| `tsconfig.json`, `next.config.ts`, `eslint.config.mjs`, `postcss.config.mjs`, `vitest.config.mts` | CREATE | Configuración base |
| `.gitattributes`, `.env.example`, `AGENTS.md` | CREATE | LF, variables sin valores reales, reglas de agente de Next |
| `prisma.config.ts` | CREATE | Migraciones por `DIRECT_URL` y seed con `tsx` |
| `prisma/schema.prisma` | CREATE | Esquema completo |
| `prisma/migrations/*_inicial/migration.sql` | CREATE | Migración inicial + CHECK de integridad |
| `prisma/seed.ts` | CREATE | Datos de ejemplo idempotentes |
| `src/lib/money/money.ts` + `money.test.ts` | CREATE | Conversión Bs/USD, redondeo bancario, formato |
| `src/lib/db.ts`, `src/lib/auth.ts`, `src/lib/auth-client.ts`, `src/lib/dal.ts` | CREATE | Patrones de farmacia |
| `src/app/layout.tsx`, `src/app/page.tsx`, `src/app/globals.css`, `src/app/api/auth/[...all]/route.ts` | CREATE | App mínima en español |
| `CLAUDE.md`, `README.md`, PRD | UPDATE | Comandos reales y fase 1 `complete` |

## NOT Building

- Formularios de compras y ventas, stock automático (fase 2).
- Pantalla de ingreso y registro de usuarios (fase 2); en fase 1 los usuarios salen del seed.
- Reportes Excel/PDF (fase 3), panel (fase 4), crédito y costos de importación (fase 5).
- Despliegue en Vercel: se deja listo (`build` con `prisma generate`), se configura cuando haya pantallas.

---

## Step-by-Step Tasks

### Task 1: Esqueleto del proyecto
- **ACTION**: crear `package.json` a mano (el repo ya tiene archivos, `create-next-app` choca) y configuración.
- **IMPLEMENT**: `next@16.4.6`, `react@19.3.1`, `better-auth@^1.7.28`, `@prisma/client@7.10.1`, `@prisma/adapter-neon@7.10.1`, `@neondatabase/serverless`, `server-only`, `zod`; dev: `prisma@7.10.1`, `tailwindcss` y `@tailwindcss/postcss` 4.3.x, `eslint@^9`, `eslint-config-next@16.4.6`, `typescript@^5`, `vitest@^5`, `tsx`, `dotenv`, `@types/*`.
- **MIRROR**: `../farmacia-ucebol/package.json` (scripts idénticos).
- **GOTCHA**: pnpm 12 bloquea scripts de build sin `allowBuilds`; `prisma generate` en `postinstall` y en `build`.
- **VALIDATE**: `pnpm install` sin errores; `src/generated/prisma` creado.

### Task 2: Módulo `money` (TDD: pruebas primero)
- **ACTION**: escribir `src/lib/money/money.test.ts` en rojo, luego `money.ts`.
- **IMPLEMENT**:
  - `Currency = "BOB" | "USD"`.
  - Tipo de cambio como entero en diezmilésimas (`rateE4`): `parseRate("6.96") → 69600`, sin `float`. Acepta `string | number | { toString() }` (Prisma `Decimal`).
  - `divRoundHalfEven(n, d)` con `bigint`.
  - `convertCents(cents, from, to, rateE4)`: BOB→USD = `cents·10000/rate`; USD→BOB = `cents·rate/10000`; misma moneda → igual.
  - `toBothCurrencies({ cents, currency }, rate) → { bobCents, usdCents }`.
  - `marginBoth(venta, costo)`: cada operación convertida con su propio tipo de cambio; margen = venta − costo en cada moneda.
  - `validateExchangeRate(rate)`: > 0 y dentro de 1–100 Bs por USD; mensaje en español.
  - `parseAmountToCents("1234,56" | "1234.56")`, `formatMoney(cents, currency)` con `es-BO`.
- **MIRROR**: TEST_STRUCTURE, ERROR_HANDLING (`MoneyError`).
- **GOTCHA**: `Number.isSafeInteger` en entradas; nunca multiplicar `float` por 100.
- **VALIDATE**: `pnpm test` verde.

### Task 3: Esquema Prisma y migración inicial
- **ACTION**: `prisma/schema.prisma` + `prisma migrate dev --name inicial --create-only`, agregar CHECKs y aplicar.
- **IMPLEMENT**:
  - Enums: `Role (ADMIN, VENDEDOR)`, `Currency (BOB, USD)`, `EngineCondition (NUEVO, USADO, REACONDICIONADO)`, `FuelType (GASOLINA, DIESEL, GNV, OTRO)`, `EngineStatus (EN_STOCK, RESERVADO, VENDIDO, DESARMADO, BAJA)`, `PaymentMethod (EFECTIVO, TRANSFERENCIA, QR, TARJETA, OTRO)`, `OperationStatus (REGISTRADA, ANULADA)`.
  - Better Auth: `User` (+`role`), `Session`, `Account`, `Verification` (copiados de farmacia).
  - `Supplier`, `Customer`, `Engine` (unidad con `serialNumber` único), `SparePart` (`sku` único, `stock`, `minStock`).
  - `Purchase` / `Sale`: `number` autoincremental, `date`, `currency`, `exchangeRate Decimal(10,4)`, `totalCents Int`, `status`, `createdById`.
  - `PurchaseItem` / `SaleItem`: `engineId` o `sparePartId` (uno solo), `quantity`, `unitCostCents`/`unitPriceCents`, `subtotalCents`. `PurchaseItem.engineId` único (un motor entra una sola vez).
  - CHECK en SQL: tipo de cambio > 0; montos ≥ 0; cantidad > 0; exactamente uno de `engineId`/`sparePartId`; un motor siempre con cantidad 1.
- **GOTCHA**: Prisma no modela CHECK; van a mano en `migration.sql` con `--create-only`. `DESARMADO` cubre el riesgo "motores que se venden por partes" sin resolverlo aún.
- **VALIDATE**: `pnpm prisma validate`; `pnpm db:migrate` contra Neon `dev`.

### Task 4: `db.ts`, `auth.ts`, `auth-client.ts`, `dal.ts`, route handler
- **ACTION**: copiar los patrones de farmacia sin la lógica de puntos.
- **IMPLEMENT**: rol con `defaultValue: "VENDEDOR"`, `input: false`; `requireRole(...roles)`.
- **GOTCHA**: `nextCookies()` siempre último plugin; `dal.ts` con `import "server-only"`.
- **VALIDATE**: `pnpm typecheck`.

### Task 5: App mínima
- **ACTION**: `layout.tsx` (`lang="es-BO"`), `page.tsx`, `globals.css` con Tailwind 4.
- **GOTCHA**: leer `node_modules/next/dist/docs` (layout, Cache Components) antes de escribir.
- **VALIDATE**: `pnpm build`.

### Task 6: Seed
- **ACTION**: `prisma/seed.ts` idempotente.
- **IMPLEMENT**: usuarios `admin@motores.test` (ADMIN) y `vendedor@motores.test` (VENDEDOR) con `SEED_PASSWORD`; 2 proveedores, 2 clientes, 3 motores, 4 repuestos; 2 compras (una en USD, otra en Bs, con tipos de cambio distintos) y 1 venta, con montos y subtotales calculados con `money`, stock y estado del motor coherentes. Si ya hay compras, no vuelve a crear operaciones.
- **VALIDATE**: `pnpm db:seed` dos veces sin duplicar; tabla de márgenes impresa.

### Task 7: Documentación y cierre
- **ACTION**: comandos reales en `CLAUDE.md`/`README.md`; fase 1 `complete` en el PRD con enlace a este plan.
- **VALIDATE**: `pnpm build && pnpm lint && pnpm typecheck && pnpm test`.

---

## Testing Strategy

### Unit Tests

| Test | Input | Expected Output | Edge Case? |
|---|---|---|---|
| parseRate | `"6.96"`, `"6.9612"`, `6.97`, Decimal | `69600`, `69612`, `69700` | sí: >4 decimales, negativo, vacío → error |
| USD→BOB | 100,00 USD a 6,96 | 696,00 Bs (`69600`) | |
| BOB→USD | 100,00 Bs a 6,96 | 14,37 USD (`1437`; 1436,78…) | |
| Redondeo bancario | 0,5 → par | `divRoundHalfEven(5,10)=0`, `(15,10)=2`, `(25,10)=2` | sí: negativos |
| Misma moneda | 123 BOB→BOB | 123 | |
| toBothCurrencies | 1.000 USD a 6,96 | `{ usdCents: 100000, bobCents: 696000 }` | |
| marginBoth | venta 9.000 USD a 7,00, costo 6.000 USD a 6,96 | USD 3.000; Bs 63.000 − 41.760 = 21.240 | diferencia cambiaria |
| validateExchangeRate | 0, 0,5, 6,96, 150 | error, error, ok, error | |
| parseAmountToCents | `"1234,56"`, `"1234.5"`, `"12"`, `"1,234.56"` | 123456, 123450, 1200, error | |
| formatMoney | 123456 BOB / USD | `Bs 1.234,56` / `$us 1.234,56` | |

### Edge Cases Checklist
- [x] Entrada vacía o no numérica
- [x] Montos grandes (seguros como entero)
- [x] Negativos (devoluciones futuras)
- [ ] Concurrencia: no aplica en fase 1 (stock transaccional en fase 2)

---

## Validation Commands

```bash
pnpm typecheck   # cero errores
pnpm lint        # cero errores
pnpm test        # pruebas de money en verde
pnpm build       # prisma generate + next build
pnpm db:migrate  # migración inicial en Neon dev
pnpm db:seed     # datos de ejemplo, idempotente
```

## Acceptance Criteria
- [x] Todas las tareas completas
- [x] build, lint, typecheck y test pasan
- [x] Migración inicial y seed aplicados en la rama `dev` de Neon
- [x] Fase 1 marcada `complete` en el PRD

## Completion Checklist
- [ ] Dinero solo en enteros; ningún `float` para montos
- [ ] Secretos solo en `.env`; `.env.example` sin valores reales
- [ ] Textos en español de Bolivia
- [ ] Commit en español sin `Co-Authored-By`

## Risks
| Risk | Likelihood | Impact | Mitigation |
|---|---|---|---|
| `Int` (32 bits) limita una operación a ~Bs 21,4 millones | B | M | Suficiente para el negocio; si hiciera falta, migrar a `BigInt` |
| Incompatibilidades de Next 16 | M | M | Leer docs locales; copiar patrones que ya compilan en farmacia |
| Prisma 8 RC instalado por error | M | A | Versiones exactas `7.10.1` |
| Motores vendidos por partes | M | M | Estado `DESARMADO`; el flujo se define con el dueño en fase 2 |

## Notes
- Tipo de cambio = Bs por 1 USD (ADR-0002). En código se maneja como entero en diezmilésimas para no usar `float`.
- El costo de un motor vendido es su `PurchaseItem.unitCostCents` convertido con el tipo de cambio de esa compra.
