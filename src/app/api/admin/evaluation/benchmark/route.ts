import { randomUUID } from "node:crypto";
import { NextResponse, type NextRequest } from "next/server";
import { verifyRectorApiCaller } from "@/lib/supabase/admin";
import {
  generateEmbeddings,
  isAiConfigured,
  toPgVectorLiteral,
} from "@/lib/ai";
import {
  readEvaluationStore,
  writeEvaluationStore,
  type TechnicalBenchmarkRecord,
} from "@/lib/evaluation-store";

export async function POST(request: NextRequest) {
  const auth = await verifyRectorApiCaller();
  if (!auth.ok) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }

  if (!isAiConfigured()) {
    return NextResponse.json(
      {
        error:
          "OPENAI_API_KEY no está configurada para ejecutar el benchmark vectorial.",
      },
      { status: 503 }
    );
  }

  let query = "resoluciones, actas y circulares institucionales de la unidad educativa";
  try {
    const body = (await request.json()) as Record<string, unknown>;
    if (typeof body.query === "string" && body.query.trim().length >= 3) {
      query = body.query.trim().slice(0, 220);
    }
  } catch {
    // Usar consulta predeterminada si no se envió cuerpo
  }

  try {
    // 1. Medir consulta relacional a Supabase PostgreSQL
    const tDbStart = performance.now();
    const [docsRes, vectorsRes, callerRes] = await Promise.all([
      auth.admin.from("documents").select("id, confidence_score"),
      auth.admin.from("document_vectors").select("document_id"),
      auth.admin
        .from("profiles")
        .select("full_name")
        .eq("id", auth.userId)
        .maybeSingle(),
    ]);
    const dbLatencyMs = Math.max(1, Math.round(performance.now() - tDbStart));

    const docs = docsRes.data ?? [];
    const vectors = vectorsRes.data ?? [];
    const totalDocuments = docs.length;
    const vectorizedIds = new Set(vectors.map((v) => v.document_id));
    const vectorizedDocs = docs.filter((d) => vectorizedIds.has(d.id)).length;
    const vectorCoveragePct =
      totalDocuments > 0
        ? Math.round((vectorizedDocs / totalDocuments) * 100)
        : 100;

    const confs = docs
      .map((d) => d.confidence_score)
      .filter((v): v is number => typeof v === "number" && Number.isFinite(v));
    const avgConfidencePct =
      confs.length > 0
        ? Math.round((confs.reduce((a, b) => a + b, 0) / confs.length) * 100)
        : null;

    // 2. Medir generación de embedding 768D en OpenAI
    const tEmbStart = performance.now();
    const [embedding] = await generateEmbeddings([query]);
    const embeddingLatencyMs = Math.max(
      1,
      Math.round(performance.now() - tEmbStart)
    );

    // 3. Medir búsqueda vectorial HNSW en pgvector (match_documents)
    const tVecStart = performance.now();
    const { data: matches, error: matchErr } = await auth.admin.rpc(
      "match_documents",
      {
        query_embedding: toPgVectorLiteral(embedding),
        match_threshold: 0.15,
        match_count: 5,
        filter_type_id: null,
      }
    );
    const vectorSearchLatencyMs = Math.max(
      1,
      Math.round(performance.now() - tVecStart)
    );

    if (matchErr) {
      return NextResponse.json(
        { error: `Error ejecutando match_documents: ${matchErr.message}` },
        { status: 500 }
      );
    }

    const matchList = Array.isArray(matches)
      ? (matches as Array<{ similarity?: number }>)
      : [];
    const topSim =
      matchList.length > 0 && typeof matchList[0]?.similarity === "number"
        ? Math.round(matchList[0].similarity * 100)
        : null;

    const totalRecoveryMs = embeddingLatencyMs + vectorSearchLatencyMs;

    const record: TechnicalBenchmarkRecord = {
      id: randomUUID(),
      executedAt: new Date().toISOString(),
      executedBy: callerRes.data?.full_name || "Rector / Administrador",
      query,
      dbLatencyMs,
      embeddingLatencyMs,
      vectorSearchLatencyMs,
      totalRecoveryMs,
      resultsFound: matchList.length,
      topSimilarityPct: topSim,
      avgConfidencePct,
      vectorCoveragePct,
      totalDocuments,
    };

    const store = await readEvaluationStore();
    store.benchmarks = [record, ...store.benchmarks].slice(0, 100);
    await writeEvaluationStore(store);

    return NextResponse.json({ ok: true, benchmark: record });
  } catch (err) {
    const message =
      err instanceof Error
        ? err.message
        : "No se pudo completar el benchmark técnico.";
    return NextResponse.json({ error: message }, { status: 502 });
  }
}

export async function DELETE(request: NextRequest) {
  const auth = await verifyRectorApiCaller();
  if (!auth.ok) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }

  const id = request.nextUrl.searchParams.get("id")?.trim();
  if (!id) {
    return NextResponse.json(
      { error: "Falta el identificador del benchmark a eliminar." },
      { status: 400 }
    );
  }

  const store = await readEvaluationStore();
  store.benchmarks = store.benchmarks.filter((b) => b.id !== id);
  await writeEvaluationStore(store);

  return NextResponse.json({ ok: true });
}
