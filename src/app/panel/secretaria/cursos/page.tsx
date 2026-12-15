import { Suspense } from "react";
import { requireRoleAccess } from "@/lib/auth";
import { createAdminClient } from "@/lib/supabase/admin";
import { readStudentsStore } from "@/lib/students-store";
import { RoleDashboardShell } from "@/components/RoleDashboardShell";
import { DashboardSkeleton } from "@/components/DashboardSkeleton";
import {
  TeacherCourseAssignmentManager,
  type RegisteredTeacherOption,
} from "@/components/TeacherCourseAssignmentManager";

async function SecretariaCursosContent() {
  const profile = await requireRoleAccess("secretaria");
  const admin = createAdminClient();

  const [store, teachersRes] = await Promise.all([
    readStudentsStore(),
    admin
      .from("profiles")
      .select("id, full_name, identification, institutional_email")
      .eq("role", "docente")
      .order("full_name", { ascending: true }),
  ]);

  const teachers: RegisteredTeacherOption[] = (teachersRes.data ?? []).map(
    (t) => ({
      id: t.id,
      fullName: t.full_name || "Docente",
      identification: t.identification || "",
      email: t.institutional_email || "",
    })
  );

  return (
    <RoleDashboardShell
      roleKey="secretaria"
      profile={profile}
      activeNav="cursos"
      pageTitle="Asignación Docente"
    >
      <TeacherCourseAssignmentManager
        initialAcademicYears={store.academicYears}
        initialStudents={store.students}
        initialTeacherAssignments={store.teacherAssignments}
        registeredTeachers={teachers}
      />
    </RoleDashboardShell>
  );
}

export default function SecretariaCursosPage() {
  return (
    <Suspense fallback={<DashboardSkeleton />}>
      <SecretariaCursosContent />
    </Suspense>
  );
}
