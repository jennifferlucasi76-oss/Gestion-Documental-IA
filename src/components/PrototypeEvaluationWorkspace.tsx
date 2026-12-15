"use client";

import { useState, type FormEvent } from "react";
import {
  Activity,
  AlertTriangle,
  CheckCircle2,
  ClipboardCheck,
  Clock,
  Cpu,
  Download,
  Gauge,
  Loader2,
  Play,
  Sparkles,
  Star,
  Trash2,
  UserCheck,
} from "lucide-react";
import type {
  EvaluationSummaryStats,
  SatisfactionSurveyRecord,
  TechnicalBenchmarkRecord,
} from "@/lib/evaluation-store";
import {
  EXCEL_ROLE_LABELS,
  SHOW_COORDINADOR_ROLE,
  type UserRole,
} from "@/lib/roles";

const LIKERT_CRITERIA: Array<{
  key: "usability" | "searchSpeed" | "aiAccuracy" | "metadataQuality" | "securityTrust";
  label: string;
  description: string;
}> = [
  {
    key: "usability",
    label: "Facilidad de uso e interfaz",
    description: "Claridad visual, navegación intuitiva y curva de aprendizaje.",
  },
  {
    key: "searchSpeed",
    label: "Velocidad de búsqueda y recuperación",
    description: "Rapidez para localizar documentos mediante lenguaje natural.",
  },
  {
    key: "aiAccuracy",
    label: "Precisión de clasificación IA",
    description: "Exactitud al identificar categorías documentales automáticamente.",
  },
  {
    key: "metadataQuality",
    label: "Utilidad de metadatos PLN",
    description: "Calidad de resúmenes, dependencias, autores y palabras clave.",
  },
  {
    key: "securityTrust",
    label: "Seguridad, roles y trazabilidad",
    description: "Confianza en el control de acceso RLS, SHA-256 y bitácora.",
  },
];

const LIKERT_LABELS: Record<number, string> = {
  1: "Muy bajo",
  2: "Bajo",
  3: "Regular",
  4: "Alto",
  5: "Excelente",
};

function formatDateTime(iso: string): string {
  try {
    return new Intl.DateTimeFormat("es-EC", {
      timeZone: "America/Guayaquil",
      day: "2-digit",
      month: "short",
      year: "numeric",
      hour: "2-digit",
      minute: "2-digit",
    }).format(new Date(iso));
  } catch {
    return iso;
  }
}

function recomputeStats(
  base: EvaluationSummaryStats,
  benchmarks: TechnicalBenchmarkRecord[],
  surveys: SatisfactionSurveyRecord[]
): EvaluationSummaryStats {
  const avgInt = (arr: number[]): number | null =>
    arr.length > 0
      ? Math.round(arr.reduce((a, b) => a + b, 0) / arr.length)
      : null;

  const avgFloat = (arr: number[]): number =>
    arr.length > 0
      ? Number((arr.reduce((a, b) => a + b, 0) / arr.length).toFixed(2))
      : 0;

  const avgRecoveryMs = avgInt(benchmarks.map((b) => b.totalRecoveryMs));
  const avgDbLatencyMs = avgInt(benchmarks.map((b) => b.dbLatencyMs));
  const avgEmbeddingMs = avgInt(benchmarks.map((b) => b.embeddingLatencyMs));
  const avgVectorSearchMs = avgInt(
    benchmarks.map((b) => b.vectorSearchLatencyMs)
  );

  const totalSurveys = surveys.length;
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

  const refMs = avgRecoveryMs ?? base.avgAuditSearchMs;
  const timeReductionPct =
    refMs !== null && avgTraditionalMinutes > 0
      ? Number(
          Math.max(
            0,
            Math.min(
              99.9,
              ((avgTraditionalMinutes * 60_000 - refMs) /
                (avgTraditionalMinutes * 60_000)) *
                100
            )
          ).toFixed(2)
        )
      : null;

  return {
    ...base,
    totalBenchmarks: benchmarks.length,
    avgRecoveryMs,
    avgDbLatencyMs,
    avgEmbeddingMs,
    avgVectorSearchMs,
    totalSurveys,
    avgSatisfactionScore,
    satisfactionPct,
    avgTraditionalMinutes,
    timeReductionPct,
    dimensionAverages,
  };
}

export function PrototypeEvaluationWorkspace({
  initialStats,
  initialBenchmarks,
  initialSurveys,
  aiConfigured,
}: {
  initialStats: EvaluationSummaryStats;
  initialBenchmarks: TechnicalBenchmarkRecord[];
  initialSurveys: SatisfactionSurveyRecord[];
  aiConfigured: boolean;
}) {
  const [activeTab, setActiveTab] = useState<"tecnico" | "satisfaccion">(
    "tecnico"
  );
  const [benchmarks, setBenchmarks] =
    useState<TechnicalBenchmarkRecord[]>(initialBenchmarks);
  const [surveys, setSurveys] =
    useState<SatisfactionSurveyRecord[]>(initialSurveys);

  // Estado Benchmark en Vivo
  const [benchQuery, setBenchQuery] = useState(
    "resoluciones, actas y circulares académicas de la unidad educativa"
  );
  const [runningBench, setRunningBench] = useState(false);
  const [benchError, setBenchError] = useState<string | null>(null);
  const [lastBench, setLastBench] = useState<TechnicalBenchmarkRecord | null>(
    initialBenchmarks[0] ?? null
  );
  const [deletingBenchId, setDeletingBenchId] = useState<string | null>(null);

  // Estado Encuesta de Satisfacción
  const [evaluatorName, setEvaluatorName] = useState("");
  const [evaluatorRole, setEvaluatorRole] = useState<UserRole>("docente");
  const [traditionalMinutes, setTraditionalMinutes] = useState("15");
  const [scores, setScores] = useState({
    usability: 5,
    searchSpeed: 5,
    aiAccuracy: 5,
    metadataQuality: 4,
    securityTrust: 5,
  });
  const [comments, setComments] = useState("");
  const [submittingSurvey, setSubmittingSurvey] = useState(false);
  const [surveyError, setSurveyError] = useState<string | null>(null);
  const [surveySuccess, setSurveySuccess] = useState<string | null>(null);
  const [deletingSurveyId, setDeletingSurveyId] = useState<string | null>(null);

  const stats = recomputeStats(initialStats, benchmarks, surveys);

  async function handleRunBenchmark(e: FormEvent) {
    e.preventDefault();
    setRunningBench(true);
    setBenchError(null);
    try {
      const res = await fetch("/api/admin/evaluation/benchmark", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ query: benchQuery }),
      });
      const payload = (await res.json()) as {
        ok?: boolean;
        benchmark?: TechnicalBenchmarkRecord;
        error?: string;
      };
      if (!res.ok || !payload.benchmark) {
        setBenchError(
          payload.error || "No se pudo ejecutar el benchmark técnico."
        );
      } else {
        setLastBench(payload.benchmark);
        setBenchmarks((prev) => [payload.benchmark!, ...prev]);
      }
    } catch {
      setBenchError("Error de red al ejecutar la prueba de rendimiento.");
    } finally {
      setRunningBench(false);
    }
  }

  async function handleDeleteBenchmark(id: string) {
    setDeletingBenchId(id);
    try {
      const res = await fetch(
        `/api/admin/evaluation/benchmark?id=${encodeURIComponent(id)}`,
        { method: "DELETE" }
      );
      if (res.ok) {
        setBenchmarks((prev) => prev.filter((b) => b.id !== id));
        if (lastBench?.id === id) setLastBench(null);
      }
    } finally {
      setDeletingBenchId(null);
    }
  }

  async function handleSubmitSurvey(e: FormEvent) {
    e.preventDefault();
    setSubmittingSurvey(true);
    setSurveyError(null);
    setSurveySuccess(null);
    try {
      const res = await fetch("/api/admin/evaluation/surveys", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          evaluatorName,
          evaluatorRole,
          traditionalMinutes: Number(traditionalMinutes) || 15,
          ...scores,
          comments,
        }),
      });
      const payload = (await res.json()) as {
        ok?: boolean;
        survey?: SatisfactionSurveyRecord;
        error?: string;
      };
      if (!res.ok || !payload.survey) {
        setSurveyError(
          payload.error || "No se pudo registrar la evaluación del usuario."
        );
      } else {
        setSurveys((prev) => [payload.survey!, ...prev]);
        setEvaluatorName("");
        setComments("");
        setSurveySuccess(
          `Evaluación de ${payload.survey.evaluatorName} registrada (${payload.survey.overallScore}/5.0).`
        );
      }
    } catch {
      setSurveyError("Error de conexión al guardar la evaluación.");
    } finally {
      setSubmittingSurvey(false);
    }
  }

  async function handleDeleteSurvey(id: string) {
    setDeletingSurveyId(id);
    try {
      const res = await fetch(
        `/api/admin/evaluation/surveys?id=${encodeURIComponent(id)}`,
        { method: "DELETE" }
      );
      if (res.ok) {
        setSurveys((prev) => prev.filter((s) => s.id !== id));
      }
    } finally {
      setDeletingSurveyId(null);
    }
  }

  const effectiveRecoveryMs = stats.avgRecoveryMs ?? stats.avgAuditSearchMs;

  return (
    <div className="space-y-6">
      {/* Encabezado Evaluación de Efectividad */}
      <section className="relative overflow-hidden rounded-3xl border border-ue-border bg-white p-6 shadow-sm">
        <div className="absolute inset-y-0 left-0 w-1.5 bg-gradient-to-b from-ue-gold via-ue-crimson to-ue-crimson-deep" />
        <div className="flex flex-col justify-between gap-4 pl-2 lg:flex-row lg:items-center">
          <div>
            <p className="text-xs font-semibold uppercase tracking-wider text-ue-crimson">
              Objetivo Específico 5 • Validación de Efectividad
            </p>
            <h2 className="mt-1 text-xl font-bold tracking-tight text-foreground sm:text-2xl">
              Evaluación Integral del Prototipo SGDI-IA
            </h2>
            <p className="mt-1 max-w-2xl text-sm text-foreground/65">
              Medición objetiva en dos dimensiones: <strong>Rendimiento Técnico</strong>{" "}
              (latencia real PostgreSQL, OpenAI 768D y pgvector HNSW) y{" "}
              <strong>Satisfacción del Usuario</strong> (escala Likert 1–5 por rol).
            </p>
          </div>

          <a
            href="/api/admin/evaluation/export"
            className="inline-flex shrink-0 items-center gap-2 rounded-xl bg-ue-crimson px-4 py-2.5 text-xs font-bold text-white shadow-sm shadow-ue-crimson/20 transition hover:bg-ue-crimson-dark"
          >
            <Download className="h-4 w-4 text-ue-gold" />
            Exportar Informe Excel (.xlsx)
          </a>
        </div>
      </section>

      {/* 4 KPIs Consolidados de Ambas Dimensiones */}
      <section className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <div className="rounded-2xl border border-ue-border bg-white p-5 shadow-sm">
          <div className="flex items-center justify-between">
            <p className="text-xs font-semibold text-foreground/65">
              Recuperación Semántica
            </p>
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-ue-crimson-soft text-ue-crimson">
              <Gauge className="h-4 w-4" />
            </div>
          </div>
          <p className="mt-3 text-3xl font-extrabold tracking-tight text-ue-crimson">
            {effectiveRecoveryMs !== null
              ? `${(effectiveRecoveryMs / 1000).toFixed(2)} s`
              : "—"}
          </p>
          <p className="mt-1 text-xs text-ue-gray">
            {effectiveRecoveryMs !== null
              ? `${effectiveRecoveryMs} ms promedio (${stats.totalBenchmarks} pruebas)`
              : "Ejecuta tu primer benchmark en vivo"}
          </p>
        </div>

        <div className="rounded-2xl border border-ue-border bg-white p-5 shadow-sm">
          <div className="flex items-center justify-between">
            <p className="text-xs font-semibold text-foreground/65">
              Precisión IA y Vectores
            </p>
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-emerald-50 text-emerald-700">
              <Cpu className="h-4 w-4" />
            </div>
          </div>
          <p className="mt-3 text-3xl font-extrabold tracking-tight text-emerald-700">
            {stats.avgClassificationConfidencePct !== null
              ? `${stats.avgClassificationConfidencePct}%`
              : "—"}
          </p>
          <p className="mt-1 text-xs text-ue-gray">
            Cobertura pgvector: {stats.vectorCoveragePct}% ({stats.totalChunks}{" "}
            chunks)
          </p>
        </div>

        <div className="rounded-2xl border border-ue-border bg-white p-5 shadow-sm">
          <div className="flex items-center justify-between">
            <p className="text-xs font-semibold text-foreground/65">
              Ahorro de Tiempo vs. Manual
            </p>
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-blue-50 text-blue-700">
              <Clock className="h-4 w-4" />
            </div>
          </div>
          <p className="mt-3 text-3xl font-extrabold tracking-tight text-blue-700">
            {stats.timeReductionPct !== null
              ? `${stats.timeReductionPct}%`
              : "—"}
          </p>
          <p className="mt-1 text-xs text-ue-gray">
            Frente a {stats.avgTraditionalMinutes} min en archivo físico/manual
          </p>
        </div>

        <div className="rounded-2xl border border-ue-border bg-white p-5 shadow-sm">
          <div className="flex items-center justify-between">
            <p className="text-xs font-semibold text-foreground/65">
              Satisfacción del Usuario
            </p>
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-ue-gold-soft text-[#7A5900]">
              <Star className="h-4 w-4" />
            </div>
          </div>
          <p className="mt-3 text-3xl font-extrabold tracking-tight text-foreground">
            {stats.avgSatisfactionScore !== null
              ? `${stats.avgSatisfactionScore} / 5`
              : "—"}
          </p>
          <p className="mt-1 text-xs text-ue-gray">
            {stats.satisfactionPct !== null
              ? `${stats.satisfactionPct}% aprobación (${stats.totalSurveys} encuestas)`
              : "Aún sin encuestas registradas"}
          </p>
        </div>
      </section>

      {/* Selector de Dimensiones */}
      <div className="inline-flex rounded-2xl border border-ue-border bg-white p-1.5 shadow-sm">
        <button
          type="button"
          onClick={() => setActiveTab("tecnico")}
          className={`inline-flex items-center gap-2 rounded-xl px-4 py-2 text-xs font-bold transition ${
            activeTab === "tecnico"
              ? "bg-ue-crimson text-white shadow-sm"
              : "text-foreground/70 hover:bg-ue-crimson-soft/60 hover:text-ue-crimson"
          }`}
        >
          <Activity
            className={`h-4 w-4 ${
              activeTab === "tecnico" ? "text-ue-gold" : "text-ue-crimson/70"
            }`}
          />
          Dimensión 1: Rendimiento Técnico ({stats.totalBenchmarks})
        </button>

        <button
          type="button"
          onClick={() => setActiveTab("satisfaccion")}
          className={`inline-flex items-center gap-2 rounded-xl px-4 py-2 text-xs font-bold transition ${
            activeTab === "satisfaccion"
              ? "bg-ue-crimson text-white shadow-sm"
              : "text-foreground/70 hover:bg-ue-crimson-soft/60 hover:text-ue-crimson"
          }`}
        >
          <UserCheck
            className={`h-4 w-4 ${
              activeTab === "satisfaccion"
                ? "text-ue-gold"
                : "text-ue-crimson/70"
            }`}
          />
          Dimensión 2: Satisfacción del Usuario ({stats.totalSurveys})
        </button>
      </div>

      {/* =================================================================== */}
      {/* DIMENSIÓN 1: RENDIMIENTO TÉCNICO                                     */}
      {/* =================================================================== */}
      {activeTab === "tecnico" && (
        <div className="space-y-6">
          <div className="grid gap-5 lg:grid-cols-12">
            {/* Panel de Benchmark en Vivo */}
            <div className="rounded-3xl border border-ue-border bg-white p-6 shadow-sm lg:col-span-7">
              <div className="flex items-center gap-2.5">
                <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-ue-crimson text-ue-gold">
                  <Sparkles className="h-5 w-5" />
                </div>
                <div>
                  <h3 className="text-base font-bold text-foreground">
                    Ejecutar Benchmark Técnico en Vivo
                  </h3>
                  <p className="text-xs text-foreground/60">
                    Mide en tiempo real PostgreSQL, Embedding OpenAI 768D y
                    búsqueda vectorial pgvector HNSW
                  </p>
                </div>
              </div>

              <form onSubmit={handleRunBenchmark} className="mt-4 space-y-3">
                <div>
                  <label className="block text-xs font-semibold text-foreground/75">
                    Consulta en lenguaje natural para medir recuperación
                  </label>
                  <input
                    type="text"
                    value={benchQuery}
                    onChange={(e) => setBenchQuery(e.target.value)}
                    required
                    minLength={3}
                    placeholder="Ej.: resoluciones académicas o actas de junta de área..."
                    className="mt-1.5 w-full rounded-xl border border-ue-border bg-background px-3.5 py-2.5 text-sm text-foreground outline-none transition focus:border-ue-crimson focus:ring-2 focus:ring-ue-crimson/15"
                  />
                </div>

                {benchError && (
                  <div className="flex items-start gap-2 rounded-xl border border-ue-crimson/30 bg-ue-crimson-soft/60 p-3 text-xs text-ue-crimson-deep">
                    <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-ue-crimson" />
                    <span>{benchError}</span>
                  </div>
                )}

                <button
                  type="submit"
                  disabled={runningBench || !aiConfigured}
                  className="inline-flex items-center gap-2 rounded-xl bg-ue-crimson px-4 py-2.5 text-xs font-bold text-white shadow-sm transition hover:bg-ue-crimson-dark disabled:cursor-not-allowed disabled:opacity-60"
                >
                  {runningBench ? (
                    <Loader2 className="h-4 w-4 animate-spin text-ue-gold" />
                  ) : (
                    <Play className="h-4 w-4 text-ue-gold" />
                  )}
                  {runningBench
                    ? "Ejecutando prueba en vivo..."
                    : "Ejecutar Prueba de Rendimiento"}
                </button>
              </form>

              {lastBench && (
                <div className="mt-5 rounded-2xl border border-emerald-600/20 bg-emerald-50/50 p-4">
                  <div className="flex items-center justify-between gap-2 text-xs">
                    <span className="flex items-center gap-1.5 font-bold text-emerald-900">
                      <CheckCircle2 className="h-4 w-4 text-emerald-600" />
                      Última medición registrada
                    </span>
                    <span className="font-mono text-[11px] text-emerald-800/80">
                      {formatDateTime(lastBench.executedAt)}
                    </span>
                  </div>

                  <div className="mt-3 grid grid-cols-2 gap-2.5 sm:grid-cols-4">
                    <div className="rounded-xl bg-white p-2.5 text-center ring-1 ring-emerald-600/15">
                      <p className="text-[10px] font-semibold uppercase text-ue-gray">
                        BD Relacional
                      </p>
                      <p className="mt-0.5 font-mono text-sm font-extrabold text-foreground">
                        {lastBench.dbLatencyMs} ms
                      </p>
                    </div>
                    <div className="rounded-xl bg-white p-2.5 text-center ring-1 ring-emerald-600/15">
                      <p className="text-[10px] font-semibold uppercase text-ue-gray">
                        OpenAI 768D
                      </p>
                      <p className="mt-0.5 font-mono text-sm font-extrabold text-foreground">
                        {lastBench.embeddingLatencyMs} ms
                      </p>
                    </div>
                    <div className="rounded-xl bg-white p-2.5 text-center ring-1 ring-emerald-600/15">
                      <p className="text-[10px] font-semibold uppercase text-ue-gray">
                        pgvector HNSW
                      </p>
                      <p className="mt-0.5 font-mono text-sm font-extrabold text-foreground">
                        {lastBench.vectorSearchLatencyMs} ms
                      </p>
                    </div>
                    <div className="rounded-xl bg-ue-crimson p-2.5 text-center text-white">
                      <p className="text-[10px] font-semibold uppercase text-ue-gold">
                        Total Recup.
                      </p>
                      <p className="mt-0.5 font-mono text-sm font-extrabold">
                        {lastBench.totalRecoveryMs} ms
                      </p>
                    </div>
                  </div>
                </div>
              )}
            </div>

            {/* Matriz Comparativa Tradicional vs Prototipo SGDI-IA */}
            <div className="rounded-3xl border border-ue-border bg-white p-6 shadow-sm lg:col-span-5">
              <div className="flex items-center gap-2.5">
                <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-ue-gold-soft text-[#7A5900]">
                  <ClipboardCheck className="h-5 w-5" />
                </div>
                <div>
                  <h3 className="text-base font-bold text-foreground">
                    Comparativa: Manual vs. SGDI-IA
                  </h3>
                  <p className="text-xs text-foreground/60">
                    Indicadores clave para validación de tesis
                  </p>
                </div>
              </div>

              <div className="mt-4 space-y-3 text-xs">
                <div className="rounded-2xl border border-ue-border bg-background/70 p-3.5">
                  <p className="font-bold text-foreground">
                    Tiempo de búsqueda de un documento
                  </p>
                  <div className="mt-2 flex items-center justify-between">
                    <span className="text-ue-gray">
                      Manual: ~{stats.avgTraditionalMinutes} min
                    </span>
                    <span className="font-mono font-bold text-emerald-700">
                      SGDI-IA:{" "}
                      {effectiveRecoveryMs !== null
                        ? `${(effectiveRecoveryMs / 1000).toFixed(2)} s`
                        : "< 2 s"}
                    </span>
                  </div>
                </div>

                <div className="rounded-2xl border border-ue-border bg-background/70 p-3.5">
                  <p className="font-bold text-foreground">
                    Clasificación y extracción de metadatos
                  </p>
                  <div className="mt-2 flex items-center justify-between">
                    <span className="text-ue-gray">Manual: Propenso a error</span>
                    <span className="font-mono font-bold text-ue-crimson">
                      IA PLN:{" "}
                      {stats.avgClassificationConfidencePct !== null
                        ? `${stats.avgClassificationConfidencePct}% confianza`
                        : "Automática"}
                    </span>
                  </div>
                </div>

                <div className="rounded-2xl border border-ue-border bg-background/70 p-3.5">
                  <p className="font-bold text-foreground">
                    Tiempo promedio de ingesta completa (PDF/DOCX)
                  </p>
                  <div className="mt-2 flex items-center justify-between">
                    <span className="text-ue-gray">Catalogación + Hash + Vectores</span>
                    <span className="font-mono font-bold text-foreground">
                      {stats.avgAuditUploadMs !== null
                        ? `${(stats.avgAuditUploadMs / 1000).toFixed(2)} s`
                        : "Sin ingesta aún"}
                    </span>
                  </div>
                </div>

                <div className="rounded-2xl border border-ue-border bg-background/70 p-3.5">
                  <p className="font-bold text-foreground">
                    Integridad y control de acceso
                  </p>
                  <div className="mt-2 flex items-center justify-between">
                    <span className="text-ue-gray">Carpetas compartidas</span>
                    <span className="font-bold text-emerald-700">
                      SHA-256 + RLS 4 roles
                    </span>
                  </div>
                </div>
              </div>
            </div>
          </div>

          {/* Tabla Historial de Benchmarks */}
          <div className="rounded-3xl border border-ue-border bg-white p-6 shadow-sm">
            <div className="flex items-center justify-between gap-2">
              <div>
                <h3 className="text-base font-bold text-foreground">
                  Historial de Benchmarks Técnicos ({benchmarks.length})
                </h3>
                <p className="text-xs text-foreground/60">
                  Registros persistentes exportables a Excel para el capítulo de
                  resultados
                </p>
              </div>
            </div>

            <div className="mt-4 max-h-[300px] overflow-y-auto overflow-x-auto pr-1">
              <table className="w-full text-left text-xs">
                <thead className="sticky top-0 z-10 bg-white">
                  <tr className="border-b border-ue-border uppercase tracking-wider text-ue-gray">
                    <th className="py-2.5 pr-3 font-semibold">Fecha</th>
                    <th className="py-2.5 pr-3 font-semibold">Consulta</th>
                    <th className="py-2.5 pr-3 font-semibold">BD</th>
                    <th className="py-2.5 pr-3 font-semibold">OpenAI</th>
                    <th className="py-2.5 pr-3 font-semibold">pgvector</th>
                    <th className="py-2.5 pr-3 font-semibold">Total</th>
                    <th className="py-2.5 pr-3 font-semibold">Coinc.</th>
                    <th className="py-2.5 text-right font-semibold">Acción</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-ue-border/60">
                  {benchmarks.length === 0 ? (
                    <tr>
                      <td
                        colSpan={8}
                        className="py-8 text-center text-sm text-ue-gray"
                      >
                        Aún no se han ejecutado benchmarks técnicos. Haz clic en{" "}
                        <strong>Ejecutar Prueba de Rendimiento</strong> arriba.
                      </td>
                    </tr>
                  ) : (
                    benchmarks.map((b) => (
                      <tr key={b.id} className="hover:bg-ue-crimson-soft/15">
                        <td className="py-2.5 pr-3 whitespace-nowrap font-mono text-[11px] text-ue-gray">
                          {formatDateTime(b.executedAt)}
                        </td>
                        <td className="py-2.5 pr-3 max-w-xs truncate font-medium text-foreground">
                          {b.query}
                        </td>
                        <td className="py-2.5 pr-3 font-mono">
                          {b.dbLatencyMs} ms
                        </td>
                        <td className="py-2.5 pr-3 font-mono">
                          {b.embeddingLatencyMs} ms
                        </td>
                        <td className="py-2.5 pr-3 font-mono">
                          {b.vectorSearchLatencyMs} ms
                        </td>
                        <td className="py-2.5 pr-3 font-mono font-bold text-ue-crimson">
                          {b.totalRecoveryMs} ms
                        </td>
                        <td className="py-2.5 pr-3 font-mono text-emerald-700">
                          {b.resultsFound}{" "}
                          {b.topSimilarityPct !== null
                            ? `(${b.topSimilarityPct}%)`
                            : ""}
                        </td>
                        <td className="py-2.5 text-right">
                          <button
                            type="button"
                            onClick={() => handleDeleteBenchmark(b.id)}
                            disabled={deletingBenchId === b.id}
                            title="Eliminar medición"
                            className="inline-flex items-center justify-center rounded-lg p-1.5 text-ue-gray transition hover:bg-ue-crimson-soft hover:text-ue-crimson disabled:opacity-50"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* =================================================================== */}
      {/* DIMENSIÓN 2: SATISFACCIÓN DEL USUARIO (ESCALA LIKERT)               */}
      {/* =================================================================== */}
      {activeTab === "satisfaccion" && (
        <div className="space-y-6">
          <div className="grid gap-5 lg:grid-cols-12">
            {/* Resumen por Criterio Likert */}
            <div className="rounded-3xl border border-ue-border bg-white p-6 shadow-sm lg:col-span-5">
              <div className="flex items-center justify-between">
                <div>
                  <h3 className="text-base font-bold text-foreground">
                    Resultados por Criterio (Escala 1–5)
                  </h3>
                  <p className="text-xs text-foreground/60">
                    Promedio acumulado de {stats.totalSurveys}{" "}
                    {stats.totalSurveys === 1
                      ? "evaluación registrada"
                      : "evaluaciones registradas"}
                  </p>
                </div>
                {stats.avgSatisfactionScore !== null && (
                  <span className="rounded-xl bg-ue-crimson px-3 py-1.5 font-mono text-sm font-extrabold text-ue-gold">
                    {stats.avgSatisfactionScore} / 5
                  </span>
                )}
              </div>

              <div className="mt-5 space-y-4">
                {LIKERT_CRITERIA.map((item) => {
                  const val = stats.dimensionAverages[item.key];
                  const pct = Math.round((val / 5) * 100);
                  return (
                    <div key={item.key}>
                      <div className="mb-1 flex items-center justify-between text-xs">
                        <span className="font-semibold text-foreground">
                          {item.label}
                        </span>
                        <span className="font-mono font-bold text-ue-crimson">
                          {val > 0 ? `${val.toFixed(2)} / 5.0` : "—"}
                        </span>
                      </div>
                      <div className="h-2.5 w-full overflow-hidden rounded-full bg-background ring-1 ring-ue-border/60">
                        <div
                          className="h-full rounded-full bg-gradient-to-r from-ue-crimson to-ue-gold transition-all"
                          style={{ width: `${pct}%` }}
                        />
                      </div>
                    </div>
                  );
                })}
              </div>

              <div className="mt-6 rounded-2xl border border-ue-border bg-background p-4 text-xs">
                <p className="font-bold text-foreground">
                  Escala de Valoración Institucional
                </p>
                <p className="mt-1 leading-relaxed text-foreground/70">
                  <strong>4.5 – 5.0:</strong> Excelente •{" "}
                  <strong>3.8 – 4.4:</strong> Muy Satisfactorio •{" "}
                  <strong>3.0 – 3.7:</strong> Aceptable •{" "}
                  <strong>&lt; 3.0:</strong> Requiere Mejoras.
                </p>
              </div>
            </div>

            {/* Formulario de Registro de Evaluación */}
            <div className="rounded-3xl border border-ue-border bg-white p-6 shadow-sm lg:col-span-7">
              <div className="flex items-center gap-2.5">
                <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-ue-crimson-soft text-ue-crimson">
                  <Star className="h-5 w-5" />
                </div>
                <div>
                  <h3 className="text-base font-bold text-foreground">
                    Registrar Encuesta de Satisfacción
                  </h3>
                  <p className="text-xs text-foreground/60">
                    Aplica el instrumento a docentes, secretaría, coordinadores y
                    directivos tras usar el prototipo
                  </p>
                </div>
              </div>

              <form onSubmit={handleSubmitSurvey} className="mt-4 space-y-4">
                <div className="grid gap-3 sm:grid-cols-3">
                  <div className="sm:col-span-1">
                    <label className="block text-xs font-semibold text-foreground/75">
                      Nombre del Evaluador *
                    </label>
                    <input
                      type="text"
                      value={evaluatorName}
                      onChange={(e) => setEvaluatorName(e.target.value)}
                      required
                      minLength={3}
                      placeholder="Ej.: Lic. María Torres"
                      className="mt-1 w-full rounded-xl border border-ue-border bg-background px-3 py-2 text-xs text-foreground outline-none focus:border-ue-crimson"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-foreground/75">
                      Rol Institucional *
                    </label>
                    <select
                      value={evaluatorRole}
                      onChange={(e) =>
                        setEvaluatorRole(e.target.value as UserRole)
                      }
                      className="mt-1 w-full rounded-xl border border-ue-border bg-background px-3 py-2 text-xs text-foreground outline-none focus:border-ue-crimson"
                    >
                      <option value="docente">Docente</option>
                      <option value="secretaria">Personal Administrativo</option>
                      {SHOW_COORDINADOR_ROLE && (
                        <option value="coordinador">Coordinador de Área</option>
                      )}
                      <option value="rector">Rector / Equipo Directivo</option>
                    </select>
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-foreground/75">
                      Búsqueda manual (min)
                    </label>
                    <input
                      type="number"
                      min={1}
                      max={240}
                      value={traditionalMinutes}
                      onChange={(e) => setTraditionalMinutes(e.target.value)}
                      className="mt-1 w-full rounded-xl border border-ue-border bg-background px-3 py-2 text-xs text-foreground outline-none focus:border-ue-crimson"
                    />
                  </div>
                </div>

                {/* Criterios Likert 1-5 */}
                <div className="space-y-2.5">
                  {LIKERT_CRITERIA.map((crit) => {
                    const currentVal = scores[crit.key];
                    return (
                      <div
                        key={crit.key}
                        className="flex flex-col justify-between gap-2 rounded-2xl border border-ue-border/80 bg-background/60 px-3.5 py-2.5 sm:flex-row sm:items-center"
                      >
                        <div className="min-w-0">
                          <p className="text-xs font-bold text-foreground">
                            {crit.label}
                          </p>
                          <p className="text-[11px] text-ue-gray">
                            {crit.description}
                          </p>
                        </div>

                        <div className="flex shrink-0 items-center gap-1">
                          {[1, 2, 3, 4, 5].map((n) => (
                            <button
                              key={n}
                              type="button"
                              title={LIKERT_LABELS[n]}
                              onClick={() =>
                                setScores((prev) => ({
                                  ...prev,
                                  [crit.key]: n,
                                }))
                              }
                              className={`h-8 w-8 rounded-lg text-xs font-bold transition ${
                                currentVal === n
                                  ? "bg-ue-crimson text-ue-gold shadow-sm"
                                  : "border border-ue-border bg-white text-foreground/70 hover:border-ue-crimson/40"
                              }`}
                            >
                              {n}
                            </button>
                          ))}
                        </div>
                      </div>
                    );
                  })}
                </div>

                <div>
                  <label className="block text-xs font-semibold text-foreground/75">
                    Observaciones o sugerencias (opcional)
                  </label>
                  <textarea
                    rows={2}
                    value={comments}
                    onChange={(e) => setComments(e.target.value)}
                    placeholder="Comentarios cualitativos del usuario sobre el prototipo..."
                    className="mt-1 w-full rounded-xl border border-ue-border bg-background px-3 py-2 text-xs text-foreground outline-none focus:border-ue-crimson"
                  />
                </div>

                {surveyError && (
                  <div className="flex items-start gap-2 rounded-xl border border-ue-crimson/30 bg-ue-crimson-soft/60 p-3 text-xs text-ue-crimson-deep">
                    <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-ue-crimson" />
                    <span>{surveyError}</span>
                  </div>
                )}

                {surveySuccess && (
                  <div className="flex items-start gap-2 rounded-xl border border-emerald-600/25 bg-emerald-50 p-3 text-xs text-emerald-800">
                    <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
                    <span>{surveySuccess}</span>
                  </div>
                )}

                <button
                  type="submit"
                  disabled={submittingSurvey}
                  className="inline-flex items-center gap-2 rounded-xl bg-ue-crimson px-5 py-2.5 text-xs font-bold text-white shadow-sm transition hover:bg-ue-crimson-dark disabled:opacity-60"
                >
                  {submittingSurvey && (
                    <Loader2 className="h-4 w-4 animate-spin text-ue-gold" />
                  )}
                  Guardar Evaluación de Satisfacción
                </button>
              </form>
            </div>
          </div>

          {/* Tabla de Evaluaciones Registradas */}
          <div className="rounded-3xl border border-ue-border bg-white p-6 shadow-sm">
            <h3 className="text-base font-bold text-foreground">
              Encuestas de Satisfacción Registradas ({surveys.length})
            </h3>
            <p className="text-xs text-foreground/60">
              Historial completo por evaluador con calificación promedio sobre 5.0
            </p>

            <div className="mt-4 max-h-[300px] overflow-y-auto overflow-x-auto pr-1">
              <table className="w-full text-left text-xs">
                <thead className="sticky top-0 z-10 bg-white">
                  <tr className="border-b border-ue-border uppercase tracking-wider text-ue-gray">
                    <th className="py-2.5 pr-3 font-semibold">Evaluador</th>
                    <th className="py-2.5 pr-3 font-semibold">Rol</th>
                    <th className="py-2.5 pr-2 font-semibold">U / V / IA / M / S</th>
                    <th className="py-2.5 pr-3 font-semibold">Promedio</th>
                    <th className="py-2.5 pr-3 font-semibold">Comentarios</th>
                    <th className="py-2.5 pr-3 font-semibold">Fecha</th>
                    <th className="py-2.5 text-right font-semibold">Acción</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-ue-border/60">
                  {surveys.length === 0 ? (
                    <tr>
                      <td
                        colSpan={7}
                        className="py-8 text-center text-sm text-ue-gray"
                      >
                        Aún no existen encuestas registradas. Completa el
                        formulario superior para agregar la primera evaluación.
                      </td>
                    </tr>
                  ) : (
                    surveys.map((s) => (
                      <tr key={s.id} className="hover:bg-ue-crimson-soft/15">
                        <td className="py-2.5 pr-3 font-semibold text-foreground">
                          {s.evaluatorName}
                        </td>
                        <td className="py-2.5 pr-3 whitespace-nowrap text-foreground/75">
                          {EXCEL_ROLE_LABELS[s.evaluatorRole] ?? s.evaluatorRole}
                        </td>
                        <td className="py-2.5 pr-2 font-mono text-[11px] text-foreground/80">
                          {s.usability} / {s.searchSpeed} / {s.aiAccuracy} /{" "}
                          {s.metadataQuality} / {s.securityTrust}
                        </td>
                        <td className="py-2.5 pr-3">
                          <span className="inline-flex rounded-full bg-emerald-50 px-2.5 py-0.5 font-mono font-bold text-emerald-700 border border-emerald-600/20">
                            {s.overallScore.toFixed(2)} / 5
                          </span>
                        </td>
                        <td className="py-2.5 pr-3 max-w-xs truncate text-foreground/75">
                          {s.comments || "—"}
                        </td>
                        <td className="py-2.5 pr-3 whitespace-nowrap font-mono text-[11px] text-ue-gray">
                          {formatDateTime(s.submittedAt)}
                        </td>
                        <td className="py-2.5 text-right">
                          <button
                            type="button"
                            onClick={() => handleDeleteSurvey(s.id)}
                            disabled={deletingSurveyId === s.id}
                            title="Eliminar encuesta"
                            className="inline-flex items-center justify-center rounded-lg p-1.5 text-ue-gray transition hover:bg-ue-crimson-soft hover:text-ue-crimson disabled:opacity-50"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
