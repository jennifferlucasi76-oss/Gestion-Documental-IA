"use client";

import { useState, type ChangeEvent, type FormEvent } from "react";
import {
  AlertCircle,
  CheckCircle2,
  Download,
  Edit3,
  FileSpreadsheet,
  GraduationCap,
  Loader2,
  Mail,
  Phone,
  Search,
  Trash2,
  Upload,
  UserPlus,
  Users,
  X,
} from "lucide-react";
import type { StudentDirectoryRecord } from "@/lib/students-store";

const GRADE_OPTIONS = [
  "1ro EGB",
  "2do EGB",
  "3ro EGB",
  "4to EGB",
  "5to EGB",
  "6to EGB",
  "7mo EGB",
  "8vo EGB",
  "9no EGB",
  "10mo EGB",
  "1ro BGU",
  "2do BGU",
  "3ro BGU",
];

const PARALLEL_OPTIONS = ["A", "B", "C", "D"];
const SHIFT_OPTIONS = ["Matutina", "Vespertina"];

interface BulkSummary {
  totalRows: number;
  newCount: number;
  existingCount: number;
  errorCount: number;
  canImport: boolean;
}

interface BulkIssue {
  rowNumber: number;
  studentIdNumber: string;
  studentName: string;
  messages: string[];
}

export function StudentsDirectoryManager({
  initialStudents,
}: {
  initialStudents: StudentDirectoryRecord[];
}) {
  const [students, setStudents] =
    useState<StudentDirectoryRecord[]>(initialStudents);
  const [mode, setMode] = useState<"individual" | "excel">("excel");

  // Filtros y selección en tabla
  const [searchQuery, setSearchQuery] = useState("");
  const [gradeFilter, setGradeFilter] = useState<string>("Todos");
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [deletingBulk, setDeletingBulk] = useState(false);

  // Registro individual
  const [studentIdNumber, setStudentIdNumber] = useState("");
  const [studentName, setStudentName] = useState("");
  const [grade, setGrade] = useState("10mo EGB");
  const [parallel, setParallel] = useState("A");
  const [shift, setShift] = useState("Matutina");
  const [repIdNumber, setRepIdNumber] = useState("");
  const [repName, setRepName] = useState("");
  const [repEmail, setRepEmail] = useState("");
  const [repPhone, setRepPhone] = useState("");
  const [savingOne, setSavingOne] = useState(false);
  const [oneError, setOneError] = useState<string | null>(null);
  const [oneSuccess, setOneSuccess] = useState<string | null>(null);

  // Carga masiva Excel
  const [templateRows, setTemplateRows] = useState("25");
  const [excelFile, setExcelFile] = useState<File | null>(null);
  const [validatingExcel, setValidatingExcel] = useState(false);
  const [bulkSummary, setBulkSummary] = useState<BulkSummary | null>(null);
  const [bulkIssues, setBulkIssues] = useState<BulkIssue[]>([]);
  const [importingExcel, setImportingExcel] = useState(false);
  const [bulkError, setBulkError] = useState<string | null>(null);
  const [bulkSuccess, setBulkSuccess] = useState<string | null>(null);

  // Modal de edición
  const [editing, setEditing] = useState<StudentDirectoryRecord | null>(null);
  const [editSaving, setEditSaving] = useState(false);
  const [editError, setEditError] = useState<string | null>(null);

  const uniqueRepsCount = new Set(students.map((s) => s.repIdNumber)).size;
  const uniqueCoursesCount = new Set(
    students.map((s) => `${s.grade} ${s.parallel}`)
  ).size;

  const parsedTemplateRows = Math.min(
    500,
    Math.max(1, Number(templateRows) || 25)
  );

  async function handleCreateOne(e: FormEvent) {
    e.preventDefault();
    setSavingOne(true);
    setOneError(null);
    setOneSuccess(null);

    try {
      const res = await fetch("/api/directory/students", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          studentIdNumber,
          studentName,
          grade,
          parallel,
          shift,
          repIdNumber,
          repName,
          repEmail,
          repPhone,
        }),
      });
      const payload = (await res.json()) as {
        ok?: boolean;
        student?: StudentDirectoryRecord;
        error?: string;
      };
      if (!res.ok || !payload.student) {
        setOneError(payload.error || "No se pudo registrar el estudiante.");
      } else {
        setStudents((prev) => [payload.student!, ...prev]);
        setStudentIdNumber("");
        setStudentName("");
        setRepIdNumber("");
        setRepName("");
        setRepEmail("");
        setRepPhone("");
        setOneSuccess(
          `Estudiante ${payload.student.studentName} y su representante ${payload.student.repName} registrados correctamente.`
        );
      }
    } catch {
      setOneError("Error de red al guardar el estudiante.");
    } finally {
      setSavingOne(false);
    }
  }

  async function handleSelectExcel(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0] ?? null;
    setExcelFile(file);
    setBulkSummary(null);
    setBulkIssues([]);
    setBulkError(null);
    setBulkSuccess(null);

    if (!file) return;

    setValidatingExcel(true);
    try {
      const fd = new FormData();
      fd.append("file", file);
      fd.append("dryRun", "true");
      const res = await fetch("/api/directory/students/bulk", {
        method: "POST",
        body: fd,
      });
      const payload = (await res.json()) as {
        summary?: BulkSummary;
        issues?: BulkIssue[];
        error?: string;
      };
      if (!res.ok) {
        setBulkError(payload.error || "No se pudo validar el archivo Excel.");
      } else {
        setBulkSummary(payload.summary ?? null);
        setBulkIssues(payload.issues ?? []);
      }
    } catch {
      setBulkError("Error de conexión durante la validación previa del Excel.");
    } finally {
      setValidatingExcel(false);
    }
  }

  async function handleImportExcel() {
    if (!excelFile || !bulkSummary?.canImport) return;
    setImportingExcel(true);
    setBulkError(null);
    setBulkSuccess(null);

    try {
      const fd = new FormData();
      fd.append("file", excelFile);
      fd.append("dryRun", "false");
      const res = await fetch("/api/directory/students/bulk", {
        method: "POST",
        body: fd,
      });
      const payload = (await res.json()) as {
        ok?: boolean;
        createdCount?: number;
        skippedExistingCount?: number;
        createdStudents?: StudentDirectoryRecord[];
        error?: string;
      };
      if (!res.ok || !payload.ok) {
        setBulkError(
          payload.error || "No se pudo completar la importación masiva."
        );
      } else {
        if (payload.createdStudents && payload.createdStudents.length > 0) {
          setStudents((prev) => [...payload.createdStudents!, ...prev]);
        }
        setBulkSuccess(
          `Importación completada: ${payload.createdCount ?? 0} estudiante(s) nuevo(s) registrado(s)` +
            ((payload.skippedExistingCount ?? 0) > 0
              ? ` y ${payload.skippedExistingCount} ya existente(s) omitido(s) sin alterarlos.`
              : ".")
        );
        setExcelFile(null);
        setBulkSummary(null);
        setBulkIssues([]);
      }
    } catch {
      setBulkError("Error de red al importar el archivo Excel.");
    } finally {
      setImportingExcel(false);
    }
  }

  async function handleSaveEdit(e: FormEvent) {
    e.preventDefault();
    if (!editing) return;
    setEditSaving(true);
    setEditError(null);

    try {
      const res = await fetch("/api/directory/students", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(editing),
      });
      const payload = (await res.json()) as {
        ok?: boolean;
        student?: StudentDirectoryRecord;
        error?: string;
      };
      if (!res.ok || !payload.student) {
        setEditError(payload.error || "No se pudo actualizar el registro.");
      } else {
        setStudents((prev) =>
          prev.map((s) => (s.id === payload.student!.id ? payload.student! : s))
        );
        setEditing(null);
      }
    } catch {
      setEditError("Error de conexión al guardar cambios.");
    } finally {
      setEditSaving(false);
    }
  }

  async function handleDeleteIds(ids: string[]) {
    if (ids.length === 0) return;
    const msg =
      ids.length === 1
        ? "¿Eliminar este registro de estudiante y su vínculo con el representante?"
        : `¿Eliminar los ${ids.length} estudiantes seleccionados del directorio?`;
    if (!window.confirm(msg)) return;

    setDeletingBulk(true);
    try {
      const res = await fetch("/api/directory/students", {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ids }),
      });
      if (res.ok) {
        const delSet = new Set(ids);
        setStudents((prev) => prev.filter((s) => !delSet.has(s.id)));
        setSelectedIds((prev) => prev.filter((id) => !delSet.has(id)));
      }
    } finally {
      setDeletingBulk(false);
    }
  }

  const q = searchQuery.trim().toLowerCase();
  const filteredStudents = students.filter((s) => {
    if (gradeFilter !== "Todos" && s.grade !== gradeFilter) return false;
    if (!q) return true;
    return [
      s.studentName,
      s.studentIdNumber,
      s.grade,
      s.parallel,
      s.repName,
      s.repIdNumber,
      s.repEmail,
      s.repPhone,
    ]
      .join(" ")
      .toLowerCase()
      .includes(q);
  });

  const allVisibleSelected =
    filteredStudents.length > 0 &&
    filteredStudents.every((s) => selectedIds.includes(s.id));

  function toggleSelectAllVisible() {
    if (allVisibleSelected) {
      const visibleSet = new Set(filteredStudents.map((s) => s.id));
      setSelectedIds((prev) => prev.filter((id) => !visibleSet.has(id)));
    } else {
      const merged = new Set([
        ...selectedIds,
        ...filteredStudents.map((s) => s.id),
      ]);
      setSelectedIds(Array.from(merged));
    }
  }

  function toggleOne(id: string) {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
    );
  }

  return (
    <div className="space-y-6">
      {/* KPIs del Directorio */}
      <section className="grid gap-4 sm:grid-cols-3">
        <div className="rounded-2xl border border-ue-border bg-white p-5 shadow-sm">
          <div className="flex items-center justify-between">
            <p className="text-xs font-semibold text-foreground/65">
              Estudiantes Registrados
            </p>
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-ue-crimson-soft text-ue-crimson">
              <GraduationCap className="h-4 w-4" />
            </div>
          </div>
          <p className="mt-2 text-3xl font-extrabold text-ue-crimson">
            {students.length}
          </p>
          <p className="mt-1 text-xs text-ue-gray">
            Vinculados a su representante legal
          </p>
        </div>

        <div className="rounded-2xl border border-ue-border bg-white p-5 shadow-sm">
          <div className="flex items-center justify-between">
            <p className="text-xs font-semibold text-foreground/65">
              Representantes Únicos
            </p>
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-ue-gold-soft text-[#7A5900]">
              <Users className="h-4 w-4" />
            </div>
          </div>
          <p className="mt-2 text-3xl font-extrabold text-foreground">
            {uniqueRepsCount}
          </p>
          <p className="mt-1 text-xs text-ue-gray">
            Listos para despacho automático por correo
          </p>
        </div>

        <div className="rounded-2xl border border-ue-border bg-white p-5 shadow-sm">
          <div className="flex items-center justify-between">
            <p className="text-xs font-semibold text-foreground/65">
              Cursos / Paralelos
            </p>
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-emerald-50 text-emerald-700">
              <FileSpreadsheet className="h-4 w-4" />
            </div>
          </div>
          <p className="mt-2 text-3xl font-extrabold text-emerald-700">
            {uniqueCoursesCount}
          </p>
          <p className="mt-1 text-xs text-ue-gray">
            Protección LOPDP: solo Secretaría y Rector
          </p>
        </div>
      </section>

      {/* Panel de Alta: Individual vs Carga Masiva Excel */}
      <section className="rounded-3xl border border-ue-border bg-white p-6 shadow-sm">
        <div className="flex flex-col justify-between gap-4 border-b border-ue-border pb-5 sm:flex-row sm:items-center">
          <div>
            <h2 className="text-lg font-bold text-foreground">
              Directorio de Estudiantes y Representantes Legales
            </h2>
            <p className="mt-0.5 text-xs text-foreground/65">
              Registra estudiantes y sus representantes de forma individual o
              mediante carga masiva en Excel oficial.
            </p>
          </div>

          <div className="inline-grid grid-cols-2 rounded-xl border border-ue-border bg-background p-1">
            <button
              type="button"
              onClick={() => setMode("individual")}
              className={`inline-flex items-center justify-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-bold transition ${
                mode === "individual"
                  ? "bg-ue-crimson text-white shadow-sm"
                  : "text-foreground/75 hover:text-ue-crimson"
              }`}
            >
              <UserPlus className="h-3.5 w-3.5" />
              Registro Individual
            </button>
            <button
              type="button"
              onClick={() => setMode("excel")}
              className={`inline-flex items-center justify-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-bold transition ${
                mode === "excel"
                  ? "bg-ue-crimson text-white shadow-sm"
                  : "text-foreground/75 hover:text-ue-crimson"
              }`}
            >
              <FileSpreadsheet className="h-3.5 w-3.5" />
              Carga Masiva (Excel)
            </button>
          </div>
        </div>

        {/* MODO CARGA MASIVA EXCEL */}
        {mode === "excel" && (
          <div className="mt-5 grid gap-5 lg:grid-cols-2">
            {/* Paso 1: Descargar Plantilla Configurable */}
            <div className="flex flex-col justify-between rounded-2xl border border-ue-border bg-background/60 p-5">
              <div>
                <span className="inline-block rounded-full bg-ue-gold-soft px-2.5 py-0.5 text-[11px] font-bold text-[#7A5900]">
                  Paso 1
                </span>
                <h3 className="mt-2 text-base font-bold text-foreground">
                  Descarga el formato oficial de Excel
                </h3>
                <p className="mt-1 text-xs leading-relaxed text-foreground/70">
                  Plantilla institucional con el escudo de la{" "}
                  <strong>Unidad Educativa San José</strong>, bloques separados
                  de <strong>Estudiante</strong> y{" "}
                  <strong>Representante Legal</strong> y listas desplegables de
                  Curso, Paralelo y Jornada.
                </p>

                <div className="mt-4 rounded-xl border border-ue-border bg-white p-3.5">
                  <label className="block text-xs font-semibold text-foreground/80">
                    Número de filas (estudiantes) en la plantilla
                  </label>
                  <input
                    type="number"
                    min={1}
                    max={500}
                    value={templateRows}
                    onChange={(e) => setTemplateRows(e.target.value)}
                    className="mt-1.5 w-36 rounded-xl border border-ue-border bg-background px-3 py-2 text-sm font-bold text-ue-crimson outline-none focus:border-ue-crimson"
                  />
                  <p className="mt-1 text-[11px] text-ue-gray">
                    Se generarán {parsedTemplateRows} filas numeradas (máx.
                    500).
                  </p>
                </div>
              </div>

              <a
                href={`/api/directory/students/template?rows=${parsedTemplateRows}`}
                className="mt-5 inline-flex w-full items-center justify-center gap-2 rounded-xl bg-ue-crimson px-4 py-2.5 text-xs font-bold text-white shadow-sm transition hover:bg-ue-crimson-dark"
              >
                <Download className="h-4 w-4 text-ue-gold" />
                Descargar plantilla ({parsedTemplateRows} estudiantes)
              </a>
            </div>

            {/* Paso 2: Subir Excel con Pre-Validación en Vivo */}
            <div className="flex flex-col justify-between rounded-2xl border border-ue-border bg-background/60 p-5">
              <div>
                <span className="inline-block rounded-full bg-ue-crimson-soft px-2.5 py-0.5 text-[11px] font-bold text-ue-crimson">
                  Paso 2
                </span>
                <h3 className="mt-2 text-base font-bold text-foreground">
                  Sube el archivo completado (.xlsx)
                </h3>
                <p className="mt-1 text-xs leading-relaxed text-foreground/70">
                  Al seleccionar el archivo se validarán automáticamente cédulas
                  (10 dígitos), correos y teléfonos antes de importar. Los
                  estudiantes ya existentes se omiten sin alterarlos.
                </p>

                <label className="mt-4 flex cursor-pointer flex-col items-center justify-center rounded-2xl border-2 border-dashed border-ue-crimson/35 bg-white px-4 py-6 text-center transition hover:border-ue-crimson hover:bg-ue-crimson-soft/20">
                  <Upload className="h-6 w-6 text-ue-crimson" />
                  <p className="mt-2 text-xs font-bold text-foreground">
                    {excelFile
                      ? `${excelFile.name} (${(excelFile.size / 1024).toFixed(1)} KB)`
                      : "Haz clic para seleccionar el archivo .xlsx"}
                  </p>
                  <input
                    type="file"
                    accept=".xlsx"
                    onChange={handleSelectExcel}
                    className="hidden"
                  />
                </label>

                {validatingExcel && (
                  <p className="mt-3 flex items-center gap-2 text-xs font-semibold text-ue-crimson">
                    <Loader2 className="h-4 w-4 animate-spin" />
                    Validando filas, cédulas y correos...
                  </p>
                )}

                {/* Resumen de pre-validación */}
                {bulkSummary && (
                  <div
                    className={`mt-3 rounded-xl border p-3 text-xs ${
                      bulkSummary.errorCount > 0
                        ? "border-ue-crimson/35 bg-ue-crimson-soft/70 text-ue-crimson-deep"
                        : bulkSummary.newCount > 0
                          ? "border-emerald-600/25 bg-emerald-50 text-emerald-900"
                          : "border-amber-400/40 bg-amber-50 text-amber-900"
                    }`}
                  >
                    <p className="font-bold">
                      Filas detectadas: {bulkSummary.totalRows} • Nuevos:{" "}
                      {bulkSummary.newCount} • Ya registrados:{" "}
                      {bulkSummary.existingCount} • Con error:{" "}
                      {bulkSummary.errorCount}
                    </p>
                    {bulkSummary.errorCount > 0 ? (
                      <p className="mt-1 text-[11px]">
                        Corrige los errores indicados abajo en tu Excel antes de
                        subirlo:
                      </p>
                    ) : bulkSummary.newCount === 0 ? (
                      <p className="mt-1 text-[11px]">
                        Todos los estudiantes del archivo ya existen en el
                        sistema.
                      </p>
                    ) : (
                      <p className="mt-1 text-[11px]">
                        Archivo validado correctamente. Listo para importar{" "}
                        <strong>{bulkSummary.newCount}</strong> estudiante(s)
                        nuevo(s).
                      </p>
                    )}

                    {bulkIssues.length > 0 && (
                      <ul className="mt-2 max-h-36 space-y-1 overflow-y-auto rounded-lg bg-white/80 p-2 text-[11px]">
                        {bulkIssues.map((iss, i) => (
                          <li key={i}>
                            <strong>
                              Fila {iss.rowNumber} ({iss.studentName}):
                            </strong>{" "}
                            {iss.messages.join(" • ")}
                          </li>
                        ))}
                      </ul>
                    )}
                  </div>
                )}

                {bulkError && (
                  <div className="mt-3 flex items-start gap-2 rounded-xl border border-ue-crimson/30 bg-ue-crimson-soft/60 p-3 text-xs text-ue-crimson-deep">
                    <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-ue-crimson" />
                    <span>{bulkError}</span>
                  </div>
                )}

                {bulkSuccess && (
                  <div className="mt-3 flex items-start gap-2 rounded-xl border border-emerald-600/25 bg-emerald-50 p-3 text-xs text-emerald-800">
                    <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
                    <span>{bulkSuccess}</span>
                  </div>
                )}
              </div>

              <button
                type="button"
                disabled={importingExcel || !bulkSummary?.canImport}
                onClick={handleImportExcel}
                className="mt-5 inline-flex w-full items-center justify-center gap-2 rounded-xl bg-ue-crimson px-4 py-2.5 text-xs font-bold text-white shadow-sm transition hover:bg-ue-crimson-dark disabled:cursor-not-allowed disabled:opacity-50"
              >
                {importingExcel ? (
                  <Loader2 className="h-4 w-4 animate-spin text-ue-gold" />
                ) : (
                  <Upload className="h-4 w-4 text-ue-gold" />
                )}
                {importingExcel
                  ? "Importando estudiantes..."
                  : "Importar estudiantes masivamente"}
              </button>
            </div>
          </div>
        )}

        {/* MODO REGISTRO INDIVIDUAL */}
        {mode === "individual" && (
          <form onSubmit={handleCreateOne} className="mt-5 space-y-4">
            <div className="rounded-2xl border border-ue-border bg-background/50 p-4">
              <p className="text-xs font-bold uppercase tracking-wider text-ue-crimson">
                1. Datos del Estudiante
              </p>
              <div className="mt-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
                <div>
                  <label className="block text-[11px] font-semibold text-foreground/75">
                    Cédula Estudiante (10 dígitos) *
                  </label>
                  <input
                    type="text"
                    required
                    maxLength={10}
                    value={studentIdNumber}
                    onChange={(e) =>
                      setStudentIdNumber(e.target.value.replace(/\D/g, ""))
                    }
                    placeholder="0958412367"
                    className="mt-1 w-full rounded-xl border border-ue-border bg-white px-3 py-2 text-xs outline-none focus:border-ue-crimson"
                  />
                </div>
                <div className="lg:col-span-2">
                  <label className="block text-[11px] font-semibold text-foreground/75">
                    Nombres Completos Estudiante *
                  </label>
                  <input
                    type="text"
                    required
                    value={studentName}
                    onChange={(e) => setStudentName(e.target.value)}
                    placeholder="Ej.: Mateo Sebastián Vera Alvarado"
                    className="mt-1 w-full rounded-xl border border-ue-border bg-white px-3 py-2 text-xs outline-none focus:border-ue-crimson"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-foreground/75">
                    Curso / Grado *
                  </label>
                  <select
                    value={grade}
                    onChange={(e) => setGrade(e.target.value)}
                    className="mt-1 w-full rounded-xl border border-ue-border bg-white px-3 py-2 text-xs outline-none focus:border-ue-crimson"
                  >
                    {GRADE_OPTIONS.map((g) => (
                      <option key={g} value={g}>
                        {g}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label className="block text-[11px] font-semibold text-foreground/75">
                      Paralelo *
                    </label>
                    <select
                      value={parallel}
                      onChange={(e) => setParallel(e.target.value)}
                      className="mt-1 w-full rounded-xl border border-ue-border bg-white px-2.5 py-2 text-xs outline-none focus:border-ue-crimson"
                    >
                      {PARALLEL_OPTIONS.map((p) => (
                        <option key={p} value={p}>
                          {p}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block text-[11px] font-semibold text-foreground/75">
                      Jornada
                    </label>
                    <select
                      value={shift}
                      onChange={(e) => setShift(e.target.value)}
                      className="mt-1 w-full rounded-xl border border-ue-border bg-white px-2 py-2 text-xs outline-none focus:border-ue-crimson"
                    >
                      {SHIFT_OPTIONS.map((s) => (
                        <option key={s} value={s}>
                          {s}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>
              </div>
            </div>

            <div className="rounded-2xl border border-ue-border bg-background/50 p-4">
              <p className="text-xs font-bold uppercase tracking-wider text-ue-crimson">
                2. Datos del Representante Legal
              </p>
              <div className="mt-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                <div>
                  <label className="block text-[11px] font-semibold text-foreground/75">
                    Cédula Representante (10 dígitos) *
                  </label>
                  <input
                    type="text"
                    required
                    maxLength={10}
                    value={repIdNumber}
                    onChange={(e) =>
                      setRepIdNumber(e.target.value.replace(/\D/g, ""))
                    }
                    placeholder="0916423980"
                    className="mt-1 w-full rounded-xl border border-ue-border bg-white px-3 py-2 text-xs outline-none focus:border-ue-crimson"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-foreground/75">
                    Nombres del Representante *
                  </label>
                  <input
                    type="text"
                    required
                    value={repName}
                    onChange={(e) => setRepName(e.target.value)}
                    placeholder="Ej.: Sr. Roberto Carlos Andrade"
                    className="mt-1 w-full rounded-xl border border-ue-border bg-white px-3 py-2 text-xs outline-none focus:border-ue-crimson"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-foreground/75">
                    Correo Electrónico *
                  </label>
                  <input
                    type="email"
                    required
                    value={repEmail}
                    onChange={(e) => setRepEmail(e.target.value)}
                    placeholder="representante@gmail.com"
                    className="mt-1 w-full rounded-xl border border-ue-border bg-white px-3 py-2 text-xs outline-none focus:border-ue-crimson"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-foreground/75">
                    Teléfono / Celular (10 dígitos) *
                  </label>
                  <input
                    type="text"
                    required
                    maxLength={10}
                    value={repPhone}
                    onChange={(e) =>
                      setRepPhone(e.target.value.replace(/\D/g, ""))
                    }
                    placeholder="0991234567"
                    className="mt-1 w-full rounded-xl border border-ue-border bg-white px-3 py-2 text-xs outline-none focus:border-ue-crimson"
                  />
                </div>
              </div>
            </div>

            {oneError && (
              <div className="flex items-start gap-2 rounded-xl border border-ue-crimson/30 bg-ue-crimson-soft/60 p-3 text-xs text-ue-crimson-deep">
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-ue-crimson" />
                <span>{oneError}</span>
              </div>
            )}

            {oneSuccess && (
              <div className="flex items-start gap-2 rounded-xl border border-emerald-600/25 bg-emerald-50 p-3 text-xs text-emerald-800">
                <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
                <span>{oneSuccess}</span>
              </div>
            )}

            <div className="flex justify-end">
              <button
                type="submit"
                disabled={savingOne}
                className="inline-flex items-center gap-2 rounded-xl bg-ue-crimson px-5 py-2.5 text-xs font-bold text-white shadow-sm transition hover:bg-ue-crimson-dark disabled:opacity-60"
              >
                {savingOne ? (
                  <Loader2 className="h-4 w-4 animate-spin text-ue-gold" />
                ) : (
                  <UserPlus className="h-4 w-4 text-ue-gold" />
                )}
                Registrar Estudiante y Representante
              </button>
            </div>
          </form>
        )}
      </section>

      {/* Tabla de Estudiantes y Representantes con Checklist */}
      <section className="rounded-3xl border border-ue-border bg-white p-6 shadow-sm">
        <div className="flex flex-col justify-between gap-3 lg:flex-row lg:items-center">
          <div>
            <h3 className="text-base font-bold text-foreground">
              Estudiantes y Representantes Registrados ({filteredStudents.length})
            </h3>
            <p className="text-xs text-foreground/60">
              Vinculados automáticamente a Búsqueda y Despacho y Seguimiento DECE
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {selectedIds.length > 0 && (
              <button
                type="button"
                disabled={deletingBulk}
                onClick={() => handleDeleteIds(selectedIds)}
                className="inline-flex items-center gap-1.5 rounded-xl bg-ue-crimson px-3.5 py-2 text-xs font-bold text-white shadow-sm hover:bg-ue-crimson-dark disabled:opacity-50"
              >
                <Trash2 className="h-3.5 w-3.5" />
                Eliminar seleccionados ({selectedIds.length})
              </button>
            )}

            <select
              value={gradeFilter}
              onChange={(e) => setGradeFilter(e.target.value)}
              className="rounded-xl border border-ue-border bg-background px-3 py-2 text-xs font-semibold text-foreground outline-none focus:border-ue-crimson"
            >
              <option value="Todos">Todos los cursos</option>
              {GRADE_OPTIONS.map((g) => (
                <option key={g} value={g}>
                  {g}
                </option>
              ))}
            </select>

            <div className="relative">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-ue-gray" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Buscar estudiante, cédula o representante..."
                className="w-64 rounded-xl border border-ue-border bg-background py-2 pl-8 pr-3 text-xs text-foreground outline-none focus:border-ue-crimson"
              />
            </div>
          </div>
        </div>

        <div className="mt-4 max-h-[420px] overflow-y-auto overflow-x-auto pr-1">
          <table className="w-full text-left text-xs">
            <thead className="sticky top-0 z-10 bg-white">
              <tr className="border-b border-ue-border uppercase tracking-wider text-ue-gray">
                <th className="py-2.5 pr-2">
                  <input
                    type="checkbox"
                    checked={allVisibleSelected}
                    onChange={toggleSelectAllVisible}
                    aria-label="Seleccionar todos"
                    className="h-4 w-4 accent-ue-crimson"
                  />
                </th>
                <th className="py-2.5 pr-3 font-semibold">Estudiante</th>
                <th className="py-2.5 pr-3 font-semibold">Curso</th>
                <th className="py-2.5 pr-3 font-semibold">Representante Legal</th>
                <th className="py-2.5 pr-3 font-semibold">Contacto</th>
                <th className="py-2.5 text-right font-semibold">Acciones</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-ue-border/60">
              {filteredStudents.length === 0 ? (
                <tr>
                  <td
                    colSpan={6}
                    className="py-8 text-center text-sm text-ue-gray"
                  >
                    Aún no hay estudiantes registrados que coincidan con la
                    búsqueda.
                  </td>
                </tr>
              ) : (
                filteredStudents.map((s) => (
                  <tr key={s.id} className="hover:bg-ue-crimson-soft/15">
                    <td className="py-2.5 pr-2">
                      <input
                        type="checkbox"
                        checked={selectedIds.includes(s.id)}
                        onChange={() => toggleOne(s.id)}
                        aria-label={`Seleccionar ${s.studentName}`}
                        className="h-4 w-4 accent-ue-crimson"
                      />
                    </td>
                    <td className="py-2.5 pr-3">
                      <p className="font-bold text-foreground">
                        {s.studentName}
                      </p>
                      <p className="font-mono text-[10px] text-ue-gray">
                        C.I. {s.studentIdNumber}
                      </p>
                    </td>
                    <td className="py-2.5 pr-3 whitespace-nowrap">
                      <span className="rounded-full bg-ue-crimson-soft px-2.5 py-0.5 text-[11px] font-bold text-ue-crimson">
                        {s.grade} &ldquo;{s.parallel}&rdquo;
                      </span>
                      <p className="mt-0.5 text-[10px] text-ue-gray">
                        {s.shift}
                      </p>
                    </td>
                    <td className="py-2.5 pr-3">
                      <p className="font-semibold text-foreground">
                        {s.repName}
                      </p>
                      <p className="font-mono text-[10px] text-ue-gray">
                        C.I. {s.repIdNumber}
                      </p>
                    </td>
                    <td className="py-2.5 pr-3 text-[11px] text-foreground/80">
                      <p className="flex items-center gap-1">
                        <Mail className="h-3 w-3 text-ue-crimson/70" />
                        {s.repEmail}
                      </p>
                      <p className="mt-0.5 flex items-center gap-1 font-mono text-[10px] text-ue-gray">
                        <Phone className="h-3 w-3 text-ue-crimson/70" />
                        {s.repPhone}
                      </p>
                    </td>
                    <td className="py-2.5 text-right whitespace-nowrap">
                      <div className="inline-flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => {
                            setEditing({ ...s });
                            setEditError(null);
                          }}
                          className="inline-flex items-center gap-1 rounded-lg border border-ue-border bg-white px-2.5 py-1 text-[11px] font-semibold text-foreground/80 hover:border-ue-crimson/40 hover:text-ue-crimson"
                        >
                          <Edit3 className="h-3 w-3" />
                          Modificar
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDeleteIds([s.id])}
                          className="inline-flex items-center justify-center rounded-lg border border-ue-border bg-white p-1.5 text-ue-gray hover:border-ue-crimson/40 hover:text-ue-crimson"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </section>

      {/* Modal de Edición */}
      {editing && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-[2px]"
          onClick={() => setEditing(null)}
        >
          <div
            className="w-full max-w-2xl overflow-hidden rounded-3xl border border-ue-border bg-white shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between bg-ue-crimson px-5 py-4 text-white">
              <h3 className="text-base font-bold">
                Modificar Estudiante y Representante
              </h3>
              <button
                type="button"
                onClick={() => setEditing(null)}
                className="rounded-lg bg-white/15 p-1 hover:bg-white/25"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="h-1 bg-ue-gold" />

            <form onSubmit={handleSaveEdit} className="space-y-4 p-5 text-xs">
              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <label className="font-semibold text-foreground/75">
                    Cédula Estudiante (10 dígitos)
                  </label>
                  <input
                    type="text"
                    required
                    maxLength={10}
                    value={editing.studentIdNumber}
                    onChange={(e) =>
                      setEditing({
                        ...editing,
                        studentIdNumber: e.target.value.replace(/\D/g, ""),
                      })
                    }
                    className="mt-1 w-full rounded-xl border border-ue-border bg-background px-3 py-2 outline-none focus:border-ue-crimson"
                  />
                </div>
                <div>
                  <label className="font-semibold text-foreground/75">
                    Nombres Estudiante
                  </label>
                  <input
                    type="text"
                    required
                    value={editing.studentName}
                    onChange={(e) =>
                      setEditing({ ...editing, studentName: e.target.value })
                    }
                    className="mt-1 w-full rounded-xl border border-ue-border bg-background px-3 py-2 outline-none focus:border-ue-crimson"
                  />
                </div>
              </div>

              <div className="grid gap-3 sm:grid-cols-3">
                <div>
                  <label className="font-semibold text-foreground/75">
                    Curso / Grado
                  </label>
                  <select
                    value={editing.grade}
                    onChange={(e) =>
                      setEditing({ ...editing, grade: e.target.value })
                    }
                    className="mt-1 w-full rounded-xl border border-ue-border bg-background px-3 py-2 outline-none focus:border-ue-crimson"
                  >
                    {GRADE_OPTIONS.map((g) => (
                      <option key={g} value={g}>
                        {g}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="font-semibold text-foreground/75">
                    Paralelo
                  </label>
                  <select
                    value={editing.parallel}
                    onChange={(e) =>
                      setEditing({ ...editing, parallel: e.target.value })
                    }
                    className="mt-1 w-full rounded-xl border border-ue-border bg-background px-3 py-2 outline-none focus:border-ue-crimson"
                  >
                    {PARALLEL_OPTIONS.map((p) => (
                      <option key={p} value={p}>
                        {p}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="font-semibold text-foreground/75">
                    Jornada
                  </label>
                  <select
                    value={editing.shift}
                    onChange={(e) =>
                      setEditing({ ...editing, shift: e.target.value })
                    }
                    className="mt-1 w-full rounded-xl border border-ue-border bg-background px-3 py-2 outline-none focus:border-ue-crimson"
                  >
                    {SHIFT_OPTIONS.map((s) => (
                      <option key={s} value={s}>
                        {s}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <label className="font-semibold text-foreground/75">
                    Cédula Representante (10 dígitos)
                  </label>
                  <input
                    type="text"
                    required
                    maxLength={10}
                    value={editing.repIdNumber}
                    onChange={(e) =>
                      setEditing({
                        ...editing,
                        repIdNumber: e.target.value.replace(/\D/g, ""),
                      })
                    }
                    className="mt-1 w-full rounded-xl border border-ue-border bg-background px-3 py-2 outline-none focus:border-ue-crimson"
                  />
                </div>
                <div>
                  <label className="font-semibold text-foreground/75">
                    Nombres Representante
                  </label>
                  <input
                    type="text"
                    required
                    value={editing.repName}
                    onChange={(e) =>
                      setEditing({ ...editing, repName: e.target.value })
                    }
                    className="mt-1 w-full rounded-xl border border-ue-border bg-background px-3 py-2 outline-none focus:border-ue-crimson"
                  />
                </div>
                <div>
                  <label className="font-semibold text-foreground/75">
                    Correo Representante
                  </label>
                  <input
                    type="email"
                    required
                    value={editing.repEmail}
                    onChange={(e) =>
                      setEditing({ ...editing, repEmail: e.target.value })
                    }
                    className="mt-1 w-full rounded-xl border border-ue-border bg-background px-3 py-2 outline-none focus:border-ue-crimson"
                  />
                </div>
                <div>
                  <label className="font-semibold text-foreground/75">
                    Teléfono Representante (10 dígitos)
                  </label>
                  <input
                    type="text"
                    required
                    maxLength={10}
                    value={editing.repPhone}
                    onChange={(e) =>
                      setEditing({
                        ...editing,
                        repPhone: e.target.value.replace(/\D/g, ""),
                      })
                    }
                    className="mt-1 w-full rounded-xl border border-ue-border bg-background px-3 py-2 outline-none focus:border-ue-crimson"
                  />
                </div>
              </div>

              {editError && (
                <p className="rounded-xl bg-ue-crimson-soft p-2.5 font-semibold text-ue-crimson-deep">
                  {editError}
                </p>
              )}

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setEditing(null)}
                  className="rounded-xl border border-ue-border px-4 py-2 font-semibold text-foreground/70"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={editSaving}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-ue-crimson px-5 py-2 font-bold text-white hover:bg-ue-crimson-dark disabled:opacity-60"
                >
                  {editSaving && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                  Guardar Cambios
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
