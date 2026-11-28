# Motores · Ventas y compras

Sistema para el emprendimiento de motores de autos y camionetas y sus repuestos: compras y ventas con el tipo de cambio de cada operación, stock automático y reportes descargables (Excel y PDF) en bolivianos y dólares.

**Estado:** las seis fases del PRD están completas: ingreso con roles, compras y ventas con su tipo de cambio, stock y costo promedio automáticos, anulaciones, inventario, panel, reportes en Excel y PDF (Bs y USD), crédito con pagos en cualquier moneda, costos de importación prorrateados (ADR-0003), garantía por motor con reclamos y cotizaciones en PDF para WhatsApp.

**En línea:** https://motores-ventas-compras.vercel.app (base de producción en Neon, sin datos de ejemplo). Detalles de despliegue en [`CLAUDE.md`](CLAUDE.md#despliegue-vercel).

## Puesta en marcha

```bash
pnpm install
cp .env.example .env   # completar las cadenas de Neon (rama dev) y los secretos
pnpm db:migrate
pnpm db:seed
pnpm dev
```

Usuarios de prueba del seed: `admin@motores.test` y `vendedor@motores.test`, con la contraseña de `SEED_PASSWORD`.

## Documentos

- Requisitos del producto (PRD, formato ECC): [`.claude/PRPs/prds/motores-ventas-compras.prd.md`](.claude/PRPs/prds/motores-ventas-compras.prd.md)
- Decisiones de arquitectura: [`docs/adr/`](docs/adr/README.md)
- Guía para trabajar con Claude Code + ECC: [`CLAUDE.md`](CLAUDE.md)

## Fases

1. Base y modelo de datos ✓
2. Compras, ventas y stock ✓
3. Reportes Excel y PDF ✓
4. Panel e inventario ✓
5. Crédito y costos de importación ✓
6. Garantía y cotizaciones ✓

## Stack

Next.js 16 · Prisma 7 + Neon · Better Auth · Tailwind CSS 4 · Vercel. Ver [ADR-0001](docs/adr/0001-stack-base.md).

## Licencia

MIT. Ver [`LICENSE`](LICENSE). El código es libre de usar y adaptar; los datos del negocio no están en este repositorio.
