import crypto from "node:crypto";
import { NextResponse, type NextRequest } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import {
  analyzeDocumentWithAI,
  generateEmbeddings,
  isAiConfigured,
  toPgVectorLiteral,
  type DocumentTypeOption,
} from "@/lib/ai";
import { extractDocumentText, splitIntoChunks } from "@/lib/document-parser";
import {
  computeSha256,
  sanitizeFileName,
  validateUploadedFile,
} from "@/lib/security";
import {
  DELIVERABLE_TYPE_LABELS,
  readAcademicStore,
  writeAcademicStore,
  type AcademicDeliverableRecord,
  type DeliverableType,
} from "@/lib/academic-store";
import { convertDocxToInstitutionalPdf } from "@/lib/docx-to-pdf";

const MAX_CHUNKS_PER_DOCUMENT = 40;

function isDeliverableType(val: string): val is DeliverableType {
  return (
    val === "planificacion" ||
    val === "calificaciones" ||
    val === "acta_parcial"
  );
}

function inferDeliverableTypeFallback(
  fileName: string,
  text: string
): DeliverableType {
  const blob = `${fileName} ${text.slice(0, 1500)}`
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "");
  if (
    blob.includes("calificacion") ||
    blob.includes("aporte 1") ||
    blob.includes("promedio") && blob.includes("escala")
  ) {
    return "calificaciones";
  }
  if (blob.includes("acta parcial") || blob.includes("acta de rendimiento")) {
    return "acta_parcial";
  }
  return "planificacion";
}

function inferGradeCourseFallback(fileName: string, text: string): string {
  const combined = `${text.slice(0, 2000)} ${fileName}`;
  const m = combined.match(
    /\b([1-9](?:ro|do|to|mo|vo|no)|10mo)\s+(EGB|BGU)(?:\s*(?:paralelo\s*)?["'“”]?([A-D])["'“”]?)?/i
  );
  if (m) {
    const grade = `${m[1]} ${m[2].toUpperCase()}`;
    return m[3] ? `${grade} "${m[3].toUpperCase()}"` : grade;
  }
  return "Curso General";
}

function inferAcademicPeriodFallback(text: string): string {
  const m = text
    .slice(0, 2000)
    .match(
      /(Primer|Segundo|Tercer)\s+Trimestre(?:\s+20\d{2}\s*[-–]\s*20\d{2})?/i
    );
  if (m) return m[0].trim();
  return "2026-2027 • Primer Trimestre";
}

export async function GET() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return NextResponse.json({ error: "No autenticado." }, { status: 401 });
  }

  const store = await readAcademicStore();
  const mine = store.deliverables.filter((d) => d.docenteId === user.id);

  return NextResponse.json({ deliverables: mine });
}

export async function POST(request: NextRequest) {
  const startedAt = performance.now();

  if (!isAiConfigured()) {
    return NextResponse.json(
      { error: "El motor de IA (OPENAI_API_KEY) no está configurado." },
      { status: 503 }
    );
  }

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

  if (!profile || (profile.role !== "docente" && profile.role !== "rector")) {
    return NextResponse.json(
      {
        error:
          "Solo los usuarios con rol Docente pueden subir entregables académicos aquí.",
      },
      { status: 403 }
    );
  }

  let formData: FormData;
  try {
    formData = await request.formData();
  } catch {
    return NextResponse.json(
      { error: "Envía el entregable mediante multipart/form-data." },
      { status: 400 }
    );
  }

  const file = formData.get("file");
  // Todos los campos de clasificación son OPCIONALES: si vienen vacíos (modo Automático IA),
  // OpenAI los extrae directamente del contenido del Word/PDF.
  const rawManualType = String(formData.get("deliverableType") ?? "").trim();
  const manualArea = String(formData.get("academicArea") ?? "")
    .trim()
    .slice(0, 100);
  const manualGrade = String(formData.get("gradeCourse") ?? "")
    .trim()
    .slice(0, 80);
  const manualPeriod = String(formData.get("academicPeriod") ?? "")
    .trim()
    .slice(0, 80);
  const customTitle = String(formData.get("title") ?? "")
    .trim()
    .slice(0, 140);

  if (!(file instanceof File)) {
    return NextResponse.json(
      { error: "Adjunta el archivo .pdf o .docx del entregable." },
      { status: 400 }
    );
  }

  const validation = validateUploadedFile({
    name: file.name,
    size: file.size,
    type: file.type,
  });

  if (!validation.ok) {
    return NextResponse.json({ error: validation.error }, { status: 400 });
  }

  const originalBuffer = Buffer.from(await file.arrayBuffer());
  const originalSha256 = computeSha256(originalBuffer);

  // Verificar duplicado exacto por SHA-256 sobre el archivo original (si fue PDF)
  const { data: duplicate } = await supabase
    .from("documents")
    .select("id, title, file_name")
    .eq("sha256_hash", originalSha256)
    .maybeSingle();

  if (duplicate) {
    return NextResponse.json(
      {
        error: `Este archivo ya fue entregado anteriormente (SHA-256 idéntico): "${duplicate.title}" (${duplicate.file_name}).`,
      },
      { status: 409 }
    );
  }

  // Extraer texto del documento
  let extractedText = "";
  try {
    const parsed = await extractDocumentText(
      originalBuffer,
      validation.fileType
    );
    extractedText = parsed.text;
  } catch {
    return NextResponse.json(
      {
        error:
          "No se pudo extraer texto del archivo. Verifica que sea un .pdf con texto o .docx válido.",
      },
      { status: 400 }
    );
  }

  if (extractedText.length < 20) {
    return NextResponse.json(
      {
        error:
          "El archivo tiene muy poco texto extraíble (si es un escaneo como imagen sin texto OCR, guarda el documento como PDF con texto o .docx).",
      },
      { status: 400 }
    );
  }

  const chunks = splitIntoChunks(extractedText, 1800, 200).slice(
    0,
    MAX_CHUNKS_PER_DOCUMENT
  );

  const { data: docTypesData, error: typesErr } = await supabase
    .from("document_types")
    .select("id, name, description, default_access_level")
    .order("name");

  if (typesErr || !docTypesData || docTypesData.length === 0) {
    return NextResponse.json(
      { error: "No se encontró el catálogo de tipos documentales." },
      { status: 500 }
    );
  }

  const documentTypes = docTypesData as DocumentTypeOption[];

  let analysis;
  try {
    analysis = await analyzeDocumentWithAI({
      fileName: file.name,
      text: extractedText,
      documentTypes,
      allowAcademicDeliverables: true,
      strictAcademicDeliverablesOnly: true,
    });
  } catch (err) {
    const msg =
      err instanceof Error
        ? err.message
        : "Error analizando el entregable con IA.";
    return NextResponse.json({ error: msg }, { status: 502 });
  }

  if (!analysis.isValidInstitutionalDocument) {
    return NextResponse.json(
      {
        error: `Entregable rechazado: ${
          analysis.rejectionReason ||
          "Solo se permiten entregables académicos docentes (Planificación Microcurricular, Registro de Calificaciones o Acta Parcial). Los documentos administrativos institucionales corresponden a Secretaría General."
        }`,
        rejected: true,
      },
      { status: 422 }
    );
  }

  // Resolución automática con IA (prioriza ajuste manual si el docente lo escribió explícitamente)
  const resolvedType: DeliverableType = isDeliverableType(rawManualType)
    ? rawManualType
    : analysis.academicDeliverableType ??
      inferDeliverableTypeFallback(file.name, extractedText);

  const resolvedArea =
    manualArea.length >= 2
      ? manualArea
      : analysis.academicArea ||
        analysis.originDepartment?.replace(/^Docencia\s*[•-]\s*/i, "") ||
        "Área Académica General";

  const resolvedGrade =
    manualGrade.length >= 2
      ? manualGrade
      : analysis.gradeCourse ||
        inferGradeCourseFallback(file.name, extractedText);

  const resolvedPeriod =
    manualPeriod.length >= 2
      ? manualPeriod
      : analysis.academicPeriod || inferAcademicPeriodFallback(extractedText);

  let embeddings: number[][];
  try {
    embeddings = await generateEmbeddings(chunks);
  } catch (err) {
    const msg =
      err instanceof Error
        ? err.message
        : "Error generando embeddings vectoriales.";
    return NextResponse.json({ error: msg }, { status: 502 });
  }

  const finalTitle =
    customTitle ||
    analysis.suggestedTitle ||
    `${DELIVERABLE_TYPE_LABELS[resolvedType]} — ${resolvedArea} (${resolvedGrade})`;

  // Si el docente subió Word (.docx), convertirlo automáticamente a PDF institucional sellado
  let storedBuffer: Buffer = originalBuffer;
  let storedFileName = file.name;
  let convertedFromDocx = false;

  if (validation.fileType === "docx") {
    try {
      storedBuffer = await convertDocxToInstitutionalPdf({
        title: finalTitle,
        originalFileName: file.name,
        extractedText,
        docxBuffer: originalBuffer,
        deliverableTypeLabel: DELIVERABLE_TYPE_LABELS[resolvedType],
        docenteName: profile.full_name || "Docente",
        docenteIdentification: profile.identification || "—",
        academicArea: resolvedArea,
        gradeCourse: resolvedGrade,
        academicPeriod: resolvedPeriod,
      });
      storedFileName = file.name.replace(/\.docx$/i, "") + ".pdf";
      convertedFromDocx = true;
    } catch (err) {
      const msg =
        err instanceof Error
          ? err.message
          : "No se pudo convertir el archivo Word (.docx) a PDF.";
      return NextResponse.json({ error: msg }, { status: 500 });
    }
  }

  // Huella SHA-256 calculada sobre el PDF final almacenado
  const sha256Hash = computeSha256(storedBuffer);

  // Evitar duplicado también cuando el .docx convertido ya existe idéntico
  const { data: dupConverted } = await supabase
    .from("documents")
    .select("id, title, file_name")
    .eq("sha256_hash", sha256Hash)
    .maybeSingle();

  if (dupConverted) {
    return NextResponse.json(
      {
        error: `Este entregable ya fue subido anteriormente: "${dupConverted.title}" (${dupConverted.file_name}).`,
      },
      { status: 409 }
    );
  }

  const year = new Date().getUTCFullYear();
  const safeName = sanitizeFileName(storedFileName);
  const storagePath = `${year}/entregables/${crypto.randomUUID()}-${safeName}`;

  const { error: uploadErr } = await supabase.storage
    .from("documentos")
    .upload(storagePath, storedBuffer, {
      contentType: "application/pdf",
      upsert: false,
    });

  if (uploadErr) {
    return NextResponse.json(
      { error: `Error subiendo el archivo a Storage: ${uploadErr.message}` },
      { status: 500 }
    );
  }

  const { data: docRow, error: docErr } = await supabase
    .from("documents")
    .insert({
      title: finalTitle,
      file_name: storedFileName,
      file_type: "pdf",
      file_size_bytes: storedBuffer.length,
      storage_path: storagePath,
      sha256_hash: sha256Hash,
      document_type_id: analysis.documentTypeId,
      confidence_score: analysis.confidenceScore,
      access_level: "interno",
      uploaded_by: user.id,
      extracted_text: extractedText,
    })
    .select("id, created_at")
    .single();

  if (docErr || !docRow) {
    await supabase.storage.from("documentos").remove([storagePath]);
    return NextResponse.json(
      {
        error: `Error registrando el documento: ${docErr?.message ?? "desconocido"}`,
      },
      { status: 500 }
    );
  }

  const enrichedKeywords = Array.from(
    new Set([
      ...analysis.keywords,
      DELIVERABLE_TYPE_LABELS[resolvedType].toLowerCase(),
      resolvedArea.toLowerCase(),
      resolvedGrade.toLowerCase(),
    ])
  ).slice(0, 12);

  const vectorRows = chunks.map((chunkText, index) => ({
    document_id: docRow.id,
    chunk_index: index,
    chunk_text: chunkText,
    embedding: toPgVectorLiteral(embeddings[index]),
  }));

  const [metaInsert, vecInsert] = await Promise.all([
    supabase.from("document_metadata").insert({
      document_id: docRow.id,
      emission_date: analysis.emissionDate,
      author: analysis.author || profile.full_name,
      origin_department: `Docencia • ${resolvedArea}`,
      topic:
        analysis.topic ||
        `${DELIVERABLE_TYPE_LABELS[resolvedType]} - ${resolvedGrade} (${resolvedPeriod})`,
      keywords: enrichedKeywords,
      entities: analysis.entities,
      summary: analysis.summary,
    }),
    supabase.from("document_vectors").insert(vectorRows),
  ]);

  if (metaInsert.error || vecInsert.error) {
    await supabase.from("documents").delete().eq("id", docRow.id);
    await supabase.storage.from("documentos").remove([storagePath]);
    return NextResponse.json(
      {
        error:
          metaInsert.error?.message ||
          vecInsert.error?.message ||
          "Error guardando metadatos o vectores del entregable.",
      },
      { status: 500 }
    );
  }

  const store = await readAcademicStore();
  const previousVersions = store.deliverables.filter(
    (d) =>
      d.docenteId === user.id &&
      d.deliverableType === resolvedType &&
      d.academicArea.toLowerCase() === resolvedArea.toLowerCase() &&
      d.gradeCourse.toLowerCase() === resolvedGrade.toLowerCase() &&
      d.academicPeriod.toLowerCase() === resolvedPeriod.toLowerCase()
  ).length;

  const deliverableRecord: AcademicDeliverableRecord = {
    id: crypto.randomUUID(),
    documentId: docRow.id,
    title: finalTitle,
    fileName: storedFileName,
    fileType: "PDF",
    sha256Hash,
    aiCategory: analysis.documentTypeName,
    aiConfidencePct: Math.round(analysis.confidenceScore * 100),
    deliverableType: resolvedType,
    academicArea: resolvedArea,
    gradeCourse: resolvedGrade,
    academicPeriod: resolvedPeriod,
    version: previousVersions + 1,
    docenteId: user.id,
    docenteName: profile.full_name || "Docente",
    docenteIdentification: profile.identification || "—",
    status: "pendiente_revision",
    coordinatorFeedback: null,
    reviewedBy: null,
    reviewedAt: null,
    createdAt: docRow.created_at,
  };

  store.deliverables = [deliverableRecord, ...store.deliverables];
  await writeAcademicStore(store);

  const processingMs = Math.round(performance.now() - startedAt);
  try {
    await supabase.from("audit_logs").insert({
      user_id: user.id,
      action: "UPLOAD",
      document_id: docRow.id,
      details: {
        file_name: storedFileName,
        original_file_name: file.name,
        converted_docx_to_pdf: convertedFromDocx,
        document_type: analysis.documentTypeName,
        deliverable_type: resolvedType,
        academic_area: resolvedArea,
        grade_course: resolvedGrade,
        auto_classified_by_ai: !isDeliverableType(rawManualType),
        confidence_score: analysis.confidenceScore,
        chunks_count: chunks.length,
        processing_ms: processingMs,
      },
    });
  } catch {
    // No bloquear por bitácora
  }

  return NextResponse.json(
    {
      ok: true,
      deliverable: deliverableRecord,
      convertedFromDocx,
      processingMs,
    },
    { status: 201 }
  );
}

export async function DELETE(request: NextRequest) {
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

  const id = request.nextUrl.searchParams.get("id")?.trim();
  if (!id) {
    return NextResponse.json(
      { error: "Falta el identificador del entregable." },
      { status: 400 }
    );
  }

  const store = await readAcademicStore();
  const target = store.deliverables.find((d) => d.id === id);
  if (!target) {
    return NextResponse.json(
      { error: "Entregable no encontrado." },
      { status: 404 }
    );
  }

  const isOwner = target.docenteId === user.id;
  const isRector = profile?.role === "rector";
  if (!isOwner && !isRector) {
    return NextResponse.json(
      { error: "No tienes permisos para eliminar este entregable." },
      { status: 403 }
    );
  }

  // Eliminar también el documento asociado en BD y Storage
  const admin = createAdminClient();
  const { data: docRow } = await admin
    .from("documents")
    .select("id, storage_path")
    .eq("id", target.documentId)
    .maybeSingle();

  if (docRow?.storage_path) {
    await admin.storage.from("documentos").remove([docRow.storage_path]);
  }
  if (docRow?.id) {
    await admin.from("documents").delete().eq("id", docRow.id);
  }

  store.deliverables = store.deliverables.filter((d) => d.id !== id);
  await writeAcademicStore(store);

  return NextResponse.json({ ok: true, deletedId: id });
}
