import { Suspense } from "react";
import { requireRoleAccess } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { readSecretariaStore } from "@/lib/secretaria-store";
import { isAiConfigured } from "@/lib/ai";
import { EXCEL_ROLE_LABELS, type UserRole } from "@/lib/roles";
import { RoleDashboardShell } from "@/components/RoleDashboardShell";
import { DashboardSkeleton } from "@/components/DashboardSkeleton";
import {
  SecretariaDispatchWorkspace,
  type DispatchableDocOption,
  type InternalStaffOption,
} from "@/components/SecretariaDispatchWorkspace";

async function DespachoContent() {
  const profile = await requireRoleAccess("secretaria");
  const supabase = await createClient();
  const admin = createAdminClient();

  const [store, docsRes, staffRes] = await Promise.all([
    readSecretariaStore(),
    supabase
      .from("documents")
      .select("id, title, file_name, access_level, document_types(name)")
      .order("created_at", { ascending: false })
      .limit(100),
    admin
      .from("profiles")
      .select("id, full_name, role, institutional_email")
      .order("full_name", { ascending: true }),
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

  const internalStaff: InternalStaffOption[] = (staffRes.data ?? []).map((p) => ({
    id: p.id,
    fullName: p.full_name || "Funcionario",
    roleLabel: EXCEL_ROLE_LABELS[p.role as UserRole] ?? p.role,
    email: p.institutional_email || "",
  }));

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
        internalStaff={internalStaff}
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
