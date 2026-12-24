"use client";

import { useMemo, useState, type FormEvent } from "react";
import {
  AlertTriangle,
  Bell,
  CheckCircle2,
  Clock,
  Download,
  Eye,
  FileText,
  GraduationCap,
  HeartHandshake,
  Loader2,
  Lock,
  PlusCircle,
  Search,
  Send,
  ShieldCheck,
  X,
} from "lucide-react";
import { DocumentPreviewModal } from "@/components/DocumentPreviewModal";
import type {
  DeceCaseStatus,
  DeceCategory,
  DeceFollowUpRecord,
  DecePriority,
} from "@/lib/academic-store";

export interface DeceLinkedDoc {
  id: string;
  title: string;
  fileName: string;
  originDepartment: string | null;
  summary: string | null;
  createdAt: string;
}

export interface DirectoryStudentBasicOption {
  id: string;
  studentIdNumber: string;
  studentName: string;
  gradeCourse: string;
}

const CATEGORY_LABELS: Record<DeceCategory, string> = {
  rendimiento: "Rendimiento Académico",
  asistencia: "Asistencia y Permanencia",
  adaptacion_nee: "Adaptación Curricular (NEE)",
  convivencia: "Convivencia / Socioemocional",
};

const PRIORITY_STYLE: Record<DecePriority, { label: string; className: string }> = {
  baja: {
    label: "Prioridad Baja",
    className: "bg-slate-100 text-slate-700 border-slate-300",
  },
  media: {
    label: "Prioridad Media",
    className: "bg-ue-gold-soft text-[#7A5900] border-ue-gold-dark/25",
  },
  alta: {
    label: "Prioridad Alta",
    className: "bg-ue-crimson-soft text-ue-crimson border-ue-crimson/25",
  },
};

const STATUS_STYLE: Record<DeceCaseStatus, { label: string; className: string }> = {
  abierto: {
    label: "Abierto / Derivado",
    className: "bg-blue-50 text-blue-700 border-blue-500/20",
  },
  en_seguimiento: {
    label: "En Seguimiento DECE",
    className: "bg-ue-gold-soft text-[#7A5900] border-ue-gold-dark/25",
  },
  cerrado: {
    label: "Cerrado / Atendido",
    className: "bg-emerald-50 text-emerald-700 border-emerald-600/20",
  },
};

function normalizeText(raw: string): string {
  return raw
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/\s+/g, " ")
    .trim();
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

export function DocenteStudentFollowUpWorkspace({
  initialCases,
  deceDocuments,
  availableDocsForLink,
  directoryStudents = [],
  assignedCourseLabels = [],
}: {
  initialCases: DeceFollowUpRecord[];
  deceDocuments: DeceLinkedDoc[];
  availableDocsForLink: Array<{ id: string; title: string }>;
  directoryStudents?: DirectoryStudentBasicOption[];
  assignedCourseLabels?: string[];
}) {
  const [cases, setCases] = useState<DeceFollowUpRecord[]>(initialCases);
  const [showForm, setShowForm] = useState(false);

  // Formulario nuevo caso / derivación DECE
  const [studentName, setStudentName] = useState("");
  const [studentIdNumber, setStudentIdNumber] = useState("");
  const [studentCode, setStudentCode] = useState("");
  const [gradeCourse, setGradeCourse] = useState("");
  const [notifySecretaria, setNotifySecretaria] = useState(true);
  const [showStudentSuggestions, setShowStudentSuggestions] = useState(false);
  const [previewDocId, setPreviewDocId] = useState<string | null>(null);

  const courseOptions = useMemo(() => {
    const counts = new Map<string, number>();
    for (const st of directoryStudents) {
      counts.set(st.gradeCourse, (counts.get(st.gradeCourse) ?? 0) + 1);
    }
    return assignedCourseLabels.map((label) => ({
      label,
      count: counts.get(label) ?? 0,
    }));
  }, [assignedCourseLabels, directoryStudents]);

  const indexedStudents = useMemo(
    () =>
      directoryStudents.map((st) => ({
        ...st,
        searchBlob: normalizeText(
          `${st.studentName} ${st.studentIdNumber} ${st.gradeCourse}`
        ),
      })),
    [directoryStudents]
  );

  const courseFilteredStudents = useMemo(() => {
    if (gradeCourse && assignedCourseLabels.includes(gradeCourse)) {
      return indexedStudents.filter((st) => st.gradeCourse === gradeCourse);
    }
    return indexedStudents;
  }, [indexedStudents, gradeCourse, assignedCourseLabels]);

  const liveStudentSuggestions = useMemo(() => {
    const q = normalizeText(studentName);
    if (!q) return courseFilteredStudents;
    const tokens = q.split(" ").filter(Boolean);
    return courseFilteredStudents.filter((st) =>
      tokens.every((t) => st.searchBlob.includes(t))
    );
  }, [studentName, courseFilteredStudents]);
  const [category, setCategory] = useState<DeceCategory>("rendimiento");
  const [priority, setPriority] = useState<DecePriority>("media");
  const [summary, setSummary] = useState("");
  const [recommendations, setRecommendations] = useState("");
  const [linkedDocId, setLinkedDocId] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [formSuccess, setFormSuccess] = useState<string | null>(null);
  const [updatingId, setUpdatingId] = useState<string | null>(null);

  async function handleCreateCase(e: FormEvent) {
    e.preventDefault();
    setSubmitting(true);
    setFormError(null);
    setFormSuccess(null);

    const linkedDoc = availableDocsForLink.find((d) => d.id === linkedDocId);

    try {
      const res = await fetch("/api/docente/dece", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          studentName,
          studentIdNumber: studentIdNumber || null,
          studentCode,
          gradeCourse,
          category,
          priority,
          summary,
          recommendations,
          documentId: linkedDoc?.id ?? null,
          documentTitle: linkedDoc?.title ?? null,
          notifySecretaria,
        }),
      });
      const payload = (await res.json()) as {
        ok?: boolean;
        deceCase?: DeceFollowUpRecord;
        error?: string;
      };
      if (!res.ok || !payload.deceCase) {
        setFormError(
          payload.error || "No se pudo registrar el seguimiento estudiantil."
        );
      } else {
        setCases((prev) => [payload.deceCase!, ...prev]);
        setStudentName("");
        setStudentIdNumber("");
        setStudentCode("");
        setGradeCourse("");
        setSummary("");
        setRecommendations("");
        setLinkedDocId("");
        setNotifySecretaria(true);
        setFormSuccess(
          payload.deceCase.notifySecretaria
            ? `Ficha ${payload.deceCase.studentCode} registrada con PDF oficial SHA-256 y notificada a Secretaría General para despacho al representante legal.`
            : `Ficha de seguimiento ${payload.deceCase.studentCode} registrada y auditada de forma segura.`
        );
        setShowForm(false);
      }
    } catch {
      setFormError("Error de red al guardar el caso de seguimiento.");
    } finally {
      setSubmitting(false);
    }
  }

  async function handleUpdateStatus(id: string, nextStatus: DeceCaseStatus) {
    setUpdatingId(id);
    try {
      const res = await fetch("/api/docente/dece", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id, status: nextStatus }),
      });
      const payload = (await res.json()) as {
        ok?: boolean;
        deceCase?: DeceFollowUpRecord;
      };
      if (res.ok && payload.deceCase) {
        setCases((prev) =>
          prev.map((c) => (c.id === id ? payload.deceCase! : c))
        );
      }
    } finally {
      setUpdatingId(null);
    }
  }

  const activeCount = cases.filter((c) => c.status !== "cerrado").length;
  const highPriorityCount = cases.filter(
    (c) => c.priority === "alta" && c.status !== "cerrado"
  ).length;
  const closedCount = cases.filter((c) => c.status === "cerrado").length;

  return (
    <div className="space-y-6">
      {/* Encabezado de Acceso Restringido DECE */}
      <section className="relative overflow-hidden rounded-3xl border border-ue-border bg-white p-6 shadow-sm">
        <div className="absolute inset-y-0 left-0 w-1.5 bg-gradient-to-b from-ue-gold via-ue-crimson to-ue-crimson-deep" />
        <div className="flex flex-col justify-between gap-4 pl-2 lg:flex-row lg:items-center">
          <div>
            <p className="text-xs font-semibold uppercase tracking-wider text-ue-crimson">
              Departamento de Consejería Estudiantil (DECE) • Acceso Restringido
            </p>
            <h2 className="mt-1 text-xl font-bold tracking-tight text-foreground sm:text-2xl">
              Seguimiento Estudiantil y Reportes DECE Autorizados
            </h2>
            <p className="mt-1 max-w-2xl text-sm text-foreground/65">
              Espacio seguro y auditado para consultar informes DECE autorizados
              a tu perfil docente, registrar derivaciones y dar seguimiento a
              adaptaciones curriculares y alertas académicas.
            </p>
          </div>

          <button
            type="button"
            onClick={() => {
              setShowForm((prev) => !prev);
              setFormError(null);
            }}
            className="inline-flex shrink-0 items-center gap-2 rounded-xl bg-ue-crimson px-4 py-2.5 text-xs font-bold text-white shadow-sm transition hover:bg-ue-crimson-dark"
          >
            <PlusCircle className="h-4 w-4 text-ue-gold" />
            {showForm ? "Ocultar Formulario" : "Registrar Seguimiento / Derivación"}
          </button>
        </div>

        <div className="mt-4 ml-2 flex flex-wrap items-center gap-2">
          <span className="inline-flex items-center gap-2 rounded-xl border border-ue-crimson/20 bg-ue-crimson-soft/45 px-3 py-1.5 text-[11px] font-semibold text-ue-crimson-deep">
            <Lock className="h-3.5 w-3.5 text-ue-crimson" />
            Confidencialidad LOPDP: solo accedes a tus cursos asignados y casos
            registrados.
          </span>
          {assignedCourseLabels.length > 0 ? (
            <span className="inline-flex items-center gap-1.5 rounded-xl border border-emerald-600/20 bg-emerald-50 px-3 py-1.5 text-[11px] font-semibold text-emerald-800">
              <GraduationCap className="h-3.5 w-3.5 text-emerald-600" />
              Mis cursos ({directoryStudents.length} est.):{" "}
              {assignedCourseLabels.join(" • ")}
            </span>
          ) : (
            <span className="inline-flex items-center gap-1.5 rounded-xl border border-amber-500/30 bg-amber-50 px-3 py-1.5 text-[11px] font-semibold text-amber-900">
              <AlertTriangle className="h-3.5 w-3.5 text-amber-600" />
              Sin cursos asignados aún (solicita tu asignación a Secretaría o
              Rectorado)
            </span>
          )}
        </div>
      </section>

      {/* KPIs de Seguimiento */}
      <section className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <div className="rounded-2xl border border-ue-border bg-white p-5 shadow-sm">
          <p className="text-xs font-semibold text-foreground/65">
            Casos Activos Asignados
          </p>
          <p className="mt-2 text-3xl font-extrabold text-ue-crimson">
            {activeCount}
          </p>
          <p className="mt-1 text-xs text-ue-gray">
            Abiertos o en acompañamiento DECE
          </p>
        </div>
        <div className="rounded-2xl border border-ue-border bg-white p-5 shadow-sm">
          <p className="text-xs font-semibold text-foreground/65">
            Alertas de Prioridad Alta
          </p>
          <p className="mt-2 text-3xl font-extrabold text-amber-600">
            {highPriorityCount}
          </p>
          <p className="mt-1 text-xs text-ue-gray">
            Requieren atención docente oportuna
          </p>
        </div>
        <div className="rounded-2xl border border-ue-border bg-white p-5 shadow-sm">
          <p className="text-xs font-semibold text-foreground/65">
            Informes DECE Autorizados
          </p>
          <p className="mt-2 text-3xl font-extrabold text-foreground">
            {deceDocuments.length}
          </p>
          <p className="mt-1 text-xs text-ue-gray">
            Documentos DECE indexados con acceso RLS
          </p>
        </div>
        <div className="rounded-2xl border border-ue-border bg-white p-5 shadow-sm">
          <p className="text-xs font-semibold text-foreground/65">
            Seguimientos Cerrados
          </p>
          <p className="mt-2 text-3xl font-extrabold text-emerald-700">
            {closedCount}
          </p>
          <p className="mt-1 text-xs text-ue-gray">
            Casos resueltos y documentados
          </p>
        </div>
      </section>

      {formSuccess && (
        <div className="flex items-start gap-2 rounded-2xl border border-emerald-600/25 bg-emerald-50 p-4 text-xs text-emerald-800">
          <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
          <span>{formSuccess}</span>
        </div>
      )}

      {/* Formulario Desplegable de Nueva Ficha de Seguimiento */}
      {showForm && (
        <section className="rounded-3xl border border-ue-crimson/25 bg-white p-6 shadow-sm">
          <h3 className="text-base font-bold text-foreground">
            Nueva Ficha de Seguimiento Estudiantil / Derivación DECE
          </h3>
          <p className="text-xs text-foreground/60">
            Registra una novedad pedagógica, de asistencia o adaptación
            curricular bajo reserva institucional
          </p>

          <form onSubmit={handleCreateCase} className="mt-4 space-y-4">
            {assignedCourseLabels.length === 0 && (
              <div className="flex items-start gap-2 rounded-2xl border border-amber-300 bg-amber-50/80 p-3.5 text-xs text-amber-900">
                <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" />
                <div>
                  <p className="font-bold">
                    No tienes cursos/paralelos asignados en este año lectivo
                  </p>
                  <p className="mt-0.5 text-[11px]">
                    Por protección de datos (LOPDP), el buscador solo muestra
                    estudiantes de tus cursos asignados. Solicita a{" "}
                    <strong>Secretaría</strong> o <strong>Rectorado</strong>{" "}
                    asignar tus paralelos en <em>Asignación Docente</em>.
                  </p>
                </div>
              </div>
            )}

            <div className="grid gap-3 sm:grid-cols-3">
              <div className="relative">
                <label className="block text-xs font-semibold text-foreground/75">
                  Estudiante (Escribe nombre, apellido o cédula) *
                </label>
                <div className="relative mt-1">
                  <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-ue-crimson/70" />
                  <input
                    type="text"
                    required
                    minLength={3}
                    autoComplete="off"
                    value={studentName}
                    onFocus={() => setShowStudentSuggestions(true)}
                    onBlur={() => {
                      window.setTimeout(
                        () => setShowStudentSuggestions(false),
                        180
                      );
                    }}
                    onChange={(e) => {
                      setStudentName(e.target.value);
                      setShowStudentSuggestions(true);
                    }}
                    placeholder="Ej.: Bernal, Andrade, 0955..."
                    className="w-full rounded-xl border border-ue-border bg-background py-2 pl-8 pr-7 text-xs text-foreground outline-none focus:border-ue-crimson"
                  />
                  {studentName && (
                    <button
                      type="button"
                      onClick={() => {
                        setStudentName("");
                        setStudentIdNumber("");
                        setStudentCode("");
                      }}
                      className="absolute right-2 top-1/2 -translate-y-1/2 rounded p-0.5 text-ue-gray hover:text-ue-crimson"
                      aria-label="Limpiar estudiante"
                    >
                      <X className="h-3.5 w-3.5" />
                    </button>
                  )}
                </div>

                {showStudentSuggestions &&
                  liveStudentSuggestions.length > 0 && (
                    <div className="absolute left-0 right-0 z-30 mt-1 max-h-72 overflow-y-auto rounded-2xl border border-ue-crimson/25 bg-white p-1.5 shadow-xl">
                      <p className="sticky top-0 z-10 bg-white px-2.5 py-1 text-[10px] font-bold uppercase tracking-wider text-ue-crimson">
                        {gradeCourse &&
                        assignedCourseLabels.includes(gradeCourse)
                          ? `${gradeCourse} • ${liveStudentSuggestions.length} estudiante(s)`
                          : `Todos mis estudiantes (${liveStudentSuggestions.length})`}
                      </p>
                      {liveStudentSuggestions.map((st) => (
                        <button
                          key={st.id}
                          type="button"
                          onMouseDown={(e) => {
                            e.preventDefault();
                            setStudentName(st.studentName);
                            setStudentIdNumber(st.studentIdNumber);
                            setStudentCode(
                              `EST-${st.studentIdNumber.slice(-4)}`
                            );
                            setGradeCourse(st.gradeCourse);
                            setShowStudentSuggestions(false);
                          }}
                          className="flex w-full items-start gap-2 rounded-xl px-2.5 py-2 text-left transition hover:bg-ue-crimson-soft/45"
                        >
                          <span className="mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-lg bg-ue-crimson-soft text-ue-crimson">
                            <GraduationCap className="h-3.5 w-3.5" />
                          </span>
                          <div className="min-w-0 flex-1">
                            <p className="truncate text-xs font-bold text-foreground">
                              {st.studentName}
                            </p>
                            <p className="truncate text-[10px] text-ue-gray">
                              {st.gradeCourse} • C.I. {st.studentIdNumber}
                            </p>
                          </div>
                        </button>
                      ))}
                    </div>
                  )}
              </div>

              <div>
                <label className="block text-xs font-semibold text-foreground/75">
                  Código Expediente (opcional)
                </label>
                <input
                  type="text"
                  value={studentCode}
                  onChange={(e) => setStudentCode(e.target.value)}
                  placeholder="Ej.: DECE-2026-014"
                  className="mt-1 w-full rounded-xl border border-ue-border bg-background px-3 py-2 text-xs text-foreground outline-none focus:border-ue-crimson"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-foreground/75">
                  Curso / Paralelo *
                </label>
                {courseOptions.length > 0 ? (
                  <select
                    required
                    value={gradeCourse}
                    onChange={(e) => {
                      const nextCourse = e.target.value;
                      setGradeCourse(nextCourse);
                      if (nextCourse && studentName) {
                        const stillMatches = directoryStudents.some(
                          (st) =>
                            st.studentName === studentName &&
                            st.gradeCourse === nextCourse
                        );
                        if (!stillMatches) {
                          setStudentName("");
                          setStudentCode("");
                        }
                      }
                    }}
                    className="mt-1 w-full rounded-xl border border-ue-border bg-background px-3 py-2 text-xs text-foreground outline-none focus:border-ue-crimson"
                  >
                    <option value="">
                      — Todos mis cursos ({directoryStudents.length} est.) —
                    </option>
                    {courseOptions.map((c) => (
                      <option key={c.label} value={c.label}>
                        {c.label} ({c.count} est.)
                      </option>
                    ))}
                  </select>
                ) : (
                  <input
                    type="text"
                    required
                    value={gradeCourse}
                    onChange={(e) => setGradeCourse(e.target.value)}
                    placeholder='Ej.: 10mo EGB "A"'
                    className="mt-1 w-full rounded-xl border border-ue-border bg-background px-3 py-2 text-xs text-foreground outline-none focus:border-ue-crimson"
                  />
                )}
              </div>
            </div>

            <div className="grid gap-3 sm:grid-cols-3">
              <div>
                <label className="block text-xs font-semibold text-foreground/75">
                  Motivo / Categoría *
                </label>
                <select
                  value={category}
                  onChange={(e) => setCategory(e.target.value as DeceCategory)}
                  className="mt-1 w-full rounded-xl border border-ue-border bg-background px-3 py-2 text-xs text-foreground outline-none focus:border-ue-crimson"
                >
                  {Object.entries(CATEGORY_LABELS).map(([k, lbl]) => (
                    <option key={k} value={k}>
                      {lbl}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-foreground/75">
                  Prioridad *
                </label>
                <select
                  value={priority}
                  onChange={(e) => setPriority(e.target.value as DecePriority)}
                  className="mt-1 w-full rounded-xl border border-ue-border bg-background px-3 py-2 text-xs text-foreground outline-none focus:border-ue-crimson"
                >
                  <option value="baja">Baja</option>
                  <option value="media">Media</option>
                  <option value="alta">Alta</option>
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-foreground/75">
                  Vincular Documento de Respaldo (opcional)
                </label>
                <select
                  value={linkedDocId}
                  onChange={(e) => setLinkedDocId(e.target.value)}
                  className="mt-1 w-full rounded-xl border border-ue-border bg-background px-3 py-2 text-xs text-foreground outline-none focus:border-ue-crimson"
                >
                  <option value="">— Sin documento vinculado —</option>
                  {availableDocsForLink.map((doc) => (
                    <option key={doc.id} value={doc.id}>
                      {doc.title}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-foreground/75">
                Descripción de la Situación / Observación Docente *
              </label>
              <textarea
                rows={3}
                required
                minLength={10}
                value={summary}
                onChange={(e) => setSummary(e.target.value)}
                placeholder="Describe brevemente la novedad observada en aula o el requerimiento de acompañamiento DECE..."
                className="mt-1 w-full rounded-xl border border-ue-border bg-background px-3 py-2 text-xs text-foreground outline-none focus:border-ue-crimson"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-foreground/75">
                Acciones Pedagógicas Aplicadas / Recomendaciones (opcional)
              </label>
              <textarea
                rows={2}
                value={recommendations}
                onChange={(e) => setRecommendations(e.target.value)}
                placeholder="Ej.: Refuerzo académico asignado, entrevista con representante legal..."
                className="mt-1 w-full rounded-xl border border-ue-border bg-background px-3 py-2 text-xs text-foreground outline-none focus:border-ue-crimson"
              />
            </div>

            <label className="flex cursor-pointer items-start gap-2.5 rounded-2xl border border-ue-crimson/20 bg-ue-crimson-soft/35 p-3.5 text-xs">
              <input
                type="checkbox"
                checked={notifySecretaria}
                onChange={(e) => setNotifySecretaria(e.target.checked)}
                className="mt-0.5 h-4 w-4 rounded border-ue-crimson/40 accent-ue-crimson"
              />
              <div>
                <p className="flex items-center gap-1.5 font-bold text-ue-crimson-deep">
                  <Bell className="h-3.5 w-3.5 text-ue-crimson" />
                  Generar PDF oficial y notificar a Secretaría para avisar al
                  representante legal
                </p>
                <p className="mt-0.5 text-[11px] text-foreground/75">
                  El sistema emitirá automáticamente el reporte oficial PDF con
                  sello SHA-256 (indexado en IA) y enviará la alerta a{" "}
                  <strong>Secretaría General</strong> y{" "}
                  <strong>Rectorado</strong> para su despacho al representante
                  sin exponer datos personales (LOPDP).
                </p>
              </div>
            </label>

            {formError && (
              <div className="flex items-start gap-2 rounded-xl border border-ue-crimson/30 bg-ue-crimson-soft/60 p-3 text-xs text-ue-crimson-deep">
                <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-ue-crimson" />
                <span>{formError}</span>
              </div>
            )}

            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setShowForm(false)}
                className="rounded-xl border border-ue-border px-4 py-2 text-xs font-semibold text-foreground/70 hover:bg-background"
              >
                Cancelar
              </button>
              <button
                type="submit"
                disabled={submitting}
                className="inline-flex items-center gap-2 rounded-xl bg-ue-crimson px-5 py-2 text-xs font-bold text-white shadow-sm hover:bg-ue-crimson-dark disabled:opacity-60"
              >
                {submitting ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin text-ue-gold" />
                ) : (
                  <Send className="h-3.5 w-3.5 text-ue-gold" />
                )}
                {notifySecretaria
                  ? "Guardar y Enviar a Secretaría"
                  : "Guardar Ficha Segura"}
              </button>
            </div>
          </form>
        </section>
      )}

      {/* Bandeja de Casos + Informes DECE del Repositorio */}
      <section className="grid gap-5 lg:grid-cols-12">
        {/* Casos de Seguimiento Autorizados */}
        <div className="rounded-3xl border border-ue-border bg-white p-6 shadow-sm lg:col-span-7">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-ue-crimson-soft text-ue-crimson">
              <HeartHandshake className="h-4 w-4" />
            </div>
            <div>
              <h3 className="text-base font-bold text-foreground">
                Fichas de Seguimiento Estudiantil ({cases.length})
              </h3>
              <p className="text-xs text-foreground/60">
                Casos bajo tu seguimiento con control de estado y recomendaciones
              </p>
            </div>
          </div>

          <div className="mt-4 max-h-[420px] space-y-3 overflow-y-auto pr-1">
            {cases.length === 0 ? (
              <div className="rounded-2xl border border-dashed border-ue-border bg-background/60 p-8 text-center text-xs text-ue-gray">
                No tienes fichas de seguimiento registradas todavía. Haz clic en{" "}
                <strong>Registrar Seguimiento / Derivación</strong> para crear
                una.
              </div>
            ) : (
              cases.map((c) => {
                const pStyle = PRIORITY_STYLE[c.priority];
                const sStyle = STATUS_STYLE[c.status];
                return (
                  <article
                    key={c.id}
                    className="rounded-2xl border border-ue-border/80 bg-background/50 p-4"
                  >
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div>
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="font-mono text-[11px] font-bold text-ue-crimson">
                            {c.studentCode}
                          </span>
                          <span
                            className={`rounded-full border px-2 py-0.5 text-[10px] font-semibold ${pStyle.className}`}
                          >
                            {pStyle.label}
                          </span>
                          <span
                            className={`rounded-full border px-2 py-0.5 text-[10px] font-semibold ${sStyle.className}`}
                          >
                            {sStyle.label}
                          </span>
                          {c.secretariaDispatchStatus === "notificado" && (
                            <span className="inline-flex items-center gap-1 rounded-full border border-emerald-600/25 bg-emerald-50 px-2 py-0.5 text-[10px] font-bold text-emerald-700">
                              <CheckCircle2 className="h-3 w-3" />
                              Notificado al representante
                              {c.secretariaDispatchCode
                                ? ` (${c.secretariaDispatchCode})`
                                : ""}
                            </span>
                          )}
                          {c.secretariaDispatchStatus === "pendiente" && (
                            <span className="inline-flex items-center gap-1 rounded-full border border-amber-500/30 bg-amber-50 px-2 py-0.5 text-[10px] font-bold text-amber-800">
                              <Bell className="h-3 w-3" />
                              Enviado a Secretaría (pendiente)
                            </span>
                          )}
                        </div>
                        <h4 className="mt-1.5 text-sm font-bold text-foreground">
                          {c.studentName}{" "}
                          <span className="font-normal text-ue-gray">
                            • {c.gradeCourse}
                          </span>
                        </h4>
                        <p className="text-[11px] font-semibold text-ue-crimson">
                          {CATEGORY_LABELS[c.category]}
                        </p>
                      </div>

                      <select
                        value={c.status}
                        disabled={updatingId === c.id}
                        onChange={(e) =>
                          handleUpdateStatus(
                            c.id,
                            e.target.value as DeceCaseStatus
                          )
                        }
                        className="rounded-lg border border-ue-border bg-white px-2 py-1 text-[11px] font-semibold text-foreground outline-none focus:border-ue-crimson"
                      >
                        <option value="abierto">Abierto / Derivado</option>
                        <option value="en_seguimiento">En Seguimiento</option>
                        <option value="cerrado">Cerrado</option>
                      </select>
                    </div>

                    <p className="mt-2 text-xs leading-relaxed text-foreground/80">
                      {c.summary}
                    </p>
                    <p className="mt-2 rounded-xl bg-white p-2.5 text-[11px] text-foreground/75 ring-1 ring-ue-border/60">
                      <strong>Orientación / Acciones:</strong>{" "}
                      {c.recommendations}
                    </p>

                    <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2 text-[11px] text-ue-gray">
                      <span className="inline-flex items-center gap-1">
                        <Clock className="h-3 w-3" />
                        Actualizado: {formatDate(c.updatedAt)}
                      </span>
                      <div className="flex flex-wrap items-center gap-2.5">
                        {c.reportDocumentId && (
                          <button
                            type="button"
                            onClick={() =>
                              setPreviewDocId(c.reportDocumentId ?? null)
                            }
                            className="inline-flex items-center gap-1 rounded-lg border border-ue-crimson/30 bg-ue-crimson-soft/60 px-2 py-1 text-[11px] font-bold text-ue-crimson transition hover:bg-ue-crimson hover:text-white"
                          >
                            <Eye className="h-3 w-3" />
                            Ver PDF oficial
                          </button>
                        )}
                        {c.documentId && (
                          <a
                            href={`/api/documents/${c.documentId}/download`}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1 font-bold text-ue-crimson hover:underline"
                          >
                            <Download className="h-3 w-3" />
                            {c.documentTitle || "Ver respaldo adjunto"}
                          </a>
                        )}
                      </div>
                    </div>
                  </article>
                );
              })
            )}
          </div>
        </div>

        {/* Informes DECE del Repositorio */}
        <div className="rounded-3xl border border-ue-border bg-white p-6 shadow-sm lg:col-span-5">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-ue-gold-soft text-[#7A5900]">
              <ShieldCheck className="h-4 w-4" />
            </div>
            <div>
              <h3 className="text-base font-bold text-foreground">
                Reportes DECE Indexados ({deceDocuments.length})
              </h3>
              <p className="text-xs text-foreground/60">
                Informes de consejería y adaptaciones con acceso autorizado
              </p>
            </div>
          </div>

          <div className="mt-4 max-h-[420px] space-y-3 overflow-y-auto pr-1">
            {deceDocuments.length === 0 ? (
              <div className="rounded-2xl border border-dashed border-ue-border bg-background/60 p-6 text-center text-xs text-ue-gray">
                No existen reportes DECE o de consejería estudiantil indexados
                bajo tu nivel de autorización en este momento.
              </div>
            ) : (
              deceDocuments.map((doc) => (
                <div
                  key={doc.id}
                  className="rounded-2xl border border-ue-border/80 bg-background/60 p-3.5"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="flex items-center gap-1.5 text-xs font-bold text-foreground">
                        <FileText className="h-3.5 w-3.5 shrink-0 text-ue-crimson" />
                        <span className="truncate">{doc.title}</span>
                      </p>
                      <p className="mt-0.5 text-[11px] text-ue-gray">
                        {doc.originDepartment ?? "DECE"} •{" "}
                        {formatDate(doc.createdAt)}
                      </p>
                    </div>
                    <a
                      href={`/api/documents/${doc.id}/download`}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex shrink-0 items-center gap-1 rounded-lg bg-ue-crimson px-2.5 py-1.5 text-[11px] font-bold text-white hover:bg-ue-crimson-dark"
                    >
                      <Download className="h-3 w-3" />
                      Abrir
                    </a>
                  </div>
                  {doc.summary && (
                    <p className="mt-2 line-clamp-2 text-[11px] text-foreground/75">
                      {doc.summary}
                    </p>
                  )}
                </div>
              ))
            )}
          </div>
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
