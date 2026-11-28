# Plan: Fase 5 · Crédito y costos extra

## Summary
Ventas y compras a crédito con pagos parciales (cuentas por cobrar y por pagar) y costos de importación (flete, aduana, transporte) prorrateados al costo de lo comprado. Cada pago guarda su moneda y su tipo de cambio, igual que las operaciones (ADR-0002); cada costo extra también. Decisiones en ADR-0003.

## User Story
Como dueño, quiero vender un motor a plazos y registrar cada pago, y sumar el flete y la aduana al costo de los motores importados, para saber cuánto me deben y cuál es el margen real.

## Metadata
- **Complexity**: Large
- **PRD Phase**: 5 · Crédito y costos extra (depende de 3 y 4)

## Supuestos (preguntas abiertas del PRD, a confirmar con el dueño)
- Hay ventas a crédito con anticipo y pagos parciales; también compras a crédito a proveedores.
- Un pago puede hacerse en otra moneda que la operación (venta en $us pagada en Bs): se guarda su moneda y su TC, y se aplica al saldo convertido con ese TC.
- Los costos de importación se cargan al registrar la compra y se prorratean según el subtotal de cada línea. Cargarlos después queda fuera (el stock ya pudo moverse).
- La diferencia cambiaria entre la venta a crédito y su cobro no se calcula aparte en esta fase.

## UX Design
```
Nueva venta: Condición [Contado | Crédito] → Vence el … · Anticipo …
Detalle de venta: Pagos (fecha, moneda, TC, monto, aplicado) · Saldo · [Registrar pago] [Pagar todo el saldo]
Nueva compra: + Costo adicional (flete/aduana/transporte/otro, moneda, TC, monto) · Condición
/cuentas: Por cobrar (por cliente, vencidas primero) · Por pagar (admin)
Panel: Por cobrar · Por pagar
```

## Files to Change
| File | Action |
|---|---|
| `prisma/schema.prisma` + migración `credito_y_costos_extra` | `SalePayment`, `PurchasePayment`, `PurchaseExtraCost`, `PaymentTerms`, extras en `PurchaseItem`, `terms`/`dueDate`; respaldo: pagos de contado para las operaciones existentes |
| `src/lib/operations/rules.ts` + test | prorrateo, promedio por costo total, costo de motor con extras, saldo y aplicación de pagos |
| `src/lib/operations/service.ts` | extras y condición al registrar; pagos y su anulación |
| `src/lib/reports/build.ts` + test, `balances.ts` + test | extras en compras; saldos por cobrar y pagar |
| Pantallas de compras, ventas, `/cuentas`, panel, reportes | formularios y vistas |
| `prisma/seed.ts` | ejemplos de crédito y de costos extra |

## Testing Strategy
| Test | Expected |
|---|---|
| prorrateo 100 en pesos 1:1:1 | 34, 33, 33 (suma exacta) |
| prorrateo con pesos 0 | reparto parejo |
| costo de motor con extras | compra USD 4.800 a 6,96 + flete Bs 700 → Bs 34.108 |
| pago en otra moneda | saldo $us 1.000, pago Bs 3.480 a 6,96 → aplica $us 500 |
| pago mayor al saldo | error |
| saldo | total − pagos vigentes (sin anulados) |
| vencida | vence ayer y saldo > 0 |

## Risks
| Risk | Mitigation |
|---|---|
| Redondeo al pagar en otra moneda deja 1 centavo | Botón "Pagar todo el saldo" y tolerancia de 1 centavo |
| Operaciones viejas sin pagos | La migración crea un pago de contado por cada una |
| Dos pagos simultáneos que exceden el saldo | `SELECT … FOR UPDATE` sobre la operación |
