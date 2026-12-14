"use client";

import { useState } from "react";
import {
  AlertCircle,
  CheckCircle2,
  ClipboardCheck,
  Clock,
  Download,
  FileText,
  History,
  Loader2,
  MessageSquare,
  RotateCcw,
  ShieldCheck,
  XCircle,
} from "lucide-react";
import type {
  AcademicDeliverableRecord,
  DeliverableType,
  ReviewStatus,
} from "@/lib/academic-store";

const TYPE_LABEL: Record<DeliverableType, string> = {
  planificacion: "Planificación Microcurricular",
  calificaciones: "Registro de Calificaciones",
  acta_parcial: "Acta Parcial",
};

const STATUS_BADGE: Record<ReviewStatus, { label: string; className: string }> =
  {
    pendiente_revision: {
      label: "Pendiente de revisión",
      className: "bg-ue-gold-soft text-[#7A5900] border-ue-gold-dark/25",
    },
    aprobado: {
      label: "Aprobado",
      className: "bg-emerald-50 text-emerald-700 border-emerald-600/20",
    },
    observado: {
      label: "Con observaciones",
      className: "bg-ue-crimson-soft text-ue-crimson border-ue-crimson/20",
    },
  };

function formatDate(iso: string): string {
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

export function CoordinatorReviewWorkspace({
  initialDeliverables,
}: {
  initialDeliverables: AcademicDeliverableRecord[];
}) {
  const [deliverables, setDeliverables] =
    useState<AcademicDeliverableRecord[]>(initialDeliverables);
  const [statusFilter, setStatusFilter] = useState<"all" | ReviewStatus>("all");
  const [areaFilter, setAreaFilter] = useState<string>("Todas");
  const [searchText, setSearchText] = useState("");

  // Estado del formulario de revisión expandido
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [feedbackDraft, setFeedbackDraft] = useState("");
  const [submittingId, setSubmittingId] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [actionSuccess, setActionSuccess] = useState<string | null>(null);

  // Verificación SHA-256 individual
  const [verifyMap, setVerifyMap] = useState<
    Record<string, { loading: boolean; verified?: boolean }>
  >({});

  const areas = Array.from(
    new Set(deliverables.map((d) => d.academicArea).filter(Boolean))
  ).sort();

  const pendingCount = deliverables.filter(
    (d) => d.status === "pendiente_revision"
  ).length;
  const approvedCount = deliverables.filter(
    (d) => d.status === "aprobado"
  ).length;
  const observedCount = deliverables.filter(
    (d) => d.status === "observado"
  ).length;

  async function handleReviewAction(id: string, nextStatus: ReviewStatus) {
    setSubmittingId(id);
    setActionError(null);
    setActionSuccess(null);

    try {
      const res = await fetch("/api/coordinador/review", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          id,
          status: nextStatus,
          feedback: feedbackDraft,
        }),
      });
      const payload = (await res.json()) as {
        ok?: boolean;
        deliverable?: AcademicDeliverableRecord;
        error?: string;
      };
      if (!res.ok || !payload.deliverable) {
        setActionError(
          payload.error || "No se pudo actualizar el estado del entregable."
        );
      } else {
        setDeliverables((prev) =>
          prev.map((d) => (d.id === id ? payload.deliverable! : d))
        );
        setSelectedId(null);
        setFeedbackDraft("");
        const label =
          nextStatus === "aprobado"
            ? "aprobado"
            : nextStatus === "observado"
              ? "devuelto con observaciones"
              : "reabierto para revisión";
        setActionSuccess(
          `Entregable "${payload.deliverable.title}" (v${payload.deliverable.version}) marcado como ${label}.`
        );
      }
    } catch {
      setActionError("Error de red al guardar la revisión documental.");
    } finally {
      setSubmittingId(null);
    }
  }

  async function handleVerifyHash(docId: string) {
    setVerifyMap((prev) => ({ ...prev, [docId]: { loading: true } }));
    try {
      const res = await fetch(`/api/documents/${docId}/verify`, {
        method: "POST",
      });
      const payload = (await res.json()) as { verified?: boolean };
      setVerifyMap((prev) => ({
        ...prev,
        [docId]: { loading: false, verified: Boolean(payload.verified) },
      }));
    } catch {
      setVerifyMap((prev) => ({
        ...prev,
        [docId]: { loading: false, verified: false },
      }));
    }
  }

  const q = searchText.trim().toLowerCase();
  const filtered = deliverables.filter((d) => {
    if (statusFilter !== "all" && d.status !== statusFilter) return false;
    if (areaFilter !== "Todas" && d.academicArea !== areaFilter) return false;
    if (!q) return true;
    return [
      d.title,
      d.docenteName,
      d.docenteIdentification,
      d.academicArea,
      d.gradeCourse,
      d.fileName,
    ]
      .join(" ")
      .toLowerCase()
      .includes(q);
  });

  return (
    <div className="space-y-6">
      {/* Encabezado */}
      <section className="relative overflow-hidden rounded-3xl border border-ue-border bg-white p-6 shadow-sm">
        <div className="absolute inset-y-0 left-0 w-1.5 bg-gradient-to-b from-ue-gold via-ue-crimson to-ue-crimson-deep" />
        <div className="pl-2">
          <p className="text-xs font-semibold uppercase tracking-wider text-ue-crimson">
            Control de Versiones y Validación Académica
          </p>
          <h2 className="mt-1 text-xl font-bold tracking-tight text-foreground sm:text-2xl">
            Revisión y Aprobación Documental
          </h2>
          <p className="mt-1 max-w-3xl text-sm text-foreground/65">
            Valida las planificaciones microcurriculares, registros de
            calificaciones y actas parciales enviadas por los docentes,
            verificando versiones, integridad SHA-256 e historial de
            modificaciones.
          </p>
        </div>
      </section>

      {/* KPIs de Revisión */}
      <section className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <div className="rounded-2xl border border-ue-border bg-white p-5 shadow-sm">
          <p className="text-xs font-semibold text-foreground/65">
            Pendientes por Revisar
          </p>
          <p className="mt-2 text-3xl font-extrabold text-amber-600">
            {pendingCount}
          </p>
          <p className="mt-1 text-xs text-ue-gray">
            Requieren validación de área
          </p>
        </div>
        <div className="rounded-2xl border border-ue-border bg-white p-5 shadow-sm">
          <p className="text-xs font-semibold text-foreground/65">
            Documentos Aprobados
          </p>
          <p className="mt-2 text-3xl font-extrabold text-emerald-700">
            {approvedCount}
          </p>
          <p className="mt-1 text-xs text-ue-gray">
            Validados para Junta de Área
          </p>
        </div>
        <div className="rounded-2xl border border-ue-border bg-white p-5 shadow-sm">
          <p className="text-xs font-semibold text-foreground/65">
            Con Observaciones
          </p>
          <p className="mt-2 text-3xl font-extrabold text-ue-crimson">
            {observedCount}
          </p>
          <p className="mt-1 text-xs text-ue-gray">
            Devueltos para corrección docente
          </p>
        </div>
        <div className="rounded-2xl border border-ue-border bg-white p-5 shadow-sm">
          <p className="text-xs font-semibold text-foreground/65">
            Total de Entregables
          </p>
          <p className="mt-2 text-3xl font-extrabold text-foreground">
            {deliverables.length}
          </p>
          <p className="mt-1 text-xs text-ue-gray">
            Con control de versiones y SHA-256
          </p>
        </div>
      </section>

      {actionError && (
        <div className="flex items-start gap-2 rounded-2xl border border-ue-crimson/30 bg-ue-crimson-soft/60 p-4 text-xs text-ue-crimson-deep">
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-ue-crimson" />
          <span>{actionError}</span>
        </div>
      )}

      {actionSuccess && (
        <div className="flex items-start gap-2 rounded-2xl border border-emerald-600/25 bg-emerald-50 p-4 text-xs text-emerald-800">
          <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
          <span>{actionSuccess}</span>
        </div>
      )}

      {/* Bandeja de Revisión */}
      <section className="rounded-3xl border border-ue-border bg-white p-6 shadow-sm">
        <div className="flex flex-col justify-between gap-3 lg:flex-row lg:items-center">
          <div className="flex flex-wrap gap-1.5 text-xs">
            {(
              [
                ["all", `Todos (${deliverables.length})`],
                ["pendiente_revision", `Pendientes (${pendingCount})`],
                ["aprobado", `Aprobados (${approvedCount})`],
                ["observado", `Observados (${observedCount})`],
              ] as const
            ).map(([key, label]) => (
              <button
                key={key}
                type="button"
                onClick={() => setStatusFilter(key)}
                className={`rounded-xl px-3 py-1.5 font-semibold transition ${
                  statusFilter === key
                    ? "bg-ue-crimson text-white shadow-sm"
                    : "border border-ue-border bg-background text-foreground/75 hover:border-ue-crimson/40"
                }`}
              >
                {label}
              </button>
            ))}
          </div>

          <div className="flex flex-wrap gap-2">
            <select
              value={areaFilter}
              onChange={(e) => setAreaFilter(e.target.value)}
              className="rounded-xl border border-ue-border bg-background px-3 py-2 text-xs font-semibold text-foreground outline-none focus:border-ue-crimson"
            >
              <option value="Todas">Todas las áreas</option>
              {areas.map((a) => (
                <option key={a} value={a}>
                  {a}
                </option>
              ))}
            </select>

            <input
              type="text"
              value={searchText}
              onChange={(e) => setSearchText(e.target.value)}
              placeholder="Buscar docente, curso o título..."
              className="w-full rounded-xl border border-ue-border bg-background px-3.5 py-2 text-xs text-foreground outline-none focus:border-ue-crimson sm:w-56"
            />
          </div>
        </div>

        <div className="mt-5 max-h-[540px] space-y-3.5 overflow-y-auto pr-1">
          {filtered.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-ue-border bg-background/60 p-8 text-center text-sm text-ue-gray">
              No hay entregables docentes que coincidan con este filtro todavía.
              Cuando un docente cargue planificaciones, registros de
              calificaciones o actas parciales, aparecerán aquí para tu
              aprobación.
            </div>
          ) : (
            filtered.map((item) => {
              const badge = STATUS_BADGE[item.status];
              const isOpen = selectedId === item.id;
              const vState = verifyMap[item.documentId];
              const history = item.revisionHistory ?? [];

              return (
                <article
                  key={item.id}
                  className="rounded-2xl border border-ue-border/85 bg-background/50 p-4 transition hover:border-ue-crimson/35"
                >
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="inline-flex items-center gap-1 rounded-md bg-ue-crimson-soft px-2 py-0.5 text-[11px] font-bold text-ue-crimson">
                          <FileText className="h-3 w-3" />
                          {TYPE_LABEL[item.deliverableType]}
                        </span>
                        <span className="rounded-md border border-ue-border bg-white px-2 py-0.5 font-mono text-[10px] font-bold text-foreground/75">
                          Versión v{item.version}
                        </span>
                        <span
                          className={`rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${badge.className}`}
                        >
                          {badge.label}
                        </span>
                      </div>

                      <h3 className="mt-2 text-sm font-bold text-foreground">
                        {item.title}
                      </h3>
                      <p className="mt-0.5 text-xs text-foreground/75">
                        Docente: <strong>{item.docenteName}</strong> (C.I.{" "}
                        {item.docenteIdentification}) •{" "}
                        <strong>{item.academicArea}</strong> • {item.gradeCourse}{" "}
                        • {item.academicPeriod}
                      </p>
                      <p className="mt-1 flex flex-wrap items-center gap-3 text-[11px] text-ue-gray">
                        <span>
                          Archivo: <strong>{item.fileName}</strong>
                        </span>
                        <span>
                          Clasificación IA: <strong>{item.aiCategory}</strong>
                          {item.aiConfidencePct !== null
                            ? ` (${item.aiConfidencePct}%)`
                            : ""}
                        </span>
                        <span className="inline-flex items-center gap-1">
                          <Clock className="h-3 w-3" />
                          {formatDate(item.createdAt)}
                        </span>
                      </p>
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        onClick={() => handleVerifyHash(item.documentId)}
                        disabled={vState?.loading}
                        className="inline-flex items-center gap-1 rounded-xl border border-ue-border bg-white px-2.5 py-1.5 text-[11px] font-semibold text-foreground/80 transition hover:border-emerald-600/40 hover:text-emerald-700"
                      >
                        {vState?.loading ? (
                          <Loader2 className="h-3.5 w-3.5 animate-spin" />
                        ) : vState?.verified === true ? (
                          <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600" />
                        ) : (
                          <ShieldCheck className="h-3.5 w-3.5 text-ue-crimson/70" />
                        )}
                        {vState?.verified === true ? "SHA-256 OK" : "SHA-256"}
                      </button>

                      <a
                        href={`/api/documents/${item.documentId}/download`}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 rounded-xl border border-ue-crimson/30 bg-white px-3 py-1.5 text-[11px] font-bold text-ue-crimson transition hover:bg-ue-crimson hover:text-white"
                      >
                        <Download className="h-3.5 w-3.5" />
                        Abrir PDF
                      </a>

                      <button
                        type="button"
                        onClick={() => {
                          if (isOpen) {
                            setSelectedId(null);
                          } else {
                            setSelectedId(item.id);
                            setFeedbackDraft(item.coordinatorFeedback ?? "");
                            setActionError(null);
                          }
                        }}
                        className="inline-flex items-center gap-1 rounded-xl bg-ue-crimson px-3 py-1.5 text-[11px] font-bold text-white shadow-sm transition hover:bg-ue-crimson-dark"
                      >
                        <ClipboardCheck className="h-3.5 w-3.5 text-ue-gold" />
                        {isOpen ? "Cerrar" : "Validar"}
                      </button>
                    </div>
                  </div>

                  {/* Último feedback si existe */}
                  {item.coordinatorFeedback && !isOpen && (
                    <div className="mt-2.5 flex items-start gap-2 rounded-xl border border-ue-border bg-white p-2.5 text-xs text-foreground/80">
                      <MessageSquare className="mt-0.5 h-3.5 w-3.5 shrink-0 text-ue-crimson" />
                      <div>
                        <span className="font-bold text-ue-crimson">
                          Última revisión ({item.reviewedBy ?? "Coordinación"}):{" "}
                        </span>
                        {item.coordinatorFeedback}
                      </div>
                    </div>
                  )}

                  {/* Panel Interactivo de Revisión + Historial de Modificaciones */}
                  {isOpen && (
                    <div className="mt-3.5 space-y-3 rounded-2xl border border-ue-crimson/25 bg-white p-4">
                      <div>
                        <label className="block text-xs font-bold text-foreground">
                          Retroalimentación / Observaciones para el Docente
                        </label>
                        <textarea
                          rows={2}
                          value={feedbackDraft}
                          onChange={(e) => setFeedbackDraft(e.target.value)}
                          placeholder="Escribe tus observaciones pedagógicas o conformidad de aprobación (obligatorio si devuelves con observaciones)..."
                          className="mt-1.5 w-full rounded-xl border border-ue-border bg-background px-3 py-2 text-xs text-foreground outline-none focus:border-ue-crimson"
                        />
                      </div>

                      <div className="flex flex-wrap items-center gap-2">
                        <button
                          type="button"
                          disabled={submittingId === item.id}
                          onClick={() =>
                            handleReviewAction(item.id, "aprobado")
                          }
                          className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-3.5 py-2 text-xs font-bold text-white shadow-sm transition hover:bg-emerald-700 disabled:opacity-60"
                        >
                          {submittingId === item.id ? (
                            <Loader2 className="h-3.5 w-3.5 animate-spin" />
                          ) : (
                            <CheckCircle2 className="h-3.5 w-3.5" />
                          )}
                          Aprobar Documento
                        </button>

                        <button
                          type="button"
                          disabled={submittingId === item.id}
                          onClick={() =>
                            handleReviewAction(item.id, "observado")
                          }
                          className="inline-flex items-center gap-1.5 rounded-xl bg-ue-crimson px-3.5 py-2 text-xs font-bold text-white shadow-sm transition hover:bg-ue-crimson-dark disabled:opacity-60"
                        >
                          <XCircle className="h-3.5 w-3.5 text-ue-gold" />
                          Enviar con Observaciones
                        </button>

                        {item.status !== "pendiente_revision" && (
                          <button
                            type="button"
                            disabled={submittingId === item.id}
                            onClick={() =>
                              handleReviewAction(item.id, "pendiente_revision")
                            }
                            className="inline-flex items-center gap-1.5 rounded-xl border border-ue-border bg-background px-3 py-2 text-xs font-semibold text-foreground/75 hover:border-ue-crimson/40"
                          >
                            <RotateCcw className="h-3.5 w-3.5" />
                            Devolver a Pendiente
                          </button>
                        )}
                      </div>

                      {history.length > 0 && (
                        <div className="border-t border-ue-border pt-3">
                          <p className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-ue-gray">
                            <History className="h-3.5 w-3.5 text-ue-crimson" />
                            Historial de Revisiones ({history.length})
                          </p>
                          <ul className="mt-2 space-y-1.5 text-[11px] text-foreground/80">
                            {history.map((h, idx) => (
                              <li
                                key={idx}
                                className="rounded-lg bg-background px-2.5 py-1.5"
                              >
                                <span className="font-bold text-ue-crimson">
                                  {STATUS_BADGE[h.status].label}
                                </span>{" "}
                                por <strong>{h.reviewerName}</strong> (
                                {formatDate(h.reviewedAt)})
                                {h.feedback ? ` — "${h.feedback}"` : ""}
                              </li>
                            ))}
                          </ul>
                        </div>
                      )}
                    </div>
                  )}
                </article>
              );
            })
          )}
        </div>
      </section>
    </div>
  );
}
