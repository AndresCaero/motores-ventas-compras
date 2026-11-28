"use client";

import { useRef, useState, useTransition } from "react";
import { authClient } from "@/lib/auth-client";

export function CambiarContrasena() {
  const form = useRef<HTMLFormElement>(null);
  const [mensaje, setMensaje] = useState<{ ok: boolean; texto: string } | null>(null);
  const [pending, startTransition] = useTransition();

  function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const data = new FormData(e.currentTarget);
    const actual = String(data.get("actual") ?? "");
    const nueva = String(data.get("nueva") ?? "");
    const repetir = String(data.get("repetir") ?? "");
    setMensaje(null);
    if (nueva.length < 8) return setMensaje({ ok: false, texto: "La contraseña nueva debe tener al menos 8 caracteres." });
    if (nueva !== repetir) return setMensaje({ ok: false, texto: "Las dos contraseñas nuevas no coinciden." });

    startTransition(async () => {
      const res = await authClient.changePassword({ currentPassword: actual, newPassword: nueva, revokeOtherSessions: true });
      if (res.error) {
        setMensaje({
          ok: false,
          texto: res.error.status === 400 || res.error.status === 401 ? "La contraseña actual no es correcta." : "No se pudo cambiar la contraseña.",
        });
        return;
      }
      form.current?.reset();
      setMensaje({ ok: true, texto: "Contraseña cambiada. Las demás sesiones abiertas se cerraron." });
    });
  }

  return (
    <form ref={form} onSubmit={onSubmit} className="caja space-y-4 p-5" noValidate>
      <h2 className="font-semibold">Cambiar contraseña</h2>
      <label className="block">
        <span className="etiqueta">Contraseña actual</span>
        <input name="actual" type="password" autoComplete="current-password" className="campo" required />
      </label>
      <label className="block">
        <span className="etiqueta">Contraseña nueva (mín. 8)</span>
        <input name="nueva" type="password" autoComplete="new-password" className="campo" required minLength={8} />
      </label>
      <label className="block">
        <span className="etiqueta">Repita la contraseña nueva</span>
        <input name="repetir" type="password" autoComplete="new-password" className="campo" required minLength={8} />
      </label>
      {mensaje && (
        <p
          role={mensaje.ok ? "status" : "alert"}
          className={`rounded-md px-3 py-2 text-sm ${mensaje.ok ? "bg-ok-claro text-ok" : "bg-alerta-claro text-alerta"}`}
        >
          {mensaje.texto}
        </p>
      )}
      <button type="submit" className="boton boton-primario" disabled={pending}>
        {pending ? "Guardando…" : "Cambiar contraseña"}
      </button>
    </form>
  );
}
