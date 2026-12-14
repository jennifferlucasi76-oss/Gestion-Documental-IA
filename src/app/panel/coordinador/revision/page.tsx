import { Suspense } from "react";
import { requireRoleAccess } from "@/lib/auth";
import { readAcademicStore } from "@/lib/academic-store";
import { RoleDashboardShell } from "@/components/RoleDashboardShell";
import { DashboardSkeleton } from "@/components/DashboardSkeleton";
import { CoordinatorReviewWorkspace } from "@/components/CoordinatorReviewWorkspace";

async function RevisionDocumentalContent() {
  const profile = await requireRoleAccess("coordinador");
  const store = await readAcademicStore();

  return (
    <RoleDashboardShell
      roleKey="coordinador"
      profile={profile}
      activeNav="revision"
      pageTitle="Revisión y Aprobación Documental"
    >
      <CoordinatorReviewWorkspace initialDeliverables={store.deliverables} />
    </RoleDashboardShell>
  );
}

export default function CoordinadorRevisionPage() {
  return (
    <Suspense fallback={<DashboardSkeleton />}>
      <RevisionDocumentalContent />
    </Suspense>
  );
}
