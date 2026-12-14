import { Suspense } from "react";
import { requireRoleAccess } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { readSecretariaStore } from "@/lib/secretaria-store";
import { isAiConfigured } from "@/lib/ai";
import { RoleDashboardShell } from "@/components/RoleDashboardShell";
import { DashboardSkeleton } from "@/components/DashboardSkeleton";
import {
  SecretariaDispatchWorkspace,
  type DispatchableDocOption,
} from "@/components/SecretariaDispatchWorkspace";

async function DespachoContent() {
  const profile = await requireRoleAccess("secretaria");
  const supabase = await createClient();

  const [store, docsRes] = await Promise.all([
    readSecretariaStore(),
    supabase
      .from("documents")
      .select("id, title, file_name, access_level, document_types(name)")
      .order("created_at", { ascending: false })
      .limit(100),
  ]);

  const docs: DispatchableDocOption[] = (docsRes.data ?? []).map((d) => {
    const dt = Array.isArray(d.document_types)
      ? d.document_types[0]
      : d.document_types;
    return {
      id: d.id,
      title: d.title,
      fileName: d.file_name,
      categoryName: dt?.name ?? "Documento",
      accessLevel: d.access_level,
    };
  });

  return (
    <RoleDashboardShell
      roleKey="secretaria"
      profile={profile}
      activeNav="despacho"
      pageTitle="Búsqueda y Despacho"
    >
      <SecretariaDispatchWorkspace
        initialDispatches={store.dispatches}
        documents={docs}
        aiConfigured={isAiConfigured()}
      />
    </RoleDashboardShell>
  );
}

export default function SecretariaDespachoPage() {
  return (
    <Suspense fallback={<DashboardSkeleton />}>
      <DespachoContent />
    </Suspense>
  );
}
