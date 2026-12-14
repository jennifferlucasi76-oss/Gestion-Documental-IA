import crypto from "node:crypto";
import { NextResponse, type NextRequest } from "next/server";
import { createClient } from "@/lib/supabase/server";
import {
  readAcademicStore,
  writeAcademicStore,
  type DeceCaseStatus,
  type DeceCategory,
  type DeceFollowUpRecord,
  type DecePriority,
} from "@/lib/academic-store";

function isDeceCategory(val: string): val is DeceCategory {
  return (
    val === "rendimiento" ||
    val === "asistencia" ||
    val === "adaptacion_nee" ||
    val === "convivencia"
  );
}

function isDecePriority(val: string): val is DecePriority {
  return val === "baja" || val === "media" || val === "alta";
}

function isDeceStatus(val: string): val is DeceCaseStatus {
  return val === "abierto" || val === "en_seguimiento" || val === "cerrado";
}

export async function GET() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return NextResponse.json({ error: "No autenticado." }, { status: 401 });
  }

  const { data: profile } = await supabase
    .from("profiles")
    .select("role")
    .eq("id", user.id)
    .maybeSingle();

  const store = await readAcademicStore();
  // Control de autorización restringido: el docente solo ve los casos asignados o creados por él; rector/secretaria ven todos.
  const authorizedCases =
    profile?.role === "rector" || profile?.role === "secretaria"
      ? store.deceCases
      : store.deceCases.filter(
          (c) => c.assignedDocenteId === user.id || c.createdById === user.id
        );

  return NextResponse.json({ cases: authorizedCases });
}

export async function POST(request: NextRequest) {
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

  let body: Record<string, unknown>;
  try {
    body = (await request.json()) as Record<string, unknown>;
  } catch {
    return NextResponse.json({ error: "JSON inválido." }, { status: 400 });
  }

  const studentName = String(body.studentName ?? "").trim().slice(0, 120);
  const studentCode =
    String(body.studentCode ?? "").trim().slice(0, 30) ||
    `EST-${Math.floor(1000 + Math.random() * 9000)}`;
  const gradeCourse = String(body.gradeCourse ?? "").trim().slice(0, 80);
  const category = String(body.category ?? "").trim();
  const priority = String(body.priority ?? "media").trim();
  const summary = String(body.summary ?? "").trim().slice(0, 800);
  const recommendations = String(body.recommendations ?? "").trim().slice(0, 600);
  const documentId =
    typeof body.documentId === "string" && body.documentId.trim()
      ? body.documentId.trim()
      : null;
  const documentTitle =
    typeof body.documentTitle === "string" && body.documentTitle.trim()
      ? body.documentTitle.trim().slice(0, 140)
      : null;

  if (studentName.length < 3 || gradeCourse.length < 2 || summary.length < 10) {
    return NextResponse.json(
      {
        error:
          "Completa el nombre/iniciales del estudiante, curso y una descripción de seguimiento (mín. 10 caracteres).",
      },
      { status: 400 }
    );
  }

  if (!isDeceCategory(category) || !isDecePriority(priority)) {
    return NextResponse.json(
      { error: "Categoría o nivel de prioridad inválido." },
      { status: 400 }
    );
  }

  const nowIso = new Date().toISOString();
  const record: DeceFollowUpRecord = {
    id: crypto.randomUUID(),
    studentCode,
    studentName,
    gradeCourse,
    category,
    priority,
    status: "abierto",
    summary,
    recommendations:
      recommendations ||
      "Pendiente de valoración y recomendaciones del Departamento de Consejería Estudiantil (DECE).",
    assignedDocenteId: user.id,
    assignedDocenteName: profile?.full_name || "Docente",
    createdById: user.id,
    createdByName: profile?.full_name || "Docente",
    documentId,
    documentTitle,
    createdAt: nowIso,
    updatedAt: nowIso,
  };

  const store = await readAcademicStore();
  store.deceCases = [record, ...store.deceCases];
  await writeAcademicStore(store);

  try {
    await supabase.from("audit_logs").insert({
      user_id: user.id,
      action: "VIEW",
      document_id: documentId,
      details: {
        module: "SEGUIMIENTO_DECE",
        operation: "CREATE_CASE",
        student_code: studentCode,
        category,
        priority,
      },
    });
  } catch {
    // No bloquear por bitácora
  }

  return NextResponse.json({ ok: true, deceCase: record }, { status: 201 });
}

export async function PATCH(request: NextRequest) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return NextResponse.json({ error: "No autenticado." }, { status: 401 });
  }

  let body: Record<string, unknown>;
  try {
    body = (await request.json()) as Record<string, unknown>;
  } catch {
    return NextResponse.json({ error: "JSON inválido." }, { status: 400 });
  }

  const id = String(body.id ?? "").trim();
  const status = String(body.status ?? "").trim();
  const recommendations =
    typeof body.recommendations === "string"
      ? body.recommendations.trim().slice(0, 600)
      : undefined;

  if (!id || !isDeceStatus(status)) {
    return NextResponse.json(
      { error: "Identificador o estado de seguimiento inválido." },
      { status: 400 }
    );
  }

  const store = await readAcademicStore();
  const target = store.deceCases.find((c) => c.id === id);

  if (!target) {
    return NextResponse.json(
      { error: "Registro de seguimiento no encontrado." },
      { status: 404 }
    );
  }

  if (target.assignedDocenteId !== user.id && target.createdById !== user.id) {
    return NextResponse.json(
      { error: "No tienes autorización sobre este registro DECE." },
      { status: 403 }
    );
  }

  target.status = status;
  if (recommendations !== undefined && recommendations.length > 0) {
    target.recommendations = recommendations;
  }
  target.updatedAt = new Date().toISOString();

  await writeAcademicStore(store);
  return NextResponse.json({ ok: true, deceCase: target });
}
