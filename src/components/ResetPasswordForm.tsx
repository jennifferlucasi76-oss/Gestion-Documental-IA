"use client";

import { useEffect, useState, type FormEvent } from "react";
import Link from "next/link";
import {
  AlertCircle,
  ArrowLeft,
  Check,
  CheckCircle2,
  Clock,
  Eye,
  EyeOff,
  Loader2,
  ShieldCheck,
  X,
} from "lucide-react";
import { evaluateAdminEditPassword } from "@/lib/password-policy";

function formatCountdown(secondsLeft: number): string {
  const safe = Math.max(0, secondsLeft);
  const mins = Math.floor(safe / 60);
  const secs = safe % 60;
  return `${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;
}

export function ResetPasswordForm({
  uid,
  token,
  expiresAtIso,
}: {
  uid: string;
  token: string;
  expiresAtIso: string;
}) {
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showNew, setShowNew] = useState(false);
  const [showConfirm, setShowConfirm] = useState(false);
  const [saving, setSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [completed, setCompleted] = useState(false);
  const [terminalState, setTerminalState] = useState<"used" | "expired" | null>(
    null
  );

  const [secondsLeft, setSecondsLeft] = useState<number>(() => {
    const diff = Math.floor((Date.parse(expiresAtIso) - Date.now()) / 1000);
    return Math.max(0, diff);
  });

  useEffect(() => {
    if (completed || terminalState) return;
    const interval = window.setInterval(() => {
      const diff = Math.floor((Date.parse(expiresAtIso) - Date.now()) / 1000);
      if (diff <= 0) {
        setSecondsLeft(0);
        setTerminalState("expired");
        window.clearInterval(interval);
      } else {
        setSecondsLeft(diff);
      }
    }, 1000);
    return () => window.clearInterval(interval);
  }, [expiresAtIso, completed, terminalState]);

  const evaluation = evaluateAdminEditPassword(newPassword);
  const hasConfirm = confirmPassword.length > 0;
  const passwordsMatch = hasConfirm && newPassword === confirmPassword;
  const canSubmit = evaluation.isValid && passwordsMatch && !saving;

  const barConfig = {
    empty: {
      width: "0%",
      barClass: "bg-transparent",
      textClass: "text-ue-gray",
    },
    weak: {
      width: "33%",
      barClass: "bg-red-600",
      textClass: "text-red-600",
    },
    medium: {
      width: "66%",
      barClass: "bg-amber-400",
      textClass: "text-amber-600",
    },
    strong: {
      width: "100%",
      barClass: "bg-emerald-600",
      textClass: "text-emerald-700",
    },
  }[evaluation.level];

  const rules = [
    { label: "Mínimo 12 caracteres", met: evaluation.checks.minLength },
    { label: "Al menos una mayúscula (A-Z)", met: evaluation.checks.hasUppercase },
    { label: "Al menos una minúscula (a-z)", met: evaluation.checks.hasLowercase },
    { label: "Al menos un número (0-9)", met: evaluation.checks.hasNumber },
    { label: "Al menos un símbolo (!@#$...)", met: evaluation.checks.hasSymbol },
  ];

  async function handleSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setErrorMsg(null);

    if (!evaluation.isValid) {
      setErrorMsg(
        "La contraseña debe ser segura: mínimo 12 caracteres entre mayúsculas, minúsculas, números y símbolos."
      );
      return;
    }

    if (newPassword !== confirmPassword) {
      setErrorMsg("Las contraseñas no coinciden.");
      return;
    }

    setSaving(true);
    try {
      const res = await fetch("/api/auth/reset-password", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          uid,
          token,
          newPassword,
          confirmPassword,
        }),
      });

      const payload = (await res.json()) as {
        ok?: boolean;
        status?: "used" | "expired" | "invalid";
        error?: string;
      };

      if (!res.ok || !payload.ok) {
        if (payload.status === "used") {
          setTerminalState("used");
          return;
        }
        if (payload.status === "expired" || payload.status === "invalid") {
          setTerminalState("expired");
          return;
        }
        setErrorMsg(payload.error || "No se pudo cambiar la contraseña.");
        return;
      }

      setCompleted(true);
    } catch {
      setErrorMsg("Error de conexión al guardar la nueva contraseña.");
    } finally {
      setSaving(false);
    }
  }

  if (completed) {
    return (
      <div className="space-y-5 text-center">
        <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-emerald-50 text-emerald-600 ring-1 ring-emerald-600/20">
          <CheckCircle2 className="h-7 w-7" />
        </div>
        <div>
          <h2 className="text-lg font-bold text-foreground">
            ¡Cambiaste tu contraseña!
          </h2>
          <p className="mt-1 text-xs leading-relaxed text-foreground/70">
            Tu nueva contraseña segura fue guardada y este enlace temporal quedó
            desactivado automáticamente.
          </p>
        </div>
        <Link
          href="/login"
          className="inline-flex w-full items-center justify-center gap-2 rounded-lg bg-ue-crimson px-4 py-2.5 text-sm font-semibold text-white shadow-sm transition hover:bg-ue-crimson-dark"
        >
          <ArrowLeft className="h-4 w-4 text-ue-gold" />
          Regresar al login
        </Link>
      </div>
    );
  }

  if (terminalState === "used") {
    return (
      <div className="space-y-5 text-center">
        <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-emerald-50 text-emerald-600 ring-1 ring-emerald-600/20">
          <CheckCircle2 className="h-7 w-7" />
        </div>
        <div>
          <h2 className="text-lg font-bold text-foreground">
            Cambiaste tu contraseña
          </h2>
          <p className="mt-1 text-xs leading-relaxed text-foreground/70">
            Este enlace de un solo uso ya fue utilizado anteriormente y ya no es
            válido.
          </p>
        </div>
        <Link
          href="/login"
          className="inline-flex w-full items-center justify-center gap-2 rounded-lg bg-ue-crimson px-4 py-2.5 text-sm font-semibold text-white shadow-sm transition hover:bg-ue-crimson-dark"
        >
          <ArrowLeft className="h-4 w-4 text-ue-gold" />
          Regresar al login
        </Link>
      </div>
    );
  }

  if (terminalState === "expired") {
    return (
      <div className="space-y-5 text-center">
        <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-amber-50 text-amber-600 ring-1 ring-amber-500/25">
          <Clock className="h-7 w-7" />
        </div>
        <div>
          <h2 className="text-lg font-bold text-foreground">
            Vuelve a solicitar el cambio de contraseña
          </h2>
          <p className="mt-1 text-xs leading-relaxed text-foreground/70">
            El tiempo límite de 10 minutos para este enlace temporal ha
            caducado.
          </p>
        </div>
        <Link
          href="/login"
          className="inline-flex w-full items-center justify-center gap-2 rounded-lg bg-ue-crimson px-4 py-2.5 text-sm font-semibold text-white shadow-sm transition hover:bg-ue-crimson-dark"
        >
          <ArrowLeft className="h-4 w-4 text-ue-gold" />
          Regresar al login
        </Link>
      </div>
    );
  }

  return (
    <div className="w-full">
      <div className="mb-4 flex items-center justify-center gap-1.5 rounded-xl border border-ue-gold-dark/25 bg-ue-gold-soft/75 px-3 py-2 text-xs font-semibold text-[#594300]">
        <Clock className="h-3.5 w-3.5 text-ue-gold-dark" />
        <span>
          Enlace de un solo uso • Tiempo restante:{" "}
          <strong className="font-mono">{formatCountdown(secondsLeft)}</strong>
        </span>
      </div>

      {errorMsg && (
        <div
          role="alert"
          className="mb-4 flex items-start gap-2 rounded-lg border border-ue-crimson/25 bg-ue-crimson-soft px-3 py-2.5 text-xs font-medium text-ue-crimson-dark"
        >
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-ue-crimson" />
          <span>{errorMsg}</span>
        </div>
      )}

      <form onSubmit={handleSubmit} className="space-y-4">
        <div>
          <label
            htmlFor="reset-new-password"
            className="mb-1.5 block text-xs font-semibold text-foreground/85"
          >
            Nueva contraseña
          </label>
          <div className="relative">
            <input
              id="reset-new-password"
              type={showNew ? "text" : "password"}
              autoComplete="new-password"
              required
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
              placeholder="Mínimo 12 caracteres (Aa1@...)"
              className="w-full rounded-lg border border-[#D4DCE8] bg-[#EEF3FA] py-2.5 pl-3.5 pr-10 text-sm text-foreground outline-none transition placeholder:text-ue-gray focus:border-ue-crimson focus:bg-white focus:ring-2 focus:ring-ue-crimson/15"
            />
            <button
              type="button"
              onClick={() => setShowNew((prev) => !prev)}
              aria-label={showNew ? "Ocultar contraseña" : "Mostrar contraseña"}
              className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded-md p-1 text-foreground/60 transition hover:text-ue-crimson"
            >
              {showNew ? (
                <EyeOff className="h-4 w-4" />
              ) : (
                <Eye className="h-4 w-4" />
              )}
            </button>
          </div>

          {/* Barra de seguridad en tiempo real: Rojo / Amarillo / Verde */}
          <div className="mt-2.5">
            <div className="mb-1 flex items-center justify-between text-xs">
              <span className="font-medium text-foreground/65">
                Nivel de seguridad
              </span>
              <span className={`font-bold ${barConfig.textClass}`}>
                {evaluation.label || "Sin evaluar"}
              </span>
            </div>
            <div className="h-2 w-full overflow-hidden rounded-full bg-slate-200">
              <div
                className={`h-full rounded-full transition-all duration-300 ${barConfig.barClass}`}
                style={{ width: barConfig.width }}
              />
            </div>

            <ul className="mt-3 grid grid-cols-1 gap-1.5 rounded-xl border border-ue-border/80 bg-background p-3 text-xs sm:grid-cols-2">
              {rules.map((rule) => (
                <li
                  key={rule.label}
                  className={`flex items-center gap-1.5 ${
                    rule.met
                      ? "font-semibold text-emerald-700"
                      : "text-foreground/60"
                  }`}
                >
                  {rule.met ? (
                    <Check className="h-3.5 w-3.5 shrink-0 text-emerald-600" />
                  ) : (
                    <X className="h-3.5 w-3.5 shrink-0 text-ue-gray/70" />
                  )}
                  <span>{rule.label}</span>
                </li>
              ))}
            </ul>
          </div>
        </div>

        <div>
          <label
            htmlFor="reset-confirm-password"
            className="mb-1.5 block text-xs font-semibold text-foreground/85"
          >
            Confirmar nueva contraseña
          </label>
          <div className="relative">
            <input
              id="reset-confirm-password"
              type={showConfirm ? "text" : "password"}
              autoComplete="new-password"
              required
              value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)}
              placeholder="Repite tu nueva contraseña"
              className="w-full rounded-lg border border-[#D4DCE8] bg-[#EEF3FA] py-2.5 pl-3.5 pr-10 text-sm text-foreground outline-none transition placeholder:text-ue-gray focus:border-ue-crimson focus:bg-white focus:ring-2 focus:ring-ue-crimson/15"
            />
            <button
              type="button"
              onClick={() => setShowConfirm((prev) => !prev)}
              aria-label={
                showConfirm ? "Ocultar confirmación" : "Mostrar confirmación"
              }
              className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded-md p-1 text-foreground/60 transition hover:text-ue-crimson"
            >
              {showConfirm ? (
                <EyeOff className="h-4 w-4" />
              ) : (
                <Eye className="h-4 w-4" />
              )}
            </button>
          </div>

          {hasConfirm && (
            <p
              className={`mt-1.5 flex items-center gap-1 text-xs font-medium ${
                passwordsMatch ? "text-emerald-700" : "text-red-600"
              }`}
            >
              {passwordsMatch ? (
                <>
                  <Check className="h-3.5 w-3.5" />
                  Las contraseñas coinciden.
                </>
              ) : (
                <>
                  <X className="h-3.5 w-3.5" />
                  Las contraseñas no coinciden.
                </>
              )}
            </p>
          )}
        </div>

        <button
          type="submit"
          disabled={!canSubmit}
          className="mt-2 flex w-full items-center justify-center gap-2 rounded-lg bg-ue-crimson px-4 py-2.5 text-sm font-semibold text-white shadow-sm transition hover:bg-ue-crimson-dark focus:outline-none focus:ring-2 focus:ring-ue-gold focus:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50"
        >
          {saving ? (
            <>
              <Loader2 className="h-4 w-4 animate-spin" />
              Guardando nueva contraseña...
            </>
          ) : (
            <>
              <ShieldCheck className="h-4 w-4 text-ue-gold" />
              Guardar nueva contraseña
            </>
          )}
        </button>
      </form>
    </div>
  );
}
