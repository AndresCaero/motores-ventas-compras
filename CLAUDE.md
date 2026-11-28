# Motores · Ventas y compras

Sistema para el emprendimiento de motores de autos y camionetas y sus repuestos: compras y ventas con el tipo de cambio de cada operación, stock automático y reportes descargables (Excel y PDF) en bolivianos y dólares.

## Cómo trabajar en este proyecto (ECC)

Este proyecto se planifica y construye con el plugin **ECC** (`ecc@ecc`):

1. Leer el PRD: `.claude/PRPs/prds/motores-ventas-compras.prd.md`, y las decisiones en `docs/adr/`.
2. Planificar la siguiente fase pendiente del PRD con `/prp-plan` (o `/ecc:blueprint` para varias fases).
3. Implementar con `/prp-implement` y TDD (`tdd-workflow`).
4. Antes de cada commit: `/code-review`, y `security-review` si se tocan auth, datos sensibles o dinero.
5. Nueva decisión de arquitectura → nuevo ADR en `docs/adr/` (skill `architecture-decision-records`).
6. Al cerrar una fase, marcarla `complete` en la tabla de fases del PRD.

## Stack

Next.js 16 · TypeScript · Tailwind CSS 4 · Prisma 7 + Neon (PostgreSQL) · Better Auth · Vitest · pnpm · Vercel (ver ADR-0001).
Next.js 16 tiene cambios incompatibles: leer `node_modules/next/dist/docs/` antes de escribir código. Referencia de patrones ya resueltos: `../farmacia-ucebol`.

## Comandos

```bash
pnpm install        # instala y genera el cliente de Prisma
pnpm dev            # http://localhost:3000 (en PowerShell con scripts bloqueados: pnpm.cmd dev)
pnpm build          # prisma generate + next build (necesita DATABASE_URL en .env)
pnpm lint
pnpm typecheck      # next typegen + tsc --noEmit
pnpm test           # Vitest (dinero, reglas, fechas, reportes, panel)
pnpm db:migrate     # migraciones contra la rama dev de Neon (DIRECT_URL)
pnpm db:seed        # datos de ejemplo, idempotente (SEED_PASSWORD)
pnpm db:studio
```

Configuración: copiar `.env.example` a `.env`. Base de datos: proyecto Neon `motores-ventas-compras` (São Paulo), ramas `production` y `dev`; en local se usa `dev`.

## Despliegue (Vercel)

- Producción: https://motores-ventas-compras.vercel.app (proyecto Vercel `motores-ventas-compras`, equipo `acaerob-6580`). Usa la rama `production` de Neon, sin datos de ejemplo.
- Variables en Vercel (Production): `DATABASE_URL`, `DIRECT_URL`, `BETTER_AUTH_SECRET` (distinto al local) y `BETTER_AUTH_URL` (la URL de arriba; sin ella el ingreso da 403 por origen no confiable).
- Migraciones a producción: `pnpm db:deploy` con las variables de la rama `production` (nunca `migrate dev` ni `migrate reset` contra producción).
- Primer administrador en una base vacía: `ADMIN_EMAIL=… ADMIN_NAME=… ADMIN_PASSWORD=… pnpm db:crear-admin`; la contraseña se cambia en `/cuenta`.
- Desplegar: `vercel.cmd deploy --prod` (en PowerShell). Vercel bloquea el despliegue si el autor del commit no está en el equipo: hay que vincular GitHub en Vercel (Account Settings → Authentication). Con eso, además, cada push a `main` se despliega solo.

## Dónde está cada cosa

- `src/lib/money/`: único módulo de dinero. Montos en centavos (`number` entero), tipo de cambio como entero en diezmilésimas (`rateE4`, 6,9600 → 69600), conversión con `bigint` y redondeo bancario.
- `prisma/schema.prisma`: modelos; las reglas que Prisma no modela (CHECK) están escritas a mano en la migración inicial.
- `src/lib/db.ts`, `src/lib/auth.ts`, `src/lib/dal.ts`: Prisma + Neon, Better Auth (sin registro público; roles `ADMIN` y `VENDEDOR`) y la capa que lee la sesión.
- `src/lib/operations/`: reglas puras (`rules.ts`: costo promedio, armar compra/venta, foto de costo) y servicio con transacciones (`service.ts`: registrar y anular compras y ventas, con `SELECT … FOR UPDATE`).
- `src/lib/reports/`: `build.ts` arma ventas, compras y margen en Bs y USD (lo usan la pantalla, el panel, el Excel y el PDF); `excel.ts` y `pdf.tsx` generan los archivos.
- `src/lib/fechas.ts`: fechas en hora de Bolivia (UTC−4 fijo). `src/lib/queries.ts`: lecturas para las pantallas.
- Crédito y costos de importación (ADR-0003): `SalePayment`/`PurchasePayment` (cada pago con su moneda y TC; `appliedCents` en la moneda de la operación), `PurchaseExtraCost` prorrateado por subtotal (`prorate`, resto mayor) a `PurchaseItem.extraBobCents/extraUsdCents`. Saldos en `src/lib/reports/balances.ts`; página `/cuentas`. Una operación de contado crea su pago automáticamente.
- Garantía y cotizaciones (fase 6): `SaleItem.warrantyDays`, `WarrantyClaim`, `Quote`/`QuoteItem` (no mueven stock; al vender quedan CONVERTIDA), `BusinessSettings` (datos del negocio para el PDF; página `/ajustes`). Reglas puras en `src/lib/operations/postventa.ts`; servicio en `postventa-service.ts`; PDF en `src/lib/quotes/pdf.tsx`.
- `src/app/(app)/`: pantallas con sesión. Patrón: cascarón estático + `<Suspense>` con un componente async que llama `requireStaff()` o `requireAdmin()`. Acciones de servidor en `actions.ts` que devuelven `Result` vía `guard()`.

## Roles

- **ADMIN**: todo (compras, anulaciones, costos, márgenes, reportes, usuarios).
- **VENDEDOR**: panel sin costos, ventas (registrar y ver), inventario sin costos, contactos (crear clientes).
- No hay registro público: el administrador crea las cuentas en `/usuarios`.

## Reglas del proyecto

- Interfaz y textos en español de Bolivia; moneda Bs (y USD donde aplique).
- Dinero siempre en enteros (centavos); nunca `float` para montos.
- Secretos solo en `.env` (ignorado por git); `.env.example` sin valores reales.
- Commits en español y **sin** líneas `Co-Authored-By` ni firmas de Claude.
- Cada operación guarda su moneda y su tipo de cambio (Bs por 1 USD, 4 decimales); los reportes convierten con ese valor, nunca con el de hoy (ADR-0002).
