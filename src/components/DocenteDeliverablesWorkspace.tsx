"use client";

import { useState, type ChangeEvent, type FormEvent } from "react";
import {
  AlertCircle,
  CheckCircle2,
  Clock,
  Download,
  FilePlus2,
  FileText,
  Loader2,
  MessageSquare,
  Sparkles,
  Upload,
} from "lucide-react";
import type {
  AcademicDeliverableRecord,
  DeliverableType,
  ReviewStatus,
} from "@/lib/academic-store";
import { SHOW_COORDINADOR_ROLE } from "@/lib/roles";

const DELIVERABLE_OPTIONS: Array<{
  value: DeliverableType;
  label: string;
  hint: string;
}> = [
  {
    value: "planificacion",
    label: "Planificación Microcurricular",
    hint: "Destrezas, metodologías e indicadores de evaluación",
  },
  {
    value: "calificaciones",
    label: "Registro de Calificaciones",
    hint: "Aportes, proyectos y promedios por parcial o trimestre",
  },
  {
    value: "acta_parcial",
    label: "Acta Parcial",
    hint: "Consolidado de rendimiento y acuerdos de Junta de Curso",
  },
];

const ACADEMIC_AREAS = [
  "Matemáticas",
  "Lengua y Literatura",
  "Ciencias Naturales",
  "Estudios Sociales",
  "Inglés",
  "Informática y Tecnología",
  "Educación Cultural y Artística",
  "Educación Física",
  "Emprendimiento y Gestión",
];

const STATUS_BADGE: Record<ReviewStatus, { label: string; className: string }> =
  {
    pendiente_revision: {
      label: "En revisión de área",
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

const TYPE_LABEL: Record<DeliverableType, string> = {
  planificacion: "Planificación Microcurricular",
  calificaciones: "Registro de Calificaciones",
  acta_parcial: "Acta Parcial",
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

export function DocenteDeliverablesWorkspace({
  initialDeliverables,
  aiConfigured,
}: {
  initialDeliverables: AcademicDeliverableRecord[];
  aiConfigured: boolean;
}) {
  const [deliverables, setDeliverables] =
    useState<AcademicDeliverableRecord[]>(initialDeliverables);
  const [filterStatus, setFilterStatus] = useState<"all" | ReviewStatus>("all");

  // Formulario de subida
  const [deliverableType, setDeliverableType] =
    useState<DeliverableType>("planificacion");
  const [academicArea, setAcademicArea] = useState<string>(ACADEMIC_AREAS[0]);
  const [gradeCourse, setGradeCourse] = useState("");
  const [academicPeriod, setAcademicPeriod] = useState(
    "2026-2027 • Primer Trimestre"
  );
  const [customTitle, setCustomTitle] = useState("");
  const [file, setFile] = useState<File | null>(null);
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  function handleFileChange(e: ChangeEvent<HTMLInputElement>) {
    const selected = e.target.files?.[0] ?? null;
    setFile(selected);
    setError(null);
    setSuccessMsg(null);
  }

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    if (!file) {
      setError("Adjunta el archivo .pdf o .docx del entregable.");
      return;
    }

    setUploading(true);
    setError(null);
    setSuccessMsg(null);

    try {
      const formData = new FormData();
      formData.append("file", file);
      formData.append("deliverableType", deliverableType);
      formData.append("academicArea", academicArea);
      formData.append("gradeCourse", gradeCourse);
      formData.append("academicPeriod", academicPeriod);
      if (customTitle.trim()) {
        formData.append("title", customTitle.trim());
      }

      const res = await fetch("/api/docente/deliverables", {
        method: "POST",
        body: formData,
      });

      const payload = (await res.json()) as {
        ok?: boolean;
        deliverable?: AcademicDeliverableRecord;
        convertedFromDocx?: boolean;
        processingMs?: number;
        error?: string;
      };

      if (!res.ok || !payload.deliverable) {
        setError(
          payload.error || "No se pudo subir y clasificar el entregable."
        );
      } else {
        setDeliverables((prev) => [payload.deliverable!, ...prev]);
        setFile(null);
        setCustomTitle("");
        setGradeCourse("");
        const secs = payload.processingMs
          ? ` en ${(payload.processingMs / 1000).toFixed(1)} s`
          : "";
        const convNote = payload.convertedFromDocx
          ? " Convertido automáticamente de Word (.docx) a PDF institucional sellado con SHA-256."
          : "";
        setSuccessMsg(
          `Entregable "${payload.deliverable.title}" (v${payload.deliverable.version}) indexado con IA${secs} y enviado a revisión de Coordinación de Área.${convNote}`
        );
      }
    } catch {
      setError("Error de red al subir el entregable.");
    } finally {
      setUploading(false);
    }
  }

  const filtered =
    filterStatus === "all"
      ? deliverables
      : deliverables.filter((d) => d.status === filterStatus);

  const pendingCount = deliverables.filter(
    (d) => d.status === "pendiente_revision"
  ).length;
  const approvedCount = deliverables.filter(
    (d) => d.status === "aprobado"
  ).length;
  const observedCount = deliverables.filter(
    (d) => d.status === "observado"
  ).length;

  return (
    <div className="space-y-6">
      {/* Encabezado y descarga de formatos oficiales */}
      <section className="relative overflow-hidden rounded-3xl border border-ue-border bg-white p-6 shadow-sm">
        <div className="absolute inset-y-0 left-0 w-1.5 bg-gradient-to-b from-ue-gold via-ue-crimson to-ue-crimson-deep" />
        <div className="pl-2">
          <p className="text-xs font-semibold uppercase tracking-wider text-ue-crimson">
            Gestión Académica • Formatos Estandarizados
          </p>
          <h2 className="mt-1 text-xl font-bold tracking-tight text-foreground sm:text-2xl">
            Generación y Entrega de Documentación Docente
          </h2>
          <p className="mt-1 max-w-3xl text-sm text-foreground/65">
            Descarga las plantillas oficiales en <strong>Word (.docx)</strong> de la
            Unidad Educativa San José, complétalas y súbelas directamente: el
            sistema <strong>convierte automáticamente tu Word a PDF institucional
            sellado con SHA-256</strong>, lo clasifica con IA y lo envía a revisión
            {SHOW_COORDINADOR_ROLE ? " del Coordinador de Área." : " de Rectorado."}
          </p>

          <div className="mt-4 grid gap-3 sm:grid-cols-3">
            {DELIVERABLE_OPTIONS.map((opt) => (
              <a
                key={opt.value}
                href={`/api/docente/template?type=${opt.value}`}
                className="flex items-center justify-between gap-3 rounded-2xl border border-ue-border bg-background/80 p-3.5 transition hover:border-ue-crimson/40 hover:bg-ue-crimson-soft/40"
              >
                <div className="min-w-0">
                  <p className="flex items-center gap-1.5 text-xs font-bold text-foreground">
                    <FileText className="h-4 w-4 shrink-0 text-ue-crimson" />
                    <span className="truncate">{opt.label}</span>
                  </p>
                  <p className="mt-0.5 truncate text-[11px] text-ue-gray">
                    Plantilla oficial Word (.docx)
                  </p>
                </div>
                <Download className="h-4 w-4 shrink-0 text-ue-crimson" />
              </a>
            ))}
          </div>
        </div>
      </section>

      {/* Formulario de Subida de Entregable */}
      <section className="rounded-3xl border border-ue-border bg-white p-6 shadow-sm">
        <div className="flex items-center gap-2.5">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-ue-crimson text-ue-gold shadow-sm">
            <FilePlus2 className="h-5 w-5" />
          </div>
          <div>
            <h3 className="text-base font-bold text-foreground">
              Subir Nuevo Entregable Académico
            </h3>
            <p className="text-xs text-foreground/60">
              El sistema extrae metadatos con OpenAI, genera huella SHA-256 y
              asigna control de versiones automáticamente
            </p>
          </div>
        </div>

        <form onSubmit={handleSubmit} className="mt-5 space-y-4">
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <div>
              <label className="block text-xs font-semibold text-foreground/75">
                Tipo de Entregable *
              </label>
              <select
                value={deliverableType}
                onChange={(e) =>
                  setDeliverableType(e.target.value as DeliverableType)
                }
                className="mt-1.5 w-full rounded-xl border border-ue-border bg-background px-3 py-2.5 text-xs font-medium text-foreground outline-none focus:border-ue-crimson"
              >
                {DELIVERABLE_OPTIONS.map((o) => (
                  <option key={o.value} value={o.value}>
                    {o.label}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-foreground/75">
                Área Académica *
              </label>
              <select
                value={academicArea}
                onChange={(e) => setAcademicArea(e.target.value)}
                className="mt-1.5 w-full rounded-xl border border-ue-border bg-background px-3 py-2.5 text-xs font-medium text-foreground outline-none focus:border-ue-crimson"
              >
                {ACADEMIC_AREAS.map((area) => (
                  <option key={area} value={area}>
                    {area}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-foreground/75">
                Curso / Paralelo *
              </label>
              <input
                type="text"
                required
                value={gradeCourse}
                onChange={(e) => setGradeCourse(e.target.value)}
                placeholder='Ej.: 1ro BGU "A" o 9no EGB "B"'
                className="mt-1.5 w-full rounded-xl border border-ue-border bg-background px-3 py-2.5 text-xs text-foreground outline-none focus:border-ue-crimson"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-foreground/75">
                Período Lectivo / Parcial *
              </label>
              <input
                type="text"
                required
                value={academicPeriod}
                onChange={(e) => setAcademicPeriod(e.target.value)}
                placeholder="Ej.: 2026-2027 • Trimestre 1"
                className="mt-1.5 w-full rounded-xl border border-ue-border bg-background px-3 py-2.5 text-xs text-foreground outline-none focus:border-ue-crimson"
              />
            </div>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label className="block text-xs font-semibold text-foreground/75">
                Título del Entregable (opcional)
              </label>
              <input
                type="text"
                value={customTitle}
                onChange={(e) => setCustomTitle(e.target.value)}
                placeholder="Si se deja vacío se genera automáticamente según tipo y curso"
                className="mt-1.5 w-full rounded-xl border border-ue-border bg-background px-3.5 py-2.5 text-xs text-foreground outline-none focus:border-ue-crimson"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-foreground/75">
                Archivo del Entregable (.docx se convierte a PDF automáticamente, o .pdf) *
              </label>
              <label className="mt-1.5 flex cursor-pointer items-center justify-between gap-2 rounded-xl border border-dashed border-ue-crimson/40 bg-ue-crimson-soft/25 px-3.5 py-2 text-xs transition hover:bg-ue-crimson-soft/50">
                <span className="flex min-w-0 items-center gap-2 font-medium text-foreground">
                  <Upload className="h-4 w-4 shrink-0 text-ue-crimson" />
                  <span className="truncate">
                    {file
                      ? `${file.name} (${(file.size / 1024).toFixed(1)} KB)`
                      : "Seleccionar archivo PDF o Word..."}
                  </span>
                </span>
                <input
                  type="file"
                  accept=".pdf,.docx"
                  onChange={handleFileChange}
                  className="hidden"
                />
                <span className="shrink-0 rounded-lg bg-ue-crimson px-2.5 py-1 text-[11px] font-bold text-white">
                  Explorar
                </span>
              </label>
            </div>
          </div>

          {error && (
            <div className="flex items-start gap-2 rounded-xl border border-ue-crimson/30 bg-ue-crimson-soft/60 p-3 text-xs text-ue-crimson-deep">
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-ue-crimson" />
              <span>{error}</span>
            </div>
          )}

          {successMsg && (
            <div className="flex items-start gap-2 rounded-xl border border-emerald-600/25 bg-emerald-50 p-3 text-xs text-emerald-800">
              <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
              <span>{successMsg}</span>
            </div>
          )}

          <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
            <p className="flex items-center gap-1.5 text-[11px] text-ue-gray">
              <Sparkles className="h-3.5 w-3.5 text-ue-crimson" />
              Nivel de acceso asignado automáticamente: <strong>Interno</strong>{" "}
              (visible para ti, Coordinación de Área, Secretaría y Rectorado).
            </p>
            <button
              type="submit"
              disabled={uploading || !aiConfigured}
              className="inline-flex items-center gap-2 rounded-xl bg-ue-crimson px-5 py-2.5 text-xs font-bold text-white shadow-sm transition hover:bg-ue-crimson-dark disabled:cursor-not-allowed disabled:opacity-60"
            >
              {uploading ? (
                <Loader2 className="h-4 w-4 animate-spin text-ue-gold" />
              ) : (
                <Upload className="h-4 w-4 text-ue-gold" />
              )}
              {uploading
                ? "Indexando con IA y enviando..."
                : "Enviar Entregable a Revisión"}
            </button>
          </div>
        </form>
      </section>

      {/* Historial de Mis Entregables */}
      <section className="rounded-3xl border border-ue-border bg-white p-6 shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="text-base font-bold text-foreground">
              Mis Entregables Subidos ({deliverables.length})
            </h3>
            <p className="text-xs text-foreground/60">
              Seguimiento de versiones y estado de validación por Coordinación de
              Área
            </p>
          </div>

          <div className="flex flex-wrap gap-1.5 text-xs">
            {(
              [
                ["all", `Todos (${deliverables.length})`],
                ["pendiente_revision", `En revisión (${pendingCount})`],
                ["aprobado", `Aprobados (${approvedCount})`],
                ["observado", `Observados (${observedCount})`],
              ] as const
            ).map(([key, label]) => (
              <button
                key={key}
                type="button"
                onClick={() => setFilterStatus(key)}
                className={`rounded-xl px-3 py-1.5 font-semibold transition ${
                  filterStatus === key
                    ? "bg-ue-crimson text-white"
                    : "border border-ue-border bg-background text-foreground/75 hover:border-ue-crimson/40"
                }`}
              >
                {label}
              </button>
            ))}
          </div>
        </div>

        <div className="mt-4 max-h-[380px] overflow-y-auto overflow-x-auto pr-1">
          {filtered.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-ue-border bg-background/60 p-8 text-center text-sm text-ue-gray">
              No hay entregables en esta categoría todavía. Sube tu primera
              planificación, registro de calificaciones o acta parcial arriba.
            </div>
          ) : (
            <div className="space-y-3">
              {filtered.map((item) => {
                const badge = STATUS_BADGE[item.status];
                return (
                  <article
                    key={item.id}
                    className="rounded-2xl border border-ue-border/80 bg-background/50 p-4 transition hover:border-ue-crimson/35"
                  >
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="inline-flex items-center gap-1 rounded-md bg-ue-crimson-soft px-2 py-0.5 text-[11px] font-bold text-ue-crimson">
                            <FileText className="h-3 w-3" />
                            {TYPE_LABEL[item.deliverableType]}
                          </span>
                          <span className="rounded-md border border-ue-border bg-white px-2 py-0.5 font-mono text-[10px] font-bold text-foreground/75">
                            v{item.version}
                          </span>
                          <span
                            className={`rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${badge.className}`}
                          >
                            {badge.label}
                          </span>
                        </div>

                        <h4 className="mt-2 text-sm font-bold text-foreground">
                          {item.title}
                        </h4>
                        <p className="mt-0.5 text-xs text-foreground/70">
                          <strong>{item.academicArea}</strong> • {item.gradeCourse}{" "}
                          • {item.academicPeriod}
                        </p>
                        <p className="mt-1 flex flex-wrap items-center gap-3 text-[11px] text-ue-gray">
                          <span>
                            Archivo: <strong>{item.fileName}</strong>
                          </span>
                          <span>
                            IA: <strong>{item.aiCategory}</strong>
                            {item.aiConfidencePct !== null
                              ? ` (${item.aiConfidencePct}%)`
                              : ""}
                          </span>
                          <span className="inline-flex items-center gap-1">
                            <Clock className="h-3 w-3" />
                            {formatDate(item.createdAt)}
                          </span>
                        </p>

                        {item.coordinatorFeedback && (
                          <div className="mt-2.5 flex items-start gap-2 rounded-xl border border-ue-border bg-white p-2.5 text-xs text-foreground/85">
                            <MessageSquare className="mt-0.5 h-3.5 w-3.5 shrink-0 text-ue-crimson" />
                            <div>
                              <span className="font-bold text-ue-crimson">
                                Observación de Coordinación
                                {item.reviewedBy ? ` (${item.reviewedBy})` : ""}:{" "}
                              </span>
                              {item.coordinatorFeedback}
                            </div>
                          </div>
                        )}
                      </div>

                      <a
                        href={`/api/documents/${item.documentId}/download`}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex shrink-0 items-center gap-1.5 rounded-xl border border-ue-crimson/30 bg-white px-3 py-2 text-xs font-bold text-ue-crimson transition hover:bg-ue-crimson hover:text-white"
                      >
                        <Download className="h-3.5 w-3.5" />
                        Descargar
                      </a>
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </div>
      </section>
    </div>
  );
}
