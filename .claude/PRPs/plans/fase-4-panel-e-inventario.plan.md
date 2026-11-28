# Plan: Fase 4 · Panel e inventario

## Summary
Ver el negocio de un vistazo desde el celular: ventas, compras y margen del mes en Bs y USD, stock valorizado a costo, motores en stock con su costo, repuestos bajo el mínimo y los más vendidos.

## Metadata
- **Complexity**: Medium
- **PRD Phase**: 4 · Panel e inventario (en paralelo con 3)
- **Depends on**: fase 2

## UX Design
```
/panel  (mes actual; ‹ mes anterior · mes siguiente ›)
┌───────────┬───────────┬───────────┬───────────┐
│ Ventas    │ Compras   │ Margen    │ Stock     │
│ Bs / $us  │ Bs / $us  │ Bs / $us  │ a costo   │
└───────────┴───────────┴───────────┴───────────┘
 Ventas y compras de los últimos 6 meses (barras, Bs)
 Motores en stock (con costo) · Repuestos bajo mínimo
 Más vendidos del mes · Últimas operaciones
```

## Decisiones
- Reusa `src/lib/reports/build.ts` para que el panel y el reporte den lo mismo (una sola fuente de verdad).
- Stock valorizado: motores `EN_STOCK` al costo de su compra (TC de la compra) + repuestos `stock × costo promedio`.
- Gráfico de barras hecho con HTML/CSS accesible (tabla de respaldo), sin librería.

## Files to Change
| File | Action |
|---|---|
| `src/lib/dashboard.ts` + test de la parte pura | CREATE |
| `src/app/(app)/panel/page.tsx` | CREATE |
| `src/app/(app)/inventario/page.tsx` | UPDATE: valor del stock |

## Testing Strategy
| Test | Expected |
|---|---|
| stock valorizado | suma de motores en stock + repuestos × promedio |
| serie de 6 meses | meses sin operaciones en 0 |

## Validation
`pnpm test`; el panel de noviembre muestra los mismos totales que el reporte de noviembre.
