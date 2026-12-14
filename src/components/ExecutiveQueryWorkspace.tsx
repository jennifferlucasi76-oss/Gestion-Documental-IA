"use client";

import { useState } from "react";
import {
  AlertTriangle,
  BarChart3,
  Building2,
  CheckCircle2,
  CopyCheck,
  Database,
  Download,
  FileText,
  HardDrive,
  Loader2,
  Lock,
  Sparkles,
  Tag,
  TrendingUp,
} from "lucide-react";
import type { ExecutiveAnalyticsData } from "@/lib/executive-analytics";
import type { ExecutiveAiReport } from "@/lib/ai";

const ACCESS_STYLE: Record<string, { label: string; badge: string; bar: string }> = {
  publico: {
    label: "Público",
    badge: "bg-emerald-50 text-emerald-700 border-emerald-600/20",
    bar: "bg-emerald-500",
  },
  interno: {
    label: "Interno",
    badge: "bg-ue-gold-soft text-[#7A5900] border-ue-gold-dark/25",
    bar: "bg-ue-gold-dark",
  },
  confidencial: {
    label: "Confidencial",
    badge: "bg-ue-crimson-soft text-ue-crimson border-ue-crimson/20",
    bar: "bg-ue-crimson",
  },
};

export function ExecutiveQueryWorkspace({
  data,
}: {
  data: ExecutiveAnalyticsData;
}) {
  const [aiReport, setAiReport] = useState<ExecutiveAiReport | null>(null);
  const [aiLoading, setAiLoading] = useState(false);
  const [aiError, setAiError] = useState<string | null>(null);

  async function handleGenerateAiReport() {
    setAiLoading(true);
    setAiError(null);
    try {
      const res = await fetch("/api/admin/executive/summary", {
        method: "POST",
      });
      const payload = (await res.json()) as {
        ok?: boolean;
        report?: ExecutiveAiReport;
        error?: string;
      };
      if (!res.ok || !payload.report) {
        setAiError(
          payload.error || "No se pudo generar el consolidado ejecutivo con IA."
        );
      } else {
        setAiReport(payload.report);
      }
    } catch {
      setAiError("Error de conexión al generar el resumen ejecutivo con IA.");
    } finally {
      setAiLoading(false);
    }
  }

  const maxCatCount = Math.max(1, ...data.byCategory.map((c) => c.count));
  const maxTrendVal = Math.max(
    1,
    ...data.monthlyTrend.flatMap((m) => [m.uploads, m.searches])
  );
  const totalAccess =
    data.byAccessLevel.publico +
    data.byAccessLevel.interno +
    data.byAccessLevel.confidencial;

  return (
    <div className="space-y-6">
      {/* Encabezado Gerencial + Acciones */}
      <section className="relative overflow-hidden rounded-3xl border border-ue-border bg-white p-6 shadow-sm">
        <div className="absolute inset-y-0 left-0 w-1.5 bg-gradient-to-b from-ue-gold via-ue-crimson to-ue-crimson-deep" />
        <div className="flex flex-col justify-between gap-4 pl-2 lg:flex-row lg:items-center">
          <div>
            <p className="text-xs font-semibold uppercase tracking-wider text-ue-crimson">
              Inteligencia Directiva • Actualizado {data.generatedAtLabel}
            </p>
            <h2 className="mt-1 text-xl font-bold tracking-tight text-foreground sm:text-2xl">
              Reportes Gerenciales y Consolidados Institucionales
            </h2>
            <p className="mt-1 max-w-2xl text-sm text-foreground/65">
              Analítica en tiempo real del almacenamiento documental,
              clasificación automática PLN, control de duplicidad y resúmenes
              ejecutivos generados por inteligencia artificial.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              onClick={handleGenerateAiReport}
              disabled={aiLoading || !data.aiConfigured}
              className="inline-flex items-center gap-2 rounded-xl bg-ue-crimson px-4 py-2.5 text-xs font-bold text-white shadow-sm shadow-ue-crimson/20 transition hover:bg-ue-crimson-dark disabled:cursor-not-allowed disabled:opacity-60"
            >
              {aiLoading ? (
                <Loader2 className="h-4 w-4 animate-spin text-ue-gold" />
              ) : (
                <Sparkles className="h-4 w-4 text-ue-gold" />
              )}
              {aiLoading
                ? "Analizando repositorio..."
                : aiReport
                  ? "Regenerar Consolidado IA"
                  : "Generar Consolidado IA"}
            </button>

            <a
              href="/api/admin/executive/export"
              className="inline-flex items-center gap-2 rounded-xl border border-ue-crimson/30 bg-ue-crimson-soft/60 px-4 py-2.5 text-xs font-bold text-ue-crimson transition hover:bg-ue-crimson hover:text-white"
            >
              <Download className="h-4 w-4" />
              Exportar Excel (.xlsx)
            </a>
          </div>
        </div>
      </section>

      {/* Tarjetas KPI Gerenciales */}
      <section className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <div className="rounded-2xl border border-ue-border bg-white p-5 shadow-sm">
          <div className="flex items-center justify-between">
            <p className="text-xs font-semibold text-foreground/65">
              Volumen Documental
            </p>
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-ue-crimson-soft text-ue-crimson">
              <FileText className="h-4 w-4" />
            </div>
          </div>
          <p className="mt-3 text-3xl font-extrabold tracking-tight text-ue-crimson">
            {data.totalDocuments}
          </p>
          <p className="mt-1 text-xs text-ue-gray">
            {data.pdfCount} PDF • {data.docxCount} Word (DOCX)
          </p>
        </div>

        <div className="rounded-2xl border border-ue-border bg-white p-5 shadow-sm">
          <div className="flex items-center justify-between">
            <p className="text-xs font-semibold text-foreground/65">
              Almacenamiento Privado
            </p>
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-ue-gold-soft text-[#7A5900]">
              <HardDrive className="h-4 w-4" />
            </div>
          </div>
          <p className="mt-3 text-3xl font-extrabold tracking-tight text-foreground">
            {data.storageLabel}
          </p>
          <p className="mt-1 text-xs text-ue-gray">
            {data.totalChunks} vectores 768D ({data.vectorCoveragePct}% cobertura)
          </p>
        </div>

        <div className="rounded-2xl border border-ue-border bg-white p-5 shadow-sm">
          <div className="flex items-center justify-between">
            <p className="text-xs font-semibold text-foreground/65">
              Precisión Media IA
            </p>
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-emerald-50 text-emerald-700">
              <Database className="h-4 w-4" />
            </div>
          </div>
          <p className="mt-3 text-3xl font-extrabold tracking-tight text-emerald-700">
            {data.avgConfidencePct !== null ? `${data.avgConfidencePct}%` : "—"}
          </p>
          <p className="mt-1 text-xs text-ue-gray">
            {data.lowConfidenceCount > 0
              ? `${data.lowConfidenceCount} docs requieren revisión (<70%)`
              : "Clasificación automática óptima"}
          </p>
        </div>

        <div className="rounded-2xl border border-ue-border bg-white p-5 shadow-sm">
          <div className="flex items-center justify-between">
            <p className="text-xs font-semibold text-foreground/65">
              Control de Duplicidad
            </p>
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-blue-50 text-blue-700">
              <CopyCheck className="h-4 w-4" />
            </div>
          </div>
          <p className="mt-3 text-3xl font-extrabold tracking-tight text-blue-700">
            {data.duplicateDocumentsCount}
          </p>
          <p className="mt-1 text-xs text-ue-gray">
            {data.duplicateDocumentsCount === 0
              ? "0 archivos duplicados (SHA-256 único)"
              : `${data.duplicateGroupsCount} grupos con hash idéntico`}
          </p>
        </div>
      </section>

      {/* Consolidado Automático Generado por IA */}
      {(aiReport || aiError) && (
        <section className="rounded-3xl border border-ue-crimson/25 bg-gradient-to-br from-white via-white to-ue-crimson-soft/35 p-6 shadow-sm">
          {aiError ? (
            <div className="flex items-start gap-3 rounded-2xl border border-ue-crimson/30 bg-ue-crimson-soft/60 p-4 text-sm text-ue-crimson-deep">
              <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-ue-crimson" />
              <p>{aiError}</p>
            </div>
          ) : (
            aiReport && (
              <div className="space-y-5">
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-ue-border pb-4">
                  <div className="flex items-center gap-2.5">
                    <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-ue-crimson text-ue-gold shadow-sm">
                      <Sparkles className="h-5 w-5" />
                    </div>
                    <div>
                      <h3 className="text-base font-bold text-foreground">
                        Consolidado Ejecutivo Generado por IA
                      </h3>
                      <p className="text-xs text-foreground/60">
                        Modelo {aiReport.model} • Análisis basado en datos reales
                        del repositorio institucional
                      </p>
                    </div>
                  </div>
                  <span className="rounded-full border border-emerald-600/20 bg-emerald-50 px-3 py-1 text-[11px] font-bold text-emerald-700">
                    Informe Gerencial Listo
                  </span>
                </div>

                <p className="rounded-2xl border border-ue-border bg-white p-4 text-sm leading-relaxed text-foreground/85">
                  {aiReport.executiveSummary}
                </p>

                <div className="grid gap-4 lg:grid-cols-3">
                  <div className="rounded-2xl border border-ue-border bg-white p-4">
                    <p className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-emerald-700">
                      <CheckCircle2 className="h-4 w-4" />
                      Hallazgos Clave
                    </p>
                    <ul className="mt-3 space-y-2 text-xs leading-relaxed text-foreground/80">
                      {aiReport.keyFindings.map((item, i) => (
                        <li key={i} className="flex gap-2">
                          <span className="font-bold text-emerald-600">•</span>
                          <span>{item}</span>
                        </li>
                      ))}
                    </ul>
                  </div>

                  <div className="rounded-2xl border border-ue-border bg-white p-4">
                    <p className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-amber-700">
                      <AlertTriangle className="h-4 w-4" />
                      Alertas y Cumplimiento
                    </p>
                    <ul className="mt-3 space-y-2 text-xs leading-relaxed text-foreground/80">
                      {aiReport.risksAndAlerts.map((item, i) => (
                        <li key={i} className="flex gap-2">
                          <span className="font-bold text-amber-600">•</span>
                          <span>{item}</span>
                        </li>
                      ))}
                    </ul>
                  </div>

                  <div className="rounded-2xl border border-ue-border bg-white p-4">
                    <p className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-ue-crimson">
                      <TrendingUp className="h-4 w-4" />
                      Recomendaciones Rectorado
                    </p>
                    <ul className="mt-3 space-y-2 text-xs leading-relaxed text-foreground/80">
                      {aiReport.strategicRecommendations.map((item, i) => (
                        <li key={i} className="flex gap-2">
                          <span className="font-bold text-ue-crimson">•</span>
                          <span>{item}</span>
                        </li>
                      ))}
                    </ul>
                  </div>
                </div>
              </div>
            )
          )}
        </section>
      )}

      {/* Gráficos Analíticos: Categorías + Dependencias y Acceso */}
      <section className="grid gap-5 lg:grid-cols-12">
        {/* Almacenamiento y Volumen por Categoría */}
        <div className="rounded-3xl border border-ue-border bg-white p-6 shadow-sm lg:col-span-7">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2.5">
              <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-ue-crimson-soft text-ue-crimson">
                <BarChart3 className="h-4 w-4" />
              </div>
              <div>
                <h3 className="text-base font-bold text-foreground">
                  Almacenamiento y Volumen por Tipo Documental
                </h3>
                <p className="text-xs text-foreground/60">
                  Distribución por categoría taxonómica y confianza media IA
                </p>
              </div>
            </div>
            <span className="rounded-full border border-ue-border bg-background px-2.5 py-1 text-xs font-semibold text-ue-crimson">
              {data.byCategory.length} tipos
            </span>
          </div>

          <div className="mt-5 space-y-3">
            {data.byCategory.map((cat) => {
              const style =
                ACCESS_STYLE[cat.defaultAccessLevel] ?? ACCESS_STYLE.interno;
              const widthPct =
                cat.count > 0
                  ? Math.max(Math.round((cat.count / maxCatCount) * 100), 8)
                  : 0;
              return (
                <div
                  key={cat.id}
                  className="rounded-2xl border border-ue-border/80 bg-background/60 p-3.5"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                    <div className="flex items-center gap-2">
                      <span className="font-bold text-foreground">
                        {cat.name}
                      </span>
                      <span
                        className={`rounded-full border px-2 py-0.5 text-[10px] font-semibold ${style.badge}`}
                      >
                        {style.label}
                      </span>
                    </div>
                    <div className="flex items-center gap-3 font-mono text-[11px] text-foreground/75">
                      <span>{cat.storageLabel}</span>
                      {cat.avgConfidencePct !== null && (
                        <span className="rounded-md bg-emerald-50 px-1.5 py-0.5 font-semibold text-emerald-700">
                          IA {cat.avgConfidencePct}%
                        </span>
                      )}
                      <span className="font-bold text-ue-crimson">
                        {cat.count} ({cat.sharePct}%)
                      </span>
                    </div>
                  </div>
                  <div className="mt-2 h-2 w-full overflow-hidden rounded-full bg-white ring-1 ring-ue-border/60">
                    <div
                      className="h-full rounded-full bg-gradient-to-r from-ue-crimson to-ue-gold transition-all"
                      style={{ width: `${widthPct}%` }}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* Dependencias de Origen + Niveles de Acceso RLS */}
        <div className="flex flex-col gap-5 lg:col-span-5">
          {/* Niveles de Acceso RLS */}
          <div className="rounded-3xl border border-ue-border bg-white p-6 shadow-sm">
            <div className="flex items-center gap-2.5">
              <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-ue-gold-soft text-[#7A5900]">
                <Lock className="h-4 w-4" />
              </div>
              <div>
                <h3 className="text-base font-bold text-foreground">
                  Clasificación de Seguridad (RLS)
                </h3>
                <p className="text-xs text-foreground/60">
                  Documentos según sensibilidad institucional
                </p>
              </div>
            </div>

            <div className="mt-4 space-y-3">
              {(["publico", "interno", "confidencial"] as const).map((lvl) => {
                const count = data.byAccessLevel[lvl];
                const pct =
                  totalAccess > 0 ? Math.round((count / totalAccess) * 100) : 0;
                const style = ACCESS_STYLE[lvl];
                return (
                  <div key={lvl}>
                    <div className="mb-1 flex items-center justify-between text-xs">
                      <span className="font-semibold text-foreground">
                        {style.label}
                      </span>
                      <span className="font-mono text-foreground/75">
                        <strong>{count}</strong> ({pct}%)
                      </span>
                    </div>
                    <div className="h-2 w-full overflow-hidden rounded-full bg-background ring-1 ring-ue-border/60">
                      <div
                        className={`h-full rounded-full ${style.bar}`}
                        style={{ width: count > 0 ? `${Math.max(pct, 6)}%` : "0%" }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Dependencias de Origen PLN */}
          <div className="flex-1 rounded-3xl border border-ue-border bg-white p-6 shadow-sm">
            <div className="flex items-center gap-2.5">
              <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-ue-crimson-soft text-ue-crimson">
                <Building2 className="h-4 w-4" />
              </div>
              <div>
                <h3 className="text-base font-bold text-foreground">
                  Dependencias de Origen (PLN)
                </h3>
                <p className="text-xs text-foreground/60">
                  Áreas emisoras identificadas automáticamente
                </p>
              </div>
            </div>

            {data.byDepartment.length === 0 ? (
              <p className="mt-5 rounded-2xl border border-dashed border-ue-border bg-background p-4 text-center text-xs text-ue-gray">
                Aún no hay documentos indexados para detectar dependencias.
              </p>
            ) : (
              <div className="mt-4 space-y-2.5">
                {data.byDepartment.map((dep) => (
                  <div
                    key={dep.name}
                    className="flex items-center justify-between rounded-xl border border-ue-border/75 bg-background/70 px-3.5 py-2 text-xs"
                  >
                    <span className="truncate font-semibold text-foreground">
                      {dep.name}
                    </span>
                    <span className="shrink-0 font-mono font-bold text-ue-crimson">
                      {dep.count} ({dep.sharePct}%)
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </section>

      {/* Evolución Mensual + Temáticas PLN */}
      <section className="grid gap-5 lg:grid-cols-12">
        <div className="rounded-3xl border border-ue-border bg-white p-6 shadow-sm lg:col-span-7">
          <div className="flex items-center justify-between gap-2">
            <div>
              <h3 className="text-base font-bold text-foreground">
                Actividad Mensual (Últimos 6 Meses)
              </h3>
              <p className="text-xs text-foreground/60">
                Comparativa entre documentos ingresados y búsquedas semánticas IA
              </p>
            </div>
            <div className="flex items-center gap-3 text-[11px] font-semibold">
              <span className="flex items-center gap-1.5 text-ue-crimson">
                <span className="h-2.5 w-2.5 rounded-sm bg-ue-crimson" />
                Ingestas
              </span>
              <span className="flex items-center gap-1.5 text-[#7A5900]">
                <span className="h-2.5 w-2.5 rounded-sm bg-ue-gold-dark" />
                Búsquedas
              </span>
            </div>
          </div>

          <div className="mt-6 grid grid-cols-6 gap-3">
            {data.monthlyTrend.map((m) => {
              const upH =
                m.uploads > 0
                  ? Math.max(Math.round((m.uploads / maxTrendVal) * 100), 10)
                  : 4;
              const srH =
                m.searches > 0
                  ? Math.max(Math.round((m.searches / maxTrendVal) * 100), 10)
                  : 4;
              return (
                <div
                  key={m.monthKey}
                  className="flex flex-col items-center gap-2"
                >
                  <div className="flex h-36 w-full items-end justify-center gap-1.5 rounded-xl bg-background/80 px-2 pb-2 pt-4 ring-1 ring-ue-border/50">
                    <div
                      title={`${m.uploads} documentos`}
                      className="w-4 rounded-t-md bg-ue-crimson transition-all"
                      style={{ height: `${upH}%` }}
                    />
                    <div
                      title={`${m.searches} búsquedas`}
                      className="w-4 rounded-t-md bg-ue-gold-dark transition-all"
                      style={{ height: `${srH}%` }}
                    />
                  </div>
                  <div className="text-center">
                    <p className="text-[11px] font-bold uppercase text-foreground">
                      {m.label}
                    </p>
                    <p className="font-mono text-[10px] text-ue-gray">
                      {m.uploads}/{m.searches}
                    </p>
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* Palabras Clave PLN */}
        <div className="rounded-3xl border border-ue-border bg-white p-6 shadow-sm lg:col-span-5">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-ue-crimson text-ue-gold">
              <Tag className="h-4 w-4" />
            </div>
            <div>
              <h3 className="text-base font-bold text-foreground">
                Temáticas y Palabras Clave PLN
              </h3>
              <p className="text-xs text-foreground/60">
                Conceptos predominantes extraídos por OpenAI
              </p>
            </div>
          </div>

          {data.topKeywords.length === 0 ? (
            <p className="mt-6 rounded-2xl border border-dashed border-ue-border bg-background p-5 text-center text-xs text-ue-gray">
              Sube documentos en <strong>Búsqueda Semántica IA</strong> para
              visualizar el mapa semántico de temáticas institucionales.
            </p>
          ) : (
            <div className="mt-5 flex flex-wrap gap-2">
              {data.topKeywords.map((kw) => (
                <span
                  key={kw.keyword}
                  className="inline-flex items-center gap-1.5 rounded-full border border-ue-crimson/20 bg-ue-crimson-soft/60 px-3 py-1.5 text-xs font-semibold text-ue-crimson-deep"
                >
                  <span>{kw.keyword}</span>
                  <span className="rounded-full bg-ue-crimson px-1.5 py-0.5 font-mono text-[10px] font-bold text-white">
                    {kw.count}
                  </span>
                </span>
              ))}
            </div>
          )}

          <div className="mt-6 rounded-2xl border border-ue-border bg-background p-4 text-xs">
            <div className="flex items-center justify-between">
              <span className="font-semibold text-foreground/75">
                Búsquedas Semánticas Totales
              </span>
              <span className="font-mono font-bold text-ue-crimson">
                {data.totalSearches}
              </span>
            </div>
            <div className="mt-2 flex items-center justify-between">
              <span className="font-semibold text-foreground/75">
                Latencia Promedio de Búsqueda
              </span>
              <span className="font-mono font-bold text-foreground">
                {data.avgSearchLatencyMs !== null
                  ? `${data.avgSearchLatencyMs} ms`
                  : "—"}
              </span>
            </div>
            <div className="mt-2 flex items-center justify-between">
              <span className="font-semibold text-foreground/75">
                Tiempo Promedio de Ingesta IA
              </span>
              <span className="font-mono font-bold text-foreground">
                {data.avgUploadProcessingMs !== null
                  ? `${(data.avgUploadProcessingMs / 1000).toFixed(2)} s`
                  : "—"}
              </span>
            </div>
          </div>
        </div>
      </section>

      {/* Inventario Ejecutivo Reciente (con scroll) */}
      <section className="rounded-3xl border border-ue-border bg-white p-6 shadow-sm">
        <div className="flex items-center justify-between gap-2">
          <div>
            <h3 className="text-base font-bold text-foreground">
              Consolidado de Documentos Recientes
            </h3>
            <p className="text-xs text-foreground/60">
              Últimos activos institucionales procesados con metadatos PLN y peso
              en almacenamiento
            </p>
          </div>
          <span className="rounded-full bg-background px-3 py-1 text-xs font-semibold text-ue-crimson border border-ue-border">
            Mostrando {data.recentDocuments.length} de {data.totalDocuments}
          </span>
        </div>

        <div className="mt-4 max-h-[300px] overflow-y-auto overflow-x-auto pr-1">
          <table className="w-full text-left text-xs">
            <thead className="sticky top-0 z-10 bg-white">
              <tr className="border-b border-ue-border uppercase tracking-wider text-ue-gray">
                <th className="py-2.5 pr-3 font-semibold">Documento</th>
                <th className="py-2.5 pr-3 font-semibold">Categoría</th>
                <th className="py-2.5 pr-3 font-semibold">Dependencia</th>
                <th className="py-2.5 pr-3 font-semibold">Acceso</th>
                <th className="py-2.5 pr-3 font-semibold">IA</th>
                <th className="py-2.5 pr-3 font-semibold">Peso</th>
                <th className="py-2.5 text-right font-semibold">Fecha</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-ue-border/60">
              {data.recentDocuments.length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-8 text-center text-sm text-ue-gray">
                    Todavía no se han cargado documentos al repositorio.
                  </td>
                </tr>
              ) : (
                data.recentDocuments.map((doc) => {
                  const style =
                    ACCESS_STYLE[doc.accessLevel] ?? ACCESS_STYLE.interno;
                  return (
                    <tr key={doc.id} className="hover:bg-ue-crimson-soft/15">
                      <td className="py-2.5 pr-3">
                        <p className="font-semibold text-foreground">
                          {doc.title}
                        </p>
                        <p className="font-mono text-[10px] text-ue-gray">
                          {doc.fileName} ({doc.fileType})
                        </p>
                      </td>
                      <td className="py-2.5 pr-3 font-semibold text-ue-crimson">
                        {doc.categoryName}
                      </td>
                      <td className="py-2.5 pr-3 text-foreground/75">
                        {doc.department}
                      </td>
                      <td className="py-2.5 pr-3">
                        <span
                          className={`inline-flex rounded-full border px-2 py-0.5 text-[10px] font-semibold ${style.badge}`}
                        >
                          {style.label}
                        </span>
                      </td>
                      <td className="py-2.5 pr-3 font-mono font-semibold text-emerald-700">
                        {doc.confidencePct !== null ? `${doc.confidencePct}%` : "—"}
                      </td>
                      <td className="py-2.5 pr-3 font-mono text-foreground/75">
                        {doc.storageLabel}
                      </td>
                      <td className="py-2.5 text-right whitespace-nowrap font-mono text-[11px] text-ue-gray">
                        {doc.createdAtLabel}
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
