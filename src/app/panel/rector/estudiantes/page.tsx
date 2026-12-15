import { Suspense } from "react";
import { requireRoleAccess } from "@/lib/auth";
import { readStudentsStore } from "@/lib/students-store";
import { isAiConfigured } from "@/lib/ai";
import { RoleDashboardShell } from "@/components/RoleDashboardShell";
import { DashboardSkeleton } from "@/components/DashboardSkeleton";
import { StudentsDirectoryManager } from "@/components/StudentsDirectoryManager";

async function RectorEstudiantesContent() {
  const profile = await requireRoleAccess("rector");
  const store = await readStudentsStore();

  return (
    <RoleDashboardShell
      roleKey="rector"
      profile={profile}
      activeNav="estudiantes"
      pageTitle="Estudiantes y Representantes"
    >
      <StudentsDirectoryManager
        initialAcademicYears={store.academicYears}
        initialStudents={store.students}
        aiConfigured={isAiConfigured()}
      />
    </RoleDashboardShell>
  );
}

export default function RectorEstudiantesPage() {
  return (
    <Suspense fallback={<DashboardSkeleton />}>
      <RectorEstudiantesContent />
    </Suspense>
  );
}
