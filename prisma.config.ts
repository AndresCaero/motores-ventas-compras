import "dotenv/config";
import { defineConfig } from "prisma/config";

export default defineConfig({
  schema: "prisma/schema.prisma",
  migrations: {
    path: "prisma/migrations",
    seed: "tsx prisma/seed.ts",
  },
  // Las migraciones usan la conexión directa (sin pooler).
  // `prisma generate` no necesita base de datos: sin DIRECT_URL igual genera el cliente
  // (útil en CI); migrate y seed sí la exigen.
  datasource: {
    url: process.env.DIRECT_URL ?? "",
  },
});
