import "server-only";
import { createAdminClient } from "@/lib/supabase/admin";
import type { UserRole } from "@/lib/roles";

const STORAGE_BUCKET = "documentos";
const EVALUATION_STORE_PATH = "_system/prototype-evaluation-store.json";

export interface TechnicalBenchmarkRecord {
  id: string;
  executedAt: string;
  executedBy: string;
  query: string;
  dbLatencyMs: number;
  embeddingLatencyMs: number;
  vectorSearchLatencyMs: number;
  totalRecoveryMs: number;
  resultsFound: number;
  topSimilarityPct: number | null;
  avgConfidencePct: number | null;
  vectorCoveragePct: number;
  totalDocuments: number;
}

export interface SatisfactionSurveyRecord {
  id: string;
  submittedAt: string;
  evaluatorName: string;
  evaluatorRole: UserRole;
  usability: number; // 1-5: Facilidad de uso e interfaz
  searchSpeed: number; // 1-5: Rapidez de búsqueda y recuperación
  aiAccuracy: number; // 1-5: Precisión de clasificación automática IA
  metadataQuality: number; // 1-5: Utilidad de metadatos extraídos PLN
  securityTrust: number; // 1-5: Seguridad, roles y trazabilidad
  traditionalMinutes: number; // Tiempo estimado búsqueda manual (min)
  overallScore: number; // Promedio 1.0 - 5.0
  comments: string;
}

export interface EvaluationStorePayload {
  benchmarks: TechnicalBenchmarkRecord[];
  surveys: SatisfactionSurveyRecord[];
}

export async function readEvaluationStore(): Promise<EvaluationStorePayload> {
  const admin = createAdminClient();
  const { data, error } = await admin.storage
    .from(STORAGE_BUCKET)
    .download(EVALUATION_STORE_PATH);

  if (error || !data) {
    return { benchmarks: [], surveys: [] };
  }

  try {
    const text = await data.text();
    const parsed = JSON.parse(text) as Partial<EvaluationStorePayload>;
    return {
      benchmarks: Array.isArray(parsed.benchmarks) ? parsed.benchmarks : [],
      surveys: Array.isArray(parsed.surveys) ? parsed.surveys : [],
    };
  } catch {
    return { benchmarks: [], surveys: [] };
  }
}

export async function writeEvaluationStore(
  payload: EvaluationStorePayload
): Promise<void> {
  const admin = createAdminClient();
  const buffer = Buffer.from(JSON.stringify(payload, null, 2), "utf8");

  const { error } = await admin.storage
    .from(STORAGE_BUCKET)
    .upload(EVALUATION_STORE_PATH, buffer, {
      contentType: "application/json",
      upsert: true,
    });

  if (error) {
    throw new Error(
      `No se pudo guardar el registro de evaluación en Supabase Storage: ${error.message}`
    );
  }
}

export interface EvaluationSummaryStats {
  totalBenchmarks: number;
  avgRecoveryMs: number | null;
  avgDbLatencyMs: number | null;
  avgEmbeddingMs: number | null;
  avgVectorSearchMs: number | null;
  avgAuditSearchMs: number | null;
  avgAuditUploadMs: number | null;
  avgClassificationConfidencePct: number | null;
  vectorCoveragePct: number;
  totalDocuments: number;
  totalChunks: number;
  totalSurveys: number;
  avgSatisfactionScore: number | null; // sobre 5.0
  satisfactionPct: number | null; // 0 - 100
  avgTraditionalMinutes: number;
  timeReductionPct: number | null;
  dimensionAverages: {
    usability: number;
    searchSpeed: number;
    aiAccuracy: number;
    metadataQuality: number;
    securityTrust: number;
  };
}

export async function getEvaluationOverview(): Promise<{
  store: EvaluationStorePayload;
  stats: EvaluationSummaryStats;
}> {
  const admin = createAdminClient();
  const [store, docsRes, vectorsRes, logsRes] = await Promise.all([
    readEvaluationStore(),
    admin.from("documents").select("id, confidence_score"),
    admin.from("document_vectors").select("document_id"),
    admin
      .from("audit_logs")
      .select("action, details")
      .in("action", ["SEARCH", "UPLOAD"])
      .order("created_at", { ascending: false })
      .limit(300),
  ]);

  const docs = docsRes.data ?? [];
  const vectors = vectorsRes.data ?? [];
  const logs = logsRes.data ?? [];

  const totalDocuments = docs.length;
  const totalChunks = vectors.length;
  const vectorizedIds = new Set(vectors.map((v) => v.document_id));
  const vectorizedDocs = docs.filter((d) => vectorizedIds.has(d.id)).length;
  const vectorCoveragePct =
    totalDocuments > 0
      ? Math.round((vectorizedDocs / totalDocuments) * 100)
      : 100;

  const confs = docs
    .map((d) => d.confidence_score)
    .filter((v): v is number => typeof v === "number" && Number.isFinite(v));
  const avgClassificationConfidencePct =
    confs.length > 0
      ? Math.round((confs.reduce((a, b) => a + b, 0) / confs.length) * 100)
      : null;

  const searchLats: number[] = [];
  const uploadLats: number[] = [];
  for (const log of logs) {
    const details = (log.details as Record<string, unknown> | null) ?? {};
    if (log.action === "SEARCH") {
      const ms = Number(details.latency_ms);
      if (Number.isFinite(ms) && ms > 0) searchLats.push(ms);
    } else if (log.action === "UPLOAD") {
      const ms = Number(details.processing_ms);
      if (Number.isFinite(ms) && ms > 0) uploadLats.push(ms);
    }
  }

  const avg = (arr: number[]): number | null =>
    arr.length > 0
      ? Math.round(arr.reduce((a, b) => a + b, 0) / arr.length)
      : null;

  const benchmarks = store.benchmarks;
  const avgRecoveryMs = avg(benchmarks.map((b) => b.totalRecoveryMs));
  const avgDbLatencyMs = avg(benchmarks.map((b) => b.dbLatencyMs));
  const avgEmbeddingMs = avg(benchmarks.map((b) => b.embeddingLatencyMs));
  const avgVectorSearchMs = avg(benchmarks.map((b) => b.vectorSearchLatencyMs));
  const avgAuditSearchMs = avg(searchLats);
  const avgAuditUploadMs = avg(uploadLats);

  const surveys = store.surveys;
  const totalSurveys = surveys.length;
  const avgFloat = (arr: number[]): number =>
    arr.length > 0
      ? Number((arr.reduce((a, b) => a + b, 0) / arr.length).toFixed(2))
      : 0;

  const dimensionAverages = {
    usability: avgFloat(surveys.map((s) => s.usability)),
    searchSpeed: avgFloat(surveys.map((s) => s.searchSpeed)),
    aiAccuracy: avgFloat(surveys.map((s) => s.aiAccuracy)),
    metadataQuality: avgFloat(surveys.map((s) => s.metadataQuality)),
    securityTrust: avgFloat(surveys.map((s) => s.securityTrust)),
  };

  const avgSatisfactionScore =
    totalSurveys > 0 ? avgFloat(surveys.map((s) => s.overallScore)) : null;
  const satisfactionPct =
    avgSatisfactionScore !== null
      ? Math.round((avgSatisfactionScore / 5) * 100)
      : null;

  const avgTraditionalMinutes =
    totalSurveys > 0
      ? Number(
          (
            surveys.reduce((a, s) => a + (Number(s.traditionalMinutes) || 15), 0) /
            totalSurveys
          ).toFixed(1)
        )
      : 15;

  const referenceRecoveryMs = avgRecoveryMs ?? avgAuditSearchMs;
  const timeReductionPct =
    referenceRecoveryMs !== null && avgTraditionalMinutes > 0
      ? Number(
          Math.max(
            0,
            Math.min(
              99.9,
              ((avgTraditionalMinutes * 60_000 - referenceRecoveryMs) /
                (avgTraditionalMinutes * 60_000)) *
                100
            )
          ).toFixed(2)
        )
      : null;

  return {
    store,
    stats: {
      totalBenchmarks: benchmarks.length,
      avgRecoveryMs,
      avgDbLatencyMs,
      avgEmbeddingMs,
      avgVectorSearchMs,
      avgAuditSearchMs,
      avgAuditUploadMs,
      avgClassificationConfidencePct,
      vectorCoveragePct,
      totalDocuments,
      totalChunks,
      totalSurveys,
      avgSatisfactionScore,
      satisfactionPct,
      avgTraditionalMinutes,
      timeReductionPct,
      dimensionAverages,
    },
  };
}
