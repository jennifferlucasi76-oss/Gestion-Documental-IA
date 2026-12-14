import { NextResponse, type NextRequest } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { normalizeIdentification } from "@/lib/admin-users";
import {
  generateRawResetToken,
  hashResetToken,
  maskEmailAddress,
  RESET_TOKEN_TTL_MS,
} from "@/lib/password-reset";
import { isMailerConfigured, sendPasswordResetEmail } from "@/lib/mailer";

export async function POST(request: NextRequest) {
  let body: Record<string, unknown>;
  try {
    body = (await request.json()) as Record<string, unknown>;
  } catch {
    return NextResponse.json(
      { error: "Solicitud inválida." },
      { status: 400 }
    );
  }

  const identification = normalizeIdentification(
    String(body.identification ?? "")
  );

  if (!identification) {
    return NextResponse.json(
      { error: "Ingresa tu número de identificación." },
      { status: 400 }
    );
  }

  const admin = createAdminClient();
  const { data: profile, error: profErr } = await admin
    .from("profiles")
    .select("id, full_name, identification, institutional_email")
    .eq("identification", identification)
    .maybeSingle();

  if (profErr || !profile) {
    return NextResponse.json(
      { error: "Usuario no registrado." },
      { status: 404 }
    );
  }

  const targetEmail = profile.institutional_email?.trim();
  if (!targetEmail) {
    return NextResponse.json(
      {
        error:
          "Este usuario no tiene un correo registrado para recuperación. Contacta al administrador.",
      },
      { status: 400 }
    );
  }

  if (!isMailerConfigured()) {
    return NextResponse.json(
      {
        error:
          "El servicio de correo (Gmail SMTP) aún no tiene configurada la contraseña de aplicación (SMTP_PASS) en el servidor.",
      },
      { status: 503 }
    );
  }

  const { data: authUserData, error: authFetchErr } =
    await admin.auth.admin.getUserById(profile.id);

  if (authFetchErr || !authUserData?.user) {
    return NextResponse.json(
      { error: "No se encontró la cuenta de autenticación asociada." },
      { status: 404 }
    );
  }

  const rawToken = generateRawResetToken();
  const tokenHash = hashResetToken(rawToken);
  const now = new Date();
  const expiresAt = new Date(now.getTime() + RESET_TOKEN_TTL_MS).toISOString();

  const existingAppMeta =
    (authUserData.user.app_metadata as Record<string, unknown> | undefined) ??
    {};

  const { error: metaErr } = await admin.auth.admin.updateUserById(profile.id, {
    app_metadata: {
      ...existingAppMeta,
      password_reset: {
        tokenHash,
        expiresAt,
        usedAt: null,
        createdAt: now.toISOString(),
      },
    },
  });

  if (metaErr) {
    return NextResponse.json(
      { error: "No se pudo generar el enlace temporal de recuperación." },
      { status: 500 }
    );
  }

  const origin =
    process.env.NEXT_PUBLIC_APP_URL?.replace(/\/+$/, "") ||
    request.nextUrl.origin;
  const resetUrl = `${origin}/recuperar-clave?uid=${encodeURIComponent(
    profile.id
  )}&token=${encodeURIComponent(rawToken)}`;

  try {
    await sendPasswordResetEmail({
      to: targetEmail,
      fullName: profile.full_name || "Usuario Institucional",
      identification: profile.identification || identification,
      resetUrl,
    });
  } catch (err) {
    const msg =
      err instanceof Error
        ? err.message
        : "No se pudo enviar el correo de recuperación.";
    return NextResponse.json({ error: msg }, { status: 502 });
  }

  return NextResponse.json({
    ok: true,
    maskedEmail: maskEmailAddress(targetEmail),
    expiresInMinutes: 10,
  });
}
