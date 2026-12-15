import { NextResponse, type NextRequest } from "next/server";
import { createClient } from "@/lib/supabase/server";
import {
  generateEmbeddings,
  isAiConfigured,
  toPgVectorLiteral,
} from "@/lib/ai";

interface MatchDocumentRpcRow {
  document_id: string;
  title: string;
  file_name: string;
  file_type: string;
  access_level: "publico" | "interno" | "confidencial";
  document_type_name: string | null;
  chunk_text: string;
  similarity: number;
  emission_date: string | null;
  author: string | null;
  origin_department: string | null;
  keywords: string[] | null;
  sha256_hash: string;
  created_at: string;
}

export async function POST(request: NextRequest) {
  const startedAt = performance.now();

  if (!isAiConfigured()) {
    return NextResponse.json(
      { error: "OPENAI_API_KEY no está configurada en el servidor." },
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

  let body: Record<string, unknown>;
  try {
    body = (await request.json()) as Record<string, unknown>;
  } catch {
    return NextResponse.json(
      { error: "Cuerpo de búsqueda inválido." },
      { status: 400 }
    );
  }

  const query = String(body.query ?? "").trim();
  if (query.length < 3) {
    return NextResponse.json(
      { error: "Escribe al menos 3 caracteres para realizar la búsqueda semántica." },
      { status: 400 }
    );
  }

  const rawTypeId = body.documentTypeId ? String(body.documentTypeId).trim() : null;
  const rawThreshold = Number(body.minSimilarity ?? body.threshold ?? 0.28);
  const matchThreshold = Number.isFinite(rawThreshold)
    ? Math.min(0.95, Math.max(0.1, rawThreshold))
    : 0.28;
  const rawLimit = Number(body.limit ?? 12);
  const matchCount = Number.isFinite(rawLimit)
    ? Math.min(30, Math.max(1, Math.round(rawLimit)))
    : 12;

  let queryEmbedding: number[];
  try {
    const vectors = await generateEmbeddings([query]);
    queryEmbedding = vectors[0];
  } catch (err) {
    const msg =
      err instanceof Error ? err.message : "Error generando embedding de consulta.";
    return NextResponse.json({ error: msg }, { status: 502 });
  }

  const { data: rpcRows, error: rpcErr } = await supabase.rpc(
    "match_documents",
    {
      query_embedding: toPgVectorLiteral(queryEmbedding),
      match_threshold: matchThreshold,
      match_count: matchCount,
      filter_type_id: rawTypeId || null,
    }
  );

  if (rpcErr) {
    return NextResponse.json(
      { error: `Error en búsqueda vectorial: ${rpcErr.message}` },
      { status: 500 }
    );
  }

  const matches = (rpcRows ?? []) as MatchDocumentRpcRow[];
  const existingDocIds = new Set(matches.map((m) => m.document_id));

  // Búsqueda híbrida complementaria por coincidencia exacta de cédula, nombre o texto (respetando RLS)
  try {
    const cleanPattern = query.replace(/[%_,()]/g, " ").trim();
    if (cleanPattern.length >= 3) {
      let textQuery = supabase
        .from("documents")
        .select(
          `
          id,
          title,
          file_name,
          file_type,
          access_level,
          sha256_hash,
          created_at,
          document_type_id,
          document_types ( name ),
          document_metadata ( emission_date, author, origin_department, keywords, summary, topic, entities ),
          document_vectors ( chunk_text )
        `
        )
        .limit(60);

      if (rawTypeId) {
        textQuery = textQuery.eq("document_type_id", rawTypeId);
      }

      const { data: candidateDocs } = await textQuery;
      const normText = (s: string) =>
        s
          .toLowerCase()
          .normalize("NFD")
          .replace(/[\u0300-\u036f]/g, "");

      const normQuery = normText(cleanPattern);
      const queryTokens = normQuery.split(/\s+/).filter((t) => t.length >= 3);

      for (const doc of candidateDocs ?? []) {
        const dt = Array.isArray(doc.document_types)
          ? doc.document_types[0]
          : doc.document_types;
        const meta = Array.isArray(doc.document_metadata)
          ? doc.document_metadata[0]
          : doc.document_metadata;
        const chunks = Array.isArray(doc.document_vectors)
          ? doc.document_vectors.map((v) => String(v.chunk_text ?? ""))
          : [];

        const fullBlob = normText(
          [
            doc.title,
            doc.file_name,
            meta?.author ?? "",
            meta?.origin_department ?? "",
            meta?.summary ?? "",
            ...chunks,
          ].join(" ")
        );

        const hasFullPhrase = fullBlob.includes(normQuery);
        const allTokensPresent =
          queryTokens.length >= 2 &&
          queryTokens.every((tok) => fullBlob.includes(tok));

        if (!hasFullPhrase && !allTokensPresent) continue;

        const matchingChunk =
          chunks.find((c) => normText(c).includes(normQuery)) ??
          chunks.find((c) => queryTokens.every((t) => normText(c).includes(t))) ??
          chunks[0] ??
          meta?.summary ??
          doc.title;

        const boostedSim = hasFullPhrase ? 0.94 : 0.86;

        if (existingDocIds.has(doc.id)) {
          const existing = matches.find((m) => m.document_id === doc.id);
          if (existing && existing.similarity < boostedSim) {
            existing.similarity = boostedSim;
            existing.chunk_text = matchingChunk;
          }
        } else {
          existingDocIds.add(doc.id);
          matches.push({
            document_id: doc.id,
            title: doc.title,
            file_name: doc.file_name,
            file_type: doc.file_type,
            access_level: doc.access_level as "publico" | "interno" | "confidencial",
            document_type_name: dt?.name ?? null,
            chunk_text: matchingChunk,
            similarity: boostedSim,
            emission_date: meta?.emission_date ?? null,
            author: meta?.author ?? null,
            origin_department: meta?.origin_department ?? null,
            keywords: Array.isArray(meta?.keywords) ? meta.keywords : null,
            sha256_hash: doc.sha256_hash,
            created_at: doc.created_at,
          });
        }
      }

      matches.sort((a, b) => b.similarity - a.similarity);
      if (matches.length > matchCount) {
        matches.length = matchCount;
      }
    }
  } catch {
    // Si falla el complemento textual, conservar resultados semánticos sin interrumpir
  }

  const docIds = matches.map((m) => m.document_id);

  // Hidratar resumen, temática, entidades y confianza IA
  const metaMap = new Map<
    string,
    {
      summary: string | null;
      topic: string | null;
      entities: Array<{ text: string; type: string }>;
    }
  >();
  const confidenceMap = new Map<string, number | null>();

  if (docIds.length > 0) {
    const [metaRes, docsRes] = await Promise.all([
      supabase
        .from("document_metadata")
        .select("document_id, summary, topic, entities")
        .in("document_id", docIds),
      supabase
        .from("documents")
        .select("id, confidence_score")
        .in("id", docIds),
    ]);

    for (const m of metaRes.data ?? []) {
      metaMap.set(m.document_id, {
        summary: m.summary ?? null,
        topic: m.topic ?? null,
        entities: Array.isArray(m.entities)
          ? (m.entities as Array<{ text: string; type: string }>)
          : [],
      });
    }
    for (const d of docsRes.data ?? []) {
      confidenceMap.set(d.id, d.confidence_score ?? null);
    }
  }

  const results = matches.map((row) => {
    const extra = metaMap.get(row.document_id);
    return {
      ...row,
      summary: extra?.summary ?? null,
      topic: extra?.topic ?? null,
      entities: extra?.entities ?? [],
      confidence_score: confidenceMap.get(row.document_id) ?? null,
    };
  });

  const latencyMs = Math.round(performance.now() - startedAt);

  try {
    await supabase.from("audit_logs").insert({
      user_id: user.id,
      action: "SEARCH",
      details: {
        query,
        results_count: results.length,
        latency_ms: latencyMs,
        filter_type_id: rawTypeId,
      },
    });
  } catch {
    // No bloquear por bitácora
  }

  return NextResponse.json({
    query,
    latencyMs,
    results,
  });
}
