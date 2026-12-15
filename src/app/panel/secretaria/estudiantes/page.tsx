import { Suspense } from "react";
import { requireRoleAccess } from "@/lib/auth";
import { createAdminClient } from "@/lib/supabase/admin";
import { readStudentsStore } from "@/lib/students-store";
import { isAiConfigured } from "@/lib/ai";
import { RoleDashboardShell } from "@/components/RoleDashboardShell";
import { DashboardSkeleton } from "@/components/DashboardSkeleton";
import {
  StudentsDirectoryManager,
  type RegisteredTeacherOption,
} from "@/components/StudentsDirectoryManager";

async function SecretariaEstudiantesContent() {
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
      activeNav="estudiantes"
      pageTitle="Estudiantes y Representantes"
    >
      <StudentsDirectoryManager
        initialAcademicYears={store.academicYears}
        initialStudents={store.students}
        initialTeacherAssignments={store.teacherAssignments}
        registeredTeachers={teachers}
        aiConfigured={isAiConfigured()}
      />
    </RoleDashboardShell>
  );
}

export default function SecretariaEstudiantesPage() {
  return (
    <Suspense fallback={<DashboardSkeleton />}>
      <SecretariaEstudiantesContent />
    </Suspense>
  );
}
