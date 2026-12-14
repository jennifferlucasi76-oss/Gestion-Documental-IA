import { Suspense } from "react";
import { requireRoleAccess } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { readAcademicStore } from "@/lib/academic-store";
import { isAiConfigured } from "@/lib/ai";
import { RoleDashboardShell } from "@/components/RoleDashboardShell";
import { DashboardSkeleton } from "@/components/DashboardSkeleton";
import {
  CoordinatorKnowledgeWorkspace,
  type KnowledgeDocOption,
} from "@/components/CoordinatorKnowledgeWorkspace";

async function ConocimientoContent() {
  const profile = await requireRoleAccess("coordinador");
  const supabase = await createClient();

  const [store, docsRes] = await Promise.all([
    readAcademicStore(),
    supabase
      .from("documents")
      .select(
        `
        id,
        title,
        file_name,
        document_types ( name ),
        document_metadata ( origin_department, topic, keywords )
      `
      )
      .in("access_level", ["publico", "interno"])
      .order("created_at", { ascending: false })
      .limit(80),
  ]);

  const docs: KnowledgeDocOption[] = (docsRes.data ?? []).map((d) => {
    const dt = Array.isArray(d.document_types)
      ? d.document_types[0]
      : d.document_types;
    const meta = Array.isArray(d.document_metadata)
      ? d.document_metadata[0]
      : d.document_metadata;
    return {
      id: d.id,
      title: d.title,
      fileName: d.file_name,
      categoryName: dt?.name ?? "Sin clasificar",
      originDepartment: meta?.origin_department ?? null,
      topic: meta?.topic ?? null,
      keywords: Array.isArray(meta?.keywords) ? meta.keywords : [],
    };
  });

  return (
    <RoleDashboardShell
      roleKey="coordinador"
      profile={profile}
      activeNav="conocimiento"
      pageTitle="Alimentación de la Base de Conocimiento"
    >
      <CoordinatorKnowledgeWorkspace
        initialDocs={docs}
        initialEnrichments={store.knowledgeEnrichments ?? []}
        aiConfigured={isAiConfigured()}
      />
    </RoleDashboardShell>
  );
}

export default function CoordinadorConocimientoPage() {
  return (
    <Suspense fallback={<DashboardSkeleton />}>
      <ConocimientoContent />
    </Suspense>
  );
}
