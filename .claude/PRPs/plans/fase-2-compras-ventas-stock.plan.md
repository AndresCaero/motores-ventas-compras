# Plan: Fase 2 · Compras, ventas y stock

## Summary
Registrar operaciones reales desde el celular: ingreso con Better Auth, compras (motores nuevos en inventario y repuestos) y ventas (motores en stock y repuestos), cada una con su moneda y su tipo de cambio. El stock se mueve solo, el costo de los repuestos es un promedio ponderado en cada moneda y cada línea de venta guarda una "foto" de su costo en Bs y USD, para que el margen histórico no cambie.

## User Story
Como dueño, quiero registrar una compra y luego una venta con el tipo de cambio de cada momento, para que el stock y el margen queden bien sin hacer cuentas a mano.

## Metadata
- **Complexity**: XL (se divide en reglas puras + servicio + pantallas)
- **Source PRD**: `.claude/PRPs/prds/motores-ventas-compras.prd.md`
- **PRD Phase**: 2 · Compras, ventas y stock
- **Depends on**: fase 1 (`fase-1-base-y-modelo-de-datos.plan.md`)

---

## UX Design

### After
```
/ingresar ──► /panel
  Menú: Panel · Ventas · Compras · Inventario · Contactos · Reportes · Usuarios (admin)

/compras/nueva                      /ventas/nueva
┌───────────────────────────┐       ┌───────────────────────────┐
│ Proveedor · Fecha         │       │ Cliente (o nuevo) · Fecha │
│ Moneda [USD|Bs] · TC 6,96 │       │ Moneda · TC · Forma pago  │
│ + Motor (n.º, código…)    │       │ + Motor en stock          │
│ + Repuesto (o nuevo)      │       │ + Repuesto (stock: 12)    │
│ Total $us 11.300 = Bs …   │       │ Total en ambas monedas    │
└───────────────────────────┘       └───────────────────────────┘
```

### Interaction Changes
| Touchpoint | Before | After |
|---|---|---|
| `/ingresar` | No existe | Correo y contraseña; sin registro público |
| `/compras`, `/ventas` | No existen | Lista por rango de fechas, detalle, anular (admin) |
| `/inventario` | No existe | Motores por estado y repuestos con stock y costo promedio |
| `/contactos` | No existe | Proveedores y clientes |
| `/usuarios` | No existe | El admin crea vendedores |

---

## Patterns to Mirror
- Página = cascarón estático + `<Suspense>` con un componente async que llama `requireRole` (`../farmacia-ucebol/src/app/(app)/caja/page.tsx`).
- Acciones de servidor que devuelven `Result<T>` y traducen errores de dominio con `guard()` (`../farmacia-ucebol/src/app/(app)/caja/actions.ts:16-27`).
- Formulario de ingreso con `signIn.email` y mensajes en español (`../farmacia-ucebol/src/app/ingresar/formulario-ingreso.tsx`).
- Dinero solo por `src/lib/money`.

## Files to Change
| File | Action |
|---|---|
| `prisma/schema.prisma` + migración `costos_y_anulaciones` | UPDATE: costo promedio en repuestos, costo por línea de venta, anulación |
| `src/lib/operations/rules.ts` + test | CREATE: reglas puras (armar compra/venta, promedio, errores) |
| `src/lib/operations/service.ts` | CREATE: transacciones de compra, venta y anulación |
| `src/lib/fechas.ts` + test | CREATE: rangos de días en hora de Bolivia |
| `src/lib/queries.ts` | CREATE: consultas de listas, detalle e inventario |
| `src/app/ingresar/*`, `src/app/(app)/**` | CREATE: pantallas |
| `prisma/seed.ts` | UPDATE: usa el servicio |

## NOT Building
- Crédito y pagos parciales; costos de importación (fase 5).
- Edición de operaciones registradas: se anulan y se vuelven a cargar (rastro claro).

## Step-by-Step Tasks
1. **Reglas puras (TDD)**: `movingAverageCost`, `removeFromAverage`, `buildPurchase`, `buildSale` (valida motor `EN_STOCK`, stock suficiente sumando líneas repetidas, motor repetido; calcula subtotales, total y costo de cada línea en Bs y USD). GOTCHA: el costo del motor es su compra convertida con el TC de la compra.
2. **Migración**: `SparePart.avgCostBobCents/avgCostUsdCents`, `SaleItem.costBobCents/costUsdCents`, `Purchase/Sale.annulledAt/annulReason/annulledById`. La rama `dev` solo tiene datos de ejemplo: se reinicia y se vuelve a sembrar.
3. **Servicio**: `registerPurchase`, `registerSale`, `annulPurchase`, `annulSale`, `lastExchangeRate`. Guardas contra carreras con `updateMany` condicionado (motor `EN_STOCK`, `stock >= cantidad`).
4. **Ingreso y menú** con roles: VENDEDOR ve panel, ventas e inventario; ADMIN todo.
5. **Pantallas** de compras, ventas, inventario, contactos y usuarios.
6. **Seed** con el servicio.

## Testing Strategy
| Test | Expected |
|---|---|
| promedio móvil con stock 0 | igual al costo unitario |
| promedio 2 a Bs 100 + 2 a Bs 200 | Bs 150 |
| quitar del promedio (anulación) | vuelve al promedio anterior |
| venta de motor no disponible | error "no está en stock" |
| dos líneas del mismo repuesto que superan el stock | error de stock |
| costo de línea de motor | compra USD 4.800 a 6,96 → Bs 33.408 |
| rango de fechas | 2026-11-01 a 2026-11-30 → [01T04:00Z, 01-dic T04:00Z) |

## Validation Commands
`pnpm test`, `pnpm typecheck`, `pnpm lint`, `pnpm build`, `pnpm db:seed`, prueba en navegador: compra → venta → stock y margen.

## Risks
| Risk | Mitigation |
|---|---|
| Dos ventas simultáneas del mismo motor | `updateMany` con `status: EN_STOCK` dentro de la transacción |
| Anular una compra cuyo motor ya se vendió | Se rechaza con mensaje claro |
| El promedio en USD y en Bs no es proporcional | Esperado (ADR-0002); se calcula en cada moneda con el TC de cada compra |
