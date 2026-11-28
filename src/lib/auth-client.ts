import { createAuthClient } from "better-auth/react";
import { inferAdditionalFields } from "better-auth/client/plugins";
import type { auth } from "@/lib/auth";

// Sin baseURL: usa el mismo dominio desde el que se abrió la página
// (localhost, la IP de la PC en la red local o el dominio de Vercel).
export const authClient = createAuthClient({
  plugins: [inferAdditionalFields<typeof auth>()],
});

export const { signIn, signOut, useSession } = authClient;
