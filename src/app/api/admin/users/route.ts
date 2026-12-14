import { NextResponse, type NextRequest } from "next/server";
import { verifyRectorApiCaller } from "@/lib/supabase/admin";
import {
  createManagedUser,
  normalizeIdentification,
  validateUserFields,
} from "@/lib/admin-users";
import { evaluateAdminEditPassword } from "@/lib/password-policy";
import {
  DEFAULT_DEPARTMENT_BY_ROLE,
  identificationToAuthEmail,
  parseRoleInput,
} from "@/lib/roles";

export async function GET() {
  const auth = await verifyRectorApiCaller();
  if (!auth.ok) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }

  const { data, error } = await auth.admin
    .from("profiles")
    .select(
      "id, identification, full_name, institutional_email, role, department, must_change_password, created_at"
    )
    .order("created_at", { ascending: false });

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  return NextResponse.json({ users: data ?? [] });
}

export async function POST(request: NextRequest) {
  const auth = await verifyRectorApiCaller();
  if (!auth.ok) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }

  let body: Record<string, unknown>;
  try {
    body = (await request.json()) as Record<string, unknown>;
  } catch {
    return NextResponse.json(
      { error: "Cuerpo de solicitud JSON inválido." },
      { status: 400 }
    );
  }

  const role = parseRoleInput(String(body.role ?? ""));
  if (!role) {
    return NextResponse.json(
      { error: "Selecciona un rol institucional válido." },
      { status: 400 }
    );
  }

  const result = await createManagedUser(auth.admin, {
    fullName: String(body.fullName ?? ""),
    identification: String(body.identification ?? ""),
    institutionalEmail: String(body.institutionalEmail ?? ""),
    role,
    department: body.department ? String(body.department) : undefined,
  });

  if (!result.ok) {
    return NextResponse.json({ error: result.error }, { status: 400 });
  }

  try {
    await auth.admin.from("audit_logs").insert({
      user_id: auth.userId,
      action: "CREATE_USER",
      details: {
        created_user_id: result.user.id,
        identification: result.user.identification,
        role: result.user.role,
      },
    });
  } catch {
    // No bloquear por bitácora
  }

  return NextResponse.json({ user: result.user }, { status: 201 });
}

export async function PATCH(request: NextRequest) {
  const auth = await verifyRectorApiCaller();
  if (!auth.ok) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }

  let body: Record<string, unknown>;
  try {
    body = (await request.json()) as Record<string, unknown>;
  } catch {
    return NextResponse.json(
      { error: "Cuerpo de solicitud JSON inválido." },
      { status: 400 }
    );
  }

  const targetId = String(body.id ?? "").trim();
  if (!targetId) {
    return NextResponse.json(
      { error: "Falta el identificador del usuario a modificar." },
      { status: 400 }
    );
  }

  const { data: currentProfile, error: fetchErr } = await auth.admin
    .from("profiles")
    .select(
      "id, identification, full_name, institutional_email, role, department, must_change_password"
    )
    .eq("id", targetId)
    .maybeSingle();

  if (fetchErr || !currentProfile) {
    return NextResponse.json(
      { error: "Usuario no encontrado." },
      { status: 404 }
    );
  }

  const fullName = String(body.fullName ?? "").trim();
  const identification = normalizeIdentification(
    String(body.identification ?? "")
  );
  const institutionalEmail = String(body.institutionalEmail ?? "")
    .trim()
    .toLowerCase();
  const parsedRole = parseRoleInput(String(body.role ?? ""));

  if (targetId === auth.userId && parsedRole !== "rector") {
    return NextResponse.json(
      { error: "No puedes cambiar tu propio rol de Administrador activo." },
      { status: 400 }
    );
  }

  const fieldErrors = validateUserFields({
    fullName,
    identification,
    institutionalEmail,
    role: parsedRole,
  });

  if (fieldErrors.length > 0 || !parsedRole) {
    return NextResponse.json(
      { error: fieldErrors.join(" ") || "Datos inválidos." },
      { status: 400 }
    );
  }

  // Verificar duplicado de cédula en otro usuario
  const { data: duplicateId } = await auth.admin
    .from("profiles")
    .select("id")
    .eq("identification", identification)
    .neq("id", targetId)
    .maybeSingle();

  if (duplicateId) {
    return NextResponse.json(
      {
        error: `La cédula ${identification} ya pertenece a otro usuario registrado.`,
      },
      { status: 409 }
    );
  }

  const newPassword = String(body.password ?? "");
  const confirmPassword = String(body.confirmPassword ?? "");
  const isUpdatingPassword = newPassword.length > 0;

  if (isUpdatingPassword) {
    if (newPassword !== confirmPassword) {
      return NextResponse.json(
        { error: "Las contraseñas ingresadas no coinciden." },
        { status: 400 }
      );
    }

    const pwdEval = evaluateAdminEditPassword(newPassword);
    if (!pwdEval.isValid) {
      return NextResponse.json(
        {
          error:
            "La nueva contraseña debe ser segura: mínimo 12 caracteres con mayúsculas, minúsculas, números y símbolos.",
        },
        { status: 400 }
      );
    }
  }

  const department = DEFAULT_DEPARTMENT_BY_ROLE[parsedRole];
  const authEmail = identificationToAuthEmail(identification);

  const authUpdatePayload: {
    email: string;
    email_confirm: boolean;
    password?: string;
    user_metadata: {
      identification: string;
      full_name: string;
      department: string;
    };
  } = {
    email: authEmail,
    email_confirm: true,
    user_metadata: {
      identification,
      full_name: fullName,
      department,
    },
  };

  if (isUpdatingPassword) {
    authUpdatePayload.password = newPassword;
  }

  const { error: authUpdErr } = await auth.admin.auth.admin.updateUserById(
    targetId,
    authUpdatePayload
  );

  if (authUpdErr) {
    return NextResponse.json(
      {
        error:
          authUpdErr.message ||
          "No se pudieron actualizar las credenciales de acceso.",
      },
      { status: 400 }
    );
  }

  const profileUpdate: Record<string, unknown> = {
    full_name: fullName,
    identification,
    institutional_email: institutionalEmail,
    role: parsedRole,
    department,
  };

  if (isUpdatingPassword) {
    profileUpdate.must_change_password = false;
  }

  const { data: updatedUser, error: profUpdErr } = await auth.admin
    .from("profiles")
    .update(profileUpdate)
    .eq("id", targetId)
    .select(
      "id, identification, full_name, institutional_email, role, department, must_change_password, created_at"
    )
    .single();

  if (profUpdErr || !updatedUser) {
    return NextResponse.json(
      { error: profUpdErr?.message || "No se pudo actualizar el perfil." },
      { status: 500 }
    );
  }

  if (isUpdatingPassword) {
    try {
      await auth.admin.from("audit_logs").insert({
        user_id: auth.userId,
        action: "CHANGE_PASSWORD",
        details: {
          target_user_id: targetId,
          identification,
          updated_by_admin: true,
        },
      });
    } catch {
      // No bloquear por bitácora
    }
  }

  return NextResponse.json({
    user: updatedUser,
    passwordUpdated: isUpdatingPassword,
  });
}

export async function DELETE(request: NextRequest) {
  const auth = await verifyRectorApiCaller();
  if (!auth.ok) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }

  const singleId = request.nextUrl.searchParams.get("id")?.trim();
  let idsToDelete: string[] = [];

  if (singleId) {
    idsToDelete = [singleId];
  } else {
    try {
      const body = (await request.json()) as { ids?: unknown };
      if (Array.isArray(body.ids)) {
        idsToDelete = body.ids
          .map((item) => String(item).trim())
          .filter(Boolean);
      }
    } catch {
      // Sin cuerpo JSON válido
    }
  }

  if (idsToDelete.length === 0) {
    return NextResponse.json(
      { error: "Selecciona al menos un usuario para eliminar." },
      { status: 400 }
    );
  }

  const safeIds = idsToDelete.filter((id) => id !== auth.userId);
  if (safeIds.length === 0) {
    return NextResponse.json(
      { error: "No puedes eliminar tu propia cuenta administradora activa." },
      { status: 400 }
    );
  }

  const deletedIds: string[] = [];
  const errors: string[] = [];

  for (const id of safeIds) {
    const { error } = await auth.admin.auth.admin.deleteUser(id);
    if (error) {
      errors.push(error.message);
    } else {
      deletedIds.push(id);
    }
  }

  if (deletedIds.length > 0) {
    try {
      await auth.admin.from("audit_logs").insert({
        user_id: auth.userId,
        action: "DELETE_USER",
        details: {
          deleted_user_ids: deletedIds,
          deleted_count: deletedIds.length,
        },
      });
    } catch {
      // No bloquear por bitácora
    }
  }

  return NextResponse.json({
    ok: deletedIds.length > 0,
    deletedIds,
    deletedCount: deletedIds.length,
    failedCount: errors.length,
  });
}
