"use client";

import { useMemo, useState } from "react";
import {
  AlertTriangle,
  BookOpenCheck,
  CalendarDays,
  CheckCircle2,
  GraduationCap,
  Loader2,
  Pencil,
  Save,
  Search,
  ShieldCheck,
  Star,
  UserCheck,
  Users,
  X,
} from "lucide-react";
import type {
  AcademicYearRecord,
  StudentDirectoryRecord,
  TeacherCourseAssignment,
} from "@/lib/students-store";

export interface RegisteredTeacherOption {
  id: string;
  fullName: string;
  identification: string;
  email: string;
}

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
] as const;

const PARALLEL_OPTIONS = ["A", "B", "C", "D"] as const;

export function TeacherCourseAssignmentManager({
  initialAcademicYears,
  initialStudents,
  initialTeacherAssignments,
  registeredTeachers,
}: {
  initialAcademicYears: AcademicYearRecord[];
  initialStudents: StudentDirectoryRecord[];
  initialTeacherAssignments: TeacherCourseAssignment[];
  registeredTeachers: RegisteredTeacherOption[];
}) {
  const defaultYearId =
    initialAcademicYears.find((y) => y.isActive)?.id ??
    initialAcademicYears[0]?.id ??
    "";

  const [selectedYearId, setSelectedYearId] = useState<string>(defaultYearId);
  const [teacherAssignments, setTeacherAssignments] = useState<
    TeacherCourseAssignment[]
  >(initialTeacherAssignments);

  const [teacherSearch, setTeacherSearch] = useState("");
  const [assignmentFilter, setAssignmentFilter] = useState<
    "all" | "assigned" | "unassigned"
  >("all");

  // Estado del emergente de edición
  const [editingTeacherId, setEditingTeacherId] = useState<string | null>(null);
  const [draftCourseKeys, setDraftCourseKeys] = useState<Set<string>>(
    new Set()
  );
  const [savingAssignment, setSavingAssignment] = useState(false);

  const [feedback, setFeedback] = useState<{
    type: "success" | "error";
    text: string;
  } | null>(null);

  const selectedYear = useMemo(
    () =>
      initialAcademicYears.find((y) => y.id === selectedYearId) ??
      initialAcademicYears[0] ??
      null,
    [initialAcademicYears, selectedYearId]
  );

  // Estudiantes activos del año lectivo seleccionado
  const activeYearStudents = useMemo(
    () =>
      initialStudents.filter(
        (s) => s.academicYearId === selectedYearId && s.status !== "retirado"
      ),
    [initialStudents, selectedYearId]
  );

  // Mapa curso ("grade|parallel") -> cantidad de estudiantes activos
  const courseCountsInYear = useMemo(() => {
    const map = new Map<string, number>();
    for (const s of activeYearStudents) {
      const key = `${s.grade}|${s.parallel.toUpperCase()}`;
      map.set(key, (map.get(key) ?? 0) + 1);
    }
    return map;
  }, [activeYearStudents]);

  // Cursos reales agrupados por grado
  const coursesGroupedByGrade = useMemo(() => {
    return GRADE_OPTIONS.map((g) => {
      const parallels = PARALLEL_OPTIONS.map((p) => {
        const key = `${g}|${p}`;
        return {
          key,
          grade: g,
          parallel: p,
          count: courseCountsInYear.get(key) ?? 0,
        };
      }).filter((item) => item.count > 0);
      return { grade: g, parallels };
    }).filter((group) => group.parallels.length > 0);
  }, [courseCountsInYear]);

  const totalCoursesInYear = courseCountsInYear.size;

  const yearTeacherAssignments = useMemo(
    () =>
      teacherAssignments.filter((a) => a.academicYearId === selectedYearId),
    [teacherAssignments, selectedYearId]
  );

  const assignmentsByTeacherId = useMemo(() => {
    const map = new Map<string, TeacherCourseAssignment>();
    for (const a of yearTeacherAssignments) {
      map.set(a.teacherId, a);
    }
    return map;
  }, [yearTeacherAssignments]);

  const teachersWithLoadCount = useMemo(() => {
    return registeredTeachers.filter((t) => {
      const a = assignmentsByTeacherId.get(t.id);
      return (a?.courseKeys.length ?? 0) > 0;
    }).length;
  }, [registeredTeachers, assignmentsByTeacherId]);

  const coveredCoursesCount = useMemo(() => {
    const covered = new Set<string>();
    for (const a of yearTeacherAssignments) {
      for (const k of a.courseKeys) {
        if (courseCountsInYear.has(k)) covered.add(k);
      }
    }
    return covered.size;
  }, [yearTeacherAssignments, courseCountsInYear]);

  const filteredTeachersList = useMemo(() => {
    const q = teacherSearch
      .trim()
      .toLowerCase()
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "");

    return registeredTeachers.filter((t) => {
      const assignedKeys = assignmentsByTeacherId.get(t.id)?.courseKeys ?? [];
      if (assignmentFilter === "assigned" && assignedKeys.length === 0) {
        return false;
      }
      if (assignmentFilter === "unassigned" && assignedKeys.length > 0) {
        return false;
      }
      if (!q) return true;
      const coursesText = assignedKeys
        .map((k) => k.replace("|", " "))
        .join(" ");
      const haystack = `${t.fullName} ${t.identification} ${t.email} ${coursesText}`
        .toLowerCase()
        .normalize("NFD")
        .replace(/[\u0300-\u036f]/g, "");
      return haystack.includes(q);
    });
  }, [
    registeredTeachers,
    teacherSearch,
    assignmentFilter,
    assignmentsByTeacherId,
  ]);

  const editingTeacher = useMemo(
    () => registeredTeachers.find((t) => t.id === editingTeacherId) ?? null,
    [registeredTeachers, editingTeacherId]
  );

  const draftStudentsTotal = useMemo(() => {
    let total = 0;
    for (const k of draftCourseKeys) {
      total += courseCountsInYear.get(k) ?? 0;
    }
    return total;
  }, [draftCourseKeys, courseCountsInYear]);

  const handleOpenEditModal = (teacherId: string) => {
    const existing = assignmentsByTeacherId.get(teacherId);
    setEditingTeacherId(teacherId);
    setDraftCourseKeys(new Set(existing?.courseKeys ?? []));
    setFeedback(null);
  };

  const toggleDraftCourse = (courseKey: string) => {
    setDraftCourseKeys((prev) => {
      const next = new Set(prev);
      if (next.has(courseKey)) next.delete(courseKey);
      else next.add(courseKey);
      return next;
    });
  };

  const handleSaveTeacherAssignment = async () => {
    if (!editingTeacherId || !selectedYearId) return;
    setSavingAssignment(true);
    setFeedback(null);

    try {
      const res = await fetch("/api/directory/teacher-assignments", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          academicYearId: selectedYearId,
          teacherId: editingTeacherId,
          courseKeys: Array.from(draftCourseKeys),
        }),
      });
      const data = (await res.json()) as {
        ok?: boolean;
        error?: string;
        assignments?: TeacherCourseAssignment[];
      };

      if (!res.ok) {
        throw new Error(
          data.error || "No se pudo guardar la asignación de cursos."
        );
      }

      if (data.assignments) {
        setTeacherAssignments(data.assignments);
      }

      const teacherName = editingTeacher?.fullName ?? "el docente";
      setEditingTeacherId(null);
      setFeedback({
        type: "success",
        text: `Asignación guardada para ${teacherName} en Año Lectivo ${selectedYear?.label ?? ""}: ${draftCourseKeys.size} curso(s) (${draftStudentsTotal} estudiantes autorizados bajo LOPDP).`,
      });
    } catch (err) {
      setFeedback({
        type: "error",
        text:
          err instanceof Error
            ? err.message
            : "Error guardando asignación docente.",
      });
    } finally {
      setSavingAssignment(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Encabezado + Selector de Año Lectivo */}
      <section className="rounded-3xl border border-[#981018]/20 bg-gradient-to-r from-[#981018] via-[#830E15] to-[#6E0A10] p-5 text-white shadow-sm">
        <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex items-start gap-3">
            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-[#F8D000] text-[#594300]">
              <BookOpenCheck className="h-5 w-5" />
            </div>
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <p className="text-[11px] font-bold uppercase tracking-wider text-[#F8D000]">
                  Carga Horaria y Control de Acceso (LOPDP)
                </p>
                {selectedYear?.isActive && (
                  <span className="inline-flex items-center gap-1 rounded-full bg-white/15 px-2.5 py-0.5 text-[10px] font-semibold text-[#F8D000]">
                    <Star className="h-3 w-3 fill-[#F8D000]" />
                    Periodo Vigente
                  </span>
                )}
              </div>
              <h2 className="mt-0.5 text-lg font-bold">
                Asignación de Cursos a Docentes —{" "}
                {selectedYear ? selectedYear.label : "Sin año lectivo"}
              </h2>
              <p className="text-xs text-white/80">
                Define qué cursos y paralelos dicta cada docente por Año
                Lectivo. En Seguimiento Estudiantil (DECE), cada docente verá
                únicamente a los estudiantes de sus cursos asignados.
              </p>
            </div>
          </div>

          {initialAcademicYears.length > 0 && (
            <div className="flex items-center gap-2">
              <CalendarDays className="h-4 w-4 text-[#F8D000]" />
              <select
                value={selectedYearId}
                onChange={(e) => {
                  setSelectedYearId(e.target.value);
                  setEditingTeacherId(null);
                  setFeedback(null);
                }}
                aria-label="Seleccionar año lectivo"
                className="rounded-xl border border-white/25 bg-white px-3.5 py-2.5 text-sm font-bold text-[#1F1718] shadow-sm focus:border-[#F8D000] focus:outline-none"
              >
                {initialAcademicYears.map((y) => (
                  <option key={y.id} value={y.id}>
                    Año Lectivo {y.label} {y.isActive ? "★ Vigente" : ""}
                  </option>
                ))}
              </select>
            </div>
          )}
        </div>
      </section>

      {/* KPIs de Asignación */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div className="rounded-2xl border border-[#EADCDF] bg-white p-5 shadow-xs">
          <div className="flex items-center justify-between">
            <p className="text-xs font-semibold text-[#6F5D60]">
              Docentes Registrados
            </p>
            <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#FFF3F4] text-[#981018]">
              <Users className="h-4 w-4" />
            </span>
          </div>
          <p className="mt-2 text-3xl font-bold text-[#981018]">
            {registeredTeachers.length}
          </p>
          <p className="mt-1 text-xs text-[#6F5D60]">
            Con rol Docente activo
          </p>
        </div>

        <div className="rounded-2xl border border-[#EADCDF] bg-white p-5 shadow-xs">
          <div className="flex items-center justify-between">
            <p className="text-xs font-semibold text-[#6F5D60]">
              Docentes con Carga
            </p>
            <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-emerald-50 text-emerald-700">
              <UserCheck className="h-4 w-4" />
            </span>
          </div>
          <p className="mt-2 text-3xl font-bold text-emerald-700">
            {teachersWithLoadCount} / {registeredTeachers.length}
          </p>
          <p className="mt-1 text-xs text-[#6F5D60]">
            En Año Lectivo {selectedYear?.label}
          </p>
        </div>

        <div className="rounded-2xl border border-[#EADCDF] bg-white p-5 shadow-xs">
          <div className="flex items-center justify-between">
            <p className="text-xs font-semibold text-[#6F5D60]">
              Paralelos Cubiertos
            </p>
            <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#FFF9DB] text-[#8A6D00]">
              <BookOpenCheck className="h-4 w-4" />
            </span>
          </div>
          <p className="mt-2 text-3xl font-bold text-[#1F1718]">
            {coveredCoursesCount} / {totalCoursesInYear}
          </p>
          <p className="mt-1 text-xs text-[#6F5D60]">
            Paralelos con al menos 1 docente
          </p>
        </div>

        <div className="rounded-2xl border border-[#EADCDF] bg-white p-5 shadow-xs">
          <div className="flex items-center justify-between">
            <p className="text-xs font-semibold text-[#6F5D60]">
              Estudiantes Activos
            </p>
            <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#FAF6F7] text-[#981018]">
              <GraduationCap className="h-4 w-4" />
            </span>
          </div>
          <p className="mt-2 text-3xl font-bold text-[#1F1718]">
            {activeYearStudents.length}
          </p>
          <p className="mt-1 text-xs text-[#6F5D60]">
            Distribuidos en {totalCoursesInYear} cursos/paralelos
          </p>
        </div>
      </div>

      {/* Feedback */}
      {feedback && (
        <div
          className={`flex items-start gap-2.5 rounded-2xl border px-4 py-3 text-sm ${
            feedback.type === "success"
              ? "border-emerald-200 bg-emerald-50 text-emerald-900"
              : "border-red-200 bg-red-50 text-red-900"
          }`}
        >
          {feedback.type === "success" ? (
            <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
          ) : (
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-red-600" />
          )}
          <span className="flex-1">{feedback.text}</span>
          <button
            type="button"
            onClick={() => setFeedback(null)}
            className="text-xs opacity-70 hover:opacity-100"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      )}

      {/* Aviso LOPDP */}
      <div className="flex items-start gap-3 rounded-2xl border border-emerald-200 bg-emerald-50/75 p-4 text-xs text-emerald-950">
        <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-emerald-700" />
        <div>
          <p className="font-bold">
            Principio de Menor Privilegio (LOPDP) — Año Lectivo{" "}
            {selectedYear?.label}
          </p>
          <p className="mt-0.5 text-emerald-900">
            Cada docente únicamente podrá consultar y registrar fichas en{" "}
            <strong>Seguimiento Estudiantil (DECE)</strong> para los
            estudiantes pertenecientes a sus cursos asignados (nunca al padrón
            completo de {activeYearStudents.length} alumnos ni a datos de
            contacto de representantes).
          </p>
        </div>
      </div>

      {/* Lista Unificada de Docentes y Carga Asignada */}
      <section className="rounded-3xl border border-[#EADCDF] bg-white p-6 shadow-xs">
        <div className="flex flex-col gap-3 border-b border-[#F2E6E8] pb-4 lg:flex-row lg:items-center lg:justify-between">
          <div>
            <h3 className="text-base font-bold text-[#1F1718]">
              Docentes y Carga Asignada — {selectedYear?.label} (
              {filteredTeachersList.length})
            </h3>
            <p className="mt-0.5 text-xs text-[#6F5D60]">
              Haz clic en <strong>Modificar</strong> en cualquier docente para
              asignar o cambiar sus cursos y paralelos en un emergente.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="inline-flex rounded-xl border border-[#EADCDF] bg-[#FAF6F7] p-1 text-xs font-semibold">
              <button
                type="button"
                onClick={() => setAssignmentFilter("all")}
                className={`rounded-lg px-3 py-1.5 transition ${
                  assignmentFilter === "all"
                    ? "bg-[#981018] text-white"
                    : "text-[#5E4A4E] hover:text-[#981018]"
                }`}
              >
                Todos ({registeredTeachers.length})
              </button>
              <button
                type="button"
                onClick={() => setAssignmentFilter("assigned")}
                className={`rounded-lg px-3 py-1.5 transition ${
                  assignmentFilter === "assigned"
                    ? "bg-[#981018] text-white"
                    : "text-[#5E4A4E] hover:text-[#981018]"
                }`}
              >
                Con cursos ({teachersWithLoadCount})
              </button>
              <button
                type="button"
                onClick={() => setAssignmentFilter("unassigned")}
                className={`rounded-lg px-3 py-1.5 transition ${
                  assignmentFilter === "unassigned"
                    ? "bg-[#981018] text-white"
                    : "text-[#5E4A4E] hover:text-[#981018]"
                }`}
              >
                Sin asignar (
                {Math.max(0, registeredTeachers.length - teachersWithLoadCount)}
                )
              </button>
            </div>

            <div className="relative w-full sm:w-64">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#981018]/70" />
              <input
                type="text"
                value={teacherSearch}
                onChange={(e) => setTeacherSearch(e.target.value)}
                placeholder="Buscar docente, cédula o curso..."
                className="w-full rounded-xl border border-[#E2CFD3] bg-white py-2 pl-8 pr-3 text-xs focus:border-[#981018] focus:outline-none"
              />
            </div>
          </div>
        </div>

        <div className="mt-4">
          {registeredTeachers.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-[#DFC7CC] bg-[#FDFBFA] p-8 text-center text-xs text-[#6F5D60]">
              Aún no hay usuarios con rol <strong>Docente</strong> registrados
              en el sistema. Crea primero los docentes desde{" "}
              <strong>Registro de Usuarios</strong>.
            </div>
          ) : coursesGroupedByGrade.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-[#DFC7CC] bg-[#FDFBFA] p-8 text-center text-xs text-[#6F5D60]">
              El Año Lectivo <strong>{selectedYear?.label}</strong> aún no tiene
              estudiantes cargados. Sube primero el Excel o registra estudiantes
              en <strong>Estudiantes y Padres</strong> para habilitar los cursos
              y paralelos.
            </div>
          ) : filteredTeachersList.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-[#DFC7CC] bg-[#FDFBFA] p-8 text-center text-xs text-[#6F5D60]">
              No hay docentes que coincidan con el filtro actual.
            </div>
          ) : (
            <div className="max-h-[460px] space-y-3 overflow-y-auto pr-1">
              {filteredTeachersList.map((teacher) => {
                const assigned = assignmentsByTeacherId.get(teacher.id);
                const courseKeys = assigned?.courseKeys ?? [];
                const assignedStudentsCount = courseKeys.reduce(
                  (acc, k) => acc + (courseCountsInYear.get(k) ?? 0),
                  0
                );

                return (
                  <div
                    key={teacher.id}
                    className="flex flex-col justify-between gap-3 rounded-2xl border border-[#EADCDF] bg-[#FDFBFA] p-4 transition hover:border-[#981018]/40 hover:bg-white sm:flex-row sm:items-center"
                  >
                    <div className="flex min-w-0 flex-1 items-start gap-3">
                      <span
                        className={`mt-0.5 flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${
                          courseKeys.length > 0
                            ? "bg-[#981018] text-[#F8D000]"
                            : "bg-[#FFF3F4] text-[#981018]"
                        }`}
                      >
                        <UserCheck className="h-4 w-4" />
                      </span>

                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
                          <p className="text-sm font-bold text-[#1F1718]">
                            {teacher.fullName}
                          </p>
                          <span className="font-mono text-[11px] text-[#6F5D60]">
                            (CI: {teacher.identification || "—"})
                          </span>
                        </div>
                        {teacher.email && (
                          <p className="text-[11px] text-[#7D6A6E]">
                            {teacher.email}
                          </p>
                        )}

                        {courseKeys.length > 0 ? (
                          <div className="mt-2 flex flex-wrap gap-1.5">
                            {courseKeys.map((k) => {
                              const [g, p] = k.split("|");
                              return (
                                <span
                                  key={k}
                                  className="rounded-full bg-[#FFF3F4] px-2.5 py-0.5 text-[11px] font-bold text-[#981018]"
                                >
                                  {g} &quot;{p}&quot; (
                                  {courseCountsInYear.get(k) ?? 0} est.)
                                </span>
                              );
                            })}
                          </div>
                        ) : (
                          <p className="mt-1.5 text-xs italic text-[#8A767A]">
                            Sin cursos asignados en este año lectivo.
                          </p>
                        )}
                      </div>
                    </div>

                    <div className="flex shrink-0 flex-wrap items-center gap-2 sm:justify-end">
                      <span
                        className={`rounded-full px-3 py-1 text-xs font-bold ${
                          courseKeys.length > 0
                            ? "bg-emerald-50 text-emerald-800"
                            : "bg-amber-50 text-amber-800"
                        }`}
                      >
                        {courseKeys.length} curso(s) • {assignedStudentsCount}{" "}
                        estudiantes
                      </span>
                      <button
                        type="button"
                        onClick={() => handleOpenEditModal(teacher.id)}
                        className="inline-flex items-center gap-1.5 rounded-xl border border-[#981018]/30 bg-[#FFF3F4] px-3.5 py-2 text-xs font-bold text-[#981018] transition hover:bg-[#981018] hover:text-white"
                      >
                        <Pencil className="h-3.5 w-3.5" />
                        Modificar
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </section>

      {/* Modal Emergente: Modificar Cursos Asignados */}
      {editingTeacher && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-xs"
          onClick={() => {
            if (!savingAssignment) setEditingTeacherId(null);
          }}
        >
          <div
            className="flex max-h-[90vh] w-full max-w-2xl flex-col overflow-hidden rounded-3xl border border-[#EADCDF] bg-white shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Encabezado */}
            <div className="flex items-start justify-between gap-3 border-b border-[#F2E6E8] bg-gradient-to-r from-[#981018] to-[#7A0C13] px-6 py-4 text-white">
              <div className="flex items-center gap-3">
                <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#F8D000] text-[#4A3600]">
                  <UserCheck className="h-5 w-5" />
                </span>
                <div>
                  <p className="text-[11px] font-bold uppercase tracking-wider text-[#F8D000]">
                    Asignación de Cursos • Año Lectivo {selectedYear?.label}
                  </p>
                  <h3 className="text-base font-bold">
                    {editingTeacher.fullName}
                  </h3>
                  <p className="font-mono text-[11px] text-white/80">
                    CI: {editingTeacher.identification || "—"}
                  </p>
                </div>
              </div>
              <button
                type="button"
                disabled={savingAssignment}
                onClick={() => setEditingTeacherId(null)}
                className="rounded-xl p-1.5 text-white/80 transition hover:bg-white/15 hover:text-white"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            {/* Resumen de cursos seleccionados */}
            <div className="border-b border-[#F2E6E8] bg-[#FDFBFA] px-6 py-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="text-xs text-[#5E4A4E]">
                  Cursos seleccionados:{" "}
                  <strong className="text-[#981018]">
                    {draftCourseKeys.size} curso(s)
                  </strong>{" "}
                  •{" "}
                  <strong className="text-emerald-700">
                    {draftStudentsTotal} estudiante(s) autorizados
                  </strong>
                </p>
                {draftCourseKeys.size > 0 && (
                  <button
                    type="button"
                    onClick={() => setDraftCourseKeys(new Set())}
                    className="text-xs font-semibold text-[#981018] hover:underline"
                  >
                    Limpiar selección
                  </button>
                )}
              </div>

              {draftCourseKeys.size > 0 && (
                <div className="mt-2 flex flex-wrap gap-1.5">
                  {Array.from(draftCourseKeys).map((k) => {
                    const [g, p] = k.split("|");
                    return (
                      <button
                        key={k}
                        type="button"
                        onClick={() => toggleDraftCourse(k)}
                        title="Quitar curso"
                        className="inline-flex items-center gap-1 rounded-full bg-[#FFF3F4] px-2.5 py-0.5 text-[11px] font-bold text-[#981018] transition hover:bg-[#981018] hover:text-white"
                      >
                        <span>
                          {g} &quot;{p}&quot; ({courseCountsInYear.get(k) ?? 0}{" "}
                          est.)
                        </span>
                        <X className="h-3 w-3" />
                      </button>
                    );
                  })}
                </div>
              )}
            </div>

            {/* Matriz desplazable de grados y paralelos */}
            <div className="flex-1 space-y-2.5 overflow-y-auto px-6 py-4">
              {coursesGroupedByGrade.map((group) => (
                <div
                  key={group.grade}
                  className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#EADCDF] bg-[#FDFBFA] px-3.5 py-2.5"
                >
                  <span className="w-24 text-xs font-bold text-[#1F1718]">
                    {group.grade}
                  </span>
                  <div className="flex flex-1 flex-wrap gap-2">
                    {group.parallels.map((p) => {
                      const checked = draftCourseKeys.has(p.key);
                      return (
                        <button
                          key={p.key}
                          type="button"
                          onClick={() => toggleDraftCourse(p.key)}
                          className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-semibold transition ${
                            checked
                              ? "border-[#981018] bg-[#981018] text-white shadow-xs"
                              : "border-[#E2CFD3] bg-white text-[#1F1718] hover:border-[#981018]/50"
                          }`}
                        >
                          <span>Paralelo &quot;{p.parallel}&quot;</span>
                          <span
                            className={`rounded-full px-1.5 py-0.5 text-[10px] font-bold ${
                              checked
                                ? "bg-[#F8D000] text-[#4A3600]"
                                : "bg-[#FAF6F7] text-[#6F5D60]"
                            }`}
                          >
                            {p.count} est.
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              ))}
            </div>

            {/* Pie del emergente */}
            <div className="flex items-center justify-end gap-2 border-t border-[#F2E6E8] bg-white px-6 py-4">
              <button
                type="button"
                disabled={savingAssignment}
                onClick={() => setEditingTeacherId(null)}
                className="rounded-xl border border-[#E2CFD3] px-4 py-2 text-xs font-semibold text-[#5E4A4E] hover:bg-[#FAF6F7]"
              >
                Cancelar
              </button>
              <button
                type="button"
                disabled={savingAssignment}
                onClick={() => void handleSaveTeacherAssignment()}
                className="inline-flex items-center gap-1.5 rounded-xl bg-[#981018] px-5 py-2 text-xs font-bold text-white shadow-xs transition hover:bg-[#7A0C13] disabled:opacity-60"
              >
                {savingAssignment ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin text-[#F8D000]" />
                ) : (
                  <Save className="h-3.5 w-3.5 text-[#F8D000]" />
                )}
                Guardar asignación
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
