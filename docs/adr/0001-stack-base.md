# ADR-0001: Stack base (Next.js 16, Prisma 7, Neon, Better Auth, Vercel)

**Date**: 2026-11-28
**Status**: accepted
**Deciders**: Andrés Caero (Jefe de Sistemas), Claude

## Context

El emprendimiento de motores necesita registrar compras y ventas en Bs y USD con reportes descargables. Se necesita un stack que funcione en local, se publique en Vercel y use una base de datos administrada. El mismo equipo ya construyó `farmacia-ucebol` con estas herramientas: compila, pasa sus pruebas y está en GitHub.

## Decision

Usar Next.js 16 (App Router, Cache Components) con TypeScript, Tailwind CSS 4, Prisma 7 con el adaptador de Neon sobre PostgreSQL en Neon (un proyecto de Neon por sistema, con ramas `dev` y `production`), Better Auth para el inicio de sesión con roles, Vitest para pruebas, pnpm y despliegue en Vercel.

## Alternatives Considered

### Alternative 1: Supabase (base + auth en uno)
- **Pros**: auth y base en un solo servicio, panel completo.
- **Cons**: otro modelo de seguridad (RLS) que el equipo no usa hoy.
- **Why not**: rompe la consistencia con `farmacia-ucebol` sin una ganancia clara.

### Alternative 2: Laravel/PHP o Django en un VPS
- **Pros**: maduros, mucha documentación.
- **Cons**: servidor que mantener, sin despliegue por rama como Vercel.
- **Why not**: más operación para un equipo de sistemas chico.

## Consequences

### Positive
- Patrones reutilizables de `farmacia-ucebol` (dinero en centavos, roles, DAL con `requireRole`, reportes).
- Despliegue con vista previa por rama en Vercel.

### Negative
- Next.js 16 cambia APIs respecto de versiones anteriores: hay que leer `node_modules/next/dist/docs` antes de escribir código.
- Prisma 7 requiere fijar la versión del CLI y del cliente (8.x está en release candidate).

### Risks
- Límites del plan gratuito de Neon y Vercel con varios proyectos a la vez: revisar cuotas antes de producción.
