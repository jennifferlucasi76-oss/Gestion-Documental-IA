import crypto from "node:crypto";
import { NextResponse, type NextRequest } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import {
  generateEmbeddings,
  isAiConfigured,
  toPgVectorLiteral,
} from "@/lib/ai";
import {
  readAcademicStore,
  writeAcademicStore,
  type KnowledgeEnrichmentEntry,
} from "@/lib/academic-store";

/**
 * Alimentación de la Base de Conocimiento:
 * Enriquece metadatos PLN (etiquetas cruzadas, temática y área) de un documento
 * autorizado e inyecta un nuevo embedding 768D enriquecido en document_vectors
 * para aumentar la precisión semántica del motor IA.
 */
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

  if (!profile || (profile.role !== "coordinador" && profile.role !== "rector")) {
    return NextResponse.json(
      { error: "Solo el Coordinador de Área o Rector puede alimentar la base de conocimiento." },
      { status: 403 }
    );
  }

  let body: Record<string, unknown>;
  try {
    body = (await request.json()) as Record<string, unknown>;
  } catch {
    return NextResponse.json({ error: "Cuerpo JSON inválido." }, { status: 400 });
  }

  const documentId = String(body.documentId ?? "").trim();
  const academicArea = String(body.academicArea ?? "").trim().slice(0, 100);
  const topic = String(body.topic ?? "").trim().slice(0, 180);
  const crossClassificationNote = String(body.note ?? "").trim().slice(0, 500);
  const rawTags = Array.isArray(body.tags)
    ? body.tags.map((t) => String(t).trim()).filter(Boolean)
    : String(body.tags ?? "")
        .split(",")
        .map((t) => t.trim())
        .filter(Boolean);

  const uniqueNewTags = Array.from(
    new Set(rawTags.map((t) => t.toLowerCase()).filter((t) => t.length >= 2))
  ).slice(0, 12);

  if (!documentId || uniqueNewTags.length === 0) {
    return NextResponse.json(
      {
        error:
          "Selecciona un documento e ingresa al menos una etiqueta técnica o pedagógica cruzada.",
      },
      { status: 400 }
    );
  }

  // Verificar con el cliente autenticado (RLS) que el Coordinador tiene acceso al documento
  const { data: doc, error: docErr } = await supabase
    .from("documents")
    .select("id, title, access_level")
    .eq("id", documentId)
    .maybeSingle();

  if (docErr || !doc) {
    return NextResponse.json(
      { error: "Documento no encontrado o fuera de tu nivel de autorización RLS." },
      { status: 404 }
    );
  }

  const admin = createAdminClient();
  const { data: existingMeta } = await admin
    .from("document_metadata")
    .select("id, keywords, topic, origin_department, summary")
    .eq("document_id", doc.id)
    .maybeSingle();

  const mergedKeywords = Array.from(
    new Set([
      ...(Array.isArray(existingMeta?.keywords) ? existingMeta.keywords : []),
      ...uniqueNewTags,
      ...(academicArea ? [academicArea.toLowerCase()] : []),
    ])
  ).slice(0, 20);

  const updatedTopic = topic || existingMeta?.topic || doc.title;
  const updatedDept =
    academicArea
      ? `Coordinación • ${academicArea}`
      : existingMeta?.origin_department || "Coordinación de Área";

  if (existingMeta) {
    const { error: upErr } = await admin
      .from("document_metadata")
      .update({
        keywords: mergedKeywords,
        topic: updatedTopic,
        origin_department: updatedDept,
      })
      .eq("id", existingMeta.id);

    if (upErr) {
      return NextResponse.json(
        { error: `No se pudieron actualizar los metadatos: ${upErr.message}` },
        { status: 500 }
      );
    }
  } else {
    await admin.from("document_metadata").insert({
      document_id: doc.id,
      keywords: mergedKeywords,
      topic: updatedTopic,
      origin_department: updatedDept,
      summary: crossClassificationNote || null,
    });
  }

  // Inyectar vector enriquecido en document_vectors para mejorar la precisión semántica de la IA
  let reindexedVector = false;
  if (isAiConfigured()) {
    try {
      const knowledgeText = [
        `Clasificación cruzada de Coordinación de Área (${academicArea || "Académica"}): ${doc.title}.`,
        `Temática pedagógica: ${updatedTopic}.`,
        `Palabras clave y descriptores curriculares: ${mergedKeywords.join(", ")}.`,
        crossClassificationNote ? `Contexto técnico-pedagógico: ${crossClassificationNote}` : "",
      ]
        .filter(Boolean)
        .join(" ");

      const [embedding] = await generateEmbeddings([knowledgeText]);
      const { data: lastChunk } = await admin
        .from("document_vectors")
        .select("chunk_index")
        .eq("document_id", doc.id)
        .order("chunk_index", { ascending: false })
        .limit(1)
        .maybeSingle();

      const nextIndex = (lastChunk?.chunk_index ?? 0) + 1;
      const { error: vecErr } = await admin.from("document_vectors").insert({
        document_id: doc.id,
        chunk_index: nextIndex,
        chunk_text: knowledgeText,
        embedding: toPgVectorLiteral(embedding),
      });

      if (!vecErr) {
        reindexedVector = true;
      }
    } catch {
      reindexedVector = false;
    }
  }

  // Guardar trazabilidad del enriquecimiento en academic-store
  const entry: KnowledgeEnrichmentEntry = {
    id: crypto.randomUUID(),
    documentId: doc.id,
    documentTitle: doc.title,
    academicArea: academicArea || "General",
    addedTags: uniqueNewTags,
    topicUpdated: updatedTopic,
    crossClassificationNote,
    enrichedBy: profile.full_name || "Coordinador de Área",
    enrichedAt: new Date().toISOString(),
  };

  const store = await readAcademicStore();
  store.knowledgeEnrichments = [
    entry,
    ...(store.knowledgeEnrichments ?? []),
  ].slice(0, 200);
  await writeAcademicStore(store);

  try {
    await supabase.from("audit_logs").insert({
      user_id: user.id,
      action: "UPDATE_TAXONOMY",
      document_id: doc.id,
      details: {
        operation: "KNOWLEDGE_CROSS_TAG",
        category_name: academicArea || updatedTopic,
        tags_added: uniqueNewTags,
        reindexed_vector: reindexedVector,
      },
    });
  } catch {
    // No bloquear por bitácora
  }

  return NextResponse.json({
    ok: true,
    enrichment: entry,
    mergedKeywords,
    reindexedVector,
  });
}
