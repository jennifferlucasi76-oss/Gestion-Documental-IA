"use client";

import { useState } from "react";
import {
  AlertTriangle,
  CheckCircle2,
  Download,
  FileSpreadsheet,
  Layers,
  Loader2,
  Sparkles,
  Users,
} from "lucide-react";
import type {
  AcademicDeliverableRecord,
  DeliverableType,
} from "@/lib/academic-store";
import type { AreaConsolidadoAiReport } from "@/lib/ai";

const TYPE_LABEL: Record<DeliverableType, string> = {
  planificacion: "Planificación Microcurricular",
  calificaciones: "Registro de Calificaciones",
  acta_parcial: "Acta Parcial",
};

export function CoordinatorConsolidadosWorkspace({
  deliverables,
  totalAuthorizedRepoDocs,
  aiConfigured,
}: {
  deliverables: AcademicDeliverableRecord[];
  totalAuthorizedRepoDocs: number;
  aiConfigured: boolean;
}) {
  const [selectedArea, setSelectedArea] = useState<string>("Todas las áreas");
  const [aiReport, setAiReport] = useState<AreaConsolidadoAiReport | null>(null);
  const [loadingAi, setLoadingAi] = useState(false);
  const [aiError, setAiError] = useState<string | null>(null);

  const areas = Array.from(
    new Set(deliverables.map((d) => d.academicArea).filter(Boolean))
  ).sort();

  const filtered =
    selectedArea === "Todas las áreas"
      ? deliverables
      : deliverables.filter((d) => d.academicArea === selectedArea);

  const approvedCount = filtered.filter((d) => d.status === "aprobado").length;
  const pendingCount = filtered.filter(
    (d) => d.status === "pendiente_revision"
  ).length;
  const observedCount = filtered.filter((d) => d.status === "observado").length;
  const compliancePct =
    filtered.length > 0
      ? Math.round((approvedCount / filtered.length) * 100)
      : 0;
  const uniqueDocentes = new Set(filtered.map((d) => d.docenteId)).size;

  // Agrupación por área
  const areaBreakdownMap = new Map<
    string,
    { total: number; approved: number; pending: number; observed: number }
  >();
  for (const d of filtered) {
    const cur = areaBreakdownMap.get(d.academicArea) ?? {
      total: 0,
      approved: 0,
      pending: 0,
      observed: 0,
    };
    cur.total++;
    if (d.status === "aprobado") cur.approved++;
    else if (d.status === "observado") cur.observed++;
    else cur.pending++;
    areaBreakdownMap.set(d.academicArea, cur);
  }
  const areaBreakdown = Array.from(areaBreakdownMap.entries()).sort(
    (a, b) => b[1].total - a[1].total
  );

  // Agrupación por docente
  const docenteMap = new Map<
    string,
    {
      name: string;
      idNumber: string;
      total: number;
      approved: number;
      pending: number;
      observed: number;
    }
  >();
  for (const d of filtered) {
    const cur = docenteMap.get(d.docenteId) ?? {
      name: d.docenteName,
      idNumber: d.docenteIdentification,
      total: 0,
      approved: 0,
      pending: 0,
      observed: 0,
    };
    cur.total++;
    if (d.status === "aprobado") cur.approved++;
    else if (d.status === "observado") cur.observed++;
    else cur.pending++;
    docenteMap.set(d.docenteId, cur);
  }
  const docenteRows = Array.from(docenteMap.values()).sort(
    (a, b) => b.total - a.total
  );

  async function handleGenerateAiConsolidado() {
    setLoadingAi(true);
    setAiError(null);
    try {
      const res = await fetch("/api/coordinador/consolidado/summary", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ area: selectedArea }),
      });
      const payload = (await res.json()) as {
        ok?: boolean;
        report?: AreaConsolidadoAiReport;
        error?: string;
      };
      if (!res.ok || !payload.report) {
        setAiError(
          payload.error || "No se pudo generar el consolidado para Junta de Área."
        );
      } else {
        setAiReport(payload.report);
      }
    } catch {
      setAiError("Error de red al consultar el motor de IA.");
    } finally {
      setLoadingAi(false);
    }
  }

  return (
    <div className="space-y-6">
      {/* Encabezado y Acciones */}
      <section className="relative overflow-hidden rounded-3xl border border-ue-border bg-white p-6 shadow-sm">
        <div className="absolute inset-y-0 left-0 w-1.5 bg-gradient-to-b from-ue-gold via-ue-crimson to-ue-crimson-deep" />
        <div className="flex flex-col justify-between gap-4 pl-2 lg:flex-row lg:items-center">
          <div>
            <p className="text-xs font-semibold uppercase tracking-wider text-ue-crimson">
              Auditorías Internas y Juntas de Área
            </p>
            <h2 className="mt-1 text-xl font-bold tracking-tight text-foreground sm:text-2xl">
              Generación de Consolidados Departamentales
            </h2>
            <p className="mt-1 max-w-2xl text-sm text-foreground/65">
              Recuperación automatizada de la producción documental docente por
              área académica, con informe ejecutivo redactado por IA y
              exportación oficial en Excel.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <select
              value={selectedArea}
              onChange={(e) => {
                setSelectedArea(e.target.value);
                setAiReport(null);
              }}
              className="rounded-xl border border-ue-border bg-background px-3 py-2.5 text-xs font-bold text-foreground outline-none focus:border-ue-crimson"
            >
              <option value="Todas las áreas">Todas las áreas</option>
              {areas.map((a) => (
                <option key={a} value={a}>
                  {a}
                </option>
              ))}
            </select>

            <button
              type="button"
              onClick={handleGenerateAiConsolidado}
              disabled={loadingAi || !aiConfigured}
              className="inline-flex items-center gap-2 rounded-xl bg-ue-crimson px-4 py-2.5 text-xs font-bold text-white shadow-sm transition hover:bg-ue-crimson-dark disabled:opacity-60"
            >
              {loadingAi ? (
                <Loader2 className="h-4 w-4 animate-spin text-ue-gold" />
              ) : (
                <Sparkles className="h-4 w-4 text-ue-gold" />
              )}
              {loadingAi ? "Generando informe..." : "Informe Junta de Área IA"}
            </button>

            <a
              href={`/api/coordinador/consolidado/export?area=${encodeURIComponent(
                selectedArea
              )}`}
              className="inline-flex items-center gap-2 rounded-xl border border-ue-crimson/30 bg-ue-crimson-soft/60 px-4 py-2.5 text-xs font-bold text-ue-crimson transition hover:bg-ue-crimson hover:text-white"
            >
              <Download className="h-4 w-4" />
              Exportar Excel (.xlsx)
            </a>
          </div>
        </div>
      </section>

      {/* KPIs Departamentales */}
      <section className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <div className="rounded-2xl border border-ue-border bg-white p-5 shadow-sm">
          <p className="text-xs font-semibold text-foreground/65">
            Producción del Área
          </p>
          <p className="mt-2 text-3xl font-extrabold text-ue-crimson">
            {filtered.length}
          </p>
          <p className="mt-1 text-xs text-ue-gray">
            Entregables docentes consolidados
          </p>
        </div>

        <div className="rounded-2xl border border-ue-border bg-white p-5 shadow-sm">
          <p className="text-xs font-semibold text-foreground/65">
            Cumplimiento Aprobado
          </p>
          <p className="mt-2 text-3xl font-extrabold text-emerald-700">
            {compliancePct}%
          </p>
          <p className="mt-1 text-xs text-ue-gray">
            {approvedCount} aprobados • {pendingCount} pendientes •{" "}
            {observedCount} observados
          </p>
        </div>

        <div className="rounded-2xl border border-ue-border bg-white p-5 shadow-sm">
          <p className="text-xs font-semibold text-foreground/65">
            Docentes Reportando
          </p>
          <p className="mt-2 text-3xl font-extrabold text-foreground">
            {uniqueDocentes}
          </p>
          <p className="mt-1 text-xs text-ue-gray">
            Docentes con entregas registradas
          </p>
        </div>

        <div className="rounded-2xl border border-ue-border bg-white p-5 shadow-sm">
          <p className="text-xs font-semibold text-foreground/65">
            Repositorio Autorizado
          </p>
          <p className="mt-2 text-3xl font-extrabold text-blue-700">
            {totalAuthorizedRepoDocs}
          </p>
          <p className="mt-1 text-xs text-ue-gray">
            Documentos públicos e internos indexados
          </p>
        </div>
      </section>

      {/* Informe IA para Junta de Área */}
      {(aiReport || aiError) && (
        <section className="rounded-3xl border border-ue-crimson/25 bg-gradient-to-br from-white via-white to-ue-crimson-soft/35 p-6 shadow-sm">
          {aiError ? (
            <div className="flex items-start gap-2 text-xs text-ue-crimson-deep">
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-ue-crimson" />
              <span>{aiError}</span>
            </div>
          ) : (
            aiReport && (
              <div className="space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-ue-border pb-3">
                  <div className="flex items-center gap-2.5">
                    <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-ue-crimson text-ue-gold">
                      <Sparkles className="h-4 w-4" />
                    </div>
                    <div>
                      <h3 className="text-base font-bold text-foreground">
                        Informe Consolidado para Junta de Área — {selectedArea}
                      </h3>
                      <p className="text-xs text-foreground/60">
                        Redactado automáticamente por OpenAI ({aiReport.model})
                      </p>
                    </div>
                  </div>
                </div>

                <p className="rounded-2xl border border-ue-border bg-white p-4 text-sm leading-relaxed text-foreground/85">
                  {aiReport.departmentSummary}
                </p>

                <div className="grid gap-4 lg:grid-cols-3">
                  <div className="rounded-2xl border border-ue-border bg-white p-4">
                    <p className="flex items-center gap-1.5 text-xs font-bold uppercase text-emerald-700">
                      <CheckCircle2 className="h-4 w-4" />
                      Logros y Cumplimiento
                    </p>
                    <ul className="mt-2.5 space-y-1.5 text-xs text-foreground/80">
                      {aiReport.complianceHighlights.map((item, i) => (
                        <li key={i}>• {item}</li>
                      ))}
                    </ul>
                  </div>

                  <div className="rounded-2xl border border-ue-border bg-white p-4">
                    <p className="flex items-center gap-1.5 text-xs font-bold uppercase text-amber-700">
                      <AlertTriangle className="h-4 w-4" />
                      Observaciones de Auditoría
                    </p>
                    <ul className="mt-2.5 space-y-1.5 text-xs text-foreground/80">
                      {aiReport.auditObservations.map((item, i) => (
                        <li key={i}>• {item}</li>
                      ))}
                    </ul>
                  </div>

                  <div className="rounded-2xl border border-ue-border bg-white p-4">
                    <p className="flex items-center gap-1.5 text-xs font-bold uppercase text-ue-crimson">
                      <Layers className="h-4 w-4" />
                      Acuerdos Sugeridos
                    </p>
                    <ul className="mt-2.5 space-y-1.5 text-xs text-foreground/80">
                      {aiReport.juntaRecommendations.map((item, i) => (
                        <li key={i}>• {item}</li>
                      ))}
                    </ul>
                  </div>
                </div>
              </div>
            )
          )}
        </section>
      )}

      {/* Desglose por Área y por Docente */}
      <section className="grid gap-5 lg:grid-cols-12">
        <div className="rounded-3xl border border-ue-border bg-white p-6 shadow-sm lg:col-span-5">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-ue-crimson-soft text-ue-crimson">
              <FileSpreadsheet className="h-4 w-4" />
            </div>
            <div>
              <h3 className="text-base font-bold text-foreground">
                Cumplimiento por Área Académica
              </h3>
              <p className="text-xs text-foreground/60">
                Porcentaje de aprobación departamental
              </p>
            </div>
          </div>

          <div className="mt-4 space-y-3">
            {areaBreakdown.length === 0 ? (
              <p className="rounded-2xl border border-dashed border-ue-border bg-background p-6 text-center text-xs text-ue-gray">
                Sin entregables docentes registrados todavía.
              </p>
            ) : (
              areaBreakdown.map(([areaName, st]) => {
                const pct =
                  st.total > 0 ? Math.round((st.approved / st.total) * 100) : 0;
                return (
                  <div
                    key={areaName}
                    className="rounded-2xl border border-ue-border/80 bg-background/60 p-3.5"
                  >
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-bold text-foreground">
                        {areaName}
                      </span>
                      <span className="font-mono font-bold text-ue-crimson">
                        {st.approved}/{st.total} ({pct}%)
                      </span>
                    </div>
                    <div className="mt-2 h-2 w-full overflow-hidden rounded-full bg-white ring-1 ring-ue-border/60">
                      <div
                        className="h-full rounded-full bg-gradient-to-r from-ue-crimson to-ue-gold"
                        style={{ width: `${pct}%` }}
                      />
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </div>

        <div className="rounded-3xl border border-ue-border bg-white p-6 shadow-sm lg:col-span-7">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-ue-gold-soft text-[#7A5900]">
              <Users className="h-4 w-4" />
            </div>
            <div>
              <h3 className="text-base font-bold text-foreground">
                Matriz de Entregas por Docente
              </h3>
              <p className="text-xs text-foreground/60">
                Detalle consolidado listo para revisión en Junta de Área
              </p>
            </div>
          </div>

          <div className="mt-4 max-h-[320px] overflow-y-auto overflow-x-auto pr-1">
            <table className="w-full text-left text-xs">
              <thead className="sticky top-0 z-10 bg-white">
                <tr className="border-b border-ue-border uppercase tracking-wider text-ue-gray">
                  <th className="py-2.5 pr-3 font-semibold">Docente</th>
                  <th className="py-2.5 pr-3 font-semibold">Total</th>
                  <th className="py-2.5 pr-3 font-semibold">Aprobados</th>
                  <th className="py-2.5 pr-3 font-semibold">Pendientes</th>
                  <th className="py-2.5 text-right font-semibold">Observados</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-ue-border/60">
                {docenteRows.length === 0 ? (
                  <tr>
                    <td
                      colSpan={5}
                      className="py-8 text-center text-sm text-ue-gray"
                    >
                      Aún no existen entregas docentes para consolidar.
                    </td>
                  </tr>
                ) : (
                  docenteRows.map((row) => (
                    <tr key={row.idNumber} className="hover:bg-ue-crimson-soft/15">
                      <td className="py-2.5 pr-3">
                        <p className="font-semibold text-foreground">
                          {row.name}
                        </p>
                        <p className="font-mono text-[10px] text-ue-gray">
                          C.I. {row.idNumber}
                        </p>
                      </td>
                      <td className="py-2.5 pr-3 font-mono font-bold">
                        {row.total}
                      </td>
                      <td className="py-2.5 pr-3 font-mono font-bold text-emerald-700">
                        {row.approved}
                      </td>
                      <td className="py-2.5 pr-3 font-mono font-bold text-amber-600">
                        {row.pending}
                      </td>
                      <td className="py-2.5 text-right font-mono font-bold text-ue-crimson">
                        {row.observed}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>

          {filtered.length > 0 && (
            <div className="mt-4 flex flex-wrap gap-2 border-t border-ue-border pt-3 text-[11px] text-ue-gray">
              {(["planificacion", "calificaciones", "acta_parcial"] as const).map(
                (t) => (
                  <span
                    key={t}
                    className="rounded-lg border border-ue-border bg-background px-2.5 py-1 font-semibold text-foreground/75"
                  >
                    {TYPE_LABEL[t]}:{" "}
                    <strong className="text-ue-crimson">
                      {filtered.filter((d) => d.deliverableType === t).length}
                    </strong>
                  </span>
                )
              )}
            </div>
          )}
        </div>
      </section>
    </div>
  );
}
