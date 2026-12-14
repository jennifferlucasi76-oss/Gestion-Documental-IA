import { Suspense } from "react";
import { requireRoleAccess } from "@/lib/auth";
import { getExecutiveAnalytics } from "@/lib/executive-analytics";
import { RoleDashboardShell } from "@/components/RoleDashboardShell";
import { DashboardSkeleton } from "@/components/DashboardSkeleton";
import { ExecutiveQueryWorkspace } from "@/components/ExecutiveQueryWorkspace";

async function ConsultaEjecutivaContent() {
  const profile = await requireRoleAccess("rector");
  const analytics = await getExecutiveAnalytics();

  return (
    <RoleDashboardShell
      roleKey="rector"
      profile={profile}
      activeNav="ejecutiva"
      pageTitle="Consulta Ejecutiva"
    >
      <ExecutiveQueryWorkspace data={analytics} />
    </RoleDashboardShell>
  );
}

export default function ConsultaEjecutivaPage() {
  return (
    <Suspense fallback={<DashboardSkeleton />}>
      <ConsultaEjecutivaContent />
    </Suspense>
  );
}
