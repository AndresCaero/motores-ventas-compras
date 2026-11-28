# ADR-0003: Crédito con pagos parciales y costos de importación prorrateados

**Date**: 2026-11-28
**Status**: accepted (implementado; supuestos a confirmar con el dueño)
**Deciders**: Andrés Caero, Claude

## Context

La fase 5 del PRD pide ventas y compras a crédito y sumar los costos de importación (flete, aduana, transporte) al costo de los motores. El PRD deja abiertas las preguntas sobre cómo se cobra y qué gastos se suman. Hay que decidir el modelo sin romper ADR-0002 (cada operación con su moneda y su tipo de cambio).

## Decision

1. **Pagos como registros propios.** Cada venta y compra tiene sus pagos (`SalePayment`, `PurchasePayment`). Una operación de contado tiene un pago por el total, creado automáticamente; una a crédito puede tener un anticipo y pagos posteriores. El saldo es el total menos los pagos vigentes.
2. **Cada pago guarda su moneda y su tipo de cambio.** Puede pagarse en otra moneda que la operación. Se guarda el monto en su moneda y el monto **aplicado** en la moneda de la operación (convertido con el TC del pago). El saldo se lleva siempre en la moneda de la operación y se muestra en Bs y USD con el TC de la operación.
3. **Costos extra al registrar la compra.** Cada costo extra guarda su moneda y su TC. Se convierte a Bs y USD con su propio TC y se prorratea entre las líneas de la compra según su subtotal (resto mayor, la suma cuadra exacta). El costo de cada línea queda: subtotal convertido con el TC de la compra + su parte de extras.
4. **El costo promedio de repuestos y el costo de los motores incluyen los extras.** El margen ya usa la foto de costo de la venta, así que refleja los extras sin cambios en reportes.
5. **Las operaciones existentes se consideran de contado**: la migración crea un pago por su total.

## Alternatives Considered

- **Un campo "pagado" en la venta**: simple, pero pierde fechas, monedas y tipos de cambio de cada pago, y no deja anular un pago.
- **Prorratear por cantidad o por peso**: por cantidad castiga a los repuestos baratos; el peso no se registra. Por valor es lo habitual.
- **Cargar costos extra después de la compra**: más realista (la factura de aduana llega tarde), pero si el stock ya se vendió en parte hay que recalcular ventas pasadas. Se deja para más adelante.

## Consequences

- Reportes de compras con columnas de mercadería, costos extra y total.
- Página `/cuentas` y totales por cobrar y por pagar en el panel.
- La diferencia cambiaria entre una venta a crédito y su cobro no se calcula aparte (se ve al comparar el saldo en Bs y en USD).
