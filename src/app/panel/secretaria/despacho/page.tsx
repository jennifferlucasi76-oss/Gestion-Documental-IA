import { Suspense } from "react";
import { requireRoleAccess } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { readSecretariaStore } from "@/lib/secretaria-store";
import { readStudentsStore } from "@/lib/students-store";
import { isAiConfigured } from "@/lib/ai";
import {
  EXCEL_ROLE_LABELS,
  SHOW_COORDINADOR_ROLE,
  type UserRole,
} from "@/lib/roles";
import { RoleDashboardShell } from "@/components/RoleDashboardShell";
import { DashboardSkeleton } from "@/components/DashboardSkeleton";
import {
  SecretariaDispatchWorkspace,
  type DispatchableDocOption,
  type InternalStaffOption,
  type RegisteredRepresentativeOption,
} from "@/components/SecretariaDispatchWorkspace";

async function DespachoContent() {
  const profile = await requireRoleAccess("secretaria");
  const supabase = await createClient();
  const admin = createAdminClient();

  const [store, studentsStore, docsRes, staffRes] = await Promise.all([
    readSecretariaStore(),
    readStudentsStore(),
    supabase
      .from("documents")
      .select("id, title, file_name, access_level, document_types(name)")
      .order("created_at", { ascending: false })
      .limit(100),
    admin
      .from("profiles")
      .select("id, full_name, role, identification, institutional_email")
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

  const internalStaff: InternalStaffOption[] = (staffRes.data ?? [])
    .filter((p) => SHOW_COORDINADOR_ROLE || p.role !== "coordinador")
    .map((p) => ({
      id: p.id,
      fullName: p.full_name || "Funcionario",
      identification: p.identification || "",
      role: p.role || "docente",
      roleLabel: EXCEL_ROLE_LABELS[p.role as UserRole] ?? p.role,
      email: p.institutional_email || "",
    }));

  const yearLabelById = new Map(
    studentsStore.academicYears.map((y) => [y.id, y.label])
  );
  const activeYearId =
    studentsStore.academicYears.find((y) => y.isActive)?.id ?? "";

  const registeredRepresentatives: RegisteredRepresentativeOption[] =
    studentsStore.students
      .filter((s) => s.status !== "retirado")
      .sort((a, b) => {
        const aIsActive = a.academicYearId === activeYearId ? 0 : 1;
        const bIsActive = b.academicYearId === activeYearId ? 0 : 1;
        return aIsActive - bIsActive;
      })
      .map((s) => {
        const yearLabel = yearLabelById.get(s.academicYearId);
        return {
          id: s.id,
          repIdNumber: s.repIdNumber,
          repName: s.repName,
          repEmail: s.repEmail,
          studentIdNumber: s.studentIdNumber,
          studentName: s.studentName,
          gradeCourse: yearLabel
            ? `${s.grade} "${s.parallel}" • ${yearLabel}`
            : `${s.grade} "${s.parallel}"`,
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
        internalStaff={internalStaff}
        registeredRepresentatives={registeredRepresentatives}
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
