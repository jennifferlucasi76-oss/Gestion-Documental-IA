import crypto from "node:crypto";
import { NextResponse, type NextRequest } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { computeSha256 } from "@/lib/security";
import {
  generateEmbeddings,
  isAiConfigured,
  toPgVectorLiteral,
} from "@/lib/ai";
import { generateDeceReportPdf } from "@/lib/dece-report-pdf";
import {
  DECE_CATEGORY_LABELS,
  readAcademicStore,
  writeAcademicStore,
  type DeceCaseStatus,
  type DeceCategory,
  type DeceFollowUpRecord,
  type DecePriority,
} from "@/lib/academic-store";

const PRIORITY_LABELS: Record<DecePriority, string> = {
  baja: "Baja",
  media: "Media",
  alta: "Alta (Atención prioritaria)",
};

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

function slugifyFilePart(text: string): string {
  return text
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-zA-Z0-9]+/g, "_")
    .replace(/^_+|_+$/g, "")
    .slice(0, 48);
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
    .select("full_name, identification, role")
    .eq("id", user.id)
    .maybeSingle();

  let body: Record<string, unknown>;
  try {
    body = (await request.json()) as Record<string, unknown>;
  } catch {
    return NextResponse.json({ error: "JSON inválido." }, { status: 400 });
  }

  const studentName = String(body.studentName ?? "").trim().slice(0, 120);
  const studentIdNumber =
    typeof body.studentIdNumber === "string" && body.studentIdNumber.trim()
      ? body.studentIdNumber.trim().replace(/[^0-9]/g, "").slice(0, 15)
      : null;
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
  const rawAttached = Array.isArray(body.attachedDocuments)
    ? body.attachedDocuments
    : [];
  const attachedDocuments: Array<{
    id: string;
    title: string;
    fileName: string;
  }> = [];
  const seenAtt = new Set<string>();
  for (const item of rawAttached) {
    if (!item || typeof item !== "object") continue;
    const obj = item as Record<string, unknown>;
    const aid = String(obj.id ?? "").trim();
    const atitle = String(obj.title ?? "").trim().slice(0, 140);
    const afn = String(obj.fileName ?? "documento.pdf").trim().slice(0, 140);
    if (aid && atitle && !seenAtt.has(aid) && attachedDocuments.length < 6) {
      seenAtt.add(aid);
      attachedDocuments.push({ id: aid, title: atitle, fileName: afn });
    }
  }
  if (documentId && documentTitle && !seenAtt.has(documentId)) {
    attachedDocuments.unshift({
      id: documentId,
      title: documentTitle,
      fileName: "respaldo.pdf",
    });
  }
  const primaryDocId = attachedDocuments[0]?.id ?? documentId;
  const primaryDocTitle =
    attachedDocuments.length > 0
      ? attachedDocuments.map((a) => a.title).join("; ").slice(0, 220)
      : documentTitle;
  const notifySecretaria = body.notifySecretaria !== false;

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

  const now = new Date();
  const nowIso = now.toISOString();
  const year = now.getUTCFullYear();
  const emissionDateIso = nowIso.slice(0, 10);
  const emissionDateLabel = new Intl.DateTimeFormat("es-EC", {
    timeZone: "America/Guayaquil",
    day: "2-digit",
    month: "long",
    year: "numeric",
  }).format(now);

  const docenteName = profile?.full_name || "Docente";
  const docenteIdentification = profile?.identification || "";
  const resolvedRecommendations =
    recommendations ||
    "Pendiente de valoración y recomendaciones del Departamento de Consejería Estudiantil (DECE).";

  // Generar PDF institucional oficial del Reporte DECE e indexarlo con SHA-256 + pgvector
  let reportDocumentId: string | null = null;
  let reportFileName: string | null = null;

  try {
    const admin = createAdminClient();
    const reportCode = `DECE-${year}-${studentCode.replace(/^EST-/, "")}-${String(
      now.getTime()
    ).slice(-3)}`;

    const pdfBuffer = await generateDeceReportPdf({
      reportCode,
      emissionDateLabel,
      docenteName,
      docenteIdentification,
      studentName,
      studentIdNumber,
      gradeCourse,
      categoryLabel: DECE_CATEGORY_LABELS[category],
      priorityLabel: PRIORITY_LABELS[priority],
      summary,
      recommendations: resolvedRecommendations,
      linkedDocumentTitle: primaryDocTitle,
    });

    const sha256Hash = computeSha256(pdfBuffer);
    const safeSlug = slugifyFilePart(studentName) || "Estudiante";
    reportFileName = `Reporte_DECE_${safeSlug}_${studentCode}.pdf`;
    const storagePath = `dece-reports/${year}/${now.getTime()}_${reportFileName}`;

    const { error: uploadErr } = await admin.storage
      .from("documentos")
      .upload(storagePath, pdfBuffer, {
        contentType: "application/pdf",
        upsert: false,
      });

    if (!uploadErr) {
      const { data: docTypes } = await admin
        .from("document_types")
        .select("id, name");

      const actaType =
        (docTypes ?? []).find((t) => t.name.toLowerCase() === "acta") ??
        (docTypes ?? []).find((t) => t.name.toLowerCase() === "oficio") ??
        (docTypes ?? [])[0] ??
        null;

      const fullReportText = [
        `REPORTE OFICIAL DE SEGUIMIENTO ESTUDIANTIL (DECE) ${reportCode}`,
        `Institución: Unidad Educativa San José — Guayaquil`,
        `Fecha de emisión: ${emissionDateLabel}`,
        `Docente reportante: ${docenteName} (CI: ${docenteIdentification})`,
        `Estudiante: ${studentName}${studentIdNumber ? ` (CI: ${studentIdNumber})` : ""} — Expediente: ${studentCode}`,
        `Curso / Paralelo: ${gradeCourse}`,
        `Motivo / Categoría: ${DECE_CATEGORY_LABELS[category]}`,
        `Prioridad: ${PRIORITY_LABELS[priority]}`,
        `Observación docente: ${summary}`,
        `Acciones pedagógicas y recomendaciones: ${resolvedRecommendations}`,
        primaryDocTitle
          ? `Documentos de respaldo vinculados: ${primaryDocTitle}`
          : "",
      ]
        .filter(Boolean)
        .join("\n");

      const docTitle = `Reporte DECE (${DECE_CATEGORY_LABELS[category]}) — ${studentName} • ${gradeCourse}`;

      const { data: insertedDoc } = await admin
        .from("documents")
        .insert({
          title: docTitle,
          file_name: reportFileName,
          file_type: "pdf",
          file_size_bytes: pdfBuffer.length,
          storage_path: storagePath,
          sha256_hash: sha256Hash,
          document_type_id: actaType?.id ?? null,
          confidence_score: 0.99,
          access_level: "confidencial",
          uploaded_by: user.id,
          extracted_text: fullReportText,
        })
        .select("id")
        .single();

      if (insertedDoc?.id) {
        reportDocumentId = insertedDoc.id;

        await admin.from("document_metadata").insert({
          document_id: insertedDoc.id,
          emission_date: emissionDateIso,
          author: docenteName,
          origin_department: "DECE / Seguimiento Estudiantil",
          topic: `${DECE_CATEGORY_LABELS[category]} — ${studentName} (${gradeCourse})`,
          keywords: [
            "DECE",
            "seguimiento estudiantil",
            DECE_CATEGORY_LABELS[category],
            gradeCourse,
            studentName,
            docenteName,
          ],
          entities: [
            { text: studentName, type: "ESTUDIANTE" },
            { text: docenteName, type: "DOCENTE" },
            { text: gradeCourse, type: "CURSO" },
          ],
          summary: `Reporte de seguimiento estudiantil DECE (${DECE_CATEGORY_LABELS[category]}, prioridad ${priority}) emitido por ${docenteName} sobre ${studentName} (${gradeCourse}): ${summary.slice(0, 220)}`,
        });

        if (isAiConfigured()) {
          try {
            const embeddings = await generateEmbeddings([fullReportText]);
            if (embeddings[0]) {
              await admin.from("document_vectors").insert({
                document_id: insertedDoc.id,
                chunk_index: 0,
                chunk_text: fullReportText,
                embedding: toPgVectorLiteral(embeddings[0]),
              });
            }
          } catch {
            // No bloquear la creación del caso si falla el embedding
          }
        }
      }
    }
  } catch {
    // Si falla la generación del PDF auxiliar, no bloquear el registro de la ficha DECE
  }

  const record: DeceFollowUpRecord = {
    id: crypto.randomUUID(),
    studentCode,
    studentIdNumber,
    studentName,
    gradeCourse,
    category,
    priority,
    status: "abierto",
    summary,
    recommendations: resolvedRecommendations,
    assignedDocenteId: user.id,
    assignedDocenteName: docenteName,
    createdById: user.id,
    createdByName: docenteName,
    documentId: primaryDocId,
    documentTitle: primaryDocTitle,
    attachedDocuments,
    notifySecretaria,
    secretariaDispatchStatus: notifySecretaria ? "pendiente" : "no_aplica",
    secretariaDispatchedAt: null,
    secretariaDispatchedBy: null,
    secretariaDispatchCode: null,
    reportDocumentId,
    reportFileName,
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
      document_id: reportDocumentId ?? documentId,
      details: {
        module: "SEGUIMIENTO_DECE",
        operation: "CREATE_CASE",
        student_code: studentCode,
        student_name: studentName,
        grade_course: gradeCourse,
        category,
        priority,
        notify_secretaria: notifySecretaria,
        report_file_name: reportFileName,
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
  const action = String(body.action ?? "").trim();
  const status = String(body.status ?? "").trim();
  const recommendations =
    typeof body.recommendations === "string"
      ? body.recommendations.trim().slice(0, 600)
      : undefined;

  if (!id) {
    return NextResponse.json(
      { error: "ID de caso requerido." },
      { status: 400 }
    );
  }

  const store = await readAcademicStore();
  const idx = store.deceCases.findIndex((c) => c.id === id);
  if (idx === -1) {
    return NextResponse.json(
      { error: "Caso de seguimiento no encontrado." },
      { status: 404 }
    );
  }

  const current = store.deceCases[idx];
  const { data: profile } = await supabase
    .from("profiles")
    .select("role, full_name")
    .eq("id", user.id)
    .maybeSingle();

  const isPrivileged =
    profile?.role === "rector" || profile?.role === "secretaria";

  // Acción especial: Secretaría o Rector rechazan/devuelven la notificación DECE al docente
  if (action === "reject_secretaria") {
    if (!isPrivileged) {
      return NextResponse.json(
        { error: "Solo Secretaría o Rectorado pueden rechazar un reporte." },
        { status: 403 }
      );
    }
    const reason = String(body.rejectionReason ?? "").trim().slice(0, 400);
    if (reason.length < 5) {
      return NextResponse.json(
        { error: "Indica brevemente el motivo del rechazo (mín. 5 caracteres)." },
        { status: 400 }
      );
    }

    const nowIso = new Date().toISOString();
    const updated: DeceFollowUpRecord = {
      ...current,
      secretariaDispatchStatus: "rechazado",
      secretariaRejectionReason: reason,
      secretariaRejectedAt: nowIso,
      secretariaRejectedBy: profile?.full_name || "Secretaría",
      updatedAt: nowIso,
    };

    store.deceCases[idx] = updated;
    await writeAcademicStore(store);

    try {
      await supabase.from("audit_logs").insert({
        user_id: user.id,
        action: "VIEW",
        document_id: current.reportDocumentId ?? current.documentId,
        details: {
          module: "SEGUIMIENTO_DECE",
          operation: "REJECT_DECE_NOTIFICATION",
          student_code: current.studentCode,
          student_name: current.studentName,
          rejection_reason: reason,
        },
      });
    } catch {
      // No bloquear por bitácora
    }

    return NextResponse.json({ ok: true, deceCase: updated });
  }

  if (!isDeceStatus(status)) {
    return NextResponse.json(
      { error: "Estado de seguimiento inválido." },
      { status: 400 }
    );
  }

  if (
    !isPrivileged &&
    current.assignedDocenteId !== user.id &&
    current.createdById !== user.id
  ) {
    return NextResponse.json(
      { error: "No autorizado para modificar este caso DECE." },
      { status: 403 }
    );
  }

  const updated: DeceFollowUpRecord = {
    ...current,
    status,
    recommendations:
      recommendations !== undefined ? recommendations : current.recommendations,
    updatedAt: new Date().toISOString(),
  };

  store.deceCases[idx] = updated;
  await writeAcademicStore(store);

  return NextResponse.json({ ok: true, deceCase: updated });
}

export async function DELETE(request: NextRequest) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return NextResponse.json({ error: "No autenticado." }, { status: 401 });
  }

  const id = request.nextUrl.searchParams.get("id")?.trim();
  if (!id) {
    return NextResponse.json(
      { error: "ID de reporte requerido." },
      { status: 400 }
    );
  }

  const store = await readAcademicStore();
  const idx = store.deceCases.findIndex((c) => c.id === id);
  if (idx === -1) {
    return NextResponse.json(
      { error: "Reporte de seguimiento no encontrado." },
      { status: 404 }
    );
  }

  const current = store.deceCases[idx];
  const { data: profile } = await supabase
    .from("profiles")
    .select("role")
    .eq("id", user.id)
    .maybeSingle();

  const isPrivileged =
    profile?.role === "rector" || profile?.role === "secretaria";
  if (
    !isPrivileged &&
    current.assignedDocenteId !== user.id &&
    current.createdById !== user.id
  ) {
    return NextResponse.json(
      { error: "No autorizado para eliminar este reporte." },
      { status: 403 }
    );
  }

  // Si tenía PDF generado automáticamente y no fue despachado aún, eliminarlo limpiamente del repositorio
  if (
    current.reportDocumentId &&
    current.secretariaDispatchStatus !== "notificado"
  ) {
    try {
      const admin = createAdminClient();
      const { data: docRow } = await admin
        .from("documents")
        .select("id, storage_path")
        .eq("id", current.reportDocumentId)
        .maybeSingle();

      if (docRow) {
        if (docRow.storage_path) {
          await admin.storage.from("documentos").remove([docRow.storage_path]);
        }
        await admin.from("documents").delete().eq("id", docRow.id);
      }
    } catch {
      // Continuar con eliminación lógica del registro
    }
  }

  store.deceCases = store.deceCases.filter((c) => c.id !== id);
  await writeAcademicStore(store);

  try {
    await supabase.from("audit_logs").insert({
      user_id: user.id,
      action: "DELETE_DOCUMENT",
      document_id: null,
      details: {
        module: "SEGUIMIENTO_DECE",
        operation: "DELETE_DECE_CASE",
        student_code: current.studentCode,
        student_name: current.studentName,
        report_file_name: current.reportFileName ?? null,
      },
    });
  } catch {
    // No bloquear por bitácora
  }

  return NextResponse.json({ ok: true });
}
