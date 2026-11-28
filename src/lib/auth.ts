import { betterAuth } from "better-auth";
import { prismaAdapter } from "better-auth/adapters/prisma";
import { nextCookies } from "better-auth/next-js";
import { prisma } from "@/lib/db";

export const auth = betterAuth({
  appName: "Motores · Ventas y compras",
  secret: process.env.BETTER_AUTH_SECRET,
  baseURL: process.env.BETTER_AUTH_URL,
  // Orígenes extra permitidos, separados por comas (p. ej. la IP de la PC para probar en el celular)
  trustedOrigins: process.env.BETTER_AUTH_TRUSTED_ORIGINS?.split(",").map((o) => o.trim()).filter(Boolean),
  database: prismaAdapter(prisma, { provider: "postgresql" }),
  emailAndPassword: {
    enabled: true,
    minPasswordLength: 8,
    // Sistema interno: los usuarios los crea el administrador, nadie se registra solo.
    disableSignUp: true,
  },
  session: {
    expiresIn: 60 * 60 * 24 * 7, // 7 días
    updateAge: 60 * 60 * 24, // renueva una vez al día
  },
  user: {
    additionalFields: {
      // El rol nunca lo elige el usuario (input: false).
      role: { type: "string", defaultValue: "VENDEDOR", input: false },
    },
  },
  plugins: [nextCookies()], // debe ir al final
});

export type Session = typeof auth.$Infer.Session;
