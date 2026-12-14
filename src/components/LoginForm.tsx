"use client";

import { useState, type FormEvent } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import {
  AlertCircle,
  CheckCircle2,
  Eye,
  EyeOff,
  KeyRound,
  Loader2,
  Mail,
} from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import {
  getRoleHomePath,
  identificationToAuthEmail,
  isValidRole,
} from "@/lib/roles";

function getSafeRedirectPath(rawNext: string | null): string | null {
  if (!rawNext || !rawNext.startsWith("/") || rawNext.startsWith("//")) {
    return null;
  }
  if (rawNext === "/" || rawNext === "/login") {
    return null;
  }
  return rawNext;
}

export function LoginForm({
  supabaseConfigured,
}: {
  supabaseConfigured: boolean;
}) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const requestedNext = getSafeRedirectPath(searchParams.get("next"));

  const [identification, setIdentification] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // Estado recuperación de contraseña cuando el usuario existe pero la clave no coincide
  const [canRecover, setCanRecover] = useState(false);
  const [recoveryMaskedEmail, setRecoveryMaskedEmail] = useState<string | null>(
    null
  );
  const [sendingRecovery, setSendingRecovery] = useState(false);
  const [recoverySuccess, setRecoverySuccess] = useState<string | null>(null);
  const [recoveryError, setRecoveryError] = useState<string | null>(null);

  async function handleSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setErrorMsg(null);
    setCanRecover(false);
    setRecoveryMaskedEmail(null);
    setRecoverySuccess(null);
    setRecoveryError(null);

    if (!supabaseConfigured) {
      setErrorMsg("El servicio de autenticación no está configurado.");
      return;
    }

    const cleanId = identification.trim();
    if (!cleanId || !password) {
      setErrorMsg("Ingresa tu número de identificación y contraseña.");
      return;
    }

    setLoading(true);
    try {
      const supabase = createClient();
      const authEmail = identificationToAuthEmail(cleanId);

      const { data, error } = await supabase.auth.signInWithPassword({
        email: authEmail,
        password,
      });

      if (error) {
        const lower = error.message.toLowerCase();
        if (lower.includes("rate limit") || lower.includes("too many requests")) {
          setErrorMsg(
            "Demasiados intentos seguidos. Espera un momento e intenta nuevamente."
          );
          return;
        }

        // Distinguir entre usuario inexistente vs contraseña incorrecta
        try {
          const checkRes = await fetch("/api/auth/check-identification", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ identification: cleanId }),
          });
          const checkData = (await checkRes.json()) as {
            exists?: boolean;
            hasEmail?: boolean;
            maskedEmail?: string | null;
          };

          if (!checkData.exists) {
            setErrorMsg("Usuario no registrado.");
            setCanRecover(false);
          } else {
            setErrorMsg("Contraseña incorrecta.");
            setCanRecover(true);
            setRecoveryMaskedEmail(checkData.maskedEmail ?? null);
          }
        } catch {
          setErrorMsg(
            "Credenciales incorrectas. Verifica tu número de identificación y contraseña."
          );
        }
        return;
      }

      let destination = requestedNext ?? "/";

      if (data.user) {
        try {
          const { data: profile } = await supabase
            .from("profiles")
            .select("role, must_change_password")
            .eq("id", data.user.id)
            .maybeSingle();

          if (profile?.must_change_password) {
            destination = "/cambiar-clave";
          } else if (profile && isValidRole(profile.role)) {
            destination = requestedNext ?? getRoleHomePath(profile.role);
          }

          await supabase.from("audit_logs").insert({
            user_id: data.user.id,
            action: "LOGIN",
            details: { method: "identification", identification: cleanId },
          });
        } catch {
          // No bloquear el acceso si falla el registro en bitácora.
        }
      }

      router.push(destination);
      router.refresh();
    } catch {
      setErrorMsg("No se pudo conectar con el servidor. Inténtalo nuevamente.");
    } finally {
      setLoading(false);
    }
  }

  async function handleRequestRecovery() {
    const cleanId = identification.trim();
    if (!cleanId) return;

    setRecoveryError(null);
    setRecoverySuccess(null);
    setSendingRecovery(true);

    try {
      const res = await fetch("/api/auth/request-reset", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ identification: cleanId }),
      });

      const payload = (await res.json()) as {
        ok?: boolean;
        maskedEmail?: string;
        expiresInMinutes?: number;
        error?: string;
      };

      if (!res.ok || !payload.ok) {
        setRecoveryError(
          payload.error || "No se pudo enviar el correo de recuperación."
        );
        return;
      }

      setRecoverySuccess(
        `Enviamos un correo de recuperación a ${payload.maskedEmail}. El enlace es de un solo uso y caduca en ${payload.expiresInMinutes ?? 10} minutos.`
      );
    } catch {
      setRecoveryError("Error de conexión al solicitar el correo de recuperación.");
    } finally {
      setSendingRecovery(false);
    }
  }

  return (
    <div className="w-full">
      <form onSubmit={handleSubmit} className="space-y-3.5">
        <div>
          <input
            id="identification"
            name="identification"
            type="text"
            inputMode="numeric"
            autoComplete="username"
            aria-label="Número de identificación"
            required
            value={identification}
            onChange={(e) => {
              setIdentification(e.target.value);
              if (errorMsg || canRecover) {
                setErrorMsg(null);
                setCanRecover(false);
                setRecoverySuccess(null);
                setRecoveryError(null);
              }
            }}
            placeholder="Número de identificación"
            className="w-full rounded-lg border border-[#D4DCE8] bg-[#EEF3FA] px-3.5 py-2.5 text-sm text-foreground outline-none transition placeholder:text-ue-gray focus:border-ue-crimson focus:bg-white focus:ring-2 focus:ring-ue-crimson/15"
          />
        </div>

        <div className="relative">
          <input
            id="password"
            name="password"
            type={showPassword ? "text" : "password"}
            autoComplete="current-password"
            aria-label="Contraseña"
            required
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            placeholder="Contraseña"
            className="w-full rounded-lg border border-[#D4DCE8] bg-[#EEF3FA] py-2.5 pl-3.5 pr-10 text-sm text-foreground outline-none transition placeholder:text-ue-gray focus:border-ue-crimson focus:bg-white focus:ring-2 focus:ring-ue-crimson/15"
          />
          <button
            type="button"
            onClick={() => setShowPassword((prev) => !prev)}
            aria-label={
              showPassword ? "Ocultar contraseña" : "Mostrar contraseña"
            }
            className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded-md p-1 text-foreground/60 transition hover:text-ue-crimson"
          >
            {showPassword ? (
              <EyeOff className="h-4 w-4" />
            ) : (
              <Eye className="h-4 w-4" />
            )}
          </button>
        </div>

        <button
          type="submit"
          disabled={loading}
          className="mt-1 flex w-full items-center justify-center gap-2 rounded-lg bg-ue-crimson px-4 py-2.5 text-sm font-semibold text-white shadow-sm transition hover:bg-ue-crimson-dark focus:outline-none focus:ring-2 focus:ring-ue-gold focus:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-60"
        >
          {loading ? (
            <>
              <Loader2 className="h-4 w-4 animate-spin" />
              Ingresando...
            </>
          ) : (
            "Iniciar Sesión"
          )}
        </button>
      </form>

      {/* Mensaje inteligente debajo del formulario */}
      {errorMsg && (
        <div
          role="alert"
          className="mt-4 flex items-start gap-2 rounded-xl border border-ue-crimson/25 bg-ue-crimson-soft px-3.5 py-2.5 text-xs font-medium text-ue-crimson-dark"
        >
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-ue-crimson" />
          <span>{errorMsg}</span>
        </div>
      )}

      {/* Opción de recuperación solo cuando el usuario SÍ existe y falló la contraseña */}
      {canRecover && (
        <div className="mt-3 rounded-xl border border-ue-gold-dark/30 bg-ue-gold-soft/75 p-3.5 text-center">
          <p className="text-xs font-medium text-[#594300]">
            ¿Olvidaste tu contraseña?
            {recoveryMaskedEmail && (
              <span className="mt-0.5 block text-[11px] text-[#594300]/80">
                Enviaremos un enlace temporal (10 min) a{" "}
                <strong>{recoveryMaskedEmail}</strong>
              </span>
            )}
          </p>

          <button
            type="button"
            onClick={handleRequestRecovery}
            disabled={sendingRecovery}
            className="mt-2.5 inline-flex w-full items-center justify-center gap-1.5 rounded-lg border border-ue-crimson/30 bg-white px-3 py-2 text-xs font-bold text-ue-crimson transition hover:bg-ue-crimson hover:text-white disabled:opacity-60"
          >
            {sendingRecovery ? (
              <>
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
                Enviando correo de recuperación...
              </>
            ) : (
              <>
                <KeyRound className="h-3.5 w-3.5" />
                Recuperar contraseña
              </>
            )}
          </button>

          {recoverySuccess && (
            <div
              role="status"
              className="mt-3 flex items-start gap-2 rounded-lg border border-emerald-600/25 bg-emerald-50 px-3 py-2 text-left text-xs font-medium text-emerald-800"
            >
              <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
              <span>{recoverySuccess}</span>
            </div>
          )}

          {recoveryError && (
            <div
              role="alert"
              className="mt-3 flex items-start gap-2 rounded-lg border border-ue-crimson/25 bg-white px-3 py-2 text-left text-xs font-medium text-ue-crimson-dark"
            >
              <Mail className="mt-0.5 h-4 w-4 shrink-0 text-ue-crimson" />
              <span>{recoveryError}</span>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
