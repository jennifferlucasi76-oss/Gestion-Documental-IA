"use client";

import { useMemo, useRef, useState } from "react";
import {
  AlertTriangle,
  ArchiveRestore,
  ArrowDownAZ,
  ArrowRight,
  ArrowUpZA,
  BookOpen,
  CalendarDays,
  CheckCircle2,
  Download,
  FileSpreadsheet,
  GraduationCap,
  Loader2,
  Mail,
  Pencil,
  Phone,
  Plus,
  RotateCcw,
  Save,
  Search,
  Sparkles,
  Star,
  Trash2,
  Upload,
  UserCheck,
  UserPlus,
  Users,
  X,
} from "lucide-react";
import type {
  AcademicYearRecord,
  StudentDirectoryRecord,
  TeacherCourseAssignment,
} from "@/lib/students-store";
import type { AssistantPlanResponse } from "@/app/api/directory/students/assistant/route";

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
const SHIFT_OPTIONS = ["Matutina", "Vespertina"] as const;
const REGIME_OPTIONS = [
  "Costa - Galápagos",
  "Sierra - Amazonía",
] as const;

interface BulkValidationResponse {
  summary: {
    academicYearLabel?: string;
    totalRows: number;
    newCount: number;
    existingCount: number;
    errorCount: number;
    canImport: boolean;
  };
  issues: Array<{
    rowNumber: number;
    studentIdNumber: string;
    studentName: string;
    messages: string[];
  }>;
  existingMatches: Array<{
    rowNumber: number;
    studentIdNumber: string;
    studentName: string;
    inTrash?: boolean;
  }>;
}

export interface RegisteredTeacherOption {
  id: string;
  fullName: string;
  identification: string;
  email: string;
}

interface StudentsDirectoryManagerProps {
  initialAcademicYears: AcademicYearRecord[];
  initialStudents: StudentDirectoryRecord[];
  initialTeacherAssignments?: TeacherCourseAssignment[];
  registeredTeachers?: RegisteredTeacherOption[];
  aiConfigured: boolean;
}

export function StudentsDirectoryManager({
  initialAcademicYears,
  initialStudents,
  initialTeacherAssignments = [],
  registeredTeachers = [],
  aiConfigured,
}: StudentsDirectoryManagerProps) {
  const [academicYears, setAcademicYears] =
    useState<AcademicYearRecord[]>(initialAcademicYears);
  const [students, setStudents] =
    useState<StudentDirectoryRecord[]>(initialStudents);
  const [teacherAssignments, setTeacherAssignments] = useState<
    TeacherCourseAssignment[]
  >(initialTeacherAssignments);

  const defaultYearId =
    initialAcademicYears.find((y) => y.isActive)?.id ??
    initialAcademicYears[0]?.id ??
    "";
  const [selectedYearId, setSelectedYearId] = useState<string>(defaultYearId);

  const [activeTab, setActiveTab] = useState<
    "individual" | "bulk" | "asignacion"
  >("bulk");
  const [statusView, setStatusView] = useState<"activo" | "retirado">("activo");

  // Estado de asignación de cursos a docentes
  const [selectedTeacherId, setSelectedTeacherId] = useState<string>(
    registeredTeachers[0]?.id ?? ""
  );
  const [teacherSearch, setTeacherSearch] = useState("");
  const [draftCourseKeys, setDraftCourseKeys] = useState<Set<string>>(() => {
    const firstTeacherId = registeredTeachers[0]?.id ?? "";
    const existing = initialTeacherAssignments.find(
      (a) =>
        a.academicYearId === defaultYearId && a.teacherId === firstTeacherId
    );
    return new Set(existing?.courseKeys ?? []);
  });
  const [editingTeacherModalOpen, setEditingTeacherModalOpen] = useState(false);
  const [savingAssignment, setSavingAssignment] = useState(false);

  // Modal de Año Lectivo (crear, editar o confirmar eliminación)
  const [yearModalMode, setYearModalMode] = useState<"create" | "edit" | null>(
    null
  );
  const [deleteYearModalOpen, setDeleteYearModalOpen] = useState(false);
  const [yearLabelInput, setYearLabelInput] = useState("");
  const [yearRegimeInput, setYearRegimeInput] = useState<string>(
    "Costa - Galápagos"
  );
  const [yearSetActiveInput, setYearSetActiveInput] = useState(true);
  const [yearSubmitting, setYearSubmitting] = useState(false);
  const [yearModalError, setYearModalError] = useState<string | null>(null);

  // Asistente IA del padrón
  const [aiPrompt, setAiPrompt] = useState("");
  const [aiLoading, setAiLoading] = useState(false);
  const [aiError, setAiError] = useState<string | null>(null);
  const [aiPlan, setAiPlan] = useState<AssistantPlanResponse | null>(null);
  const [aiRetireReason, setAiRetireReason] = useState("");
  const [aiApplying, setAiApplying] = useState(false);

  // Formulario individual
  const [studentIdNumber, setStudentIdNumber] = useState("");
  const [studentName, setStudentName] = useState("");
  const [grade, setGrade] = useState<string>("10mo EGB");
  const [parallel, setParallel] = useState<string>("A");
  const [shift, setShift] = useState<string>("Matutina");
  const [repIdNumber, setRepIdNumber] = useState("");
  const [repName, setRepName] = useState("");
  const [repEmail, setRepEmail] = useState("");
  const [repPhone, setRepPhone] = useState("");
  const [creating, setCreating] = useState(false);

  // Plantilla y carga masiva Excel
  const [templateRowsInput, setTemplateRowsInput] = useState("25");
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [validatingExcel, setValidatingExcel] = useState(false);
  const [validation, setValidation] = useState<BulkValidationResponse | null>(
    null
  );
  const [importing, setImporting] = useState(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  // Filtros en tiempo real, orden alfabético y selección múltiple
  const [searchTerm, setSearchTerm] = useState("");
  const [gradeFilter, setGradeFilter] = useState("all");
  const [sortOrder, setSortOrder] = useState<"asc" | "desc">("asc");
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [busyAction, setBusyAction] = useState(false);

  // Modal de edición de estudiante
  const [editing, setEditing] = useState<StudentDirectoryRecord | null>(null);
  const [editSaving, setEditSaving] = useState(false);

  // Mensajes de feedback globales
  const [feedback, setFeedback] = useState<{
    type: "success" | "error";
    text: string;
  } | null>(null);

  const selectedYear = useMemo(
    () =>
      academicYears.find((y) => y.id === selectedYearId) ??
      academicYears[0] ??
      null,
    [academicYears, selectedYearId]
  );

  // Contadores por año lectivo para el selector
  const countsByYear = useMemo(() => {
    const map = new Map<string, { active: number; retired: number }>();
    for (const s of students) {
      const current = map.get(s.academicYearId) ?? { active: 0, retired: 0 };
      if (s.status === "retirado") current.retired++;
      else current.active++;
      map.set(s.academicYearId, current);
    }
    return map;
  }, [students]);

  // Estudiantes del año lectivo seleccionado
  const yearStudents = useMemo(
    () => students.filter((s) => s.academicYearId === selectedYearId),
    [students, selectedYearId]
  );

  const activeYearStudents = useMemo(
    () => yearStudents.filter((s) => s.status !== "retirado"),
    [yearStudents]
  );

  const retiredYearStudents = useMemo(
    () => yearStudents.filter((s) => s.status === "retirado"),
    [yearStudents]
  );

  const uniqueRepsCount = useMemo(() => {
    return new Set(activeYearStudents.map((s) => s.repIdNumber)).size;
  }, [activeYearStudents]);

  const uniqueGradesCount = useMemo(() => {
    return new Set(activeYearStudents.map((s) => `${s.grade} ${s.parallel}`))
      .size;
  }, [activeYearStudents]);

  // Cursos/paralelos reales del año lectivo seleccionado con conteo exacto de estudiantes activos
  const courseCountsInYear = useMemo(() => {
    const map = new Map<string, number>();
    for (const s of activeYearStudents) {
      const key = `${s.grade}|${s.parallel.toUpperCase()}`;
      map.set(key, (map.get(key) ?? 0) + 1);
    }
    return map;
  }, [activeYearStudents]);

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

  const yearTeacherAssignments = useMemo(
    () =>
      teacherAssignments.filter((a) => a.academicYearId === selectedYearId),
    [teacherAssignments, selectedYearId]
  );

  const filteredTeachersList = useMemo(() => {
    const q = teacherSearch
      .trim()
      .toLowerCase()
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "");
    if (!q) return registeredTeachers;
    return registeredTeachers.filter((t) =>
      `${t.fullName} ${t.identification} ${t.email}`
        .toLowerCase()
        .normalize("NFD")
        .replace(/[\u0300-\u036f]/g, "")
        .includes(q)
    );
  }, [registeredTeachers, teacherSearch]);

  const selectedTeacher = useMemo(
    () => registeredTeachers.find((t) => t.id === selectedTeacherId) ?? null,
    [registeredTeachers, selectedTeacherId]
  );

  const draftStudentsTotal = useMemo(() => {
    let total = 0;
    for (const k of draftCourseKeys) {
      total += courseCountsInYear.get(k) ?? 0;
    }
    return total;
  }, [draftCourseKeys, courseCountsInYear]);

  const loadTeacherDraft = (teacherId: string, yearId: string) => {
    const found = teacherAssignments.find(
      (a) => a.academicYearId === yearId && a.teacherId === teacherId
    );
    setDraftCourseKeys(new Set(found?.courseKeys ?? []));
  };

  const handleOpenEditTeacherCourses = (teacherId: string) => {
    setSelectedTeacherId(teacherId);
    loadTeacherDraft(teacherId, selectedYearId);
    setEditingTeacherModalOpen(true);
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
    if (!selectedTeacherId || !selectedYearId) return;
    setSavingAssignment(true);
    setFeedback(null);
    try {
      const res = await fetch("/api/directory/teacher-assignments", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          academicYearId: selectedYearId,
          teacherId: selectedTeacherId,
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
      setEditingTeacherModalOpen(false);
      setFeedback({
        type: "success",
        text: `Asignación guardada para ${selectedTeacher?.fullName ?? "el docente"} en Año Lectivo ${selectedYear?.label ?? ""}: ${draftCourseKeys.size} curso(s) (${draftStudentsTotal} estudiantes autorizados bajo LOPDP).`,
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

  const currentTabStudents =
    statusView === "activo" ? activeYearStudents : retiredYearStudents;

  const filteredStudents = useMemo(() => {
    const q = searchTerm
      .trim()
      .toLowerCase()
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "");

    return currentTabStudents
      .filter((s) => {
        if (gradeFilter !== "all" && s.grade !== gradeFilter) return false;
        if (!q) return true;
        const haystack = `${s.studentName} ${s.studentIdNumber} ${s.grade} ${s.parallel} ${s.shift} ${s.repName} ${s.repIdNumber} ${s.repEmail} ${s.repPhone} ${s.deletedReason ?? ""}`
          .toLowerCase()
          .normalize("NFD")
          .replace(/[\u0300-\u036f]/g, "");
        return haystack.includes(q);
      })
      .sort((a, b) => {
        const cmp = a.studentName.localeCompare(b.studentName, "es", {
          sensitivity: "base",
        });
        return sortOrder === "asc" ? cmp : -cmp;
      });
  }, [currentTabStudents, searchTerm, gradeFilter, sortOrder]);

  const allFilteredSelected =
    filteredStudents.length > 0 &&
    filteredStudents.every((s) => selectedIds.has(s.id));

  const handleSelectYear = (nextYearId: string) => {
    setSelectedYearId(nextYearId);
    setSelectedIds(new Set());
    setSelectedFile(null);
    setValidation(null);
    setAiPlan(null);
    setAiError(null);
    if (selectedTeacherId) {
      loadTeacherDraft(selectedTeacherId, nextYearId);
    }
    if (fileInputRef.current) fileInputRef.current.value = "";
  };

  const openCreateYearModal = () => {
    setYearModalMode("create");
    setYearLabelInput("");
    setYearRegimeInput("Costa - Galápagos");
    setYearSetActiveInput(true);
    setYearModalError(null);
  };

  const openEditYearModal = () => {
    if (!selectedYear) return;
    setYearModalMode("edit");
    setYearLabelInput(selectedYear.label);
    setYearRegimeInput(selectedYear.regime);
    setYearSetActiveInput(selectedYear.isActive);
    setYearModalError(null);
  };

  const handleSaveAcademicYear = async (e: React.FormEvent) => {
    e.preventDefault();
    setYearSubmitting(true);
    setYearModalError(null);

    try {
      if (yearModalMode === "create") {
        const res = await fetch("/api/directory/years", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            label: yearLabelInput,
            regime: yearRegimeInput,
            setAsActive: yearSetActiveInput,
          }),
        });
        const data = (await res.json()) as {
          error?: string;
          academicYear?: AcademicYearRecord;
          academicYears?: AcademicYearRecord[];
        };
        if (!res.ok || !data.academicYear) {
          throw new Error(data.error || "No se pudo crear el año lectivo.");
        }
        setAcademicYears(data.academicYears ?? [data.academicYear, ...academicYears]);
        handleSelectYear(data.academicYear.id);
        setYearModalMode(null);
        setFeedback({
          type: "success",
          text: `Año lectivo "${data.academicYear.label}" creado y seleccionado. Ya puedes cargar su Excel o registrar estudiantes.`,
        });
      } else if (yearModalMode === "edit" && selectedYear) {
        const res = await fetch("/api/directory/years", {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            id: selectedYear.id,
            label: yearLabelInput,
            regime: yearRegimeInput,
            setAsActive: yearSetActiveInput,
          }),
        });
        const data = (await res.json()) as {
          error?: string;
          academicYears?: AcademicYearRecord[];
        };
        if (!res.ok) {
          throw new Error(data.error || "No se pudo actualizar el año lectivo.");
        }
        if (data.academicYears) setAcademicYears(data.academicYears);
        setYearModalMode(null);
        setFeedback({
          type: "success",
          text: `Año lectivo "${yearLabelInput}" actualizado correctamente.`,
        });
      }
    } catch (err) {
      setYearModalError(
        err instanceof Error ? err.message : "Error al guardar el año lectivo."
      );
    } finally {
      setYearSubmitting(false);
    }
  };

  const handleDeleteAcademicYear = async () => {
    if (!selectedYear) return;
    setYearSubmitting(true);
    setYearModalError(null);
    setFeedback(null);
    try {
      const res = await fetch(
        `/api/directory/years?id=${encodeURIComponent(selectedYear.id)}&force=true`,
        { method: "DELETE" }
      );
      const data = (await res.json()) as {
        error?: string;
        academicYears?: AcademicYearRecord[];
        removedStudents?: number;
      };
      if (!res.ok) {
        throw new Error(data.error || "No se pudo eliminar el año lectivo.");
      }
      const nextYears = data.academicYears ?? [];
      const removedCount = data.removedStudents ?? yearStudents.length;
      const deletedLabel = selectedYear.label;

      setAcademicYears(nextYears);
      setStudents((prev) =>
        prev.filter((s) => s.academicYearId !== selectedYear.id)
      );
      const fallback = nextYears.find((y) => y.isActive) ?? nextYears[0];
      handleSelectYear(fallback ? fallback.id : "");
      setYearModalMode(null);
      setDeleteYearModalOpen(false);
      setFeedback({
        type: "success",
        text: `Año lectivo "${deletedLabel}" eliminado junto con ${removedCount} estudiante(s) y sus representantes.`,
      });
    } catch (err) {
      setYearModalError(
        err instanceof Error ? err.message : "Error al eliminar el año lectivo."
      );
    } finally {
      setYearSubmitting(false);
    }
  };

  const handleAskAssistant = async (overridePrompt?: string) => {
    const promptToSend = (overridePrompt ?? aiPrompt).trim();
    if (!promptToSend || !selectedYearId) return;
    if (overridePrompt) setAiPrompt(overridePrompt);

    setAiLoading(true);
    setAiError(null);
    setAiPlan(null);

    try {
      const res = await fetch("/api/directory/students/assistant", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          prompt: promptToSend,
          academicYearId: selectedYearId,
        }),
      });
      const data = (await res.json()) as {
        error?: string;
        plan?: AssistantPlanResponse;
      };
      if (!res.ok || !data.plan) {
        throw new Error(data.error || "No se pudo consultar al Asistente IA.");
      }
      setAiPlan(data.plan);
      setAiRetireReason(
        data.plan.reason || "Retiro solicitado mediante asistente IA"
      );
    } catch (err) {
      setAiError(
        err instanceof Error ? err.message : "Error consultando a la IA."
      );
    } finally {
      setAiLoading(false);
    }
  };

  const handleConfirmAiPlan = async () => {
    if (!aiPlan || !aiPlan.canConfirm || !aiPlan.targetStudent) return;
    setAiApplying(true);
    setAiError(null);
    setFeedback(null);

    try {
      if (aiPlan.actionType === "retire") {
        const res = await fetch("/api/directory/students", {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            action: "retire",
            id: aiPlan.targetStudent.id,
            reason: aiRetireReason || aiPlan.reason,
            viaAi: true,
          }),
        });
        const data = (await res.json()) as {
          error?: string;
          students?: StudentDirectoryRecord[];
        };
        if (!res.ok || !data.students?.[0]) {
          throw new Error(data.error || "No se pudo retirar al estudiante.");
        }
        const updated = data.students[0];
        setStudents((prev) =>
          prev.map((s) => (s.id === updated.id ? updated : s))
        );
        setAiPlan(null);
        setAiPrompt("");
        setFeedback({
          type: "success",
          text: `Confirmado vía IA: ${updated.studentName} pasó a "Retirados / Papelera". Puedes recuperarlo en cualquier momento.`,
        });
      } else if (aiPlan.actionType === "restore") {
        const res = await fetch("/api/directory/students", {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            action: "restore",
            id: aiPlan.targetStudent.id,
            viaAi: true,
          }),
        });
        const data = (await res.json()) as {
          error?: string;
          students?: StudentDirectoryRecord[];
        };
        if (!res.ok || !data.students?.[0]) {
          throw new Error(data.error || "No se pudo recuperar al estudiante.");
        }
        const updated = data.students[0];
        setStudents((prev) =>
          prev.map((s) => (s.id === updated.id ? updated : s))
        );
        setAiPlan(null);
        setAiPrompt("");
        setStatusView("activo");
        setFeedback({
          type: "success",
          text: `Confirmado vía IA: ${updated.studentName} fue recuperado y volvió a estar Activo en ${selectedYear?.label ?? "el año lectivo"}.`,
        });
      } else if (aiPlan.actionType === "update" && aiPlan.proposedChanges) {
        const res = await fetch("/api/directory/students", {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            action: "update",
            id: aiPlan.targetStudent.id,
            ...aiPlan.proposedChanges,
            viaAi: true,
          }),
        });
        const data = (await res.json()) as {
          error?: string;
          student?: StudentDirectoryRecord;
        };
        if (!res.ok || !data.student) {
          throw new Error(data.error || "No se pudo actualizar el registro.");
        }
        setStudents((prev) =>
          prev.map((s) => (s.id === data.student!.id ? data.student! : s))
        );
        setAiPlan(null);
        setAiPrompt("");
        setFeedback({
          type: "success",
          text: `Confirmado vía IA: los datos de ${data.student.studentName} fueron actualizados correctamente.`,
        });
      }
    } catch (err) {
      setAiError(
        err instanceof Error ? err.message : "Error aplicando cambios de la IA."
      );
    } finally {
      setAiApplying(false);
    }
  };

  const toggleRowSelection = (id: string) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const toggleSelectAllFiltered = () => {
    if (allFilteredSelected) {
      setSelectedIds(new Set());
    } else {
      setSelectedIds(new Set(filteredStudents.map((s) => s.id)));
    }
  };

  const handleDownloadTemplate = () => {
    const parsed = Number(templateRowsInput);
    const rows =
      Number.isFinite(parsed) && parsed >= 1
        ? Math.min(5000, Math.round(parsed))
        : 25;
    const link = document.createElement("a");
    link.href = `/api/directory/students/template?rows=${rows}&yearId=${encodeURIComponent(selectedYearId)}`;
    link.rel = "noopener";
    document.body.appendChild(link);
    link.click();
    link.remove();
  };

  const handleCreateIndividual = async (e: React.FormEvent) => {
    e.preventDefault();
    setCreating(true);
    setFeedback(null);

    try {
      const res = await fetch("/api/directory/students", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          academicYearId: selectedYearId,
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
      const data = (await res.json()) as {
        error?: string;
        student?: StudentDirectoryRecord;
      };
      if (!res.ok || !data.student) {
        throw new Error(data.error || "No se pudo registrar el estudiante.");
      }

      setStudents((prev) => [data.student!, ...prev]);
      setStudentIdNumber("");
      setStudentName("");
      setRepIdNumber("");
      setRepName("");
      setRepEmail("");
      setRepPhone("");
      setStatusView("activo");
      setFeedback({
        type: "success",
        text: `Estudiante ${data.student.studentName} registrado en el Año Lectivo ${selectedYear?.label ?? ""} con su representante ${data.student.repName}.`,
      });
    } catch (err) {
      setFeedback({
        type: "error",
        text:
          err instanceof Error
            ? err.message
            : "Error al registrar el estudiante.",
      });
    } finally {
      setCreating(false);
    }
  };

  const handleSelectExcelFile = async (file: File | null) => {
    setSelectedFile(file);
    setValidation(null);
    setFeedback(null);

    if (!file) return;
    setValidatingExcel(true);

    try {
      const fd = new FormData();
      fd.append("file", file);
      fd.append("dryRun", "true");
      fd.append("academicYearId", selectedYearId);

      const res = await fetch("/api/directory/students/bulk", {
        method: "POST",
        body: fd,
      });
      const data = (await res.json()) as BulkValidationResponse & {
        error?: string;
      };
      if (!res.ok) {
        throw new Error(data.error || "No se pudo validar el archivo Excel.");
      }
      setValidation(data);
    } catch (err) {
      setFeedback({
        type: "error",
        text:
          err instanceof Error
            ? err.message
            : "Error validando el archivo Excel.",
      });
    } finally {
      setValidatingExcel(false);
    }
  };

  const handleBulkImport = async () => {
    if (!selectedFile || !validation?.summary.canImport) return;
    setImporting(true);
    setFeedback(null);

    try {
      const fd = new FormData();
      fd.append("file", selectedFile);
      fd.append("dryRun", "false");
      fd.append("academicYearId", selectedYearId);

      const res = await fetch("/api/directory/students/bulk", {
        method: "POST",
        body: fd,
      });
      const data = (await res.json()) as {
        ok?: boolean;
        error?: string;
        academicYearLabel?: string;
        createdCount?: number;
        skippedExistingCount?: number;
        createdStudents?: StudentDirectoryRecord[];
      };

      if (!res.ok || !data.ok) {
        throw new Error(data.error || "No se pudo importar el archivo Excel.");
      }

      if (data.createdStudents?.length) {
        setStudents((prev) => [...data.createdStudents!, ...prev]);
      }

      setSelectedFile(null);
      setValidation(null);
      if (fileInputRef.current) fileInputRef.current.value = "";
      setStatusView("activo");

      setFeedback({
        type: "success",
        text: `Año Lectivo ${data.academicYearLabel ?? selectedYear?.label ?? ""}: importados ${data.createdCount ?? 0} estudiante(s) nuevos.${
          (data.skippedExistingCount ?? 0) > 0
            ? ` Se omitieron ${data.skippedExistingCount} ya registrados sin alterarlos.`
            : ""
        }`,
      });
    } catch (err) {
      setFeedback({
        type: "error",
        text:
          err instanceof Error ? err.message : "Error en la carga masiva.",
      });
    } finally {
      setImporting(false);
    }
  };

  const handleSaveEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editing) return;
    setEditSaving(true);
    setFeedback(null);

    try {
      const res = await fetch("/api/directory/students", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "update", ...editing }),
      });
      const data = (await res.json()) as {
        error?: string;
        student?: StudentDirectoryRecord;
      };
      if (!res.ok || !data.student) {
        throw new Error(data.error || "No se pudo actualizar el registro.");
      }

      setStudents((prev) =>
        prev.map((s) => (s.id === data.student!.id ? data.student! : s))
      );
      setEditing(null);
      setFeedback({
        type: "success",
        text: `Datos de ${data.student.studentName} actualizados correctamente.`,
      });
    } catch (err) {
      setFeedback({
        type: "error",
        text:
          err instanceof Error
            ? err.message
            : "Error al guardar los cambios.",
      });
    } finally {
      setEditSaving(false);
    }
  };

  const handleRetireStudents = async (ids: string[]) => {
    if (ids.length === 0) return;
    const reason = window.prompt(
      ids.length === 1
        ? "¿Motivo del retiro? (El estudiante pasará a la Papelera y podrás recuperarlo cuando quieras):"
        : `¿Motivo del retiro para ${ids.length} estudiante(s)? (Pasarán a la Papelera y podrás recuperarlos):`,
      "Retiro voluntario / cambio de institución"
    );
    if (reason === null) return;

    setBusyAction(true);
    setFeedback(null);
    try {
      const res = await fetch("/api/directory/students", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "retire",
          ids,
          reason: reason.trim() || "Retiro registrado manualmente",
        }),
      });
      const data = (await res.json()) as {
        error?: string;
        updatedCount?: number;
        students?: StudentDirectoryRecord[];
      };
      if (!res.ok) {
        throw new Error(data.error || "No se pudo retirar a los estudiantes.");
      }
      const updatedMap = new Map(
        (data.students ?? []).map((u) => [u.id, u])
      );
      setStudents((prev) => prev.map((s) => updatedMap.get(s.id) ?? s));
      setSelectedIds(new Set());
      setFeedback({
        type: "success",
        text: `Se enviaron ${data.updatedCount ?? ids.length} estudiante(s) a "Retirados / Papelera". Puedes recuperarlos en cualquier momento.`,
      });
    } catch (err) {
      setFeedback({
        type: "error",
        text:
          err instanceof Error ? err.message : "Error al retirar estudiantes.",
      });
    } finally {
      setBusyAction(false);
    }
  };

  const handleRestoreStudents = async (ids: string[]) => {
    if (ids.length === 0) return;
    setBusyAction(true);
    setFeedback(null);
    try {
      const res = await fetch("/api/directory/students", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "restore", ids }),
      });
      const data = (await res.json()) as {
        error?: string;
        restoredCount?: number;
        students?: StudentDirectoryRecord[];
      };
      if (!res.ok) {
        throw new Error(data.error || "No se pudo recuperar a los estudiantes.");
      }
      const updatedMap = new Map(
        (data.students ?? []).map((u) => [u.id, u])
      );
      setStudents((prev) => prev.map((s) => updatedMap.get(s.id) ?? s));
      setSelectedIds(new Set());
      setFeedback({
        type: "success",
        text: `Se recuperaron ${data.restoredCount ?? ids.length} estudiante(s) al padrón activo de ${selectedYear?.label ?? "este año lectivo"}.`,
      });
    } catch (err) {
      setFeedback({
        type: "error",
        text:
          err instanceof Error
            ? err.message
            : "Error al recuperar estudiantes.",
      });
    } finally {
      setBusyAction(false);
    }
  };

  const handlePermanentDelete = async (ids: string[]) => {
    if (ids.length === 0) return;
    const confirmed = window.confirm(
      `¿Eliminar DEFINITIVAMENTE ${ids.length} registro(s) de la papelera? Esta acción ya no se podrá deshacer.`
    );
    if (!confirmed) return;

    setBusyAction(true);
    setFeedback(null);
    try {
      const res = await fetch("/api/directory/students", {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ids, permanent: true }),
      });
      const data = (await res.json()) as {
        error?: string;
        deletedCount?: number;
      };
      if (!res.ok) {
        throw new Error(data.error || "No se pudo eliminar definitivamente.");
      }
      const idSet = new Set(ids);
      setStudents((prev) => prev.filter((s) => !idSet.has(s.id)));
      setSelectedIds(new Set());
      setFeedback({
        type: "success",
        text: `Se eliminaron definitivamente ${data.deletedCount ?? ids.length} registro(s).`,
      });
    } catch (err) {
      setFeedback({
        type: "error",
        text:
          err instanceof Error
            ? err.message
            : "Error al eliminar definitivamente.",
      });
    } finally {
      setBusyAction(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Selector y Gestión de Años Lectivos */}
      <section className="rounded-3xl border border-[#981018]/20 bg-gradient-to-r from-[#981018] via-[#830E15] to-[#6E0A10] p-5 text-white shadow-sm">
        <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex items-start gap-3">
            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-[#F8D000] text-[#594300]">
              <CalendarDays className="h-5 w-5" />
            </div>
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <p className="text-[11px] font-bold uppercase tracking-wider text-[#F8D000]">
                  Padrón por Año Lectivo
                </p>
                {selectedYear?.isActive && (
                  <span className="inline-flex items-center gap-1 rounded-full bg-white/15 px-2.5 py-0.5 text-[10px] font-semibold text-[#F8D000]">
                    <Star className="h-3 w-3 fill-[#F8D000]" />
                    Periodo Vigente
                  </span>
                )}
              </div>
              <h2 className="mt-0.5 text-lg font-bold">
                {selectedYear
                  ? `Año Lectivo ${selectedYear.label}`
                  : "Sin año lectivo activo"}
              </h2>
              <p className="text-xs text-white/80">
                {selectedYear
                  ? `Régimen ${selectedYear.regime} • Cada año lectivo conserva su propio padrón independiente y modificable.`
                  : "Crea un nuevo Año Lectivo para comenzar a cargar estudiantes y representantes."}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {academicYears.length > 0 && (
              <select
                value={selectedYearId}
                onChange={(e) => handleSelectYear(e.target.value)}
                aria-label="Seleccionar año lectivo"
                className="rounded-xl border border-white/25 bg-white px-3.5 py-2.5 text-sm font-bold text-[#1F1718] shadow-sm focus:border-[#F8D000] focus:outline-none"
              >
                {academicYears.map((y) => {
                  const c = countsByYear.get(y.id) ?? { active: 0, retired: 0 };
                  return (
                    <option key={y.id} value={y.id}>
                      Año Lectivo {y.label} {y.isActive ? "★ Vigente" : ""} (
                      {c.active} activos
                      {c.retired > 0 ? `, ${c.retired} retirados` : ""})
                    </option>
                  );
                })}
              </select>
            )}

            <button
              type="button"
              onClick={openCreateYearModal}
              className="inline-flex items-center gap-1.5 rounded-xl bg-[#F8D000] px-4 py-2.5 text-xs font-bold text-[#4A3600] shadow-sm transition hover:bg-[#ffe03b]"
            >
              <Plus className="h-4 w-4" />
              Nuevo Año Lectivo
            </button>

            {selectedYear && (
              <>
                <button
                  type="button"
                  onClick={openEditYearModal}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-white/30 bg-white/10 px-3.5 py-2.5 text-xs font-semibold text-white transition hover:bg-white/20"
                >
                  <Pencil className="h-3.5 w-3.5" />
                  Gestionar año
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setYearModalError(null);
                    setDeleteYearModalOpen(true);
                  }}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-red-200/40 bg-red-950/45 px-3.5 py-2.5 text-xs font-semibold text-red-100 transition hover:bg-red-700 hover:text-white"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  Eliminar período
                </button>
              </>
            )}
          </div>
        </div>
      </section>

      {/* KPIs del año lectivo seleccionado */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div className="rounded-2xl border border-[#EADCDF] bg-white p-5 shadow-xs">
          <div className="flex items-center justify-between">
            <p className="text-xs font-semibold text-[#6F5D60]">
              Estudiantes Activos
            </p>
            <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#FFF3F4] text-[#981018]">
              <GraduationCap className="h-4 w-4" />
            </span>
          </div>
          <p className="mt-2 text-3xl font-bold text-[#981018]">
            {activeYearStudents.length}
          </p>
          <p className="mt-1 text-xs text-[#6F5D60]">
            En Año Lectivo {selectedYear?.label}
          </p>
        </div>

        <div className="rounded-2xl border border-[#EADCDF] bg-white p-5 shadow-xs">
          <div className="flex items-center justify-between">
            <p className="text-xs font-semibold text-[#6F5D60]">
              Representantes Únicos
            </p>
            <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#FFF9DB] text-[#8A6D00]">
              <Users className="h-4 w-4" />
            </span>
          </div>
          <p className="mt-2 text-3xl font-bold text-[#1F1718]">
            {uniqueRepsCount}
          </p>
          <p className="mt-1 text-xs text-[#6F5D60]">
            Listos para despacho automático por correo
          </p>
        </div>

        <div className="rounded-2xl border border-[#EADCDF] bg-white p-5 shadow-xs">
          <div className="flex items-center justify-between">
            <p className="text-xs font-semibold text-[#6F5D60]">
              Cursos / Paralelos
            </p>
            <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-emerald-50 text-emerald-700">
              <FileSpreadsheet className="h-4 w-4" />
            </span>
          </div>
          <p className="mt-2 text-3xl font-bold text-emerald-700">
            {uniqueGradesCount}
          </p>
          <p className="mt-1 text-xs text-[#6F5D60]">
            Protección LOPDP: solo Secretaría y Rector
          </p>
        </div>

        <button
          type="button"
          onClick={() => setStatusView("retirado")}
          className="rounded-2xl border border-[#EADCDF] bg-white p-5 text-left shadow-xs transition hover:border-amber-300 hover:bg-amber-50/40"
        >
          <div className="flex items-center justify-between">
            <p className="text-xs font-semibold text-[#6F5D60]">
              Retirados / Papelera
            </p>
            <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-amber-50 text-amber-700">
              <ArchiveRestore className="h-4 w-4" />
            </span>
          </div>
          <p className="mt-2 text-3xl font-bold text-amber-700">
            {retiredYearStudents.length}
          </p>
          <p className="mt-1 text-xs text-[#6F5D60]">
            Recuperables con 1 clic o vía Asistente IA
          </p>
        </button>
      </div>

      {/* Feedback global */}
      {feedback && (
        <div
          className={`flex items-start justify-between gap-3 rounded-2xl border p-4 text-sm ${
            feedback.type === "success"
              ? "border-emerald-200 bg-emerald-50 text-emerald-900"
              : "border-red-200 bg-red-50 text-red-900"
          }`}
        >
          <div className="flex items-start gap-2.5">
            {feedback.type === "success" ? (
              <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-emerald-600" />
            ) : (
              <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-red-600" />
            )}
            <p className="font-medium">{feedback.text}</p>
          </div>
          <button
            type="button"
            onClick={() => setFeedback(null)}
            className="rounded-lg p-1 hover:bg-black/5"
            aria-label="Cerrar aviso"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      )}

      {/* Asistente IA del Padrón (con confirmación segura) */}
      <section className="rounded-3xl border border-[#981018]/20 bg-white p-6 shadow-xs">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="flex items-start gap-3">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-[#FFF3F4] text-[#981018]">
              <Sparkles className="h-5 w-5" />
            </div>
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h3 className="text-base font-bold text-[#1F1718]">
                  Asistente IA del Padrón Estudiantil
                </h3>
                <span className="rounded-full bg-[#FFF9DB] px-2.5 py-0.5 text-[11px] font-bold text-[#7A5E00]">
                  Confirmación segura antes de aplicar
                </span>
              </div>
              <p className="mt-0.5 text-xs text-[#6F5D60]">
                Indícale en lenguaje natural que retire un estudiante, lo
                recupere de la papelera, modifique un dato o consulte un
                representante en el{" "}
                <strong>Año Lectivo {selectedYear?.label}</strong>.
              </p>
            </div>
          </div>
        </div>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            void handleAskAssistant();
          }}
          className="mt-4 flex flex-col gap-2 sm:flex-row"
        >
          <input
            type="text"
            value={aiPrompt}
            onChange={(e) => setAiPrompt(e.target.value)}
            disabled={!aiConfigured || aiLoading}
            placeholder={
              aiConfigured
                ? 'Ej.: "Retira al estudiante Emilio Andrade porque se cambió de colegio" o "Cambia el paralelo de Valeria Zambrano a B"'
                : "Motor IA no configurado (falta OPENAI_API_KEY)"
            }
            className="flex-1 rounded-2xl border border-[#E2CFD3] bg-[#FDFBFA] px-4 py-3 text-sm text-[#1F1718] focus:border-[#981018] focus:bg-white focus:outline-none disabled:opacity-60"
          />
          <button
            type="submit"
            disabled={!aiConfigured || aiLoading || aiPrompt.trim().length < 3}
            className="inline-flex items-center justify-center gap-2 rounded-2xl bg-[#981018] px-5 py-3 text-sm font-semibold text-white transition hover:bg-[#7A0C13] disabled:cursor-not-allowed disabled:opacity-50"
          >
            {aiLoading ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" />
                Analizando...
              </>
            ) : (
              <>
                <Sparkles className="h-4 w-4 text-[#F8D000]" />
                Consultar IA
              </>
            )}
          </button>
        </form>

        {/* Chips de sugerencias rápidas */}
        <div className="mt-3 flex flex-wrap items-center gap-1.5 text-[11px]">
          <span className="font-semibold text-[#6F5D60]">Ejemplos:</span>
          {[
            "Retira al estudiante Emilio Andrade porque se cambió de colegio",
            "Recupera al estudiante Emilio Andrade",
            "Cambia el paralelo de Valeria Zambrano al B",
            "¿Quién es el representante de Mateo Vera y cuál es su correo?",
          ].map((example) => (
            <button
              key={example}
              type="button"
              disabled={!aiConfigured || aiLoading}
              onClick={() => void handleAskAssistant(example)}
              className="rounded-full border border-[#EADCDF] bg-[#FAF6F7] px-3 py-1 text-[#5E4A4E] transition hover:border-[#981018]/40 hover:bg-[#FFF3F4] hover:text-[#981018] disabled:opacity-50"
            >
              {example}
            </button>
          ))}
        </div>

        {aiError && (
          <div className="mt-4 flex items-center gap-2 rounded-2xl border border-red-200 bg-red-50 p-3.5 text-xs font-medium text-red-800">
            <AlertTriangle className="h-4 w-4 shrink-0" />
            {aiError}
          </div>
        )}

        {/* Tarjeta de respuesta y confirmación de la IA */}
        {aiPlan && (
          <div className="mt-4 rounded-2xl border-2 border-[#981018]/25 bg-[#FFFDFB] p-4 shadow-xs">
            <div className="flex items-start justify-between gap-3">
              <div>
                <p className="text-[11px] font-bold uppercase tracking-wider text-[#981018]">
                  {aiPlan.actionType === "retire" &&
                    "Confirmación requerida • Retirar estudiante"}
                  {aiPlan.actionType === "restore" &&
                    "Confirmación requerida • Recuperar estudiante"}
                  {aiPlan.actionType === "update" &&
                    "Confirmación requerida • Modificar datos"}
                  {aiPlan.actionType === "query" && "Respuesta del Asistente IA"}
                  {aiPlan.actionType === "ambiguous" &&
                    "Se encontraron varias coincidencias"}
                  {aiPlan.actionType === "not_found" && "Sin coincidencias"}
                </p>
                <p className="mt-1 text-sm font-medium text-[#1F1718]">
                  {aiPlan.assistantMessage}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setAiPlan(null)}
                className="rounded-lg p-1 text-[#6F5D60] hover:bg-[#FAF6F7]"
                aria-label="Cerrar respuesta de IA"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {/* Tarjeta del estudiante objetivo */}
            {aiPlan.targetStudent &&
              (aiPlan.actionType === "retire" ||
                aiPlan.actionType === "restore" ||
                aiPlan.actionType === "update") && (
                <div className="mt-3 rounded-xl border border-[#EADCDF] bg-white p-3.5 text-xs">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <p className="text-sm font-bold text-[#1F1718]">
                        {aiPlan.targetStudent.studentName}
                      </p>
                      <p className="text-[#6F5D60]">
                        Cédula: {aiPlan.targetStudent.studentIdNumber} •{" "}
                        {aiPlan.targetStudent.grade} &quot;
                        {aiPlan.targetStudent.parallel}&quot; (
                        {aiPlan.targetStudent.shift})
                      </p>
                    </div>
                    <span
                      className={`rounded-full px-2.5 py-0.5 text-[11px] font-bold ${
                        aiPlan.targetStudent.status === "retirado"
                          ? "bg-amber-100 text-amber-800"
                          : "bg-emerald-100 text-emerald-800"
                      }`}
                    >
                      {aiPlan.targetStudent.status === "retirado"
                        ? "En Papelera / Retirado"
                        : "Activo"}
                    </span>
                  </div>
                  <p className="mt-1.5 text-[#5E4A4E]">
                    Representante:{" "}
                    <strong>{aiPlan.targetStudent.repName}</strong> •{" "}
                    {aiPlan.targetStudent.repEmail} •{" "}
                    {aiPlan.targetStudent.repPhone}
                  </p>

                  {/* Motivo editable para retiro */}
                  {aiPlan.actionType === "retire" && (
                    <div className="mt-3">
                      <label className="mb-1 block text-[11px] font-semibold text-[#5E4A4E]">
                        Motivo del retiro (se guardará en auditoría y papelera):
                      </label>
                      <input
                        type="text"
                        value={aiRetireReason}
                        onChange={(e) => setAiRetireReason(e.target.value)}
                        className="w-full rounded-xl border border-[#E2CFD3] px-3 py-2 text-xs text-[#1F1718] focus:border-[#981018] focus:outline-none"
                      />
                    </div>
                  )}

                  {/* Tabla Antes -> Después para modificaciones */}
                  {aiPlan.actionType === "update" &&
                    aiPlan.fieldDiffs &&
                    aiPlan.fieldDiffs.length > 0 && (
                      <div className="mt-3 space-y-1.5">
                        <p className="text-[11px] font-bold uppercase tracking-wider text-[#6F5D60]">
                          Vista previa de cambios propuestos:
                        </p>
                        {aiPlan.fieldDiffs.map((diff) => (
                          <div
                            key={diff.field}
                            className="flex flex-wrap items-center gap-2 rounded-lg bg-[#FAF6F7] px-3 py-2 text-xs"
                          >
                            <span className="font-semibold text-[#5E4A4E]">
                              {diff.label}:
                            </span>
                            <span className="rounded bg-red-50 px-1.5 py-0.5 text-red-700 line-through">
                              {diff.before}
                            </span>
                            <ArrowRight className="h-3.5 w-3.5 text-[#981018]" />
                            <span className="rounded bg-emerald-50 px-1.5 py-0.5 font-bold text-emerald-800">
                              {diff.after}
                            </span>
                          </div>
                        ))}
                      </div>
                    )}

                  {/* Errores de validación si los datos propuestos no cumplen reglas */}
                  {aiPlan.validationErrors &&
                    aiPlan.validationErrors.length > 0 && (
                      <div className="mt-3 rounded-xl border border-red-200 bg-red-50 p-3 text-xs text-red-800">
                        <p className="font-bold">
                          No se puede aplicar hasta corregir:
                        </p>
                        <ul className="mt-1 list-disc pl-4">
                          {aiPlan.validationErrors.map((err, idx) => (
                            <li key={idx}>{err}</li>
                          ))}
                        </ul>
                      </div>
                    )}

                  {/* Botones de Confirmación */}
                  <div className="mt-4 flex flex-wrap items-center justify-end gap-2">
                    <button
                      type="button"
                      onClick={() => setAiPlan(null)}
                      disabled={aiApplying}
                      className="rounded-xl border border-[#E2CFD3] bg-white px-4 py-2 text-xs font-semibold text-[#5E4A4E] hover:bg-[#FAF6F7]"
                    >
                      Cancelar
                    </button>
                    {aiPlan.canConfirm && (
                      <button
                        type="button"
                        onClick={() => void handleConfirmAiPlan()}
                        disabled={aiApplying}
                        className={`inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-bold text-white shadow-xs transition disabled:opacity-50 ${
                          aiPlan.actionType === "retire"
                            ? "bg-red-600 hover:bg-red-700"
                            : aiPlan.actionType === "restore"
                              ? "bg-emerald-600 hover:bg-emerald-700"
                              : "bg-[#981018] hover:bg-[#7A0C13]"
                        }`}
                      >
                        {aiApplying ? (
                          <Loader2 className="h-3.5 w-3.5 animate-spin" />
                        ) : (
                          <CheckCircle2 className="h-3.5 w-3.5" />
                        )}
                        {aiPlan.actionType === "retire" &&
                          "Confirmar retiro (enviar a Papelera)"}
                        {aiPlan.actionType === "restore" &&
                          "Confirmar recuperación"}
                        {aiPlan.actionType === "update" &&
                          "Confirmar y aplicar cambios"}
                      </button>
                    )}
                  </div>
                </div>
              )}

            {/* Coincidencias en Consultas o Casos Ambiguos */}
            {aiPlan.matchedStudents && aiPlan.matchedStudents.length > 0 && (
              <div className="mt-3 grid grid-cols-1 gap-2 md:grid-cols-2">
                {aiPlan.matchedStudents.map((st) => (
                  <div
                    key={st.id}
                    className="flex items-center justify-between gap-2 rounded-xl border border-[#EADCDF] bg-white p-3 text-xs"
                  >
                    <div className="min-w-0">
                      <p className="truncate font-bold text-[#1F1718]">
                        {st.studentName}{" "}
                        {st.status === "retirado" && (
                          <span className="ml-1 rounded bg-amber-100 px-1.5 py-0.5 text-[10px] font-semibold text-amber-800">
                            Retirado
                          </span>
                        )}
                      </p>
                      <p className="truncate text-[#6F5D60]">
                        CI: {st.studentIdNumber} • {st.grade} &quot;{st.parallel}
                        &quot; • Rep.: {st.repName}
                      </p>
                      <p className="truncate text-[11px] text-[#6F5D60]">
                        {st.repEmail} • {st.repPhone}
                      </p>
                    </div>
                    <div className="flex shrink-0 items-center gap-1">
                      {aiPlan.actionType === "ambiguous" ? (
                        <button
                          type="button"
                          onClick={() =>
                            void handleAskAssistant(
                              `${aiPrompt} (específicamente el estudiante ${st.studentName} con cédula ${st.studentIdNumber})`
                            )
                          }
                          className="rounded-lg bg-[#981018] px-2.5 py-1.5 text-[11px] font-semibold text-white hover:bg-[#7A0C13]"
                        >
                          Elegir este
                        </button>
                      ) : (
                        <>
                          <button
                            type="button"
                            onClick={() => setEditing({ ...st })}
                            className="rounded-lg border border-[#E2CFD3] px-2.5 py-1.5 text-[11px] font-semibold text-[#5E4A4E] hover:bg-[#FAF6F7]"
                          >
                            Modificar
                          </button>
                          {st.status === "retirado" ? (
                            <button
                              type="button"
                              onClick={() => void handleRestoreStudents([st.id])}
                              className="rounded-lg bg-emerald-600 px-2.5 py-1.5 text-[11px] font-semibold text-white hover:bg-emerald-700"
                            >
                              Recuperar
                            </button>
                          ) : (
                            <button
                              type="button"
                              onClick={() => void handleRetireStudents([st.id])}
                              className="rounded-lg border border-red-200 px-2.5 py-1.5 text-[11px] font-semibold text-red-700 hover:bg-red-50"
                            >
                              Retirar
                            </button>
                          )}
                        </>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </section>

      {/* Panel de Registro Individual / Carga Masiva (Excel) del Año Lectivo */}
      <section className="rounded-3xl border border-[#EADCDF] bg-white p-6 shadow-xs">
        <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[#F2E6E8] pb-4">
          <div>
            <h2 className="text-lg font-bold text-[#1F1718]">
              Cargar o Registrar en Año Lectivo {selectedYear?.label}
            </h2>
            <p className="text-xs text-[#6F5D60]">
              Agrega nuevos estudiantes a inicio o mitad de año de forma
              individual o mediante plantilla Excel oficial.
            </p>
          </div>

          <div className="flex rounded-xl border border-[#EADCDF] bg-[#FAF6F7] p-1">
            <button
              type="button"
              onClick={() => setActiveTab("individual")}
              className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-semibold transition ${
                activeTab === "individual"
                  ? "bg-[#981018] text-white shadow-xs"
                  : "text-[#5E4A4E] hover:text-[#981018]"
              }`}
            >
              <UserPlus className="h-3.5 w-3.5" />
              Registro Individual
            </button>
            <button
              type="button"
              onClick={() => setActiveTab("bulk")}
              className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-semibold transition ${
                activeTab === "bulk"
                  ? "bg-[#981018] text-white shadow-xs"
                  : "text-[#5E4A4E] hover:text-[#981018]"
              }`}
            >
              <FileSpreadsheet className="h-3.5 w-3.5" />
              Carga Masiva (Excel)
            </button>
            <button
              type="button"
              onClick={() => {
                setActiveTab("asignacion");
                if (selectedTeacherId) {
                  loadTeacherDraft(selectedTeacherId, selectedYearId);
                }
              }}
              className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-semibold transition ${
                activeTab === "asignacion"
                  ? "bg-[#981018] text-white shadow-xs"
                  : "text-[#5E4A4E] hover:text-[#981018]"
              }`}
            >
              <BookOpen className="h-3.5 w-3.5" />
              Asignar Cursos a Docentes
            </button>
          </div>
        </div>

        {activeTab === "individual" && (
          <form onSubmit={handleCreateIndividual} className="mt-5 space-y-5">
            <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
              <div className="space-y-3 rounded-2xl border border-[#F0E2E5] bg-[#FDFBFA] p-4">
                <p className="text-xs font-bold uppercase tracking-wider text-[#981018]">
                  1. Datos del Estudiante ({selectedYear?.label})
                </p>
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div>
                    <label className="mb-1 block text-xs font-semibold text-[#5E4A4E]">
                      Cédula Estudiante (10 dígitos) *
                    </label>
                    <input
                      type="text"
                      required
                      maxLength={10}
                      value={studentIdNumber}
                      onChange={(e) =>
                        setStudentIdNumber(e.target.value.replace(/[^0-9]/g, ""))
                      }
                      placeholder="0958412360"
                      className="w-full rounded-xl border border-[#E2CFD3] bg-white px-3 py-2 text-sm text-[#1F1718] focus:border-[#981018] focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-semibold text-[#5E4A4E]">
                      Nombres y Apellidos *
                    </label>
                    <input
                      type="text"
                      required
                      value={studentName}
                      onChange={(e) => setStudentName(e.target.value)}
                      placeholder="Emilio Andrade Solís"
                      className="w-full rounded-xl border border-[#E2CFD3] bg-white px-3 py-2 text-sm text-[#1F1718] focus:border-[#981018] focus:outline-none"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                  <div>
                    <label className="mb-1 block text-xs font-semibold text-[#5E4A4E]">
                      Curso / Grado *
                    </label>
                    <select
                      value={grade}
                      onChange={(e) => setGrade(e.target.value)}
                      className="w-full rounded-xl border border-[#E2CFD3] bg-white px-3 py-2 text-sm text-[#1F1718] focus:border-[#981018] focus:outline-none"
                    >
                      {GRADE_OPTIONS.map((g) => (
                        <option key={g} value={g}>
                          {g}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-semibold text-[#5E4A4E]">
                      Paralelo *
                    </label>
                    <select
                      value={parallel}
                      onChange={(e) => setParallel(e.target.value)}
                      className="w-full rounded-xl border border-[#E2CFD3] bg-white px-3 py-2 text-sm text-[#1F1718] focus:border-[#981018] focus:outline-none"
                    >
                      {PARALLEL_OPTIONS.map((p) => (
                        <option key={p} value={p}>
                          {p}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-semibold text-[#5E4A4E]">
                      Jornada *
                    </label>
                    <select
                      value={shift}
                      onChange={(e) => setShift(e.target.value)}
                      className="w-full rounded-xl border border-[#E2CFD3] bg-white px-3 py-2 text-sm text-[#1F1718] focus:border-[#981018] focus:outline-none"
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

              <div className="space-y-3 rounded-2xl border border-[#F0E2E5] bg-[#FDFBFA] p-4">
                <p className="text-xs font-bold uppercase tracking-wider text-[#981018]">
                  2. Datos del Representante Legal
                </p>
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div>
                    <label className="mb-1 block text-xs font-semibold text-[#5E4A4E]">
                      Cédula Representante (10 dígitos) *
                    </label>
                    <input
                      type="text"
                      required
                      maxLength={10}
                      value={repIdNumber}
                      onChange={(e) =>
                        setRepIdNumber(e.target.value.replace(/[^0-9]/g, ""))
                      }
                      placeholder="0918456213"
                      className="w-full rounded-xl border border-[#E2CFD3] bg-white px-3 py-2 text-sm text-[#1F1718] focus:border-[#981018] focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-semibold text-[#5E4A4E]">
                      Nombres del Representante *
                    </label>
                    <input
                      type="text"
                      required
                      value={repName}
                      onChange={(e) => setRepName(e.target.value)}
                      placeholder="Roberto Carlos Andrade"
                      className="w-full rounded-xl border border-[#E2CFD3] bg-white px-3 py-2 text-sm text-[#1F1718] focus:border-[#981018] focus:outline-none"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div>
                    <label className="mb-1 block text-xs font-semibold text-[#5E4A4E]">
                      Correo Electrónico *
                    </label>
                    <input
                      type="email"
                      required
                      value={repEmail}
                      onChange={(e) => setRepEmail(e.target.value)}
                      placeholder="representante@gmail.com"
                      className="w-full rounded-xl border border-[#E2CFD3] bg-white px-3 py-2 text-sm text-[#1F1718] focus:border-[#981018] focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-semibold text-[#5E4A4E]">
                      Teléfono / Celular (10 dígitos) *
                    </label>
                    <input
                      type="text"
                      required
                      maxLength={10}
                      value={repPhone}
                      onChange={(e) =>
                        setRepPhone(e.target.value.replace(/[^0-9]/g, ""))
                      }
                      placeholder="0994128730"
                      className="w-full rounded-xl border border-[#E2CFD3] bg-white px-3 py-2 text-sm text-[#1F1718] focus:border-[#981018] focus:outline-none"
                    />
                  </div>
                </div>
              </div>
            </div>

            <div className="flex justify-end">
              <button
                type="submit"
                disabled={creating}
                className="inline-flex items-center gap-2 rounded-xl bg-[#981018] px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-[#7A0C13] disabled:opacity-60"
              >
                {creating ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" />
                    Guardando...
                  </>
                ) : (
                  <>
                    <UserPlus className="h-4 w-4" />
                    Registrar en {selectedYear?.label}
                  </>
                )}
              </button>
            </div>
          </form>
        )}

        {activeTab === "bulk" && (
          <div className="mt-5 space-y-5">
            {validatingExcel && (
              <div className="flex items-center gap-2.5 rounded-2xl border border-[#EADCDF] bg-[#FAF6F7] p-4 text-sm text-[#5E4A4E]">
                <Loader2 className="h-4 w-4 animate-spin text-[#981018]" />
                Validando cédulas, correos, cursos y duplicados en el Año
                Lectivo {selectedYear?.label}...
              </div>
            )}

            {validation && (
              <div
                className={`rounded-2xl border p-4 ${
                  validation.summary.errorCount > 0
                    ? "border-red-200 bg-red-50/70"
                    : validation.summary.canImport
                      ? "border-emerald-200 bg-emerald-50/70"
                      : "border-amber-200 bg-amber-50/70"
                }`}
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    {validation.summary.errorCount > 0 ? (
                      <AlertTriangle className="h-5 w-5 text-red-600" />
                    ) : (
                      <CheckCircle2 className="h-5 w-5 text-emerald-600" />
                    )}
                    <h3 className="text-sm font-bold text-[#1F1718]">
                      Pre-validación para Año Lectivo{" "}
                      {validation.summary.academicYearLabel ??
                        selectedYear?.label}
                      :{" "}
                      {validation.summary.errorCount > 0
                        ? "Revisa el documento antes de subirlo"
                        : validation.summary.canImport
                          ? "Listo para importar"
                          : "Sin estudiantes nuevos para agregar"}
                    </h3>
                  </div>
                  <div className="flex flex-wrap gap-2 text-xs font-semibold">
                    <span className="rounded-full bg-white px-2.5 py-1 text-[#1F1718]">
                      Total filas: {validation.summary.totalRows}
                    </span>
                    <span className="rounded-full bg-emerald-100 px-2.5 py-1 text-emerald-800">
                      Nuevos: {validation.summary.newCount}
                    </span>
                    <span className="rounded-full bg-amber-100 px-2.5 py-1 text-amber-800">
                      Ya existen: {validation.summary.existingCount}
                    </span>
                    <span className="rounded-full bg-red-100 px-2.5 py-1 text-red-800">
                      Errores: {validation.summary.errorCount}
                    </span>
                  </div>
                </div>

                {validation.issues.length > 0 && (
                  <div className="mt-3 max-h-48 space-y-2 overflow-y-auto rounded-xl border border-red-200 bg-white p-3 text-xs">
                    {validation.issues.map((issue) => (
                      <div
                        key={`${issue.rowNumber}-${issue.studentIdNumber}`}
                        className="border-b border-red-100 pb-2 last:border-0 last:pb-0"
                      >
                        <p className="font-bold text-red-800">
                          Fila {issue.rowNumber} ({issue.studentName} • CI:{" "}
                          {issue.studentIdNumber})
                        </p>
                        <ul className="mt-1 list-disc pl-4 text-red-700">
                          {issue.messages.map((m, idx) => (
                            <li key={idx}>{m}</li>
                          ))}
                        </ul>
                      </div>
                    ))}
                  </div>
                )}

                {validation.existingMatches.length > 0 && (
                  <p className="mt-2.5 text-xs text-amber-900">
                    <strong>Nota:</strong> {validation.existingMatches.length}{" "}
                    estudiante(s) ya figuran en el Año Lectivo{" "}
                    {selectedYear?.label} y se omitirán sin alterar sus datos
                    actuales
                    {validation.existingMatches.some((m) => m.inTrash)
                      ? " (algunos están en la pestaña Retirados / Papelera y puedes recuperarlos desde allí)."
                      : "."}
                  </p>
                )}
              </div>
            )}

            <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
              <div className="flex flex-col justify-between rounded-2xl border border-[#F0E2E5] bg-[#FDFBFA] p-5">
                <div>
                  <span className="inline-flex rounded-full bg-[#FFF9DB] px-2.5 py-0.5 text-[11px] font-bold text-[#7A5E00]">
                    Paso 1
                  </span>
                  <h3 className="mt-2 text-base font-bold text-[#1F1718]">
                    Descarga el formato oficial ({selectedYear?.label})
                  </h3>
                  <p className="mt-1 text-xs text-[#6F5D60]">
                    Plantilla con el escudo institucional, encabezado del Año
                    Lectivo <strong>{selectedYear?.label}</strong> y listas
                    desplegables de Curso, Paralelo y Jornada.
                  </p>

                  <div className="mt-4">
                    <label className="mb-1 block text-xs font-semibold text-[#5E4A4E]">
                      Número de filas (estudiantes) en la plantilla
                    </label>
                    <input
                      type="number"
                      min={1}
                      max={5000}
                      value={templateRowsInput}
                      onChange={(e) => setTemplateRowsInput(e.target.value)}
                      className="w-40 rounded-xl border border-[#E2CFD3] bg-white px-3 py-2 text-sm font-semibold text-[#981018] focus:border-[#981018] focus:outline-none"
                    />
                    <p className="mt-1 text-[11px] text-[#6F5D60]">
                      Se generarán{" "}
                      {Math.min(
                        5000,
                        Math.max(1, Math.round(Number(templateRowsInput) || 25))
                      )}{" "}
                      filas numeradas (hasta 5,000 por archivo; sin límite por
                      año lectivo).
                    </p>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={handleDownloadTemplate}
                  className="mt-4 inline-flex items-center justify-center gap-2 rounded-xl bg-[#981018] px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-[#7A0C13]"
                >
                  <Download className="h-4 w-4" />
                  Descargar plantilla ({selectedYear?.label})
                </button>
              </div>

              <div className="flex flex-col justify-between rounded-2xl border border-[#F0E2E5] bg-[#FDFBFA] p-5">
                <div>
                  <span className="inline-flex rounded-full bg-[#FFF3F4] px-2.5 py-0.5 text-[11px] font-bold text-[#981018]">
                    Paso 2
                  </span>
                  <h3 className="mt-2 text-base font-bold text-[#1F1718]">
                    Sube el archivo completado (.xlsx)
                  </h3>
                  <p className="mt-1 text-xs text-[#6F5D60]">
                    Se importará exclusivamente en el Año Lectivo{" "}
                    <strong>{selectedYear?.label}</strong>. Los estudiantes que
                    ya existan en este periodo se omiten sin alterarlos.
                  </p>

                  <input
                    ref={fileInputRef}
                    type="file"
                    accept=".xlsx"
                    onChange={(e) =>
                      void handleSelectExcelFile(e.target.files?.[0] ?? null)
                    }
                    className="hidden"
                  />

                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    className="mt-4 flex w-full flex-col items-center justify-center gap-2 rounded-2xl border-2 border-dashed border-[#DFC7CC] bg-white px-4 py-6 text-center transition hover:border-[#981018]"
                  >
                    <Upload className="h-6 w-6 text-[#981018]" />
                    <span className="text-xs font-semibold text-[#1F1718]">
                      {selectedFile
                        ? selectedFile.name
                        : "Haz clic para seleccionar el archivo .xlsx"}
                    </span>
                  </button>
                </div>

                <button
                  type="button"
                  disabled={
                    !selectedFile ||
                    !validation?.summary.canImport ||
                    importing
                  }
                  onClick={() => void handleBulkImport()}
                  className="mt-4 inline-flex items-center justify-center gap-2 rounded-xl bg-[#981018] px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-[#7A0C13] disabled:cursor-not-allowed disabled:opacity-45"
                >
                  {importing ? (
                    <>
                      <Loader2 className="h-4 w-4 animate-spin" />
                      Importando...
                    </>
                  ) : (
                    <>
                      <Upload className="h-4 w-4" />
                      Importar en {selectedYear?.label}
                    </>
                  )}
                </button>
              </div>
            </div>
          </div>
        )}

        {activeTab === "asignacion" && (
          <div className="mt-5 space-y-5">
            <div className="rounded-2xl border border-emerald-200 bg-emerald-50/75 p-4 text-xs text-emerald-950">
              <p className="font-bold">
                Control de Mínimo Privilegio (LOPDP) — Año Lectivo{" "}
                {selectedYear?.label}
              </p>
              <p className="mt-0.5 text-emerald-900">
                Asigna a cada docente únicamente los cursos y paralelos donde
                dicta clases. En <strong>Seguimiento Estudiantil (DECE)</strong>
                , cada docente podrá buscar y ver únicamente a los estudiantes
                de sus cursos asignados (nunca a los {activeYearStudents.length}{" "}
                del plantel).
              </p>
            </div>

            {registeredTeachers.length === 0 ? (
              <div className="rounded-2xl border border-dashed border-[#DFC7CC] bg-[#FDFBFA] p-6 text-center text-xs text-[#6F5D60]">
                Aún no hay usuarios con rol <strong>Docente</strong> registrados
                en el sistema. Crea primero los docentes desde{" "}
                <strong>Registro de Usuarios</strong>.
              </div>
            ) : coursesGroupedByGrade.length === 0 ? (
              <div className="rounded-2xl border border-dashed border-[#DFC7CC] bg-[#FDFBFA] p-6 text-center text-xs text-[#6F5D60]">
                El Año Lectivo <strong>{selectedYear?.label}</strong> aún no
                tiene estudiantes cargados. Sube primero el Excel o registra
                estudiantes para ver los cursos y paralelos disponibles.
              </div>
            ) : (
              <div className="rounded-2xl border border-[#F0E2E5] bg-[#FDFBFA] p-4">
                <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                  <div>
                    <p className="text-xs font-bold uppercase tracking-wider text-[#981018]">
                      Docentes y Carga Asignada — {selectedYear?.label} (
                      {registeredTeachers.length})
                    </p>
                    <p className="mt-0.5 text-xs text-[#6F5D60]">
                      Haz clic en <strong>Modificar</strong> en cualquier
                      docente para asignar o cambiar sus cursos y paralelos en
                      un emergente.
                    </p>
                  </div>
                  <div className="relative w-full sm:w-72">
                    <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#981018]/70" />
                    <input
                      type="text"
                      value={teacherSearch}
                      onChange={(e) => setTeacherSearch(e.target.value)}
                      placeholder="Buscar docente por nombre o cédula..."
                      className="w-full rounded-xl border border-[#E2CFD3] bg-white py-2 pl-8 pr-3 text-xs focus:border-[#981018] focus:outline-none"
                    />
                  </div>
                </div>

                <div className="mt-4 max-h-[380px] space-y-2.5 overflow-y-auto pr-1">
                  {filteredTeachersList.length === 0 ? (
                    <div className="rounded-xl border border-dashed border-[#DFC7CC] bg-white p-5 text-center text-xs text-[#6F5D60]">
                      No se encontraron docentes que coincidan con &quot;
                      {teacherSearch}&quot;.
                    </div>
                  ) : (
                    filteredTeachersList.map((teacher) => {
                      const assigned = yearTeacherAssignments.find(
                        (a) => a.teacherId === teacher.id
                      );
                      const courseKeys = assigned?.courseKeys ?? [];
                      const assignedStudentsCount = courseKeys.reduce(
                        (acc, k) => acc + (courseCountsInYear.get(k) ?? 0),
                        0
                      );

                      return (
                        <div
                          key={teacher.id}
                          className="flex flex-col justify-between gap-3 rounded-2xl border border-[#EADCDF] bg-white p-4 shadow-2xs transition hover:border-[#981018]/40 sm:flex-row sm:items-center"
                        >
                          <div className="flex min-w-0 flex-1 items-start gap-3">
                            <span
                              className={`mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-xl ${
                                courseKeys.length > 0
                                  ? "bg-[#981018] text-[#F8D000]"
                                  : "bg-[#FAF6F7] text-[#981018]"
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
                              {courseKeys.length} curso(s) •{" "}
                              {assignedStudentsCount} estudiantes
                            </span>
                            <button
                              type="button"
                              onClick={() =>
                                handleOpenEditTeacherCourses(teacher.id)
                              }
                              className="inline-flex items-center gap-1.5 rounded-xl border border-[#981018]/30 bg-[#FFF3F4] px-3.5 py-1.5 text-xs font-bold text-[#981018] transition hover:bg-[#981018] hover:text-white"
                            >
                              <Pencil className="h-3.5 w-3.5" />
                              Modificar
                            </button>
                          </div>
                        </div>
                      );
                    })
                  )}
                </div>
              </div>
            )}
          </div>
        )}
      </section>

      {/* Tabla con Buscador en Tiempo Real + Pestañas Activos / Papelera */}
      <section className="rounded-3xl border border-[#EADCDF] bg-white p-6 shadow-xs">
        <div className="flex flex-col gap-4 border-b border-[#F2E6E8] pb-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  setStatusView("activo");
                  setSelectedIds(new Set());
                }}
                className={`inline-flex items-center gap-2 rounded-xl px-4 py-2 text-xs font-bold transition ${
                  statusView === "activo"
                    ? "bg-[#981018] text-white shadow-xs"
                    : "border border-[#EADCDF] bg-[#FAF6F7] text-[#5E4A4E] hover:text-[#981018]"
                }`}
              >
                <GraduationCap className="h-4 w-4" />
                Activos ({activeYearStudents.length})
              </button>

              <button
                type="button"
                onClick={() => {
                  setStatusView("retirado");
                  setSelectedIds(new Set());
                }}
                className={`inline-flex items-center gap-2 rounded-xl px-4 py-2 text-xs font-bold transition ${
                  statusView === "retirado"
                    ? "bg-amber-600 text-white shadow-xs"
                    : "border border-amber-200 bg-amber-50/70 text-amber-800 hover:bg-amber-100"
                }`}
              >
                <ArchiveRestore className="h-4 w-4" />
                Retirados / Papelera ({retiredYearStudents.length})
              </button>
            </div>

            {selectedIds.size > 0 && (
              <div className="flex flex-wrap items-center gap-2">
                {statusView === "activo" ? (
                  <button
                    type="button"
                    disabled={busyAction}
                    onClick={() =>
                      void handleRetireStudents(Array.from(selectedIds))
                    }
                    className="inline-flex items-center gap-1.5 rounded-xl bg-red-600 px-3.5 py-2 text-xs font-semibold text-white transition hover:bg-red-700 disabled:opacity-50"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                    Retirar seleccionados ({selectedIds.size})
                  </button>
                ) : (
                  <>
                    <button
                      type="button"
                      disabled={busyAction}
                      onClick={() =>
                        void handleRestoreStudents(Array.from(selectedIds))
                      }
                      className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-3.5 py-2 text-xs font-semibold text-white transition hover:bg-emerald-700 disabled:opacity-50"
                    >
                      <RotateCcw className="h-3.5 w-3.5" />
                      Recuperar seleccionados ({selectedIds.size})
                    </button>
                    <button
                      type="button"
                      disabled={busyAction}
                      onClick={() =>
                        void handlePermanentDelete(Array.from(selectedIds))
                      }
                      className="inline-flex items-center gap-1.5 rounded-xl border border-red-200 bg-red-50 px-3.5 py-2 text-xs font-semibold text-red-700 transition hover:bg-red-100 disabled:opacity-50"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                      Eliminar definitivamente
                    </button>
                  </>
                )}
              </div>
            )}
          </div>

          {/* Buscador en tiempo real */}
          <div className="flex flex-wrap items-center gap-2.5">
            <div className="relative flex-1 min-w-[240px]">
              <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#981018]" />
              <input
                type="text"
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                placeholder="Buscador en tiempo real: escribe nombre del estudiante, cédula, representante o correo..."
                className="w-full rounded-xl border border-[#E2CFD3] bg-[#FDFBFA] py-2.5 pl-10 pr-9 text-sm text-[#1F1718] focus:border-[#981018] focus:bg-white focus:outline-none"
              />
              {searchTerm && (
                <button
                  type="button"
                  onClick={() => setSearchTerm("")}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded-lg p-1 text-[#6F5D60] hover:bg-[#FAF6F7]"
                  aria-label="Limpiar búsqueda"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              )}
            </div>

            <select
              value={gradeFilter}
              onChange={(e) => setGradeFilter(e.target.value)}
              className="rounded-xl border border-[#E2CFD3] bg-white px-3.5 py-2.5 text-xs font-semibold text-[#1F1718] focus:border-[#981018] focus:outline-none"
            >
              <option value="all">Todos los cursos</option>
              {GRADE_OPTIONS.map((g) => (
                <option key={g} value={g}>
                  {g}
                </option>
              ))}
            </select>

            <button
              type="button"
              onClick={() =>
                setSortOrder((prev) => (prev === "asc" ? "desc" : "asc"))
              }
              className="inline-flex items-center gap-1.5 rounded-xl border border-[#E2CFD3] bg-white px-3.5 py-2.5 text-xs font-semibold text-[#1F1718] transition hover:border-[#981018] hover:text-[#981018]"
              title="Alternar orden alfabético ascendente / descendente"
            >
              {sortOrder === "asc" ? (
                <>
                  <ArrowDownAZ className="h-4 w-4 text-[#981018]" />
                  Orden A–Z
                </>
              ) : (
                <>
                  <ArrowUpZA className="h-4 w-4 text-[#981018]" />
                  Orden Z–A
                </>
              )}
            </button>

            <span className="text-xs font-semibold text-[#6F5D60]">
              Mostrando {filteredStudents.length} de {currentTabStudents.length}
            </span>
          </div>
        </div>

        <div className="mt-4 max-h-[420px] overflow-y-auto overflow-x-auto pr-1">
          <table className="w-full text-left text-xs">
            <thead className="sticky top-0 z-10 bg-[#FAF6F7]">
              <tr className="border-b border-[#EADCDF] bg-[#FAF6F7] text-[11px] uppercase tracking-wider text-[#6F5D60]">
                <th className="w-10 px-3 py-3 text-center">
                  <input
                    type="checkbox"
                    checked={allFilteredSelected}
                    onChange={toggleSelectAllFiltered}
                    aria-label="Seleccionar todos"
                    className="h-4 w-4 rounded border-[#D8C1C6] accent-[#981018]"
                  />
                </th>
                <th className="px-3 py-3">Estudiante</th>
                <th className="px-3 py-3">Curso / Jornada</th>
                <th className="px-3 py-3">Representante Legal</th>
                <th className="px-3 py-3">
                  {statusView === "retirado"
                    ? "Contacto y Motivo de Retiro"
                    : "Contacto del Representante"}
                </th>
                <th className="px-3 py-3 text-right">Acciones</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#F3E8EA]">
              {filteredStudents.length === 0 ? (
                <tr>
                  <td
                    colSpan={6}
                    className="px-4 py-10 text-center text-sm text-[#6F5D60]"
                  >
                    {currentTabStudents.length === 0
                      ? statusView === "activo"
                        ? `No hay estudiantes activos en el Año Lectivo ${selectedYear?.label}. Sube el archivo Excel o registra uno individualmente.`
                        : `La papelera del Año Lectivo ${selectedYear?.label} está vacía.`
                      : "Ningún registro coincide con tu búsqueda actual."}
                  </td>
                </tr>
              ) : (
                filteredStudents.map((s) => (
                  <tr
                    key={s.id}
                    className={`transition hover:bg-[#FFF9FA] ${
                      selectedIds.has(s.id) ? "bg-[#FFF3F4]/60" : ""
                    }`}
                  >
                    <td className="px-3 py-3 text-center">
                      <input
                        type="checkbox"
                        checked={selectedIds.has(s.id)}
                        onChange={() => toggleRowSelection(s.id)}
                        aria-label={`Seleccionar a ${s.studentName}`}
                        className="h-4 w-4 rounded border-[#D8C1C6] accent-[#981018]"
                      />
                    </td>
                    <td className="px-3 py-3">
                      <p className="font-bold text-[#1F1718]">{s.studentName}</p>
                      <p className="font-mono text-[11px] text-[#6F5D60]">
                        CI: {s.studentIdNumber}
                      </p>
                    </td>
                    <td className="px-3 py-3">
                      <span className="inline-flex rounded-full bg-[#FFF3F4] px-2.5 py-0.5 text-[11px] font-bold text-[#981018]">
                        {s.grade} &quot;{s.parallel}&quot;
                      </span>
                      <p className="mt-1 text-[11px] text-[#6F5D60]">
                        {s.shift}
                      </p>
                    </td>
                    <td className="px-3 py-3">
                      <p className="font-semibold text-[#1F1718]">
                        {s.repName}
                      </p>
                      <p className="font-mono text-[11px] text-[#6F5D60]">
                        CI: {s.repIdNumber}
                      </p>
                    </td>
                    <td className="px-3 py-3">
                      <p className="flex items-center gap-1.5 text-[#1F1718]">
                        <Mail className="h-3.5 w-3.5 text-[#981018]" />
                        {s.repEmail}
                      </p>
                      <p className="mt-0.5 flex items-center gap-1.5 text-[11px] text-[#6F5D60]">
                        <Phone className="h-3 w-3 text-[#8A6D00]" />
                        {s.repPhone}
                      </p>
                      {statusView === "retirado" && s.deletedReason && (
                        <p className="mt-1 rounded-lg bg-amber-50 px-2 py-1 text-[11px] text-amber-900">
                          <strong>Motivo:</strong> {s.deletedReason}
                        </p>
                      )}
                    </td>
                    <td className="px-3 py-3 text-right">
                      <div className="inline-flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => setEditing({ ...s })}
                          className="inline-flex items-center gap-1 rounded-lg border border-[#E2CFD3] bg-white px-2.5 py-1.5 text-[11px] font-semibold text-[#5E4A4E] transition hover:border-[#981018] hover:text-[#981018]"
                        >
                          <Pencil className="h-3 w-3" />
                          Modificar
                        </button>
                        {statusView === "activo" ? (
                          <button
                            type="button"
                            disabled={busyAction}
                            onClick={() => void handleRetireStudents([s.id])}
                            className="inline-flex items-center gap-1 rounded-lg border border-red-200 bg-white px-2.5 py-1.5 text-[11px] font-semibold text-red-700 transition hover:bg-red-50 disabled:opacity-50"
                          >
                            <Trash2 className="h-3 w-3" />
                            Retirar
                          </button>
                        ) : (
                          <>
                            <button
                              type="button"
                              disabled={busyAction}
                              onClick={() => void handleRestoreStudents([s.id])}
                              className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 px-2.5 py-1.5 text-[11px] font-semibold text-white transition hover:bg-emerald-700 disabled:opacity-50"
                            >
                              <RotateCcw className="h-3 w-3" />
                              Recuperar
                            </button>
                            <button
                              type="button"
                              disabled={busyAction}
                              onClick={() => void handlePermanentDelete([s.id])}
                              className="inline-flex items-center gap-1 rounded-lg border border-red-200 bg-white px-2 py-1.5 text-[11px] font-semibold text-red-700 transition hover:bg-red-50 disabled:opacity-50"
                              title="Eliminar definitivamente"
                            >
                              <Trash2 className="h-3 w-3" />
                            </button>
                          </>
                        )}
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </section>

      {/* Modal Crear / Gestionar Año Lectivo */}
      {yearModalMode && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-xs">
          <div className="w-full max-w-md rounded-3xl border border-[#EADCDF] bg-white p-6 shadow-2xl">
            <div className="flex items-center justify-between border-b border-[#F2E6E8] pb-3">
              <div>
                <h3 className="text-base font-bold text-[#1F1718]">
                  {yearModalMode === "create"
                    ? "Crear Nuevo Año Lectivo"
                    : `Gestionar Año Lectivo ${selectedYear?.label}`}
                </h3>
                <p className="text-xs text-[#6F5D60]">
                  Cada periodo guarda su propio padrón de estudiantes y
                  representantes.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setYearModalMode(null)}
                className="rounded-xl p-1.5 text-[#6F5D60] hover:bg-[#FAF6F7]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={handleSaveAcademicYear} className="mt-4 space-y-4">
              {yearModalError && (
                <div className="rounded-xl border border-red-200 bg-red-50 p-3 text-xs font-medium text-red-800">
                  {yearModalError}
                </div>
              )}

              <div>
                <label className="mb-1 block text-xs font-semibold text-[#5E4A4E]">
                  Nombre del Año Lectivo *
                </label>
                <input
                  type="text"
                  required
                  value={yearLabelInput}
                  onChange={(e) => setYearLabelInput(e.target.value)}
                  placeholder="Ej.: 2027-2028"
                  className="w-full rounded-xl border border-[#E2CFD3] px-3.5 py-2.5 text-sm text-[#1F1718] focus:border-[#981018] focus:outline-none"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-semibold text-[#5E4A4E]">
                  Régimen Escolar
                </label>
                <select
                  value={yearRegimeInput}
                  onChange={(e) => setYearRegimeInput(e.target.value)}
                  className="w-full rounded-xl border border-[#E2CFD3] px-3.5 py-2.5 text-sm text-[#1F1718] focus:border-[#981018] focus:outline-none"
                >
                  {REGIME_OPTIONS.map((r) => (
                    <option key={r} value={r}>
                      {r}
                    </option>
                  ))}
                </select>
              </div>

              <label className="flex items-center gap-2.5 rounded-xl border border-[#F0E2E5] bg-[#FDFBFA] px-3.5 py-2.5 text-xs font-medium text-[#1F1718]">
                <input
                  type="checkbox"
                  checked={yearSetActiveInput}
                  onChange={(e) => setYearSetActiveInput(e.target.checked)}
                  className="h-4 w-4 rounded accent-[#981018]"
                />
                Establecer como Año Lectivo Vigente (por defecto en Despacho y
                DECE)
              </label>

              <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[#F2E6E8] pt-4">
                {yearModalMode === "edit" && selectedYear ? (
                  <button
                    type="button"
                    disabled={yearSubmitting}
                    onClick={() => {
                      setYearModalMode(null);
                      setYearModalError(null);
                      setDeleteYearModalOpen(true);
                    }}
                    className="inline-flex items-center gap-1 rounded-xl border border-red-200 px-3 py-2 text-xs font-semibold text-red-700 hover:bg-red-50"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                    Eliminar período
                  </button>
                ) : (
                  <span />
                )}

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setYearModalMode(null)}
                    className="rounded-xl border border-[#E2CFD3] px-4 py-2 text-xs font-semibold text-[#5E4A4E] hover:bg-[#FAF6F7]"
                  >
                    Cancelar
                  </button>
                  <button
                    type="submit"
                    disabled={yearSubmitting}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-[#981018] px-4 py-2 text-xs font-semibold text-white hover:bg-[#7A0C13] disabled:opacity-60"
                  >
                    {yearSubmitting && (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    )}
                    {yearModalMode === "create"
                      ? "Crear Año Lectivo"
                      : "Guardar cambios"}
                  </button>
                </div>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal Confirmar Eliminación Total de Período */}
      {deleteYearModalOpen && selectedYear && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-4 backdrop-blur-xs">
          <div className="w-full max-w-md rounded-3xl border border-red-200 bg-white p-6 shadow-2xl">
            <div className="flex items-start gap-3">
              <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-red-100 text-red-700">
                <AlertTriangle className="h-5 w-5" />
              </div>
              <div className="flex-1">
                <h3 className="text-base font-bold text-[#1F1718]">
                  Eliminar Período {selectedYear.label}
                </h3>
                <p className="mt-1 text-xs text-[#6F5D60]">
                  Esta acción eliminará permanentemente el{" "}
                  <strong>Año Lectivo {selectedYear.label}</strong> junto con{" "}
                  <strong className="text-red-700">
                    todos sus estudiantes y representantes registrados
                  </strong>{" "}
                  ({activeYearStudents.length} activos y{" "}
                  {retiredYearStudents.length} en papelera).
                </p>
              </div>
            </div>

            {yearModalError && (
              <div className="mt-4 rounded-xl border border-red-200 bg-red-50 p-3 text-xs font-medium text-red-800">
                {yearModalError}
              </div>
            )}

            <div className="mt-4 rounded-2xl border border-red-100 bg-red-50/70 p-3.5 text-xs text-red-900">
              <strong>Atención:</strong> Se borrarán{" "}
              <strong>{yearStudents.length} registro(s)</strong> de este
              período. Los demás años lectivos (si existen) no se verán
              afectados. Esta operación no se puede deshacer.
            </div>

            <div className="mt-5 flex flex-wrap items-center justify-end gap-2 border-t border-[#F2E6E8] pt-4">
              <button
                type="button"
                disabled={yearSubmitting}
                onClick={() => setDeleteYearModalOpen(false)}
                className="rounded-xl border border-[#E2CFD3] px-4 py-2 text-xs font-semibold text-[#5E4A4E] hover:bg-[#FAF6F7]"
              >
                Cancelar
              </button>
              <button
                type="button"
                disabled={yearSubmitting}
                onClick={() => void handleDeleteAcademicYear()}
                className="inline-flex items-center gap-1.5 rounded-xl bg-red-600 px-4 py-2 text-xs font-bold text-white shadow-xs transition hover:bg-red-700 disabled:opacity-60"
              >
                {yearSubmitting ? (
                  <>
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    Eliminando...
                  </>
                ) : (
                  <>
                    <Trash2 className="h-3.5 w-3.5" />
                    Sí, eliminar período y sus estudiantes
                  </>
                )}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Modal de Edición de Estudiante / Representante */}
      {editing && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-xs">
          <div className="max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-3xl border border-[#EADCDF] bg-white p-6 shadow-2xl">
            <div className="flex items-center justify-between border-b border-[#F2E6E8] pb-3">
              <div>
                <h3 className="text-base font-bold text-[#1F1718]">
                  Modificar Estudiante y Representante
                </h3>
                <p className="text-xs text-[#6F5D60]">
                  Año Lectivo {selectedYear?.label} • Actualiza los datos
                  académicos o de contacto del representante legal.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setEditing(null)}
                className="rounded-xl p-1.5 text-[#6F5D60] hover:bg-[#FAF6F7]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={handleSaveEdit} className="mt-4 space-y-4">
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-xs font-semibold text-[#5E4A4E]">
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
                        studentIdNumber: e.target.value.replace(/[^0-9]/g, ""),
                      })
                    }
                    className="w-full rounded-xl border border-[#E2CFD3] px-3 py-2 text-sm focus:border-[#981018] focus:outline-none"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold text-[#5E4A4E]">
                    Nombres del Estudiante
                  </label>
                  <input
                    type="text"
                    required
                    value={editing.studentName}
                    onChange={(e) =>
                      setEditing({ ...editing, studentName: e.target.value })
                    }
                    className="w-full rounded-xl border border-[#E2CFD3] px-3 py-2 text-sm focus:border-[#981018] focus:outline-none"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                <div>
                  <label className="mb-1 block text-xs font-semibold text-[#5E4A4E]">
                    Curso / Grado
                  </label>
                  <select
                    value={editing.grade}
                    onChange={(e) =>
                      setEditing({ ...editing, grade: e.target.value })
                    }
                    className="w-full rounded-xl border border-[#E2CFD3] px-3 py-2 text-sm focus:border-[#981018] focus:outline-none"
                  >
                    {GRADE_OPTIONS.map((g) => (
                      <option key={g} value={g}>
                        {g}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold text-[#5E4A4E]">
                    Paralelo
                  </label>
                  <select
                    value={editing.parallel}
                    onChange={(e) =>
                      setEditing({ ...editing, parallel: e.target.value })
                    }
                    className="w-full rounded-xl border border-[#E2CFD3] px-3 py-2 text-sm focus:border-[#981018] focus:outline-none"
                  >
                    {PARALLEL_OPTIONS.map((p) => (
                      <option key={p} value={p}>
                        {p}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold text-[#5E4A4E]">
                    Jornada
                  </label>
                  <select
                    value={editing.shift}
                    onChange={(e) =>
                      setEditing({ ...editing, shift: e.target.value })
                    }
                    className="w-full rounded-xl border border-[#E2CFD3] px-3 py-2 text-sm focus:border-[#981018] focus:outline-none"
                  >
                    {SHIFT_OPTIONS.map((s) => (
                      <option key={s} value={s}>
                        {s}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 gap-3 border-t border-[#F2E6E8] pt-4 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-xs font-semibold text-[#5E4A4E]">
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
                        repIdNumber: e.target.value.replace(/[^0-9]/g, ""),
                      })
                    }
                    className="w-full rounded-xl border border-[#E2CFD3] px-3 py-2 text-sm focus:border-[#981018] focus:outline-none"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold text-[#5E4A4E]">
                    Nombres del Representante
                  </label>
                  <input
                    type="text"
                    required
                    value={editing.repName}
                    onChange={(e) =>
                      setEditing({ ...editing, repName: e.target.value })
                    }
                    className="w-full rounded-xl border border-[#E2CFD3] px-3 py-2 text-sm focus:border-[#981018] focus:outline-none"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold text-[#5E4A4E]">
                    Correo del Representante
                  </label>
                  <input
                    type="email"
                    required
                    value={editing.repEmail}
                    onChange={(e) =>
                      setEditing({ ...editing, repEmail: e.target.value })
                    }
                    className="w-full rounded-xl border border-[#E2CFD3] px-3 py-2 text-sm focus:border-[#981018] focus:outline-none"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold text-[#5E4A4E]">
                    Teléfono (10 dígitos)
                  </label>
                  <input
                    type="text"
                    required
                    maxLength={10}
                    value={editing.repPhone}
                    onChange={(e) =>
                      setEditing({
                        ...editing,
                        repPhone: e.target.value.replace(/[^0-9]/g, ""),
                      })
                    }
                    className="w-full rounded-xl border border-[#E2CFD3] px-3 py-2 text-sm focus:border-[#981018] focus:outline-none"
                  />
                </div>
              </div>

              <div className="flex justify-end gap-2 border-t border-[#F2E6E8] pt-4">
                <button
                  type="button"
                  onClick={() => setEditing(null)}
                  className="rounded-xl border border-[#E2CFD3] px-4 py-2 text-xs font-semibold text-[#5E4A4E] hover:bg-[#FAF6F7]"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={editSaving}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-[#981018] px-4 py-2 text-xs font-semibold text-white hover:bg-[#7A0C13] disabled:opacity-60"
                >
                  {editSaving && (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  )}
                  Guardar cambios
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal Emergente: Modificar Cursos Asignados a un Docente */}
      {editingTeacherModalOpen && selectedTeacher && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-xs"
          onClick={() => {
            if (!savingAssignment) setEditingTeacherModalOpen(false);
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
                    {selectedTeacher.fullName}
                  </h3>
                  <p className="font-mono text-[11px] text-white/80">
                    CI: {selectedTeacher.identification || "—"}
                  </p>
                </div>
              </div>
              <button
                type="button"
                disabled={savingAssignment}
                onClick={() => setEditingTeacherModalOpen(false)}
                className="rounded-xl p-1.5 text-white/80 transition hover:bg-white/15 hover:text-white"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            {/* Resumen de cursos marcados */}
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

            {/* Matriz desplazable de cursos y paralelos */}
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
                onClick={() => setEditingTeacherModalOpen(false)}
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
