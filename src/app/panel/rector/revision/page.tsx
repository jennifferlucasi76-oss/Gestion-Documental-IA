import { Suspense } from "react";
import { requireRoleAccess } from "@/lib/auth";
import { readAcademicStore } from "@/lib/academic-store";
import { RoleDashboardShell } from "@/components/RoleDashboardShell";
import { DashboardSkeleton } from "@/components/DashboardSkeleton";
import { CoordinatorReviewWorkspace } from "@/components/CoordinatorReviewWorkspace";

async function RectorRevisionDocenteContent() {
  const profile = await requireRoleAccess("rector");
  const store = await readAcademicStore();

  return (
    <RoleDashboardShell
      roleKey="rector"
      profile={profile}
      activeNav="revision"
      pageTitle="Revisión de Entregables Docentes"
    >
      <CoordinatorReviewWorkspace initialDeliverables={store.deliverables} />
    </RoleDashboardShell>
  );
}

export default function RectorRevisionPage() {
  return (
    <Suspense fallback={<DashboardSkeleton />}>
      <RectorRevisionDocenteContent />
    </Suspense>
  );
}
