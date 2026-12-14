import { Suspense } from "react";
import { requireRoleAccess } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { readAcademicStore } from "@/lib/academic-store";
import { RoleDashboardShell } from "@/components/RoleDashboardShell";
import { DashboardSkeleton } from "@/components/DashboardSkeleton";
import {
  DocenteStudentFollowUpWorkspace,
  type DeceLinkedDoc,
} from "@/components/DocenteStudentFollowUpWorkspace";

const DECE_HINTS = [
  "dece",
  "consejeria",
  "consejería",
  "estudiantil",
  "adaptacion",
  "adaptación",
  "seguimiento",
  "psicopedag",
  "nee",
  "convivencia",
];

async function SeguimientoEstudiantilContent() {
  const profile = await requireRoleAccess("docente");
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
        created_at,
        document_metadata (
          origin_department,
          topic,
          summary,
          keywords
        )
      `
      )
      .in("access_level", ["publico", "interno"])
      .order("created_at", { ascending: false })
      .limit(60),
  ]);

  const myCases = store.deceCases.filter(
    (c) => c.assignedDocenteId === profile.id || c.createdById === profile.id
  );

  const allDocs = docsRes.data ?? [];
  const deceDocuments: DeceLinkedDoc[] = [];

  for (const d of allDocs) {
    const meta = Array.isArray(d.document_metadata)
      ? d.document_metadata[0]
      : d.document_metadata;
    const textBlob = [
      d.title,
      d.file_name,
      meta?.origin_department ?? "",
      meta?.topic ?? "",
      meta?.summary ?? "",
      ...(Array.isArray(meta?.keywords) ? meta.keywords : []),
    ]
      .join(" ")
      .toLowerCase();

    if (DECE_HINTS.some((kw) => textBlob.includes(kw))) {
      deceDocuments.push({
        id: d.id,
        title: d.title,
        fileName: d.file_name,
        originDepartment: meta?.origin_department ?? "DECE",
        summary: meta?.summary ?? null,
        createdAt: d.created_at,
      });
    }
  }

  const availableDocsForLink = allDocs.map((d) => ({
    id: d.id,
    title: d.title,
  }));

  return (
    <RoleDashboardShell
      roleKey="docente"
      profile={profile}
      activeNav="seguimiento"
      pageTitle="Seguimiento Estudiantil (DECE)"
    >
      <DocenteStudentFollowUpWorkspace
        initialCases={myCases}
        deceDocuments={deceDocuments}
        availableDocsForLink={availableDocsForLink}
      />
    </RoleDashboardShell>
  );
}

export default function DocenteSeguimientoPage() {
  return (
    <Suspense fallback={<DashboardSkeleton />}>
      <SeguimientoEstudiantilContent />
    </Suspense>
  );
}
