import { Suspense } from "react";
import { requireRoleAccess } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { isAiConfigured } from "@/lib/ai";
import { RoleDashboardShell } from "@/components/RoleDashboardShell";
import { DashboardSkeleton } from "@/components/DashboardSkeleton";
import {
  DocenteAcademicQueryWorkspace,
  type AuthorizedDocItem,
} from "@/components/DocenteAcademicQueryWorkspace";

async function ConsultaAcademicaContent() {
  const profile = await requireRoleAccess("docente");
  const supabase = await createClient();

  const [docsRes, typesRes] = await Promise.all([
    supabase
      .from("documents")
      .select(
        `
        id,
        title,
        file_name,
        file_type,
        access_level,
        created_at,
        document_types ( name ),
        document_metadata (
          emission_date,
          author,
          origin_department,
          summary,
          keywords
        )
      `
      )
      .in("access_level", ["publico", "interno"])
      .order("created_at", { ascending: false })
      .limit(80),
    supabase.from("document_types").select("name").order("name"),
  ]);

  const docs: AuthorizedDocItem[] = (docsRes.data ?? []).map((d) => {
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
      fileType: d.file_type.toUpperCase(),
      accessLevel: d.access_level === "publico" ? "publico" : "interno",
      categoryName: dt?.name ?? "Sin clasificar",
      emissionDate: meta?.emission_date ?? null,
      originDepartment: meta?.origin_department ?? null,
      author: meta?.author ?? null,
      summary: meta?.summary ?? null,
      keywords: Array.isArray(meta?.keywords) ? meta.keywords : [],
      createdAt: d.created_at,
    };
  });

  const categories = (typesRes.data ?? []).map((t) => t.name);

  return (
    <RoleDashboardShell
      roleKey="docente"
      profile={profile}
      activeNav="consulta"
      pageTitle="Consulta Académica Autorizada"
    >
      <DocenteAcademicQueryWorkspace
        documents={docs}
        categories={categories}
        aiConfigured={isAiConfigured()}
      />
    </RoleDashboardShell>
  );
}

export default function DocenteConsultaPage() {
  return (
    <Suspense fallback={<DashboardSkeleton />}>
      <ConsultaAcademicaContent />
    </Suspense>
  );
}
