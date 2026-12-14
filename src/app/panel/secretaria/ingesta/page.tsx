import { Suspense } from "react";
import { requireRoleAccess } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { isAiConfigured } from "@/lib/ai";
import { RoleDashboardShell } from "@/components/RoleDashboardShell";
import { DashboardSkeleton } from "@/components/DashboardSkeleton";
import {
  SecretariaIngestionWorkspace,
  type DigitizedDocRow,
} from "@/components/SecretariaIngestionWorkspace";

async function IngestaContent() {
  const profile = await requireRoleAccess("secretaria");
  const supabase = await createClient();

  const { data } = await supabase
    .from("documents")
    .select(
      "id, title, file_name, file_type, file_size_bytes, access_level, confidence_score, created_at, document_types(name)"
    )
    .order("created_at", { ascending: false })
    .limit(60);

  const docs: DigitizedDocRow[] = (data ?? []).map((d) => {
    const dt = Array.isArray(d.document_types)
      ? d.document_types[0]
      : d.document_types;
    return {
      id: d.id,
      title: d.title,
      fileName: d.file_name,
      fileType: d.file_type.toUpperCase(),
      fileSizeBytes: Number(d.file_size_bytes) || 0,
      categoryName: dt?.name ?? "Sin clasificar",
      accessLevel: d.access_level as "publico" | "interno" | "confidencial",
      confidencePct:
        typeof d.confidence_score === "number"
          ? Math.round(d.confidence_score * 100)
          : null,
      createdAt: d.created_at,
    };
  });

  return (
    <RoleDashboardShell
      roleKey="secretaria"
      profile={profile}
      activeNav="ingesta"
      pageTitle="Ingreso y Digitalización de Activos"
    >
      <SecretariaIngestionWorkspace
        initialDocs={docs}
        aiConfigured={isAiConfigured()}
      />
    </RoleDashboardShell>
  );
}

export default function SecretariaIngestaPage() {
  return (
    <Suspense fallback={<DashboardSkeleton />}>
      <IngestaContent />
    </Suspense>
  );
}
