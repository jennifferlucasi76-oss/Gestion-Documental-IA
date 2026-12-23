"use client";

import { useState, type ChangeEvent, type FormEvent } from "react";
import {
  AlertCircle,
  CheckCircle2,
  Clock,
  Download,
  Eye,
  FilePlus2,
  FileText,
  Loader2,
  MessageSquare,
  SlidersHorizontal,
  Sparkles,
  Trash2,
  Upload,
  X,
} from "lucide-react";
import type {
  AcademicDeliverableRecord,
  DeliverableType,
  ReviewStatus,
} from "@/lib/academic-store";
import { SHOW_COORDINADOR_ROLE } from "@/lib/roles";
import { DocumentPreviewModal } from "@/components/DocumentPreviewModal";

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
  "Ciencias Naturales y Física",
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
      label: SHOW_COORDINADOR_ROLE
        ? "En revisión de área"
        : "En revisión de Rectorado",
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

interface BatchOutcome {
  fileName: string;
  status: "pending" | "processing" | "success" | "error";
  detail?: string;
}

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

  // Modo de subida: Automático con IA (por lote) o Registro Manual
  const [uploadMode, setUploadMode] = useState<"auto" | "manual">("auto");

  // Cola de archivos para clasificación automática con IA
  const [selectedFiles, setSelectedFiles] = useState<File[]>([]);
  const [uploading, setUploading] = useState(false);
  const [batchResults, setBatchResults] = useState<BatchOutcome[]>([]);

  // Campos del modo Registro Manual
  const [manualType, setManualType] = useState<DeliverableType>("planificacion");
  const [manualArea, setManualArea] = useState<string>(ACADEMIC_AREAS[0]);
  const [manualGrade, setManualGrade] = useState("");
  const [manualPeriod, setManualPeriod] = useState(
    "2026-2027 • Primer Trimestre"
  );
  const [manualTitle, setManualTitle] = useState("");
  const [manualFile, setManualFile] = useState<File | null>(null);
  const [manualError, setManualError] = useState<string | null>(null);
  const [manualSuccess, setManualSuccess] = useState<string | null>(null);

  // Vista previa y eliminación
  const [previewDocId, setPreviewDocId] = useState<string | null>(null);
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [bulkDeleting, setBulkDeleting] = useState(false);

  function handleFilesChange(e: ChangeEvent<HTMLInputElement>) {
    const list = e.target.files ? Array.from(e.target.files) : [];
    if (list.length > 0) {
      setSelectedFiles((prev) => {
        const seen = new Set(prev.map((f) => `${f.name}-${f.size}`));
        const next = list.filter((f) => !seen.has(`${f.name}-${f.size}`));
        return [...prev, ...next].slice(0, 100);
      });
    }
    e.target.value = "";
  }

  function removeQueuedFile(idx: number) {
    setSelectedFiles((prev) => prev.filter((_, i) => i !== idx));
  }

  async function handleSubmitBatch(e: FormEvent) {
    e.preventDefault();
    if (selectedFiles.length === 0) return;

    setUploading(true);
    setBatchResults(
      selectedFiles.map((f) => ({ fileName: f.name, status: "pending" }))
    );

    const added: AcademicDeliverableRecord[] = [];

    for (let i = 0; i < selectedFiles.length; i++) {
      const file = selectedFiles[i];
      setBatchResults((prev) =>
        prev.map((item, idx) =>
          idx === i ? { ...item, status: "processing" } : item
        )
      );

      try {
        const formData = new FormData();
        formData.append("file", file);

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
          setBatchResults((prev) =>
            prev.map((item, idx) =>
              idx === i
                ? {
                    ...item,
                    status: "error",
                    detail:
                      payload.error || "No se pudo clasificar el entregable.",
                  }
                : item
            )
          );
        } else {
          const d = payload.deliverable;
          added.push(d);
          const secs = payload.processingMs
            ? `${(payload.processingMs / 1000).toFixed(1)} s`
            : "";
          setBatchResults((prev) =>
            prev.map((item, idx) =>
              idx === i
                ? {
                    ...item,
                    status: "success",
                    detail: `IA detectó: ${TYPE_LABEL[d.deliverableType]} • ${d.academicArea} • ${d.gradeCourse} • ${d.academicPeriod} (v${d.version})${
                      payload.convertedFromDocx ? " • Convertido a PDF SHA-256" : ""
                    }${secs ? ` • ${secs}` : ""}`,
                  }
                : item
            )
          );
        }
      } catch {
        setBatchResults((prev) =>
          prev.map((item, idx) =>
            idx === i
              ? {
                  ...item,
                  status: "error",
                  detail: "Error de red al subir el archivo.",
                }
              : item
          )
        );
      }
    }

    if (added.length > 0) {
      setDeliverables((prev) => [...added, ...prev]);
    }
    setSelectedFiles([]);
    setUploading(false);
  }

  async function handleSubmitManual(e: FormEvent) {
    e.preventDefault();
    if (!manualFile) {
      setManualError("Adjunta el archivo .pdf o .docx del entregable.");
      return;
    }
    if (manualGrade.trim().length < 2) {
      setManualError('Indica el Curso / Paralelo (ej.: 10mo EGB "A").');
      return;
    }

    setUploading(true);
    setManualError(null);
    setManualSuccess(null);

    try {
      const formData = new FormData();
      formData.append("file", manualFile);
      formData.append("deliverableType", manualType);
      formData.append("academicArea", manualArea);
      formData.append("gradeCourse", manualGrade.trim());
      formData.append("academicPeriod", manualPeriod.trim());
      if (manualTitle.trim()) {
        formData.append("title", manualTitle.trim());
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
        setManualError(
          payload.error || "No se pudo subir y clasificar el entregable."
        );
      } else {
        setDeliverables((prev) => [payload.deliverable!, ...prev]);
        setManualFile(null);
        setManualTitle("");
        setManualGrade("");
        const secs = payload.processingMs
          ? ` en ${(payload.processingMs / 1000).toFixed(1)} s`
          : "";
        const convNote = payload.convertedFromDocx
          ? " Convertido automáticamente de Word (.docx) a PDF institucional sellado con SHA-256."
          : "";
        setManualSuccess(
          `Entregable "${payload.deliverable.title}" (v${payload.deliverable.version}) indexado con IA${secs} y enviado a revisión de ${reviewerLabel}.${convNote}`
        );
      }
    } catch {
      setManualError("Error de red al subir el entregable.");
    } finally {
      setUploading(false);
    }
  }

  async function handleDeleteOne(id: string) {
    if (!window.confirm("¿Eliminar este entregable de la base de datos y Storage?")) {
      return;
    }
    setDeletingId(id);
    try {
      const res = await fetch(
        `/api/docente/deliverables?id=${encodeURIComponent(id)}`,
        { method: "DELETE" }
      );
      if (res.ok) {
        setDeliverables((prev) => prev.filter((d) => d.id !== id));
        setSelectedIds((prev) => {
          const next = new Set(prev);
          next.delete(id);
          return next;
        });
      }
    } finally {
      setDeletingId(null);
    }
  }

  async function handleBulkDelete() {
    const ids = Array.from(selectedIds);
    if (ids.length === 0) return;
    if (
      !window.confirm(
        `¿Eliminar permanentemente ${ids.length} entregable(s) seleccionado(s)?`
      )
    ) {
      return;
    }
    setBulkDeleting(true);
    const removed = new Set<string>();
    for (const id of ids) {
      try {
        const res = await fetch(
          `/api/docente/deliverables?id=${encodeURIComponent(id)}`,
          { method: "DELETE" }
        );
        if (res.ok) removed.add(id);
      } catch {
        // continuar con el resto
      }
    }
    if (removed.size > 0) {
      setDeliverables((prev) => prev.filter((d) => !removed.has(d.id)));
      setSelectedIds(new Set());
    }
    setBulkDeleting(false);
  }

  const filtered =
    filterStatus === "all"
      ? deliverables
      : deliverables.filter((d) => d.status === filterStatus);

  const allFilteredSelected =
    filtered.length > 0 && filtered.every((d) => selectedIds.has(d.id));

  const pendingCount = deliverables.filter(
    (d) => d.status === "pendiente_revision"
  ).length;
  const approvedCount = deliverables.filter(
    (d) => d.status === "aprobado"
  ).length;
  const observedCount = deliverables.filter(
    (d) => d.status === "observado"
  ).length;

  const reviewerLabel = SHOW_COORDINADOR_ROLE
    ? "Coordinación de Área"
    : "Rectorado";

  return (
    <div className="space-y-6">
      {/* Encabezado y descarga de formatos oficiales */}
      <section className="relative overflow-hidden rounded-3xl border border-ue-border bg-white p-6 shadow-sm">
        <div className="absolute inset-y-0 left-0 w-1.5 bg-gradient-to-b from-ue-gold via-ue-crimson to-ue-crimson-deep" />
        <div className="pl-2">
          <p className="text-xs font-semibold uppercase tracking-wider text-ue-crimson">
            Gestión Académica • Formatos Estandarizados + Clasificación IA
          </p>
          <h2 className="mt-1 text-xl font-bold tracking-tight text-foreground sm:text-2xl">
            Generación y Entrega de Documentación Docente
          </h2>
          <p className="mt-1 max-w-3xl text-sm text-foreground/65">
            Descarga las plantillas oficiales en <strong>Word (.docx)</strong>,
            complétalas y súbelas directamente sin llenar formularios: la{" "}
            <strong>Inteligencia Artificial</strong> lee el archivo, detecta
            automáticamente el tipo de entregable, área, curso/paralelo y
            período, lo convierte en <strong>PDF sellado con SHA-256</strong> y
            lo envía a revisión de {reviewerLabel}.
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

      {/* Subida de Entregables con 2 opciones: Automático IA o Registro Manual */}
      <section className="rounded-3xl border border-ue-border bg-white p-6 shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-ue-border/60 pb-4">
          <div className="flex items-center gap-2.5">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-ue-crimson text-ue-gold shadow-sm">
              {uploadMode === "auto" ? (
                <Sparkles className="h-5 w-5" />
              ) : (
                <FilePlus2 className="h-5 w-5" />
              )}
            </div>
            <div>
              <h3 className="text-base font-bold text-foreground">
                {uploadMode === "auto"
                  ? "Subir Entregables con Clasificación Automática IA"
                  : "Subir Entregable Académico (Registro Manual)"}
              </h3>
              <p className="text-xs text-foreground/60">
                {uploadMode === "auto"
                  ? "Sube 1 o hasta 100 archivos Word (.docx) o PDF — la IA detecta tipo, área, curso, paralelo y período del contenido"
                  : "Completa manualmente el tipo, área, curso/paralelo y período; el sistema igualmente valida con IA y convierte Word a PDF SHA-256"}
              </p>
            </div>
          </div>

          <div className="flex rounded-xl border border-ue-border bg-background p-1">
            <button
              type="button"
              disabled={uploading}
              onClick={() => setUploadMode("auto")}
              className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-bold transition ${
                uploadMode === "auto"
                  ? "bg-ue-crimson text-white shadow-xs"
                  : "text-foreground/75 hover:text-ue-crimson"
              }`}
            >
              <Sparkles
                className={`h-3.5 w-3.5 ${
                  uploadMode === "auto" ? "text-ue-gold" : "text-ue-crimson/70"
                }`}
              />
              Automático con IA
            </button>
            <button
              type="button"
              disabled={uploading}
              onClick={() => setUploadMode("manual")}
              className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-bold transition ${
                uploadMode === "manual"
                  ? "bg-ue-crimson text-white shadow-xs"
                  : "text-foreground/75 hover:text-ue-crimson"
              }`}
            >
              <SlidersHorizontal
                className={`h-3.5 w-3.5 ${
                  uploadMode === "manual"
                    ? "text-ue-gold"
                    : "text-ue-crimson/70"
                }`}
              />
              Registro Manual
            </button>
          </div>
        </div>

        {uploadMode === "auto" ? (
          <form onSubmit={handleSubmitBatch} className="mt-4 space-y-4">
            <div className="grid gap-4 lg:grid-cols-12">
              <div className="lg:col-span-8">
                <label className="flex cursor-pointer flex-col items-center justify-center rounded-2xl border-2 border-dashed border-ue-crimson/35 bg-ue-crimson-soft/20 px-5 py-7 text-center transition hover:border-ue-crimson hover:bg-ue-crimson-soft/40">
                  <Upload className="h-7 w-7 text-ue-crimson" />
                  <p className="mt-2 text-sm font-bold text-foreground">
                    Haz clic para seleccionar uno o varios entregables (.docx o
                    .pdf)
                  </p>
                  <p className="mt-0.5 text-xs text-ue-gray">
                    Planificaciones Microcurriculares, Registros de
                    Calificaciones o Actas Parciales (máx. 100 por lote)
                  </p>
                  <input
                    type="file"
                    accept=".pdf,.docx"
                    multiple
                    disabled={uploading}
                    onChange={handleFilesChange}
                    className="hidden"
                  />
                </label>
              </div>

              <div className="flex flex-col justify-between gap-3 lg:col-span-4">
                <div className="rounded-2xl border border-emerald-600/20 bg-emerald-50/70 p-3.5 text-[11px] leading-relaxed text-emerald-900">
                  <p className="font-bold">¿Qué hace la IA al subir?</p>
                  <ul className="mt-1 list-disc space-y-0.5 pl-4">
                    <li>Valida que sea un entregable docente legítimo.</li>
                    <li>Detecta tipo, área, curso, paralelo y período.</li>
                    <li>Convierte Word a PDF oficial sellado SHA-256.</li>
                    <li>
                      Asigna acceso <strong>Interno</strong> y lo envía a{" "}
                      <strong>{reviewerLabel}</strong>.
                    </li>
                  </ul>
                </div>

                <button
                  type="submit"
                  disabled={
                    uploading || selectedFiles.length === 0 || !aiConfigured
                  }
                  className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-ue-crimson px-5 py-3 text-xs font-bold text-white shadow-sm transition hover:bg-ue-crimson-dark disabled:cursor-not-allowed disabled:opacity-55"
                >
                  {uploading ? (
                    <Loader2 className="h-4 w-4 animate-spin text-ue-gold" />
                  ) : (
                    <Sparkles className="h-4 w-4 text-ue-gold" />
                  )}
                  {uploading
                    ? "Analizando, convirtiendo a PDF y clasificando..."
                    : `Subir y Clasificar ${selectedFiles.length || ""} ${
                        selectedFiles.length === 1
                          ? "Entregable"
                          : "Entregables"
                      } con IA`}
                </button>
              </div>
            </div>

            {/* Cola de archivos listos para subir */}
            {selectedFiles.length > 0 && (
              <div className="rounded-2xl border border-ue-border bg-background p-4">
                <div className="flex items-center justify-between gap-2">
                  <p className="text-xs font-bold text-foreground">
                    Archivos listos para clasificar con IA ({selectedFiles.length}
                    ):
                  </p>
                  {!uploading && (
                    <button
                      type="button"
                      onClick={() => setSelectedFiles([])}
                      className="text-[11px] font-semibold text-ue-crimson hover:underline"
                    >
                      Limpiar cola
                    </button>
                  )}
                </div>
                <div className="mt-2.5 flex max-h-48 flex-wrap gap-2 overflow-y-auto pr-1">
                  {selectedFiles.map((f, idx) => (
                    <span
                      key={`${f.name}-${idx}`}
                      className="inline-flex items-center gap-1.5 rounded-xl border border-ue-border bg-white px-3 py-1.5 text-xs font-medium text-foreground"
                    >
                      <FilePlus2 className="h-3.5 w-3.5 text-ue-crimson" />
                      <span className="max-w-[220px] truncate">{f.name}</span>
                      <span className="font-mono text-[10px] text-ue-gray">
                        {(f.size / 1024).toFixed(0)} KB
                      </span>
                      {!uploading && (
                        <button
                          type="button"
                          onClick={() => removeQueuedFile(idx)}
                          className="text-ue-gray hover:text-ue-crimson"
                        >
                          <X className="h-3.5 w-3.5" />
                        </button>
                      )}
                    </span>
                  ))}
                </div>
              </div>
            )}

            {/* Resultados en vivo del lote procesado por IA */}
            {batchResults.length > 0 && (
              <div className="space-y-2 rounded-2xl border border-ue-border bg-background/60 p-4">
                <p className="text-xs font-bold uppercase tracking-wider text-ue-crimson">
                  Resultado de Clasificación Automática IA ({batchResults.length}
                  )
                </p>
                <div className="max-h-64 space-y-2 overflow-y-auto pr-1">
                {batchResults.map((item, idx) => (
                  <div
                    key={`${item.fileName}-${idx}`}
                    className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-ue-border bg-white px-3.5 py-2.5 text-xs"
                  >
                    <div className="flex min-w-0 items-center gap-2">
                      {item.status === "processing" && (
                        <Loader2 className="h-4 w-4 shrink-0 animate-spin text-ue-crimson" />
                      )}
                      {item.status === "success" && (
                        <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600" />
                      )}
                      {item.status === "error" && (
                        <AlertCircle className="h-4 w-4 shrink-0 text-ue-crimson" />
                      )}
                      {item.status === "pending" && (
                        <Clock className="h-4 w-4 shrink-0 text-ue-gray" />
                      )}
                      <span className="truncate font-semibold text-foreground">
                        {item.fileName}
                      </span>
                    </div>
                    <span
                      className={`text-[11px] ${
                        item.status === "error"
                          ? "font-semibold text-ue-crimson"
                          : item.status === "success"
                            ? "font-semibold text-emerald-700"
                            : "text-ue-gray"
                      }`}
                    >
                      {item.detail ||
                        (item.status === "processing"
                          ? "Leyendo documento y clasificando con OpenAI..."
                          : "En espera...")}
                    </span>
                  </div>
                ))}
                </div>
              </div>
            )}
          </form>
        ) : (
          <form onSubmit={handleSubmitManual} className="mt-4 space-y-4">
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
              <div>
                <label className="block text-xs font-semibold text-foreground/75">
                  Tipo de Entregable *
                </label>
                <select
                  value={manualType}
                  onChange={(e) =>
                    setManualType(e.target.value as DeliverableType)
                  }
                  className="mt-1 w-full rounded-xl border border-ue-border bg-background px-3 py-2 text-xs text-foreground outline-none focus:border-ue-crimson"
                >
                  {DELIVERABLE_OPTIONS.map((opt) => (
                    <option key={opt.value} value={opt.value}>
                      {opt.label}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-foreground/75">
                  Área Académica *
                </label>
                <select
                  value={manualArea}
                  onChange={(e) => setManualArea(e.target.value)}
                  className="mt-1 w-full rounded-xl border border-ue-border bg-background px-3 py-2 text-xs text-foreground outline-none focus:border-ue-crimson"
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
                  value={manualGrade}
                  onChange={(e) => setManualGrade(e.target.value)}
                  placeholder='Ej.: 1ro BGU "A" o 10mo EGB "A"'
                  className="mt-1 w-full rounded-xl border border-ue-border bg-background px-3 py-2 text-xs text-foreground outline-none focus:border-ue-crimson"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-foreground/75">
                  Período Lectivo / Parcial *
                </label>
                <input
                  type="text"
                  required
                  value={manualPeriod}
                  onChange={(e) => setManualPeriod(e.target.value)}
                  placeholder="2026-2027 • Primer Trimestre"
                  className="mt-1 w-full rounded-xl border border-ue-border bg-background px-3 py-2 text-xs text-foreground outline-none focus:border-ue-crimson"
                />
              </div>
            </div>

            <div className="grid gap-3 lg:grid-cols-2">
              <div>
                <label className="block text-xs font-semibold text-foreground/75">
                  Título del Entregable (opcional)
                </label>
                <input
                  type="text"
                  value={manualTitle}
                  onChange={(e) => setManualTitle(e.target.value)}
                  placeholder="Si se deja vacío se genera automáticamente según tipo y curso"
                  className="mt-1 w-full rounded-xl border border-ue-border bg-background px-3 py-2 text-xs text-foreground outline-none focus:border-ue-crimson"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-foreground/75">
                  Archivo del Entregable (.docx se convierte a PDF
                  automáticamente, o .pdf) *
                </label>
                <label className="mt-1 flex cursor-pointer items-center justify-between gap-2 rounded-xl border border-dashed border-ue-crimson/40 bg-ue-crimson-soft/20 px-3 py-1.5 text-xs hover:border-ue-crimson">
                  <span className="flex min-w-0 items-center gap-2 text-foreground/80">
                    <Upload className="h-4 w-4 shrink-0 text-ue-crimson" />
                    <span className="truncate">
                      {manualFile
                        ? `${manualFile.name} (${(manualFile.size / 1024).toFixed(1)} KB)`
                        : "Seleccionar archivo PDF o Word..."}
                    </span>
                  </span>
                  <input
                    type="file"
                    accept=".pdf,.docx"
                    disabled={uploading}
                    onChange={(e) => {
                      setManualFile(e.target.files?.[0] ?? null);
                      setManualError(null);
                      setManualSuccess(null);
                      e.target.value = "";
                    }}
                    className="hidden"
                  />
                  <span className="shrink-0 rounded-lg bg-ue-crimson px-2.5 py-1 text-[11px] font-bold text-white">
                    Explorar
                  </span>
                </label>
              </div>
            </div>

            {manualError && (
              <div className="flex items-start gap-2 rounded-xl border border-ue-crimson/30 bg-ue-crimson-soft/60 p-3 text-xs text-ue-crimson-deep">
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-ue-crimson" />
                <span>{manualError}</span>
              </div>
            )}

            {manualSuccess && (
              <div className="flex items-start gap-2 rounded-xl border border-emerald-600/25 bg-emerald-50 p-3 text-xs text-emerald-800">
                <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
                <span>{manualSuccess}</span>
              </div>
            )}

            <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
              <p className="flex items-center gap-1.5 text-[11px] text-ue-gray">
                <Sparkles className="h-3.5 w-3.5 text-ue-crimson" />
                Nivel de acceso asignado automáticamente:{" "}
                <strong>Interno</strong> (visible para ti, Secretaría y{" "}
                {reviewerLabel}).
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
        )}
      </section>

      {/* Historial de Mis Entregables */}
      <section className="rounded-3xl border border-ue-border bg-white p-6 shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="text-base font-bold text-foreground">
              Mis Entregables Subidos ({deliverables.length})
            </h3>
            <p className="text-xs text-foreground/60">
              Seguimiento de versiones, vista previa y estado de validación por{" "}
              {reviewerLabel}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 text-xs">
            {selectedIds.size > 0 && (
              <button
                type="button"
                disabled={bulkDeleting}
                onClick={() => void handleBulkDelete()}
                className="inline-flex items-center gap-1.5 rounded-xl bg-red-600 px-3 py-1.5 font-bold text-white hover:bg-red-700 disabled:opacity-60"
              >
                {bulkDeleting ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <Trash2 className="h-3.5 w-3.5" />
                )}
                Eliminar ({selectedIds.size})
              </button>
            )}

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

        {filtered.length > 0 && (
          <div className="mt-3 flex items-center gap-2 border-b border-ue-border/60 pb-2 text-xs">
            <input
              type="checkbox"
              checked={allFilteredSelected}
              onChange={() => {
                if (allFilteredSelected) setSelectedIds(new Set());
                else setSelectedIds(new Set(filtered.map((d) => d.id)));
              }}
              aria-label="Seleccionar todos los entregables"
              className="h-4 w-4 rounded accent-ue-crimson"
            />
            <span className="font-semibold text-ue-gray">
              Seleccionar todos ({filtered.length})
            </span>
          </div>
        )}

        <div className="mt-3 max-h-[420px] overflow-y-auto pr-1">
          {filtered.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-ue-border bg-background/60 p-8 text-center text-sm text-ue-gray">
              No hay entregables en esta categoría todavía. Sube arriba tus
              archivos Word o PDF para que la IA los clasifique automáticamente.
            </div>
          ) : (
            <div className="space-y-3">
              {filtered.map((item) => {
                const badge = STATUS_BADGE[item.status];
                const isChecked = selectedIds.has(item.id);
                return (
                  <article
                    key={item.id}
                    className={`rounded-2xl border p-4 transition ${
                      isChecked
                        ? "border-ue-crimson/50 bg-ue-crimson-soft/25"
                        : "border-ue-border/80 bg-background/50 hover:border-ue-crimson/35"
                    }`}
                  >
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div className="flex min-w-0 flex-1 items-start gap-3">
                        <input
                          type="checkbox"
                          checked={isChecked}
                          onChange={() =>
                            setSelectedIds((prev) => {
                              const next = new Set(prev);
                              if (next.has(item.id)) next.delete(item.id);
                              else next.add(item.id);
                              return next;
                            })
                          }
                          aria-label={`Seleccionar ${item.title}`}
                          className="mt-1 h-4 w-4 shrink-0 rounded accent-ue-crimson"
                        />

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
                            <strong>{item.academicArea}</strong> •{" "}
                            {item.gradeCourse} • {item.academicPeriod}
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
                                  Observación de {reviewerLabel}
                                  {item.reviewedBy
                                    ? ` (${item.reviewedBy})`
                                    : ""}
                                  :{" "}
                                </span>
                                {item.coordinatorFeedback}
                              </div>
                            </div>
                          )}
                        </div>
                      </div>

                      <div className="flex shrink-0 items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => setPreviewDocId(item.documentId)}
                          className="inline-flex items-center gap-1 rounded-xl border border-ue-crimson/30 bg-white px-2.5 py-2 text-xs font-bold text-ue-crimson transition hover:bg-ue-crimson-soft/40"
                        >
                          <Eye className="h-3.5 w-3.5" />
                          Vista previa
                        </button>
                        <a
                          href={`/api/documents/${item.documentId}/download`}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 rounded-xl bg-ue-crimson px-3 py-2 text-xs font-bold text-white transition hover:bg-ue-crimson-dark"
                        >
                          <Download className="h-3.5 w-3.5" />
                          PDF
                        </a>
                        <button
                          type="button"
                          disabled={deletingId === item.id}
                          onClick={() => void handleDeleteOne(item.id)}
                          title="Eliminar entregable"
                          className="inline-flex items-center justify-center rounded-xl border border-ue-border bg-white p-2 text-ue-gray transition hover:border-ue-crimson/40 hover:text-ue-crimson disabled:opacity-50"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </div>
      </section>

      <DocumentPreviewModal
        key={previewDocId ?? "closed"}
        documentId={previewDocId}
        onClose={() => setPreviewDocId(null)}
      />
    </div>
  );
}
