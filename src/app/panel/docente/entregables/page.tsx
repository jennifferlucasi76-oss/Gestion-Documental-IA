import { Suspense } from "react";
import { requireRoleAccess } from "@/lib/auth";
import { readAcademicStore } from "@/lib/academic-store";
import { isAiConfigured } from "@/lib/ai";
import { RoleDashboardShell } from "@/components/RoleDashboardShell";
import { DashboardSkeleton } from "@/components/DashboardSkeleton";
import { DocenteDeliverablesWorkspace } from "@/components/DocenteDeliverablesWorkspace";

async function EntregablesContent() {
  const profile = await requireRoleAccess("docente");
  const store = await readAcademicStore();
  const mine = store.deliverables.filter((d) => d.docenteId === profile.id);

  return (
    <RoleDashboardShell
      roleKey="docente"
      profile={profile}
      activeNav="entregables"
      pageTitle="Generación de Entregables"
    >
      <DocenteDeliverablesWorkspace
        initialDeliverables={mine}
        aiConfigured={isAiConfigured()}
      />
    </RoleDashboardShell>
  );
}

export default function DocenteEntregablesPage() {
  return (
    <Suspense fallback={<DashboardSkeleton />}>
      <EntregablesContent />
    </Suspense>
  );
}
