import { Suspense } from "react";
import { requireRoleAccess } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { readAcademicStore } from "@/lib/academic-store";
import { isAiConfigured } from "@/lib/ai";
import { RoleDashboardShell } from "@/components/RoleDashboardShell";
import { DashboardSkeleton } from "@/components/DashboardSkeleton";
import { CoordinatorConsolidadosWorkspace } from "@/components/CoordinatorConsolidadosWorkspace";

async function ConsolidadosContent() {
  const profile = await requireRoleAccess("coordinador");
  const supabase = await createClient();

  const [store, docsCountRes] = await Promise.all([
    readAcademicStore(),
    supabase
      .from("documents")
      .select("id", { count: "exact", head: true })
      .in("access_level", ["publico", "interno"]),
  ]);

  return (
    <RoleDashboardShell
      roleKey="coordinador"
      profile={profile}
      activeNav="consolidados"
      pageTitle="Generación de Consolidados"
    >
      <CoordinatorConsolidadosWorkspace
        deliverables={store.deliverables}
        totalAuthorizedRepoDocs={docsCountRes.count ?? 0}
        aiConfigured={isAiConfigured()}
      />
    </RoleDashboardShell>
  );
}

export default function CoordinadorConsolidadosPage() {
  return (
    <Suspense fallback={<DashboardSkeleton />}>
      <ConsolidadosContent />
    </Suspense>
  );
}
