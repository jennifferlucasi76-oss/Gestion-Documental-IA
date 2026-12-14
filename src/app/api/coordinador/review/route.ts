import { NextResponse, type NextRequest } from "next/server";
import { createClient } from "@/lib/supabase/server";
import {
  readAcademicStore,
  writeAcademicStore,
  type ReviewStatus,
} from "@/lib/academic-store";

function isReviewStatus(val: string): val is ReviewStatus {
  return (
    val === "pendiente_revision" ||
    val === "aprobado" ||
    val === "observado"
  );
}

export async function PATCH(request: NextRequest) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return NextResponse.json({ error: "No autenticado." }, { status: 401 });
  }

  const { data: profile } = await supabase
    .from("profiles")
    .select("full_name, role")
    .eq("id", user.id)
    .maybeSingle();

  if (!profile || (profile.role !== "coordinador" && profile.role !== "rector")) {
    return NextResponse.json(
      { error: "Solo el Coordinador de Área o Rector puede validar entregables." },
      { status: 403 }
    );
  }

  let body: Record<string, unknown>;
  try {
    body = (await request.json()) as Record<string, unknown>;
  } catch {
    return NextResponse.json({ error: "Cuerpo JSON inválido." }, { status: 400 });
  }

  const id = String(body.id ?? "").trim();
  const status = String(body.status ?? "").trim();
  const feedback = String(body.feedback ?? "").trim().slice(0, 600);

  if (!id || !isReviewStatus(status)) {
    return NextResponse.json(
      { error: "Identificador o estado de revisión inválido." },
      { status: 400 }
    );
  }

  if (status === "observado" && feedback.length < 5) {
    return NextResponse.json(
      {
        error:
          "Cuando marcas un entregable con observaciones, indica el comentario de retroalimentación para el docente.",
      },
      { status: 400 }
    );
  }

  const store = await readAcademicStore();
  const target = store.deliverables.find((d) => d.id === id);

  if (!target) {
    return NextResponse.json(
      { error: "Entregable docente no encontrado." },
      { status: 404 }
    );
  }

  const reviewerName = profile.full_name || "Coordinador de Área";
  const nowIso = new Date().toISOString();

  target.status = status;
  target.coordinatorFeedback =
    feedback ||
    (status === "aprobado"
      ? "Entregable revisado y aprobado conforme a los lineamientos del área."
      : null);
  target.reviewedBy = reviewerName;
  target.reviewedAt = nowIso;
  target.revisionHistory = [
    {
      status,
      feedback: target.coordinatorFeedback ?? "",
      reviewerName,
      reviewedAt: nowIso,
    },
    ...(target.revisionHistory ?? []),
  ];

  await writeAcademicStore(store);

  try {
    await supabase.from("audit_logs").insert({
      user_id: user.id,
      action: "VIEW",
      document_id: target.documentId,
      details: {
        module: "COORDINACION_REVISION",
        status,
        deliverable_title: target.title,
        docente_name: target.docenteName,
        version: target.version,
      },
    });
  } catch {
    // No bloquear por bitácora
  }

  return NextResponse.json({ ok: true, deliverable: target });
}
