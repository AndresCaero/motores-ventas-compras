# ADR-0002: Tipo de cambio registrado en cada operación

**Date**: 2026-11-28
**Status**: accepted
**Deciders**: Andrés Caero (dueño), Claude

## Context

Las compras y ventas de motores se hacen en dólares o en bolivianos. El tipo de cambio entre ambos cambia según el día y el mercado, y los reportes deben mostrar cada monto en Bs y en USD. Si se convierte con un tipo de cambio único, el margen histórico cambia cada vez que cambia el tipo de cambio.

## Decision

Cada compra y venta guarda su moneda original, el monto en centavos de esa moneda y el tipo de cambio de la operación (Bs por 1 USD, `Decimal(10,4)`). Los montos en la otra moneda se derivan con ese tipo de cambio, en un único módulo `money` con pruebas y redondeo bancario.

## Alternatives Considered

### Alternative 1: Tipo de cambio oficial fijo del BCB
- **Pros**: simple.
- **Cons**: no refleja el valor real de las operaciones.
- **Why not**: el dueño eligió registrar el tipo de cambio de cada operación.

### Alternative 2: Un tipo de cambio por día
- **Pros**: se carga una vez.
- **Cons**: las operaciones del mismo día con otro tipo de cambio quedan mal.
- **Why not**: menos exacto que por operación.

## Consequences

### Positive
- Los reportes históricos no cambian y el margen es exacto en cada moneda.

### Negative
- El margen en USD y en Bs puede no coincidir proporcionalmente: hay una diferencia cambiaria entre compra y venta que el reporte debe explicar.

### Risks
- Error de carga del tipo de cambio: validar un rango razonable y mostrar el último usado como sugerencia.
