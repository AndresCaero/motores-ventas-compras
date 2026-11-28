"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { signIn } from "@/lib/auth-client";

export function FormularioIngreso() {
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const data = new FormData(e.currentTarget);
    const email = String(data.get("email") ?? "").trim().toLowerCase();
    const password = String(data.get("password") ?? "");
    setError(null);
    if (!email || !password) return setError("Escriba su correo y su contraseña.");

    startTransition(async () => {
      const res = await signIn.email({ email, password });
      if (res.error) {
        setError(
          res.error.status === 401
            ? "El correo o la contraseña no coinciden."
            : res.error.status === 429
              ? "Demasiados intentos. Espere un momento y vuelva a probar."
              : "No se pudo iniciar la sesión. Inténtelo de nuevo.",
        );
        return;
      }
      router.push("/panel");
      router.refresh();
    });
  }

  return (
    <form onSubmit={onSubmit} noValidate className="space-y-4">
      <label className="block">
        <span className="etiqueta">Correo electrónico</span>
        <input name="email" type="email" autoComplete="email" inputMode="email" required className="campo" aria-invalid={!!error} />
      </label>
      <label className="block">
        <span className="etiqueta">Contraseña</span>
        <input name="password" type="password" autoComplete="current-password" required className="campo" aria-invalid={!!error} />
      </label>
      {error && (
        <p role="alert" className="rounded-md bg-alerta-claro px-3 py-2 text-sm text-alerta">
          {error}
        </p>
      )}
      <button type="submit" disabled={pending} className="boton boton-primario w-full">
        {pending ? "Ingresando…" : "Ingresar"}
      </button>
    </form>
  );
}
