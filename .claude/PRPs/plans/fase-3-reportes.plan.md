# Plan: Fase 3 · Reportes Excel y PDF

## Summary
El pedido principal del dueño: elegir un rango de fechas y descargar ventas, compras y margen en Excel y en PDF, con cada monto en Bs y en USD calculado con el tipo de cambio de su propia operación. El margen sale de la "foto" de costo guardada en cada línea de venta (fase 2), así que el reporte de un mes viejo no cambia.

## Metadata
- **Complexity**: Medium
- **PRD Phase**: 3 · Reportes Excel y PDF (en paralelo con 4)
- **Depends on**: fase 2

## UX Design
```
/reportes
┌──────────────────────────────────────────────┐
│ Desde [2026-11-01]  Hasta [2026-11-30]  Ver  │
│ Resumen: ventas, compras y margen (Bs | USD) │
│ [Descargar Excel]  [Descargar PDF]           │
│ Vista previa: ventas · compras · margen      │
└──────────────────────────────────────────────┘
```

## Decisiones
- Un solo libro Excel con hojas Resumen, Ventas, Compras y Margen; un solo PDF con las mismas secciones. Menos botones, el contador recibe un archivo.
- Las operaciones anuladas no entran en los totales.
- Fechas en hora de Bolivia (America/La_Paz, UTC−4).
- Excel guarda números (no texto) con formato `#,##0.00` para que el contador pueda sumar; la conversión centavos → número se hace solo al escribir la celda.
- Librerías: `exceljs` (Excel) y `@react-pdf/renderer` (PDF), generados en un route handler del servidor que exige sesión ADMIN.

## Files to Change
| File | Action |
|---|---|
| `src/lib/reports/build.ts` + test | CREATE: arma filas y totales (puro) |
| `src/lib/reports/data.ts` | CREATE: consulta y llama a `build` |
| `src/lib/reports/excel.ts`, `pdf.tsx` | CREATE: archivos |
| `src/app/(app)/reportes/page.tsx` | CREATE: pantalla con filtros y vista previa |
| `src/app/(app)/reportes/descargar/route.ts` | CREATE: descarga `?formato=xlsx|pdf&desde&hasta` |

## Testing Strategy
| Test | Expected |
|---|---|
| venta USD 6.500 a 7,10 | Bs 46.150 y $us 6.500 |
| margen de línea de motor | venta − foto de costo en cada moneda |
| totales | suma de filas, sin anuladas |
| rango inválido (hasta < desde) | error claro |

## Validation
`pnpm test`; descarga real de ambos archivos y revisión de que los totales cuadran con la pantalla.

## Risks
| Risk | Mitigation |
|---|---|
| `@react-pdf/renderer` con React 19 / Next 16 | Se usa solo en el route handler (`runtime = "nodejs"`); si falla, `serverExternalPackages` |
| Montos como `float` en Excel | Solo en la celda final; los cálculos se hacen en centavos |
