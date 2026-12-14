import { NextResponse, type NextRequest } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { evaluateAdminEditPassword } from "@/lib/password-policy";
import { verifyResetTokenState } from "@/lib/password-reset";

export async function POST(request: NextRequest) {
  let body: Record<string, unknown>;
  try {
    body = (await request.json()) as Record<string, unknown>;
  } catch {
    return NextResponse.json(
      { status: "invalid", error: "Solicitud inválida." },
      { status: 400 }
    );
  }

  const uid = String(body.uid ?? "").trim();
  const token = String(body.token ?? "").trim();
  const newPassword = String(body.newPassword ?? "");
  const confirmPassword = String(body.confirmPassword ?? "");

  if (!uid || !token) {
    return NextResponse.json(
      {
        status: "invalid",
        error: "Vuelve a solicitar el cambio de contraseña.",
      },
      { status: 400 }
    );
  }

  const admin = createAdminClient();
  const { data: userRes, error: fetchErr } =
    await admin.auth.admin.getUserById(uid);

  if (fetchErr || !userRes?.user) {
    return NextResponse.json(
      {
        status: "invalid",
        error: "Vuelve a solicitar el cambio de contraseña.",
      },
      { status: 404 }
    );
  }

  const appMeta =
    (userRes.user.app_metadata as Record<string, unknown> | undefined) ?? {};
  const { status, stored } = verifyResetTokenState(appMeta, token);

  if (status === "used") {
    return NextResponse.json(
      {
        status: "used",
        error: "Cambiaste tu contraseña. Este enlace de un solo uso ya fue utilizado.",
      },
      { status: 409 }
    );
  }

  if (status === "expired") {
    return NextResponse.json(
      {
        status: "expired",
        error:
          "El enlace caducó (10 minutos). Vuelve a solicitar el cambio de contraseña.",
      },
      { status: 410 }
    );
  }

  if (status !== "valid" || !stored) {
    return NextResponse.json(
      {
        status: "invalid",
        error: "Vuelve a solicitar el cambio de contraseña.",
      },
      { status: 400 }
    );
  }

  if (newPassword !== confirmPassword) {
    return NextResponse.json(
      { error: "Las contraseñas no coinciden." },
      { status: 400 }
    );
  }

  const evaluation = evaluateAdminEditPassword(newPassword);
  if (!evaluation.isValid) {
    return NextResponse.json(
      {
        error:
          "La contraseña debe ser segura: mínimo 12 caracteres entre mayúsculas, minúsculas, números y símbolos.",
      },
      { status: 400 }
    );
  }

  // Actualizar contraseña e invalidar el enlace de inmediato (un solo uso)
  const { error: updateErr } = await admin.auth.admin.updateUserById(uid, {
    password: newPassword,
    app_metadata: {
      ...appMeta,
      password_reset: {
        ...stored,
        usedAt: new Date().toISOString(),
      },
    },
  });

  if (updateErr) {
    return NextResponse.json(
      {
        error: updateErr.message || "No se pudo actualizar la contraseña.",
      },
      { status: 400 }
    );
  }

  await admin
    .from("profiles")
    .update({ must_change_password: false })
    .eq("id", uid);

  try {
    await admin.from("audit_logs").insert({
      user_id: uid,
      action: "CHANGE_PASSWORD",
      details: { via_recovery_email: true },
    });
  } catch {
    // No bloquear por bitácora
  }

  return NextResponse.json({ ok: true });
}
