import { Suspense } from "react";
import { requireRoleAccess } from "@/lib/auth";
import { getEvaluationOverview } from "@/lib/evaluation-store";
import { isAiConfigured } from "@/lib/ai";
import { RoleDashboardShell } from "@/components/RoleDashboardShell";
import { DashboardSkeleton } from "@/components/DashboardSkeleton";
import { PrototypeEvaluationWorkspace } from "@/components/PrototypeEvaluationWorkspace";

async function EvaluacionPrototipoContent() {
  const profile = await requireRoleAccess("rector");
  const { store, stats } = await getEvaluationOverview();

  return (
    <RoleDashboardShell
      roleKey="rector"
      profile={profile}
      activeNav="evaluacion"
      pageTitle="Evaluación del Prototipo"
    >
      <PrototypeEvaluationWorkspace
        initialStats={stats}
        initialBenchmarks={store.benchmarks}
        initialSurveys={store.surveys}
        aiConfigured={isAiConfigured()}
      />
    </RoleDashboardShell>
  );
}

export default function EvaluacionPrototipoPage() {
  return (
    <Suspense fallback={<DashboardSkeleton />}>
      <EvaluacionPrototipoContent />
    </Suspense>
  );
}
