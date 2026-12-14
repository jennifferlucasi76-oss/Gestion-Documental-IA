import crypto from "node:crypto";
import { NextResponse, type NextRequest } from "next/server";
import { createClient } from "@/lib/supabase/server";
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

const MAX_CHUNKS_PER_DOCUMENT = 40;

function isDeliverableType(val: string): val is DeliverableType {
  return (
    val === "planificacion" ||
    val === "calificaciones" ||
    val === "acta_parcial"
  );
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
      { error: "Solo los usuarios con rol Docente pueden subir entregables académicos aquí." },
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
  const rawType = String(formData.get("deliverableType") ?? "").trim();
  const academicArea = String(formData.get("academicArea") ?? "").trim().slice(0, 100);
  const gradeCourse = String(formData.get("gradeCourse") ?? "").trim().slice(0, 80);
  const academicPeriod = String(formData.get("academicPeriod") ?? "").trim().slice(0, 80);
  const customTitle = String(formData.get("title") ?? "").trim().slice(0, 140);

  if (!isDeliverableType(rawType)) {
    return NextResponse.json(
      { error: "Selecciona un tipo de entregable válido." },
      { status: 400 }
    );
  }

  if (academicArea.length < 2 || gradeCourse.length < 2 || academicPeriod.length < 2) {
    return NextResponse.json(
      { error: "Completa el área académica, el curso/paralelo y el período lectivo." },
      { status: 400 }
    );
  }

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

  const buffer = Buffer.from(await file.arrayBuffer());
  const sha256Hash = computeSha256(buffer);

  // Verificar duplicado exacto por SHA-256
  const { data: duplicate } = await supabase
    .from("documents")
    .select("id, title, file_name")
    .eq("sha256_hash", sha256Hash)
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
    const parsed = await extractDocumentText(buffer, validation.fileType);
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
  let embeddings: number[][];
  try {
    [analysis, embeddings] = await Promise.all([
      analyzeDocumentWithAI({
        fileName: file.name,
        text: extractedText,
        documentTypes,
      }),
      generateEmbeddings(chunks),
    ]);
  } catch (err) {
    const msg =
      err instanceof Error ? err.message : "Error analizando el entregable con IA.";
    return NextResponse.json({ error: msg }, { status: 502 });
  }

  const finalTitle =
    customTitle ||
    `${DELIVERABLE_TYPE_LABELS[rawType]} — ${academicArea} (${gradeCourse})`;

  const year = new Date().getUTCFullYear();
  const safeName = sanitizeFileName(file.name);
  const storagePath = `${year}/entregables/${crypto.randomUUID()}-${safeName}`;

  const { error: uploadErr } = await supabase.storage
    .from("documentos")
    .upload(storagePath, buffer, {
      contentType:
        validation.fileType === "pdf"
          ? "application/pdf"
          : "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
      upsert: false,
    });

  if (uploadErr) {
    return NextResponse.json(
      { error: `Error subiendo el archivo a Storage: ${uploadErr.message}` },
      { status: 500 }
    );
  }

  // Los entregables docentes se almacenan como nivel 'interno'
  const { data: docRow, error: docErr } = await supabase
    .from("documents")
    .insert({
      title: finalTitle,
      file_name: file.name,
      file_type: validation.fileType,
      file_size_bytes: file.size,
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
      { error: `Error registrando el documento: ${docErr?.message ?? "desconocido"}` },
      { status: 500 }
    );
  }

  const enrichedKeywords = Array.from(
    new Set([
      ...analysis.keywords,
      DELIVERABLE_TYPE_LABELS[rawType].toLowerCase(),
      academicArea.toLowerCase(),
      gradeCourse.toLowerCase(),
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
      origin_department: `Docencia • ${academicArea}`,
      topic:
        analysis.topic ||
        `${DELIVERABLE_TYPE_LABELS[rawType]} - ${gradeCourse} (${academicPeriod})`,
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

  // Registrar en el flujo de revisión de Coordinación de Área
  const store = await readAcademicStore();
  const previousVersions = store.deliverables.filter(
    (d) =>
      d.docenteId === user.id &&
      d.deliverableType === rawType &&
      d.academicArea === academicArea &&
      d.gradeCourse.toLowerCase() === gradeCourse.toLowerCase() &&
      d.academicPeriod.toLowerCase() === academicPeriod.toLowerCase()
  ).length;

  const deliverableRecord: AcademicDeliverableRecord = {
    id: crypto.randomUUID(),
    documentId: docRow.id,
    title: finalTitle,
    fileName: file.name,
    fileType: validation.fileType.toUpperCase(),
    sha256Hash,
    aiCategory: analysis.documentTypeName,
    aiConfidencePct: Math.round(analysis.confidenceScore * 100),
    deliverableType: rawType,
    academicArea,
    gradeCourse,
    academicPeriod,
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
        file_name: file.name,
        document_type: analysis.documentTypeName,
        deliverable_type: rawType,
        academic_area: academicArea,
        grade_course: gradeCourse,
        confidence_score: analysis.confidenceScore,
        chunks_count: chunks.length,
        processing_ms: processingMs,
      },
    });
  } catch {
    // No bloquear por bitácora
  }

  return NextResponse.json(
    { ok: true, deliverable: deliverableRecord, processingMs },
    { status: 201 }
  );
}
