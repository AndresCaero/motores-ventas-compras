import { PrismaNeon } from "@prisma/adapter-neon";
import { PrismaClient } from "@/generated/prisma/client";

/**
 * Cliente único de Prisma conectado a Neon.
 * En desarrollo se reutiliza entre recargas en caliente para no abrir
 * conexiones de más.
 */
const globalForPrisma = globalThis as unknown as { prisma?: PrismaClient };

function createPrismaClient() {
  const connectionString = process.env.DATABASE_URL;
  if (!connectionString) {
    throw new Error("Falta la variable de entorno DATABASE_URL (ver .env.example).");
  }
  const adapter = new PrismaNeon({ connectionString });
  return new PrismaClient({ adapter });
}

export const prisma = globalForPrisma.prisma ?? createPrismaClient();

if (process.env.NODE_ENV !== "production") {
  globalForPrisma.prisma = prisma;
}

/** Cliente de transacción interactiva (`prisma.$transaction(async (tx) => …)`). */
export type Tx = Parameters<Parameters<typeof prisma.$transaction>[0]>[0];
