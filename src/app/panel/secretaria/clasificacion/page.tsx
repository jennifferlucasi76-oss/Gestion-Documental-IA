import { Suspense } from "react";
import { requireRoleAccess } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { readSecretariaStore } from "@/lib/secretaria-store";
import { RoleDashboardShell } from "@/components/RoleDashboardShell";
import { DashboardSkeleton } from "@/components/DashboardSkeleton";
import {
  SecretariaClassificationWorkspace,
  type ClassificationDocItem,
} from "@/components/SecretariaClassificationWorkspace";

async function ClasificacionContent() {
  const profile = await requireRoleAccess("secretaria");
  const supabase = await createClient();

  const [store, docsRes, typesRes] = await Promise.all([
    readSecretariaStore(),
    supabase
      .from("documents")
      .select(
        `
        id,
        title,
        file_name,
        document_type_id,
        access_level,
        confidence_score,
        document_types ( name ),
        document_metadata (
          emission_date,
          author,
          origin_department,
          topic,
          summary,
          keywords
        )
      `
      )
      .order("created_at", { ascending: false })
      .limit(80),
    supabase.from("document_types").select("id, name").order("name"),
  ]);

  const docs: ClassificationDocItem[] = (docsRes.data ?? []).map((d) => {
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
      documentTypeId: d.document_type_id,
      categoryName: dt?.name ?? "Sin clasificar",
      accessLevel: d.access_level as "publico" | "interno" | "confidencial",
      confidencePct:
        typeof d.confidence_score === "number"
          ? Math.round(d.confidence_score * 100)
          : null,
      emissionDate: meta?.emission_date ?? null,
      author: meta?.author ?? null,
      originDepartment: meta?.origin_department ?? null,
      topic: meta?.topic ?? null,
      summary: meta?.summary ?? null,
      keywords: Array.isArray(meta?.keywords) ? meta.keywords : [],
      validation: store.validations[d.id] ?? null,
    };
  });

  const docTypes = (typesRes.data ?? []).map((t) => ({
    id: t.id,
    name: t.name,
  }));

  return (
    <RoleDashboardShell
      roleKey="secretaria"
      profile={profile}
      activeNav="clasificacion"
      pageTitle="Clasificación Asistida por IA"
    >
      <SecretariaClassificationWorkspace
        initialDocs={docs}
        docTypes={docTypes}
      />
    </RoleDashboardShell>
  );
}

export default function SecretariaClasificacionPage() {
  return (
    <Suspense fallback={<DashboardSkeleton />}>
      <ClasificacionContent />
    </Suspense>
  );
}
