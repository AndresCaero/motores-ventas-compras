# Plan: Fase 6 · Garantía y cotizaciones

## Summary
Dos pedidos del dueño (2026-11-28): garantía en días por cada motor vendido, con reclamos y su resolución, y cotizaciones (proformas) en PDF para mandar por WhatsApp, que se convierten en venta con un clic. El PDF lleva los datos del negocio, que el administrador carga en una página de Ajustes.

## User Story
Como dueño, quiero mandar una cotización por WhatsApp y, cuando el cliente compra, que la garantía del motor quede registrada con su vencimiento, para atender reclamos sin buscar papeles.

## Metadata
- **Complexity**: Large
- **PRD Phase**: 6 · Garantía y cotizaciones (depende de 2)

## Decisiones
- **Garantía**: `SaleItem.warrantyDays` (días desde la fecha de venta; vacío o 0 = sin garantía). Se sugiere la garantía por defecto de Ajustes en cada motor. Una venta anulada no tiene garantía vigente.
- **Reclamos**: `WarrantyClaim` (fecha, descripción, estado ABIERTO/RESUELTO, resolución). Solo se registra si la garantía está vigente a la fecha del reclamo.
- **Cotización**: `Quote` + `QuoteItem`, sin mover stock. Cliente registrado o solo nombre y teléfono (prospecto). Vigencia en días (Ajustes). Estados VIGENTE, CONVERTIDA, ANULADA. "Convertir en venta" abre el formulario de venta con todo precargado; al registrar la venta, la cotización queda CONVERTIDA y enlazada.
- **PDF**: `@react-pdf/renderer` (igual que los reportes) con encabezado del negocio; total en su moneda y su equivalente con el TC de la cotización. Botón "Compartir por WhatsApp" con un resumen (`wa.me/?text=`), además de la descarga.
- **Ajustes** (`BusinessSettings`, una fila): nombre, NIT, teléfono, dirección, ciudad, vigencia de cotizaciones, garantía por defecto, nota al pie.

## Files to Change
| File | Action |
|---|---|
| `prisma/schema.prisma` + migración `garantia_y_cotizaciones` | Modelos y CHECK |
| `src/lib/operations/postventa.ts` + test | `warrantyStatus`, `addDays`, `buildQuote`, `quoteValidity` |
| `src/lib/operations/service.ts` | garantía en ventas, cotizaciones, reclamos, conversión |
| `src/lib/quotes/pdf.tsx`, `src/app/(app)/cotizaciones/**` | cotizaciones |
| `src/app/(app)/garantias/page.tsx`, `src/app/(app)/ajustes/page.tsx` | pantallas |
| Formulario y detalle de venta | garantía por línea, precarga desde cotización |

## Testing Strategy
| Test | Expected |
|---|---|
| garantía 90 días desde 28/11/2026 | vence 26/02/2027, vigente, 90 días restantes |
| garantía vencida | vigente = false |
| sin días | null |
| cotización | total = suma de líneas; error sin líneas o cantidad 0 |
| vigencia | vence ayer → vencida |

## Validation
`pnpm test`, `pnpm lint`, `pnpm typecheck`, `pnpm build`; en el navegador: cotizar → PDF → convertir en venta → garantía visible → reclamo.
