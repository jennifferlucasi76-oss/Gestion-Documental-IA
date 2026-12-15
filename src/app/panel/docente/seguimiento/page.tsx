import { Suspense } from "react";
import { requireRoleAccess } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { readAcademicStore } from "@/lib/academic-store";
import {
  formatCourseKey,
  makeCourseKey,
  readStudentsStore,
} from "@/lib/students-store";
import { RoleDashboardShell } from "@/components/RoleDashboardShell";
import { DashboardSkeleton } from "@/components/DashboardSkeleton";
import {
  DocenteStudentFollowUpWorkspace,
  type DeceLinkedDoc,
  type DirectoryStudentBasicOption,
} from "@/components/DocenteStudentFollowUpWorkspace";

const DECE_HINTS = [
  "dece",
  "consejeria",
  "consejería",
  "estudiantil",
  "adaptacion",
  "adaptación",
  "seguimiento",
  "psicopedag",
  "nee",
  "convivencia",
];

async function SeguimientoEstudiantilContent() {
  const profile = await requireRoleAccess("docente");
  const supabase = await createClient();

  const [store, studentsStore, docsRes] = await Promise.all([
    readAcademicStore(),
    readStudentsStore(),
    supabase
      .from("documents")
      .select(
        `
        id,
        title,
        file_name,
        created_at,
        document_metadata (
          origin_department,
          topic,
          summary,
          keywords
        )
      `
      )
      .in("access_level", ["publico", "interno"])
      .order("created_at", { ascending: false })
      .limit(60),
  ]);

  const myCases = store.deceCases.filter(
    (c) => c.assignedDocenteId === profile.id || c.createdById === profile.id
  );

  const allDocs = docsRes.data ?? [];
  const deceDocuments: DeceLinkedDoc[] = [];

  for (const d of allDocs) {
    const meta = Array.isArray(d.document_metadata)
      ? d.document_metadata[0]
      : d.document_metadata;
    const textBlob = [
      d.title,
      d.file_name,
      meta?.origin_department ?? "",
      meta?.topic ?? "",
      meta?.summary ?? "",
      ...(Array.isArray(meta?.keywords) ? meta.keywords : []),
    ]
      .join(" ")
      .toLowerCase();

    if (DECE_HINTS.some((kw) => textBlob.includes(kw))) {
      deceDocuments.push({
        id: d.id,
        title: d.title,
        fileName: d.file_name,
        originDepartment: meta?.origin_department ?? "DECE",
        summary: meta?.summary ?? null,
        createdAt: d.created_at,
      });
    }
  }

  const availableDocsForLink = allDocs.map((d) => ({
    id: d.id,
    title: d.title,
  }));

  // LOPDP / Mínimo Privilegio: el docente SOLO visualiza estudiantes activos de SUS cursos/paralelos asignados
  const yearLabelById = new Map(
    studentsStore.academicYears.map((y) => [y.id, y.label])
  );
  const activeYearId =
    studentsStore.academicYears.find((y) => y.isActive)?.id ??
    studentsStore.academicYears[0]?.id ??
    "";

  const myAssignments = (studentsStore.teacherAssignments ?? []).filter(
    (a) => a.teacherId === profile.id && a.courseKeys.length > 0
  );

  // Priorizar asignaciones del año lectivo vigente; si no tiene en el vigente, revisar otros años
  const activeYearAssignment = myAssignments.find(
    (a) => a.academicYearId === activeYearId
  );
  const effectiveAssignments = activeYearAssignment
    ? [activeYearAssignment]
    : myAssignments;

  const allowedKeysByYear = new Map<string, Set<string>>();
  const assignedCourseLabels: string[] = [];

  for (const a of effectiveAssignments) {
    const set = allowedKeysByYear.get(a.academicYearId) ?? new Set<string>();
    const yLabel = yearLabelById.get(a.academicYearId);
    for (const k of a.courseKeys) {
      set.add(k);
      assignedCourseLabels.push(
        yLabel ? `${formatCourseKey(k)} (${yLabel})` : formatCourseKey(k)
      );
    }
    allowedKeysByYear.set(a.academicYearId, set);
  }

  const directoryStudents: DirectoryStudentBasicOption[] =
    studentsStore.students
      .filter((s) => {
        if (s.status === "retirado") return false;
        const allowedForYear = allowedKeysByYear.get(s.academicYearId);
        if (!allowedForYear) return false;
        return allowedForYear.has(makeCourseKey(s.grade, s.parallel));
      })
      .sort((a, b) =>
        a.studentName.localeCompare(b.studentName, "es", {
          sensitivity: "base",
        })
      )
      .map((s) => {
        const yearLabel = yearLabelById.get(s.academicYearId);
        return {
          id: s.id,
          studentIdNumber: s.studentIdNumber,
          studentName: s.studentName,
          gradeCourse: yearLabel
            ? `${s.grade} "${s.parallel}" (${yearLabel})`
            : `${s.grade} "${s.parallel}"`,
        };
      });

  return (
    <RoleDashboardShell
      roleKey="docente"
      profile={profile}
      activeNav="seguimiento"
      pageTitle="Seguimiento Estudiantil (DECE)"
    >
      <DocenteStudentFollowUpWorkspace
        initialCases={myCases}
        deceDocuments={deceDocuments}
        availableDocsForLink={availableDocsForLink}
        directoryStudents={directoryStudents}
        assignedCourseLabels={assignedCourseLabels}
      />
    </RoleDashboardShell>
  );
}

export default function DocenteSeguimientoPage() {
  return (
    <Suspense fallback={<DashboardSkeleton />}>
      <SeguimientoEstudiantilContent />
    </Suspense>
  );
}
