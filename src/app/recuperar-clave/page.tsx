import { Suspense } from "react";
import Image from "next/image";
import Link from "next/link";
import { ArrowLeft, CheckCircle2, Clock } from "lucide-react";
import { createAdminClient } from "@/lib/supabase/admin";
import { verifyResetTokenState } from "@/lib/password-reset";
import { ResetPasswordForm } from "@/components/ResetPasswordForm";

async function RecuperarClaveContent({
  searchParams,
}: {
  searchParams: Promise<{ uid?: string; token?: string }>;
}) {
  const params = await searchParams;
  const uid = (params.uid ?? "").trim();
  const token = (params.token ?? "").trim();

  let status: "valid" | "used" | "expired" | "invalid" = "invalid";
  let expiresAt = "";
  let userLabel = "";

  if (uid && token) {
    try {
      const admin = createAdminClient();
      const [authRes, profRes] = await Promise.all([
        admin.auth.admin.getUserById(uid),
        admin
          .from("profiles")
          .select("full_name, identification")
          .eq("id", uid)
          .maybeSingle(),
      ]);

      if (authRes.data?.user) {
        const checked = verifyResetTokenState(
          authRes.data.user.app_metadata as Record<string, unknown>,
          token
        );
        status = checked.status;
        expiresAt = checked.stored?.expiresAt ?? "";
      }

      if (profRes.data) {
        userLabel = `${profRes.data.full_name} (C.I. ${profRes.data.identification})`;
      }
    } catch {
      status = "invalid";
    }
  }

  return (
    <div className="flex min-h-screen items-center justify-center bg-[#F6F4F4] px-4 py-10">
      <div className="w-full max-w-[460px] rounded-2xl bg-white px-7 py-9 shadow-[0_12px_40px_-10px_rgba(122,12,19,0.14)] ring-1 ring-ue-border/60 sm:px-9">
        <div className="flex flex-col items-center text-center">
          <Image
            src="/logo-ue-sanjose.png"
            alt="Unidad Educativa San José"
            width={116}
            height={138}
            priority
            className="h-auto w-28 object-contain"
          />

          <h1 className="mt-4 text-xl font-bold tracking-tight text-ue-crimson">
            Recuperación de Contraseña
          </h1>
          {status === "valid" && userLabel && (
            <p className="mt-1 text-xs text-foreground/65">{userLabel}</p>
          )}
        </div>

        <div className="mt-6">
          {status === "valid" ? (
            <ResetPasswordForm
              uid={uid}
              token={token}
              expiresAtIso={expiresAt}
            />
          ) : status === "used" ? (
            <div className="space-y-5 text-center">
              <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-emerald-50 text-emerald-600 ring-1 ring-emerald-600/20">
                <CheckCircle2 className="h-7 w-7" />
              </div>
              <div>
                <h2 className="text-lg font-bold text-foreground">
                  Cambiaste tu contraseña
                </h2>
                <p className="mt-1 text-xs leading-relaxed text-foreground/70">
                  Este enlace temporal es de un solo uso y ya fue utilizado.
                  Inicia sesión con tu nueva contraseña.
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
          ) : (
            <div className="space-y-5 text-center">
              <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-amber-50 text-amber-600 ring-1 ring-amber-500/25">
                <Clock className="h-7 w-7" />
              </div>
              <div>
                <h2 className="text-lg font-bold text-foreground">
                  Vuelve a solicitar el cambio de contraseña
                </h2>
                <p className="mt-1 text-xs leading-relaxed text-foreground/70">
                  {status === "expired"
                    ? "Este enlace caducó (vigencia máxima de 10 minutos). Solicita uno nuevo desde el inicio de sesión."
                    : "El enlace de recuperación no es válido o ya fue reemplazado por uno más reciente."}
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
          )}
        </div>
      </div>
    </div>
  );
}

export default function RecuperarClavePage({
  searchParams,
}: {
  searchParams: Promise<{ uid?: string; token?: string }>;
}) {
  return (
    <Suspense
      fallback={
        <div className="flex min-h-screen items-center justify-center bg-[#F6F4F4] px-4">
          <div className="h-96 w-full max-w-[460px] animate-pulse rounded-2xl bg-white shadow-sm" />
        </div>
      }
    >
      <RecuperarClaveContent searchParams={searchParams} />
    </Suspense>
  );
}
