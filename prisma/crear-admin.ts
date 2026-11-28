/**
 * Crea (o confirma) el primer administrador, sin datos de ejemplo.
 * Pensado para la base de producción, donde no se corre el seed.
 *
 *   ADMIN_EMAIL=... ADMIN_NAME="..." ADMIN_PASSWORD=... pnpm db:crear-admin
 *
 * Si el correo ya existe, no cambia nada. La contraseña se cambia luego en
 * /cuenta.
 */
import "dotenv/config";
import { hashPassword } from "better-auth/crypto";
import { prisma } from "../src/lib/db";

async function main() {
  const email = process.env.ADMIN_EMAIL?.trim().toLowerCase();
  const name = process.env.ADMIN_NAME?.trim() || "Administrador";
  const password = process.env.ADMIN_PASSWORD ?? "";
  if (!email || !email.includes("@")) throw new Error("Falta ADMIN_EMAIL.");
  if (password.length < 8) throw new Error("ADMIN_PASSWORD debe tener al menos 8 caracteres.");

  const existing = await prisma.user.findUnique({ where: { email } });
  if (existing) {
    console.log(`Ya existe el usuario ${email} (rol ${existing.role}); no se cambió nada.`);
    return;
  }
  const id = crypto.randomUUID();
  await prisma.user.create({
    data: {
      id,
      email,
      name,
      role: "ADMIN",
      emailVerified: true,
      accounts: { create: { id: crypto.randomUUID(), accountId: id, providerId: "credential", password: await hashPassword(password) } },
    },
  });
  console.log(`Administrador creado: ${email}`);
}

main()
  .catch((e) => {
    console.error(e instanceof Error ? e.message : e);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
