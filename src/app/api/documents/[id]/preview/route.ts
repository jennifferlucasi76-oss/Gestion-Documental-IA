import { NextResponse, type NextRequest } from "next/server";
import mammoth from "mammoth";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";

export async function GET(
  _request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
  const supabase = await createClient();

  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return NextResponse.json({ error: "No autenticado." }, { status: 401 });
  }

  // Consulta protegida por RLS: si el rol no tiene permiso sobre el nivel de acceso, retorna null
  const selectQuery = `
      id,
      title,
      file_name,
      file_type,
      file_size_bytes,
      storage_path,
      sha256_hash,
      confidence_score,
      access_level,
      uploaded_by,
      extracted_text,
      created_at,
      document_types ( name ),
      document_metadata (
        emission_date,
        author,
        origin_department,
        topic,
        keywords,
        summary
      )
    `;

  const { data: rlsDoc } = await supabase
    .from("documents")
    .select(selectQuery)
    .eq("id", id)
    .maybeSingle();

  let doc = rlsDoc;
  let usedAuthorFallback = false;

  // Permitir al autor exacto previsualizar su propio reporte DECE confidencial (sin exponerlo a otros docentes)
  if (!doc) {
    const admin = createAdminClient();
    const { data: ownDoc } = await admin
      .from("documents")
      .select(selectQuery)
      .eq("id", id)
      .eq("uploaded_by", user.id)
      .maybeSingle();
    if (ownDoc) {
      doc = ownDoc;
      usedAuthorFallback = true;
    }
  }

  if (!doc) {
    return NextResponse.json(
      { error: "Documento no encontrado o fuera de tu nivel de acceso RLS." },
      { status: 404 }
    );
  }

  const storageClient = usedAuthorFallback
    ? createAdminClient().storage
    : supabase.storage;

  let signedPdfUrl: string | null = null;
  let docxHtml: string | null = null;

  if (doc.file_type === "pdf") {
    const { data: signed } = await storageClient
      .from("documentos")
      .createSignedUrl(doc.storage_path, 600);
    signedPdfUrl = signed?.signedUrl ?? null;
  } else if (doc.file_type === "docx") {
    try {
      const { data: blob } = await storageClient
        .from("documentos")
        .download(doc.storage_path);
      if (blob) {
        const buffer = Buffer.from(await blob.arrayBuffer());
        const converted = await mammoth.convertToHtml({ buffer });
        // Sanitizar cualquier etiqueta script/iframe por defensa en profundidad
        docxHtml = converted.value
          .replace(/<script[\s\S]*?<\/script>/gi, "")
          .replace(/<iframe[\s\S]*?<\/iframe>/gi, "")
          .replace(/\son\w+="[^"]*"/gi, "");
      }
    } catch {
      docxHtml = null;
    }
  }

  // Registrar evento VIEW en bitácora de auditoría
  try {
    await supabase.from("audit_logs").insert({
      user_id: user.id,
      action: "VIEW",
      document_id: doc.id,
      details: {
        file_name: doc.file_name,
        mode: "MODAL_PREVIEW",
      },
    });
  } catch {
    // No bloquear por bitácora
  }

  const dt = Array.isArray(doc.document_types)
    ? doc.document_types[0]
    : doc.document_types;
  const meta = Array.isArray(doc.document_metadata)
    ? doc.document_metadata[0]
    : doc.document_metadata;

  return NextResponse.json({
    preview: {
      id: doc.id,
      title: doc.title,
      fileName: doc.file_name,
      fileType: doc.file_type,
      fileSizeBytes: Number(doc.file_size_bytes) || 0,
      sha256Hash: doc.sha256_hash,
      confidencePct:
        typeof doc.confidence_score === "number"
          ? Math.round(doc.confidence_score * 100)
          : null,
      accessLevel: doc.access_level,
      categoryName: dt?.name ?? "Sin clasificar",
      emissionDate: meta?.emission_date ?? null,
      author: meta?.author ?? null,
      originDepartment: meta?.origin_department ?? null,
      topic: meta?.topic ?? null,
      summary: meta?.summary ?? null,
      keywords: Array.isArray(meta?.keywords) ? meta.keywords : [],
      extractedText: doc.extracted_text ?? "",
      createdAt: doc.created_at,
      signedPdfUrl,
      docxHtml,
    },
  });
}
