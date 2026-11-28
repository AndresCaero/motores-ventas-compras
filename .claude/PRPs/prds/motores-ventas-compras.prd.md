# Motores · Ventas y compras con reportes en Bs y USD

## Planteamiento del problema

El emprendimiento compra y vende motores de autos y camionetas y repuestos para ellos. Cada operación puede hacerse en dólares o en bolivianos, con un tipo de cambio distinto según el día. Hoy no hay un registro único que diga cuánto se compró, cuánto se vendió, cuánto se ganó en cada moneda y qué queda en stock. Sin eso, el margen real de cada motor se calcula a mano y es fácil perder plata por una conversión mal hecha.

## Evidencia

- El dueño pide descargar reportes de ventas y compras con el cambio entre dólar y boliviano (pedido directo, 2026-11-28).
- El tipo de cambio se registra en cada operación (decisión del dueño, 2026-11-28).
- Volumen mensual de operaciones, cantidad de vendedores y herramienta actual (Excel, cuaderno): **supuesto, validar con el dueño en la fase 1**.

## Solución propuesta

Una aplicación web, usable desde el celular, para registrar compras y ventas de motores y repuestos. Cada operación guarda su moneda y el tipo de cambio de ese momento, y el stock se actualiza solo. Los reportes por rango de fechas se descargan en Excel y PDF con cada monto en Bs y en USD, calculado con el tipo de cambio de la propia operación, nunca con el de hoy. Se elige esto en lugar de un ERP genérico porque los motores necesitan número de motor, estado y ficha técnica, y porque el margen debe calcularse por unidad en las dos monedas.

## Hipótesis clave

Creemos que registrar cada compra y venta con su tipo de cambio y descargar reportes en Bs y USD le dará al dueño el margen real de cada motor.
Sabremos que acertamos cuando el reporte mensual salga en menos de 1 minuto y cuadre con la caja sin correcciones manuales.

## Lo que NO construimos

- Facturación electrónica del SIN: tiene requisitos propios de Impuestos Nacionales. Queda en investigación.
- Tienda en línea con pago: primero el registro interno; el catálogo público es una idea para después.
- Contabilidad completa (plan de cuentas, balances): el sistema entrega los reportes y un contador los usa.

## Métricas de éxito

| Métrica | Meta | Cómo se mide |
|---|---|---|
| Tiempo para generar el reporte mensual | < 1 minuto | Cronometrado por el dueño |
| Operaciones registradas en el sistema vs. totales | 100% desde el mes 2 | Comparación con la caja |
| Diferencias entre reporte y caja | 0 por conversión de moneda | Revisión mensual |

## Preguntas abiertas

- [x] ¿Cuántas personas registran operaciones? → El dueño (admin) y vendedores; roles ADMIN y VENDEDOR.
- [x] ¿Las compras incluyen gastos de importación? → Sí; se prorratean por valor al registrar la compra (confirmado por el dueño, 2026-11-28; ADR-0003).
- [x] ¿Se venden motores a crédito o con pagos parciales? → Sí; pagos en cualquier moneda con su TC (ADR-0003).
- [x] ¿Se emite garantía por motor? → Sí, por días, definida en cada venta (dueño, 2026-11-28). Fase 6.
- [ ] ¿Qué datos técnicos identifican un motor (código de motor, número de serie, cilindrada, combustible, año, vehículo compatible)?

---

## Usuarios y contexto

**Usuario principal**
- **Quién**: el dueño del emprendimiento de motores.
- **Comportamiento actual**: TBD, necesita investigación (¿Excel, cuaderno, WhatsApp?).
- **Detonante**: cierra una compra o una venta, o necesita saber cuánto ganó en el mes.
- **Estado de éxito**: abre el reporte del mes en Bs y USD y sabe su margen y su stock.

**Trabajo por hacer**
Cuando cierro una venta de un motor, quiero registrarla con el tipo de cambio de ese momento, para saber mi ganancia real en bolivianos y en dólares sin recalcular nada.

**No usuarios**
Clientes finales (no entran al sistema en el MVP) y contadores externos (reciben los reportes, no operan).

---

## Detalle de la solución

### Capacidades (MoSCoW)

| Prioridad | Capacidad | Justificación |
|---|---|---|
| Must | Catálogo de motores (unidad con código o número de motor, marca, modelo, cilindrada, combustible, estado nuevo/usado/reacondicionado) y repuestos (código, stock por cantidad) | Sin esto no hay stock ni margen por unidad |
| Must | Compras con proveedor, moneda (Bs o USD), tipo de cambio de la operación y detalle | Origen del costo |
| Must | Ventas con cliente, moneda, tipo de cambio de la operación y forma de pago | Origen del ingreso |
| Must | Stock automático: el motor vendido sale, el repuesto descuenta cantidad | Evita vender lo que no hay |
| Must | Reportes de ventas, compras y margen por rango de fechas, en Excel y PDF, con columnas en Bs y USD | Pedido explícito del dueño |
| Should | Costos adicionales de compra (flete, aduana) prorrateados al costo | Margen real de motores importados |
| Should | Cuentas por cobrar y por pagar con pagos parciales | Ventas y compras a crédito |
| Could → Must | Garantía por número de motor | Postventa (confirmado por el dueño) |
| Could → Must | Cotización en PDF para enviar por WhatsApp | Ventas más rápidas (pedido por el dueño) |
| Won't | Facturación electrónica SIN | Requisitos fiscales aparte |

### Alcance del MVP

Motores y repuestos, compras y ventas al contado con tipo de cambio por operación, stock automático y reporte de ventas, compras y margen descargable en Excel y PDF.

### Flujo de usuario

Registrar una compra (proveedor, motores o repuestos, moneda, tipo de cambio) → el stock sube → registrar una venta (cliente, motor, precio, moneda, tipo de cambio) → el stock baja → abrir Reportes, elegir el mes y descargar Excel o PDF en Bs y USD.

---

## Enfoque técnico

**Factibilidad**: ALTA. Es un CRUD con reglas de dinero claras; el patrón de dinero en centavos y los reportes ya se resolvieron en `farmacia-ucebol`.

**Notas de arquitectura**
- Montos en enteros (centavos) en la moneda original, más el tipo de cambio de la operación (Bs por 1 USD, 4 decimales). Bs y USD se derivan con ese valor (ADR-0002).
- Costo de cada motor vendido: el costo de su compra, convertido con el tipo de cambio de la compra. Margen = venta − costo, en cada moneda.
- Reportes generados en el servidor: Excel con `exceljs` y PDF con `@react-pdf/renderer` (validar en la fase 3).

**Riesgos técnicos**

| Riesgo | Probabilidad | Mitigación |
|---|---|---|
| Margen en USD distinto al margen en Bs por cambio de TC entre compra y venta | A | Mostrar los dos y explicar la diferencia cambiaria en el reporte |
| Redondeo al convertir | M | Enteros en centavos y redondeo bancario en un solo módulo con pruebas |
| Motores que se venden por partes | M | Pregunta abierta; modelar en la fase 1 |

---

## Fases de implementación

| # | Fase | Descripción | Estado | Paralelo | Depende | Plan PRP |
|---|---|---|---|---|---|---|
| 1 | Base y modelo de datos | Proyecto Next.js, Neon, Prisma, Better Auth, esquema de motores, repuestos, compras, ventas y monedas | complete | - | - | [fase-1](../plans/fase-1-base-y-modelo-de-datos.plan.md) |
| 2 | Compras, ventas y stock | Formularios con moneda y tipo de cambio; stock automático | complete | - | 1 | [fase-2](../plans/fase-2-compras-ventas-stock.plan.md) |
| 3 | Reportes Excel y PDF | Ventas, compras y margen por rango en Bs y USD | complete | con 4 | 2 | [fase-3](../plans/fase-3-reportes.plan.md) |
| 4 | Panel e inventario | Resumen del mes, stock actual, motores en stock con su costo | complete | con 3 | 2 | [fase-4](../plans/fase-4-panel-e-inventario.plan.md) |
| 5 | Crédito y costos extra | Pagos parciales, cuentas por cobrar y pagar, costos de importación | complete | - | 3, 4 | [fase-5](../plans/fase-5-credito-y-costos-extra.plan.md) |
| 6 | Garantía y cotizaciones | Garantía por motor con reclamos, cotización en PDF para WhatsApp, datos del negocio | complete | - | 2 | [fase-6](../plans/fase-6-garantia-y-cotizaciones.plan.md) |

### Detalle de fases

**Fase 1: Base y modelo de datos**
- **Objetivo**: proyecto andando en local y en Vercel con el esquema de dinero bien resuelto.
- **Alcance**: stack del ADR-0001, esquema Prisma, módulo `money` con pruebas, seed.
- **Señal de éxito**: las pruebas de conversión Bs/USD pasan y el seed crea compras y ventas de ejemplo.

**Fase 2: Compras, ventas y stock**
- **Objetivo**: registrar operaciones reales.
- **Alcance**: compras, ventas, proveedores, clientes, stock automático.
- **Señal de éxito**: una compra seguida de una venta deja el stock y el margen correctos.

**Fase 3: Reportes**
- **Objetivo**: el pedido principal del dueño.
- **Alcance**: reportes de ventas, compras y margen; filtros por fechas; Excel y PDF.
- **Señal de éxito**: el reporte de un mes cuadra con la suma de operaciones en ambas monedas.

**Fase 4: Panel e inventario**
- **Objetivo**: ver el negocio de un vistazo.
- **Alcance**: totales del mes, stock valorizado, motores más vendidos.
- **Señal de éxito**: el dueño responde "¿cuánto gané este mes?" desde el celular.

**Fase 5: Crédito y costos extra**
- **Objetivo**: cubrir ventas a plazos y compras importadas.
- **Alcance**: pagos parciales, saldos, prorrateo de costos.
- **Señal de éxito**: el saldo por cobrar de cada cliente coincide con sus pagos.

**Fase 6: Garantía y cotizaciones**
- **Objetivo**: postventa y ventas más rápidas.
- **Alcance**: garantía en días por motor vendido, reclamos y su resolución; cotizaciones en PDF (con datos del negocio) que se convierten en venta.
- **Señal de éxito**: el dueño manda una cotización por WhatsApp y, al venderla, la garantía del motor queda registrada con su vencimiento.

### Notas de paralelismo

Las fases 3 y 4 solo leen datos de la fase 2 y tocan pantallas distintas, así que pueden ir en paralelo.

---

## Registro de decisiones

| Decisión | Elección | Alternativas | Justificación |
|---|---|---|---|
| Tipo de cambio | Uno por operación | Oficial BCB fijo; uno por día | Decisión del dueño; refleja el valor real de cada operación |
| Repositorio | Público en GitHub (decisión del dueño, 2026-11-28; antes privado) | Privado | El código no contiene datos del negocio ni secretos: los datos están en Neon y los secretos solo en `.env` y en Vercel |
| Stack | El de ADR-0001 | Otros | Ya probado en `farmacia-ucebol` |
