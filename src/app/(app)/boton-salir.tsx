"use client";

import { useTransition } from "react";
import { useRouter } from "next/navigation";
import { signOut } from "@/lib/auth-client";

export function BotonSalir() {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  return (
    <button
      type="button"
      disabled={pending}
      onClick={() =>
        startTransition(async () => {
          await signOut();
          router.push("/ingresar");
          router.refresh();
        })
      }
      className="boton boton-linea min-h-10 px-3 text-sm"
    >
      {pending ? "Saliendo…" : "Salir"}
    </button>
  );
}
