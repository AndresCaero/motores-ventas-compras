# Motores · Ventas y compras

Sistema para el emprendimiento de motores de autos y camionetas y sus repuestos: compras y ventas con el tipo de cambio de cada operación, stock automático y reportes descargables (Excel y PDF) en bolivianos y dólares.

**Estado:** planificado. Todavía no hay código; el plan está listo para la fase 1.

## Documentos

- Requisitos del producto (PRD, formato ECC): [`.claude/PRPs/prds/motores-ventas-compras.prd.md`](.claude/PRPs/prds/motores-ventas-compras.prd.md)
- Decisiones de arquitectura: [`docs/adr/`](docs/adr/README.md)
- Guía para trabajar con Claude Code + ECC: [`CLAUDE.md`](CLAUDE.md)

## Fases

1. Base y modelo de datos
2. Compras, ventas y stock
3. Reportes Excel y PDF (en paralelo con 4)
4. Panel e inventario
5. Crédito y costos de importación

## Stack

Next.js 16 · Prisma 7 + Neon · Better Auth · Tailwind CSS 4 · Vercel. Ver [ADR-0001](docs/adr/0001-stack-base.md).
